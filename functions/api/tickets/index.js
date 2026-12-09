import { json, readJson } from '../auth/_shared.js';
import { requireUser, throttle } from '../../_lib/guard.js';

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env);
  if (error) return error;
  const t = await env.DB.prepare(`SELECT id, subject, status, created_at FROM tickets WHERE user_id = ? ORDER BY id DESC LIMIT 30`).bind(user.id).all();
  const tickets = t.results || [];
  if (tickets.length) {
    const ids = tickets.map(x => x.id);
    const m = await env.DB.prepare(`SELECT ticket_id, author, body, created_at FROM ticket_messages
      WHERE ticket_id IN (${ids.map(() => '?').join(',')}) ORDER BY id ASC`).bind(...ids).all();
    for (const tk of tickets) tk.messages = (m.results || []).filter(x => x.ticket_id === tk.id);
  }
  return json({ tickets }, 200, { 'Cache-Control': 'no-store' });
}

// Create a ticket ({subject, message}) or reply to one ({ticket_id, message}).
export async function onRequestPost({ request, env }) {
  const { user, error } = await requireUser(request, env, { write: true });
  if (error) return error;
  let b;
  try { b = await readJson(request); } catch (e) { return json({ error: e.message }, 400); }
  const message = String(b.message || '').trim();
  if (message.length < 3 || message.length > 3000) return json({ error: 'Write a message between 3 and 3000 characters.' }, 400);
  if (!(await throttle(env, `ticket:${user.id}`, 10, 3600))) return json({ error: 'Too many messages. Please wait a while.' }, 429);

  if (b.ticket_id) {
    const tk = await env.DB.prepare('SELECT id, status FROM tickets WHERE id = ? AND user_id = ?').bind(Number(b.ticket_id), user.id).first();
    if (!tk) return json({ error: 'Ticket not found.' }, 404);
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO ticket_messages (ticket_id, author, body) VALUES (?, 'customer', ?)`).bind(tk.id, message),
      env.DB.prepare(`UPDATE tickets SET status = 'open', updated_at = CURRENT_TIMESTAMP WHERE id = ?`).bind(tk.id)
    ]);
    return json({ ok: true });
  }
  const subject = String(b.subject || '').trim();
  if (subject.length < 3 || subject.length > 120) return json({ error: 'Subject must be 3–120 characters.' }, 400);
  const r = await env.DB.prepare(`INSERT INTO tickets (user_id, subject, status) VALUES (?, ?, 'open')`).bind(user.id, subject).run();
  await env.DB.prepare(`INSERT INTO ticket_messages (ticket_id, author, body) VALUES (?, 'customer', ?)`).bind(r.meta.last_row_id, message).run();
  return json({ ok: true, ticket_id: r.meta.last_row_id }, 201);
        }
