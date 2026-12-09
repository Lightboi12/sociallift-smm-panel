import { getCurrentUser, json, sameOrigin } from '../api/auth/_shared.js';

export async function requireUser(request, env, { write = false, admin = false } = {}) {
  if (!env.DB) return { error: json({ error: 'Database is not configured.' }, 503) };
  if (write && !sameOrigin(request)) return { error: json({ error: 'Request origin was rejected.' }, 403) };
  const user = await getCurrentUser(request, env);
  if (!user) return { error: json({ error: 'Please sign in first.' }, 401, { 'Cache-Control': 'no-store' }) };
  if (admin && user.role !== 'admin') return { error: json({ error: 'Not allowed.' }, 403) };
  return { user };
}

// Simple D1-backed fixed-window rate limiter. Returns true when the call is allowed.
export async function throttle(env, key, limit, windowSec) {
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare('SELECT count, window_start FROM rate_limits WHERE key = ?').bind(key).first();
  if (!row || now - row.window_start >= windowSec) {
    await env.DB.prepare(`INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, ?)
      ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start`).bind(key, now).run();
    return true;
  }
  if (row.count >= limit) return false;
  await env.DB.prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?').bind(key).run();
  return true;
}

export const clientIp = request => request.headers.get('CF-Connecting-IP') || 'unknown';

export function cleanLink(value) {
  const link = String(value || '').trim();
  if (link.length < 8 || link.length > 2000) return null;
  try {
    const u = new URL(link);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch { return null; }
      }
