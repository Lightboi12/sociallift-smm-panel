import { json, sameOrigin, readJson, getCurrentUser, randomToken } from '../auth/_shared.js';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: 'Invalid request origin.' }, 403);
  const user = await getCurrentUser(request, env);
  if (!user) return json({ error: 'Please sign in before creating a deposit request.' }, 401);
  if (!env.DB) return json({ error: 'Wallet database is not configured.' }, 503);
  let body;
  try { body = await readJson(request); } catch (e) { return json({ error: e.message || 'Invalid request.' }, 400); }
  const amount = Number(body.amount);
  const method = String(body.method || '');
  if (!Number.isFinite(amount) || amount < 500 || amount > 1000000 || Math.round(amount * 100) !== amount * 100) {
    return json({ error: 'Enter an amount between ₦500 and ₦1,000,000.' }, 400);
  }
  if (!['paystack', 'flutterwave', 'korapay', 'bank_transfer'].includes(method)) return json({ error: 'Choose a supported payment method.' }, 400);
  const reference = `SLW-${randomToken().replace(/[-_]/g, '').slice(0, 18).toUpperCase()}`;
  await env.DB.prepare(`INSERT INTO wallet_topup_requests (user_id, reference, amount, method, status, created_at) VALUES (?, ?, ?, ?, 'pending', datetime('now'))`).bind(user.id, reference, amount, method).run();
  let message = `Deposit request ${reference} created for ₦${amount.toLocaleString('en-NG', { minimumFractionDigits: 2 })}. It is pending verification; your balance has not been credited.`;
  if (method === 'paystack') message += ' Paystack checkout is not connected yet; configure the secret key and server-side verification before taking payments.';
  if (method === 'flutterwave') message += ' Flutterwave checkout is not connected yet; configure the secret key and server-side verification before taking payments.';
  if (method === 'korapay') message += ' KoraPay checkout is not connected yet; configure server-side checkout, secret-key protection, transaction verification, and signed webhook handling before taking payments.';
  if (method === 'bank_transfer') message += ' Your transfer will need manual confirmation by the business before funds are credited.';
  return json({ ok: true, reference, status: 'pending', message }, 201);
}
