import { json } from '../auth/_shared.js';
import { requireUser } from '../../_lib/guard.js';

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env);
  if (error) return error;
  const { results } = await env.DB.prepare(`SELECT type, amount_kobo, status, description, created_at
    FROM wallet_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 50`).bind(user.id).all();
  return json({ transactions: results || [] }, 200, { 'Cache-Control': 'no-store' });
}
