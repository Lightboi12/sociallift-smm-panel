import { json, readJson } from '../auth/_shared.js';
import { requireUser } from '../../_lib/guard.js';

export async function onRequestGet({ request, env }) {
  const { error } = await requireUser(request, env, { admin: true });
  if (error) return error;
  const { results } = await env.DB.prepare(`SELECT u.id, u.username, u.email, u.role, u.status, u.created_at, COALESCE(w.balance_kobo,0) AS balance_kobo
    FROM users u LEFT JOIN wallets w ON w.user_id = u.id ORDER BY u.id DESC LIMIT 200`).all();
  return json({ users: results || [] });
}

// Suspend / reactivate an account. (Wallet balances are never editable from the browser.)
export async function onRequestPost({ request, env }) {
  const { user, error } = await requireUser(request, env, { admin: true, write: true });
  if (error) return error;
  let b; try { b = await readJson(request); } catch (e) { return json({ error: e.message }, 400); }
  const id = Number(b.user_id);
  if (!Number.isInteger(id) || !['active', 'suspended'].includes(b.status)) return json({ error: 'Invalid request.' }, 400);
  if (id === user.id) return json({ error: 'You cannot change your own status.' }, 400);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET status = ? WHERE id = ?').bind(b.status, id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND ? = \'suspended\'').bind(id, b.status)
  ]);
  return json({ ok: true });
}
