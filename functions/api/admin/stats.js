import { json } from '../auth/_shared.js';
import { requireUser } from '../../_lib/guard.js';
import { providerBalance, providerConfigured } from '../../_lib/provider.js';

export async function onRequestGet({ request, env }) {
  const { error } = await requireUser(request, env, { admin: true });
  if (error) return error;
  const one = async sql => (await env.DB.prepare(sql).first()) || {};
  const [u, o, w, t, d] = await Promise.all([
    one(`SELECT COUNT(*) AS n FROM users`),
    one(`SELECT COUNT(*) AS n, COALESCE(SUM(charge_kobo),0) AS revenue,
      SUM(CASE WHEN status IN ('review','submitting') THEN 1 ELSE 0 END) AS needs_review FROM orders`),
    one(`SELECT COALESCE(SUM(balance_kobo),0) AS held FROM wallets`),
    one(`SELECT COUNT(*) AS n FROM tickets WHERE status = 'open'`),
    one(`SELECT COALESCE(SUM(amount_kobo),0) AS total FROM payments WHERE status = 'successful'`)
  ]);
  let provider = null;
  if (providerConfigured(env)) { try { provider = await providerBalance(env); } catch { provider = { error: true }; } }
  return json({ users: u.n, orders: o.n, order_value_kobo: o.revenue, orders_needing_review: o.needs_review || 0,
    wallet_liability_kobo: w.held, deposits_kobo: d.total, open_tickets: t.n, provider });
}
