import { json } from '../auth/_shared.js';
import { requireUser } from '../../_lib/guard.js';

export async function onRequestGet({ request, env }) {
  const { error } = await requireUser(request, env, { admin: true });
  if (error) return error;
  const { results } = await env.DB.prepare(`SELECT o.id, u.username, o.service_name, o.quantity, o.charge_kobo, o.status, o.provider_order_id, o.link, o.created_at
    FROM orders o JOIN users u ON u.id = o.user_id ORDER BY (o.status IN ('review','submitting')) DESC, o.id DESC LIMIT 100`).all();
  return json({ orders: results || [] });
}
