import { json, sameOrigin, getCurrentUser } from '../auth/_shared.js';

export async function onRequestGet({ request, env }) {
  if (!sameOrigin(request)) return json({ error: 'Invalid request origin.' }, 403);
  const user = await getCurrentUser(request, env);
  if (!user) return json({ error: 'Please sign in to access your wallet.' }, 401);
  if (!env.DB) return json({ error: 'Wallet database is not configured.' }, 503);
  const wallet = await env.DB.prepare('SELECT balance FROM wallets WHERE user_id = ? LIMIT 1').bind(user.id).first();
  const topups = await env.DB.prepare(`SELECT reference, amount, method, status, created_at FROM wallet_topup_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 25`).bind(user.id).all();
  const methodLabels = { paystack: 'Paystack', flutterwave: 'Flutterwave', korapay: 'KoraPay', bank_transfer: 'Bank transfer' };
  return json({ balance: Number(wallet?.balance || 0), topups: (topups.results || []).map(t => ({ ...t, method_label: methodLabels[t.method] || t.method })) });
}
