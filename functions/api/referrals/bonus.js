import { json, readJson } from '../auth/_shared.js';
import { cleanLink, requireUser } from '../../_lib/guard.js';
import { getCatalogue, placeOrder, ProviderError, providerConfigured } from '../../_lib/provider.js';

const QTY = 500;

export async function onRequestPost({ request, env }) {
  const { user, error } = await requireUser(request, env, { write: true });
  if (error) return error;
  let body;
  try { body = await readJson(request); } catch (e) { return json({ error: e.message }, 400); }
  const choice = body.choice === 'likes' ? 'likes' : body.choice === 'followers' ? 'followers' : null;
  const link = cleanLink(body.link);
  if (!choice) return json({ error: 'Choose followers or likes.' }, 400);
  if (!link) return json({ error: 'Enter a valid public link starting with https://' }, 400);
  const serviceId = String(choice === 'likes' ? env.WELCOME_LIKES_SERVICE_ID || '' : env.WELCOME_FOLLOWERS_SERVICE_ID || '');
  if (!providerConfigured(env) || !/^\d+$/.test(serviceId)) return json({ error: 'The welcome boost is not available right now.' }, 503);

  let svc;
  try { svc = (await getCatalogue(env)).find(s => s.id === serviceId); } catch { return json({ error: 'Please try again shortly.' }, 502); }
  if (!svc || QTY < svc.min || QTY > svc.max) return json({ error: 'The welcome boost is not available right now.' }, 503);

  // Claim lock: only one request can move eligible -> claimed.
  const lock = await env.DB.prepare(`UPDATE users SET welcome_bonus_status = 'claimed' WHERE id = ? AND welcome_bonus_status = 'eligible'`).bind(user.id).run();
  if (lock.meta.changes !== 1) return json({ error: 'You are not eligible for the welcome boost, or you already claimed it.' }, 409);

  const ref = `BONUS-${user.id}`;
  let orderId;
  try {
    const ins = await env.DB.prepare(`INSERT INTO orders (user_id, service_id, service_name, link, quantity, charge_kobo, status, reference)
      VALUES (?, ?, ?, ?, ?, 0, 'submitting', ?)`).bind(user.id, svc.id, `Welcome boost: ${QTY} ${choice}`, link, QTY, ref).run();
    orderId = ins.meta.last_row_id;
  } catch {
    return json({ error: 'You already claimed your welcome boost.' }, 409);
  }
  try {
    const pid = await placeOrder(env, { service: svc.id, link, quantity: QTY });
    await env.DB.prepare(`UPDATE orders SET provider_order_id = ?, status = 'pending' WHERE id = ?`).bind(pid, orderId).run();
    return json({ ok: true, message: `Your free ${QTY} ${choice} are on the way.` }, 201);
  } catch (e) {
    if (e instanceof ProviderError && e.kind === 'rejected') {
      await env.DB.batch([
        env.DB.prepare(`UPDATE orders SET status = 'failed', reference = ? WHERE id = ?`).bind(`${ref}-failed-${orderId}`, orderId),
        env.DB.prepare(`UPDATE users SET welcome_bonus_status = 'eligible' WHERE id = ?`).bind(user.id)
      ]);
      return json({ error: 'The provider could not accept this link. Check it is public and try again.' }, 502);
    }
    await env.DB.prepare(`UPDATE orders SET status = 'review' WHERE id = ?`).bind(orderId).run();
    return json({ ok: true, review: true, message: 'Your boost is being confirmed. Support will follow up if needed.' }, 202);
  }
}
