import { clearSessionCookie, getCookie, json, sameOrigin, sha256Base64url } from './_shared.js';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: 'Request origin was rejected.' }, 403);
  if (!env.DB) return json({ error: 'Database binding DB is not configured.' }, 503);
  try {
    const token = getCookie(request, 'sl_session');
    if (token) {
      const tokenHash = await sha256Base64url(token);
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    }
    return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie(), 'Cache-Control': 'no-store' });
  } catch {
    return json({ error: 'Logout failed. Please try again.' }, 500, { 'Set-Cookie': clearSessionCookie(), 'Cache-Control': 'no-store' });
  }
}
