import { json, sameOrigin } from '../auth/_shared.js';

export async function onRequestGet({ request, env }) {
  if (!sameOrigin(request)) return json({ error: 'Request origin was rejected.' }, 403);
  if (!env.DB) return json({ error: 'Database binding DB is not configured.' }, 503);
  const cookie = request.headers.get('Cookie') || '';
  const match = cookie.match(/(?:^|;\s*)sl_session=([^;]+)/);
  if (!match) return json({ error: 'Please sign in to view referrals.' }, 401);
  // Match the session lookup used by your auth endpoints before deploying this endpoint.
  // This placeholder intentionally fails closed if your session table/token format differs.
  const token = decodeURIComponent(match[1]);
  let session;
  try {
    session = await env.DB.prepare(`SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > CURRENT_TIMESTAMP LIMIT 1`).bind(token).first();
  } catch { return json({ error: 'Referral dashboard needs to be connected to the existing session helper before use.' }, 501); }
  if (!session?.user_id) return json({ error: 'Please sign in to view referrals.' }, 401);
  const user = await env.DB.prepare('SELECT id, username, email, referral_code, welcome_bonus_status FROM users WHERE id = ?').bind(session.user_id).first();
  if (!user) return json({ error: 'Account not found.' }, 404);
  const stats = await env.DB.prepare(`SELECT COUNT(*) AS total_referrals, SUM(CASE WHEN status IN ('approved','paid') THEN 1 ELSE 0 END) AS successful_referrals, SUM(CASE WHEN status = 'pending' THEN commission_kobo ELSE 0 END) AS pending_commission_kobo, SUM(CASE WHEN status = 'approved' THEN commission_kobo ELSE 0 END) AS confirmed_commission_kobo, SUM(CASE WHEN status = 'paid' THEN commission_kobo ELSE 0 END) AS paid_commission_kobo FROM referrals WHERE referrer_user_id = ?`).bind(user.id).first();
  const history = await env.DB.prepare(`SELECT r.created_at, r.status, r.commission_rate, r.commission_kobo, u.username AS referred_username FROM referrals r JOIN users u ON u.id = r.referred_user_id WHERE r.referrer_user_id = ? ORDER BY r.created_at DESC LIMIT 100`).bind(user.id).all();
  const base = new URL(request.url).origin;
  return json({ ok: true, user: { username: user.username, referral_code: user.referral_code, welcome_bonus_status: user.welcome_bonus_status }, referral_link: `${base}/?ref=${encodeURIComponent(user.referral_code || '')}`, stats: stats || {}, history: history?.results || [], commission_rate_percent: 5, welcome_bonus: { first_100_users_only: true, status: user.welcome_bonus_status, choices: ['500 followers', '500 likes'], note: 'Eligibility does not itself place an order; the free boost must be safely claimed through a verified supported service.' } }, 200, { 'Cache-Control': 'no-store' });
}
