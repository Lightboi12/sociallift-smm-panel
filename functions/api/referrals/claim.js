import { json } from '../auth/_shared.js';
import { requireUser } from '../../_lib/guard.js';

export async function onRequestPost({ request, env }) {
  const { user, error } = await requireUser(request, env, { write: true });
  if (error) return error;
  try {
    const ref = `COMM-${user.id}-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const r = await env.DB.batch([
      env.DB.prepare(`INSERT INTO wallet_transactions (user_id, type, amount_kobo, status, reference, description)
        SELECT ?, 'commission', SUM(commission_kobo - commission_paid_kobo), 'completed', ?, 'Referral commission'
        FROM referrals WHERE referrer_user_id = ? AND commission_kobo > commission_paid_kobo
        HAVING SUM(commission_kobo - commission_paid_kobo) > 0`).bind(user.id, ref, user.id),
      env.DB.prepare(`UPDATE wallets SET balance_kobo = balance_kobo + (SELECT amount_kobo FROM wallet_transactions WHERE reference = ?),
        updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND (SELECT changes()) = 1`).bind(ref, user.id),
      env.DB.prepare(`UPDATE referrals SET commission_paid_kobo = commission_kobo
        WHERE referrer_user_id = ? AND (SELECT changes()) = 1`).bind(user.id)
    ]);
    if (r[0].meta.changes !== 1) return json({ error: 'You have no commission to claim yet.' }, 400);
    const row = await env.DB.prepare('SELECT amount_kobo FROM wallet_transactions WHERE reference = ?').bind(ref).first();
    return json({ ok: true, claimed_kobo: Number(row?.amount_kobo || 0) });
  } catch (e) {
    console.error('claim', e?.message);
    return json({ error: 'Could not claim commission. Please try again.' }, 500);
  }
}
