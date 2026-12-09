import { json, readJson } from '../auth/_shared.js';
import { cleanLink, requireUser, throttle } from '../../_lib/guard.js';
import { getCatalogue, placeOrder, ProviderError, providerConfigured } from '../../_lib/provider.js';
import { chargeKobo, multiplier, perThousandKobo } from '../../_lib/pricing.js';
import { refundOrder, syncUserOrders } from '../../_lib/orders.js';

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env);
  if (error) return error;
  try {
    await syncUserOrders(env, user.id);
    const { results } = await env.DB.prepare(`SELECT id, service_id, service_name, link, quantity, charge_kobo, status, remains, created_at
      FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 100`).bind(user.id).all();
    return json({ orders: results || [] }, 200, { 'Cache-Control': 'no-store' });
  } catch (e) {
    console.error('orders list', e?.message);
    return json({ error: 'Could not load your orders.' }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  const { user, error } = await requireUser(request, env, { write: true });
  if (error) return error;
  if (env.ORDERING_DISABLED === 'true') return json({ error: 'Ordering is temporarily paused. Please try again later.' }, 503);
  if (!providerConfigured(env) || !multiplier(env)) return json({ error: 'Ordering is not available right now.' }, 503);

  let body;
  try { body = await readJson(request); } catch (e) { return json({ error: e.message }, 400); }
  const serviceId = String(body.service ?? '').trim();
  const link = cleanLink(body.link);
  const quantity = Number(body.quantity);
  if (!/^\d{1,12}$/.test(serviceId)) return json({ error: 'Choose a service.' }, 400);
  if (!link) return json({ error: 'Enter a valid link starting with https://' }, 400);
  if (!Number.isSafeInteger(quantity) || quantity < 1) return json({ error: 'Quantity must be a whole number.' }, 400);

  if (!(await throttle(env, `order:${user.id}`, 20, 60))) return json({ error: 'Slow down a little and try again in a minute.' }, 429);

  let svc;
  try { svc = (await getCatalogue(env)).find(s => s.id === serviceId); }
  catch { return json({ error: 'Could not validate the service. Please try again.' }, 502); }
  if (!svc) return json({ error: 'That service is no longer available. Refresh and pick again.' }, 400);
  if (quantity < svc.min || quantity > svc.max) return json({ error: `Quantity must be between ${svc.min} and ${svc.max} for this service.` }, 400);

  const charge = chargeKobo(perThousandKobo(env, svc.rate), quantity);
  if (!Number.isSafeInteger(charge) || charge < 1) return json({ error: 'Could not price this order.' }, 400);

  // 1) Debit wallet, create order and ledger line in ONE transaction. Later statements run only if the debit applied.
  const ledgerRef = `ORD-${crypto.randomUUID().replace(/-/g, '')}`;
  let orderId;
  try {
    const r = await env.DB.batch([
      env.DB.prepare(`UPDATE wallets SET balance_kobo = balance_kobo - ?, updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ? AND balance_kobo >= ?`).bind(charge, user.id, charge),
      env.DB.prepare(`INSERT INTO orders (user_id, service_id, service_name, link, quantity, charge_kobo, status, reference)
        SELECT ?, ?, ?, ?, ?, ?, 'submitting', ? WHERE (SELECT changes()) = 1`).bind(user.id, svc.id, svc.name, link, quantity, charge, ledgerRef),
      env.DB.prepare(`INSERT INTO wallet_transactions (user_id, type, amount_kobo, status, reference, description)
        SELECT ?, 'order', ?, 'completed', ?, ? WHERE (SELECT changes()) = 1`).bind(user.id, charge, ledgerRef, `Order: ${svc.name}`.slice(0, 200))
    ]);
    if (r[0].meta.changes !== 1) return json({ error: 'Insufficient wallet balance. Add funds and try again.', code: 'insufficient_funds' }, 402);
    orderId = r[1].meta.last_row_id;
  } catch (e) {
    console.error('order debit failed', e?.message);
    return json({ error: 'Could not create the order. You were not charged.' }, 500);
  }
  const order = { id: orderId, user_id: user.id, charge_kobo: charge };

  // 2) Send to provider. Definite rejection => automatic refund. Unclear outcome => keep for manual review (never double-send).
  try {
    const providerOrderId = await placeOrder(env, { service: svc.id, link, quantity });
    await env.DB.prepare(`UPDATE orders SET provider_order_id = ?, status = 'pending', updated_at = CURRENT_TIMESTAMP WHERE id = ?`).bind(providerOrderId, orderId).run();
    return json({ ok: true, order_id: orderId, charge_kobo: charge, message: 'Order placed successfully.' }, 201);
  } catch (e) {
    if (e instanceof ProviderError && e.kind === 'rejected') {
      await refundOrder(env, order, charge, 'failed');
      return json({ error: `The provider could not accept this order (${e.message}). You were refunded.` }, 502);
    }
    await env.DB.prepare(`UPDATE orders SET status = 'review', updated_at = CURRENT_TIMESTAMP WHERE id = ?`).bind(orderId).run();
    return json({ ok: true, order_id: orderId, charge_kobo: charge, review: true,
      message: 'We could not confirm your order with the provider yet. It is under review and support will resolve it or refund you.' }, 202);
  }
      }
  
