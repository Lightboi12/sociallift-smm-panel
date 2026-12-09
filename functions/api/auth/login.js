import {
  createSession,
  json,
  readJson,
  sameOrigin,
  sessionCookie,
  verifyPassword
} from './_shared.js';

import { clientIp, throttle } from '../../_lib/guard.js';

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

  const email = String(body.email || '').trim().toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || !password || email.length > 254 || password.length > 128) {
    return json({ error: 'Enter your email and password.' }, 400);
  }

  try {
    const allowed = await throttle(
      env,
      `login:${clientIp(request)}:${email}`,
      8,
      600
    );

    if (!allowed) {
      return json({
        error: 'Too many attempts. Please wait a few minutes and try again.'
      }, 429);
    }

    const user = await env.DB.prepare(
      'SELECT id, username, email, password_hash, role, status FROM users WHERE email = ? LIMIT 1'
    ).bind(email).first();

    if (
      !user ||
      user.status !== 'active' ||
      !(await verifyPassword(password, user.password_hash))
    ) {
      return json(
        { error: 'Email or password is incorrect.' },
        401,
        { 'Cache-Control': 'no-store' }
      );
    }

    const token = await createSession(env, user.id);

    return json(
      {
        ok: true,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          role: user.role
        }
      },
      200,
      {
        'Set-Cookie': sessionCookie(token),
        'Cache-Control': 'no-store'
      }
    );

  } catch (e) {
    console.error('login error:', e);

    return json({
      error: 'Login failed.',
      debug: e?.message || String(e)
    }, 500);
  }
}
