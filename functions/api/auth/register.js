import { createSession, hashPassword, json, readJson, sameOrigin, sessionCookie } from './_shared.js';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: 'Request origin was rejected.' }, 403);
  if (!env.DB) return json({ error: 'Database binding DB is not configured.' }, 503);

  let body;
  try { body = await readJson(request); }
  catch (e) { return json({ error: e.message || 'Invalid request.' }, 400); }

  const username = String(body.username || '').trim();

if (!/^[a-zA-Z0-9_.-]{3,24}$/.test(username)) {
  return json({
    error: 'Username must be 3–24 characters and may contain letters, numbers, dots, underscores, or hyphens.'
  }, 400);
}
  const email = String(body.email || '').trim().toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) return json({ error: 'Username must be 3–24 characters using letters, numbers, or underscores.' }, 400);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Enter a valid email address.' }, 400);
  if (password.length < 10 || password.length > 128) return json({ error: 'Password must be 10–128 characters.' }, 400);

  try {
    const passwordHash = await hashPassword(password);
    const result = await env.DB.prepare(`INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, 'customer')`)
      .bind(username, email, passwordHash).run();
    const userId = result.meta?.last_row_id;
    if (!userId) return json({ error: 'Account could not be created. Please try again.' }, 500);
    await env.DB.prepare('INSERT INTO wallets (user_id, balance_kobo) VALUES (?, 0)').bind(userId).run();
    const token = await createSession(env, userId);
    return json({ ok: true, user: { id: userId, username, email, role: 'customer' } }, 201, { 'Set-Cookie': sessionCookie(token), 'Cache-Control': 'no-store' });
  } catch (error) {
    const message = String(error?.message || '');
    if (/UNIQUE constraint failed/i.test(message)) return json({ error: 'That username or email is already registered.' }, 409);
    return json({ error: 'Account creation failed. Please try again.' }, 500);
  }
}
