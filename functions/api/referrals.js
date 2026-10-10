import { getCurrentUser, json } from './auth/_shared.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) {
    return json({ error: 'Database is not configured.' }, 503);
  }

  try {
    const user = await getCurrentUser(request, env);

    if (!user) {
      return json({ error: 'Please sign in to view your referrals.' }, 401);
    }

    const account = await env.DB.prepare(`
      SELECT referral_code, welcome_bonus_status
      FROM users
      WHERE id = ?
      LIMIT 1
    `).bind(user.id).first();

    if (!account) {
      return json({ error: 'Account not found.' }, 404);
    }

    const totals = await env.DB.prepare(`
      SELECT
        COUNT(*) AS total_referrals,
        SUM(CASE WHEN status IN ('approved', 'paid') THEN 1 ELSE 0 END)
          AS successful_referrals,
        SUM(CASE WHEN status = 'pending' THEN commission_kobo ELSE 0 END)
          AS pending_commission_kobo,
        SUM(CASE WHEN status IN ('approved', 'paid') THEN commission_kobo ELSE 0 END)
          AS confirmed_commission_kobo
      FROM referrals
      WHERE referrer_user_id = ?
    `).bind(user.id).first();

    const history = await env.DB.prepare(`
      SELECT
        u.username AS referred_username,
        r.status,
        r.commission_rate,
        r.commission_kobo,
        r.created_at
      FROM referrals r
      JOIN users u ON u.id = r.referred_user_id
      WHERE r.referrer_user_id = ?
      ORDER BY r.created_at DESC
      LIMIT 100
    `).bind(user.id).all();

    return json({
      ok: true,
      referral_code: account.referral_code,
      referral_link: account.referral_code
        ? `${new URL(request.url).origin}/?ref=${encodeURIComponent(account.referral_code)}`
        : null,
      welcome_bonus_status: account.welcome_bonus_status,
      commission_rate: 5,
      total_referrals: Number(totals?.total_referrals || 0),
      successful_referrals: Number(totals?.successful_referrals || 0),
      pending_commission_kobo: Number(totals?.pending_commission_kobo || 0),
      confirmed_commission_kobo: Number(totals?.confirmed_commission_kobo || 0),
      history: history.results || []
    }, 200, { 'Cache-Control': 'no-store' });
  } catch (error) {
    console.error('Referral dashboard error:', error);
    return json({ error: 'Could not load referral information.' }, 500, {
      'Cache-Control': 'no-store'
    });
  }
                              }
