import {
  createSession,
  hashPassword,
  json,
  readJson,
  sameOrigin,
  sessionCookie
} from './_shared.js';

import { clientIp, throttle } from '../../_lib/guard.js';

const BONUS_LIMIT = 100;

function makeReferralCode(username, userId) {
  const clean = String(username || 'USER')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8) || 'USER';

  return `${clean}${Number(userId).toString(36).toUpperCase()}${crypto.randomUUID().replace(/-/g, '').slice(0, 4).toUpperCase()}`;
}

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) {
    return json({ error: 'Request origin was rejected.' }, 403);
  }

  if (!env.DB) {
    return json({ error: 'Database binding DB is not configured.' }, 503);
  }

  let body;

  try {
    body = await readJson(request);
  } catch (e) {
    return json({ error: e.message || 'Invalid request.' }, 400);
  }

  const username = String(body.username || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  const referralCode = String(body.referral_code || '').trim().toUpperCase().slice(0, 40);

  if (!/^[a-zA-Z0-9_.-]{3,24}$/.test(username)) {
    return json({ error: 'Username must be 3–24 characters: letters, numbers, underscore, dot or hyphen.' }, 400);
  }

  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: 'Enter a valid email address.' }, 400);
  }

  if (password.length < 10 || password.length > 128) {
    return json({ error: 'Password must be 10–128 characters.' }, 400);
  }

  try {
    const allowed = await throttle(
      env,
      `register:${clientIp(request)}`,
      5,
      3600
    );

    if (!allowed) {
      return json({ error: 'Too many sign-ups from this network. Please try again later.' }, 429);
    }

    const passwordHash = await hashPassword(password);

    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO users (username, email, password_hash, role, welcome_bonus_status)
        VALUES (?, ?, ?, 'customer', 'not_eligible')
      `).bind(username, email, passwordHash),

      env.DB.prepare(`
        INSERT INTO wallets (user_id, balance_kobo)
        VALUES (last_insert_rowid(), 0)
      `)
    ]);

    const created = await env.DB.prepare(
      'SELECT id FROM users WHERE email = ?'
    ).bind(email).first();

    if (!created) {
      throw new Error('Account was not found after creation.');
    }

    const userId = created.id;
    const code = makeReferralCode(username, userId);

    await env.DB.prepare(
      'UPDATE users SET referral_code = ? WHERE id = ?'
    ).bind(code, userId).run();

    if (referralCode) {
      const referrer = await env.DB.prepare(
        'SELECT id FROM users WHERE UPPER(referral_code) = ? AND id != ? LIMIT 1'
      ).bind(referralCode, userId).first();

      if (referrer) {
        await env.DB.prepare(`
          INSERT OR IGNORE INTO referrals
          (referrer_user_id, referred_user_id, reward_kobo, status, commission_rate, commission_kobo)
          VALUES (?, ?, 0, 'pending', 5, 0)
        `).bind(referrer.id, userId).run();
      }
    }

    await env.DB.prepare(`
      UPDATE users
      SET welcome_bonus_status = 'eligible'
      WHERE id = ?
        AND welcome_bonus_status = 'not_eligible'
        AND (
          SELECT COUNT(*)
          FROM users
          WHERE welcome_bonus_status IN ('eligible', 'claimed')
        ) < ?
    `).bind(userId, BONUS_LIMIT).run();

    const row = await env.DB.prepare(
      'SELECT welcome_bonus_status AS s FROM users WHERE id = ?'
    ).bind(userId).first();

    const token = await createSession(env, userId);

    return json(
      {
        ok: true,
        user: {
          id: userId,
          username,
          email,
          role: 'customer',
          referral_code: code
        },
        welcome_bonus_status: row?.s
      },
      201,
      {
        'Set-Cookie': sessionCookie(token),
        'Cache-Control': 'no-store'
      }
    );

  } catch (error) {
    const msg = String(error?.message || error);

    console.error('registration error:', error);

    if (/UNIQUE constraint failed/i.test(msg)) {
      return json({ error: 'That username or email is already registered.' }, 409);
    }

    return json({
      error: 'Registration failed.',
      debug: msg
    }, 500);
  }
}
