import { json } from '../auth/_shared.js';
import { requireUser } from '../../_lib/guard.js';

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env);
  if (error) return error;
  try {
    const account = await env.DB.prepare('SELECT referral_code, welcome_bonus_status FROM users WHERE id = ?').bind(user.id).first();
    const t = await env.DB.prepare(`SELECT COUNT(*) AS total,
        SUM(CASE WHEN commission_kobo > 0 THEN 1 ELSE 0 END) AS active,
        COALESCE(SUM(commission_kobo), 0) AS earned,
        COALESCE(SUM(commission_paid_kobo), 0) AS claimed
      FROM referrals WHERE referrer_user_id = ?`).bind(user.id).first();
    const h = await env.DB.prepare(`SELECT u.username AS referred_username, r.commission_kobo, r.created_at
      FROM referrals r JOIN users u ON u.id = r.referred_user_id
      WHERE r.referrer_user_id = ? ORDER BY r.created_at DESC LIMIT 50`).bind(user.id).all();
    const origin = new URL(request.url).origin;
    const earned = Number(t?.earned || 0), claimed = Number(t?.claimed || 0);
    return json({
      referral_code: account?.referral_code || null,
      referral_link: account?.referral_code ? `${origin}/login.html?ref=${encodeURIComponent(account.referral_code)}#register` : null,
      commission_percent: 5,
      total_referrals: Number(t?.total || 0),
      active_referrals: Number(t?.active || 0),
      earned_kobo: earned,
      claimable_kobo: Math.max(0, earned - claimed),
      welcome_bonus_status: account?.welcome_bonus_status || 'not_eligible',
      history: h.results || []
    }, 200, { 'Cache-Control': 'no-store' });
  } catch (e) {
    console.error('referrals', e?.message);
    return json({ error: 'Could not load referral information.' }, 500);
  }
}
