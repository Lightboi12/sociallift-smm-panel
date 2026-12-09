import { orderStatus, ProviderError } from './provider.js';

const FINAL = ['completed', 'canceled', 'partial', 'failed'];
const COMMISSION_PERCENT = 5;

// Idempotent refund. wallet_transactions.reference is UNIQUE, so a second attempt inserts nothing
// and (because the wallet update is conditional on that insert) credits nothing.
export async function refundOrder(env, order, amountKobo, newStatus, remains = 0) {
  const ref = `REF-${order.id}`;
  const amount = Math.max(0, Math.min(Number(amountKobo), Number(order.charge_kobo)));
  const stmts = [
    env.DB.prepare(`UPDATE orders SET status = ?, remains = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND status NOT IN ('completed','canceled','partial','failed')`).bind(newStatus, remains, order.id)
  ];
  if (amount > 0) {
    stmts.push(
      env.DB.prepare(`INSERT INTO wallet_transactions (user_id, type, amount_kobo, status, reference, description)
        SELECT ?, 'refund', ?, 'completed', ?, ? WHERE (SELECT changes()) = 1
        ON CONFLICT(reference) DO NOTHING`).bind(order.user_id, amount, ref, `Refund for order #${order.id}`),
      env.DB.prepare(`UPDATE wallets SET balance_kobo = balance_kobo + ?, updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ? AND (SELECT changes()) = 1`).bind(amount, order.user_id)
    );
  }
  await env.DB.batch(stmts);
}

async function completeOrder(env, order) {
  const commission = Math.floor(Number(order.charge_kobo) * COMMISSION_PERCENT / 100);
  await env.DB.batch([
    env.DB.prepare(`UPDATE orders SET status = 'completed', remains = 0, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND status NOT IN ('completed','canceled','partial','failed')`).bind(order.id),
    // Commission accrues only once, when the order first becomes completed and was actually paid for.
    env.DB.prepare(`UPDATE referrals SET commission_kobo = commission_kobo + ?, status = 'approved'
      WHERE referred_user_id = ? AND (SELECT changes()) = 1 AND ? > 0`).bind(commission, order.user_id, commission)
  ]);
}

export async function syncOrder(env, order) {
  if (!order.provider_order_id || FINAL.includes(order.status)) return;
  let s;
  try { s = await orderStatus(env, order.provider_order_id); }
  catch (e) { if (e instanceof ProviderError) return; throw e; }
  if (s.status === 'completed') return completeOrder(env, order);
  if (s.status === 'canceled') return refundOrder(env, order, order.charge_kobo, 'canceled');
  if (s.status === 'partial') {
    const qty = Number(order.quantity) || 1;
    const refund = Math.floor(Number(order.charge_kobo) * Math.min(s.remains, qty) / qty);
    return refundOrder(env, order, refund, 'partial', s.remains);
  }
  if (s.status !== order.status) {
    await env.DB.prepare(`UPDATE orders SET status = ?, remains = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND status NOT IN ('completed','canceled','partial','failed')`).bind(s.status, s.remains, order.id).run();
  }
}

export async function syncUserOrders(env, userId) {
  const { results } = await env.DB.prepare(`SELECT * FROM orders WHERE user_id = ?
    AND provider_order_id IS NOT NULL AND status IN ('pending','processing') ORDER BY id DESC LIMIT 10`).bind(userId).all();
  await Promise.all((results || []).map(o => syncOrder(env, o).catch(err => console.error('sync failed', o.id, err?.message))));
      }
