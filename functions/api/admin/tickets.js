import { json, readJson } from '../auth/_shared.js';
import { requireUser } from '../../_lib/guard.js';

export async function onRequestGet({ request, env }) {
  const { error } = await requireUser(request, env, { admin: true });
  if (error) return error;
  const t = await env.DB.prepare(`SELECT t.id, t.subject, t.status, t.created_at, u.username FROM tickets t JOIN users u ON u.id = t.user_id
    ORDER BY (t.status = 'open') DESC, t.id DESC LIMIT 50`).all();
  const tickets = t.results || [];
  if (tickets.length) {
    const ids = tickets.map(x => x.id);
    const m = await env.DB.prepare(`SELECT ticket_id, author, body, created_at FROM ticket_messages WHERE ticket_id IN (${ids.map(() => '?').join(',')}) ORDER BY id ASC`).bind(...ids).all();
    for (const tk of tickets) tk.messages = (m.results || []).filter(x => x.ticket_id === tk.id);
  }
  return json({ tickets });
}

export async function onRequestPost({ request, env }) {
  const { error } = await requireUser(request, env, { admin: true, write: true });
  if (error) return error;
  let b; try { b = await readJson(request); } catch (e) { return json({ error: e.message }, 400); }
  const id = Number(b.ticket_id);
  const message = String(b.message || '').trim().slice(0, 3000);
  const status = b.status === 'closed' ? 'closed' : 'answered';
  if (!Number.isInteger(id)) return json({ error: 'Invalid ticket.' }, 400);
  const stmts = [];
  if (message) stmts.push(env.DB.prepare(`INSERT INTO ticket_messages (ticket_id, author, body) VALUES (?, 'support', ?)`).bind(id, message));
  stmts.push(env.DB.prepare(`UPDATE tickets SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).bind(status, id));
  await env.DB.batch(stmts);
  return json({ ok: true });
}
