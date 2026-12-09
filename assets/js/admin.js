import { api, esc, naira, num, when, toast, currentUser, logout } from './core.js';
const view = document.getElementById('view'), $ = id => document.getElementById(id);
const badge = s => `<span class="badge ${esc(s)}">${esc(s)}</span>`;
const side = $('side'), bd = $('backdrop');
$('menu').onclick = () => { side.classList.toggle('open'); bd.classList.toggle('open'); };
bd.onclick = () => { side.classList.remove('open'); bd.classList.remove('open'); };
$('logout').onclick = logout;

const pages = { overview, orders, users, tickets };
async function route() {
  side.classList.remove('open'); bd.classList.remove('open');
  const k = (location.hash.replace(/^#\/?/, '') || 'overview'); const key = pages[k] ? k : 'overview';
  document.querySelectorAll('.side a.nav').forEach(a => a.classList.toggle('on', a.dataset.r === key));
  $('pageTitle').textContent = key[0].toUpperCase() + key.slice(1);
  view.innerHTML = '<div class="empty">Loading…</div>';
  try { await pages[key](); } catch (e) { if (e.status === 401 || e.status === 403) return location.replace('/login.html'); view.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; }
}
window.addEventListener('hashchange', route);

async function overview() {
  const s = await api('/api/admin/stats');
  const p = s.provider;
  view.innerHTML = `<div class="stats">
    <div class="stat"><small>Users</small><b>${num(s.users)}</b></div>
    <div class="stat"><small>Orders</small><b>${num(s.orders)}</b></div>
    <div class="stat"><small>Order value</small><b>${naira(s.order_value_kobo)}</b></div>
    <div class="stat"><small>Deposits received</small><b>${naira(s.deposits_kobo)}</b></div></div>
  <div class="stats">
    <div class="stat"><small>Customer wallet balances (owed)</small><b>${naira(s.wallet_liability_kobo)}</b></div>
    <div class="stat"><small>Open tickets</small><b>${num(s.open_tickets)}</b></div>
    <div class="stat"><small>Orders needing review</small><b style="color:${s.orders_needing_review ? 'var(--bad)' : 'inherit'}">${num(s.orders_needing_review)}</b></div>
    <div class="stat"><small>Provider balance</small><b>${p ? (p.error ? 'unavailable' : `${p.balance} ${esc(p.currency)}`) : 'not set up'}</b></div></div>
  <p class="hint">Keep the provider balance topped up so orders never fail for lack of funds.</p>`;
}

async function orders() {
  const { orders } = await api('/api/admin/orders');
  view.innerHTML = `<div class="card scroll-x"><table class="tbl"><thead><tr><th>#</th><th>User</th><th>Service</th><th>Qty</th><th>Cost</th><th>Status</th><th>Provider #</th><th>Date</th></tr></thead><tbody>
  ${orders.map(o => `<tr><td>${o.id}</td><td>${esc(o.username)}</td><td>${esc(o.service_name)}<br><small class="hint">${esc(o.link.slice(0, 40))}</small></td><td>${num(o.quantity)}</td><td>${naira(o.charge_kobo)}</td><td>${badge(o.status)}</td><td>${esc(o.provider_order_id || '—')}</td><td>${when(o.created_at)}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">No orders.</td></tr>'}</tbody></table></div>
  <p class="hint">“review” = we could not confirm with the provider. Check the provider’s own order list, then refund or resubmit manually.</p>`;
}

async function users() {
  const { users } = await api('/api/admin/users');
  view.innerHTML = `<div class="card scroll-x"><table class="tbl"><thead><tr><th>User</th><th>Email</th><th>Role</th><th>Balance</th><th>Status</th><th>Joined</th><th></th></tr></thead><tbody>
  ${users.map(u => `<tr><td>${esc(u.username)}</td><td>${esc(u.email)}</td><td>${esc(u.role)}</td><td>${naira(u.balance_kobo)}</td><td>${badge(u.status)}</td><td>${when(u.created_at)}</td>
    <td>${u.role === 'admin' ? '' : `<button class="btn light sm" data-u="${u.id}" data-s="${u.status === 'active' ? 'suspended' : 'active'}">${u.status === 'active' ? 'Suspend' : 'Reactivate'}</button>`}</td></tr>`).join('')}</tbody></table></div>`;
  view.onclick = async e => {
    const b = e.target.closest('[data-u]'); if (!b) return;
    try { await api('/api/admin/users', { method: 'POST', body: { user_id: Number(b.dataset.u), status: b.dataset.s } }); toast('Updated'); users(); } catch (err) { toast(err.message); }
  };
}

async function tickets() {
  const { tickets } = await api('/api/admin/tickets');
  view.innerHTML = tickets.length ? tickets.map(t => `<div class="thread card" style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;gap:10px"><b>${esc(t.subject)} <small class="hint">· ${esc(t.username)}</small></b>${badge(t.status)}</div>
    ${t.messages.map(m => `<div class="bubble ${m.author === 'support' ? 'support' : ''}"><small>${esc(m.author)} · ${when(m.created_at)}</small>${esc(m.body)}</div>`).join('')}
    <form class="rf" data-id="${t.id}" style="margin-top:10px;display:grid;gap:8px"><textarea placeholder="Reply…" maxlength="3000" style="padding:10px;border:1px solid var(--line);border-radius:10px;min-height:70px"></textarea>
    <div style="display:flex;gap:8px"><button class="btn sm" data-st="answered">Send reply</button><button class="btn light sm" type="button" data-close>Close ticket</button></div></form></div>`).join('') : '<div class="card empty">No tickets.</div>';
  document.querySelectorAll('.rf').forEach(f => {
    const send = async status => {
      const message = f.querySelector('textarea').value.trim();
      try { await api('/api/admin/tickets', { method: 'POST', body: { ticket_id: Number(f.dataset.id), message, status } }); toast('Saved'); tickets(); } catch (err) { toast(err.message); }
    };
    f.addEventListener('submit', e => { e.preventDefault(); send('answered'); });
    f.querySelector('[data-close]').onclick = () => send('closed');
  });
}

(async () => {
  const u = await currentUser();
  if (!u || u.role !== 'admin') return location.replace(u ? '/dashboard.html' : '/login.html');
  route();
})();
  
