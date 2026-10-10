import {
  createSession,
  hashPassword,
  json,
  readJson,
  sameOrigin,
  sessionCookie
} from './_shared.js';

function makeReferralCode(username, userId) {
  const clean = String(username || 'USER')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10) || 'USER';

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
  } catch (error) {
    return json({ error: error.message || 'Invalid request.' }, 400);
  }

  const username = String(body.username || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  const referralCode = String(body.referral_code || '').trim().toUpperCase();

  if (!/^[a-zA-Z0-9_.-]{3,24}$/.test(username)) {
    return json({
      error: 'Username must be 3–24 characters using letters, numbers, underscores, dots, or hyphens.'
    }, 400);
  }

  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: 'Enter a valid email address.' }, 400);
  }

  if (password.length < 10 || password.length > 128) {
    return json({ error: 'Password must be 10–128 characters.' }, 400);
  }

  let userId;

  try {
    const passwordHash = await hashPassword(password);

    const result = await env.DB.prepare(`
      INSERT INTO users
        (username, email, password_hash, role, welcome_bonus_status)
      VALUES (?, ?, ?, 'customer', 'not_eligible')
    `).bind(username, email, passwordHash).run();

    userId = result.meta?.last_row_id;

    if (!userId) {
      console.error('Registration failed: database returned no new user ID.');
      return json({
        error: 'Account could not be created. Please try again.'
      }, 500);
    }

    const code = makeReferralCode(username, userId);

    await env.DB.prepare(`
      UPDATE users SET referral_code = ? WHERE id = ?
    `).bind(code, userId).run();

    await env.DB.prepare(`
      INSERT INTO wallets (user_id, balance_kobo) VALUES (?, 0)
    `).bind(userId).run();

    if (referralCode) {
      const referrer = await env.DB.prepare(`
        SELECT id FROM users
        WHERE UPPER(referral_code) = ? AND id != ?
        LIMIT 1
      `).bind(referralCode, userId).first();

      if (referrer) {
        await env.DB.prepare(`
          INSERT OR IGNORE INTO referrals
            (referrer_user_id, referred_user_id, reward_kobo,
             status, commission_rate, commission_kobo)
          VALUES (?, ?, 0, 'pending', 5, 0)
        `).bind(referrer.id, userId).run();
      }
    }

    const promoCount = await env.DB.prepare(`
      SELECT COUNT(*) AS total
      FROM users
      WHERE welcome_bonus_status IN ('eligible', 'claimed')
    `).first();

    const eligible = Number(promoCount?.total || 0) < 100;

    if (eligible) {
      await env.DB.prepare(`
        UPDATE users
        SET welcome_bonus_status = 'eligible'
        WHERE id = ? AND welcome_bonus_status = 'not_eligible'
      `).bind(userId).run();
    }

    const token = await createSession(env, userId);

    return json({
      ok: true,
      user: {
        id: userId,
        username,
        email,
        role: 'customer',
        referral_code: code
      },
      referral: {
        code,
        welcome_bonus_status: eligible ? 'eligible' : 'not_eligible'
      }
    }, 201, {
      'Set-Cookie': sessionCookie(token),
      'Cache-Control': 'no-store'
    });

  } catch (error) {
    // Log technical details for diagnosis; never expose them to customers.
    console.error('SocialLift registration error:', {
      message: String(error?.message || error),
      userId: userId || null
    });

    const errorMessage = String(error?.message || '');

    if (/UNIQUE constraint failed/i.test(errorMessage)) {
      return json({
        error: 'That username or email is already registered.'
      }, 409);
    }

    return json({
      error: 'Account creation failed. Please try again.'
    }, 500);
  }
  }
