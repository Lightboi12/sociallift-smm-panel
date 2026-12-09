import { api, esc, naira, num, when, toast, currentUser, logout, bindCopy, loadServices, platformOf } from './core.js';

const view = document.getElementById('view');
const titleEl = document.getElementById('pageTitle');
const $ = id => document.getElementById(id);
let user, preselect = null;

const routes = {
  overview: ['Overview', pOverview], 'new-order': ['New order', pNewOrder], services: ['Services', pServices],
  orders: ['Orders', pOrders], wallet: ['Wallet', pWallet], referrals: ['Referrals', pReferrals], support: ['Support', pSupport]
};

const head = (t, s) => `<h2 class="pt">${t}</h2><p class="ps">${s}</p>`;
const badge = s => `<span class="badge ${esc(s)}">${esc(s)}</span>`;
const guard = fn => async (...a) => { try { return await fn(...a); } catch (e) { if (e.status === 401) return location.replace('/login.html'); toast(e.message); } };

/* ---------- shell ---------- */
const side = $('side'), backdrop = $('backdrop');
const closeNav = () => { side.classList.remove('open'); backdrop.classList.remove('open'); };
$('menu').onclick = () => { side.classList.toggle('open'); backdrop.classList.toggle('open'); };
backdrop.onclick = closeNav;
document.addEventListener('keydown', e => e.key === 'Escape' && closeNav());
$('logout').onclick = logout;

async function route() {
  closeNav();
  const key = (location.hash.replace(/^#\/?/, '') || 'overview').split('?')[0];
  const [title, render] = routes[key] || routes.overview;
  document.querySelectorAll('.side a.nav').forEach(a => a.classList.toggle('on', a.dataset.r === (routes[key] ? key : 'overview')));
  titleEl.textContent = title; document.title = `${title} · SocialLift™`;
  view.innerHTML = '<div class="empty">Loading…</div>';
  await guard(render)();
}
window.addEventListener('hashchange', route);

/* ---------- pages ---------- */
async function pOverview() {
  const [w, o] = await Promise.all([api('/api/wallet').catch(() => ({ balance_kobo: 0 })), api('/api/orders').catch(() => ({ orders: [] }))]);
  const orders = o.orders, active = orders.filter(x => ['pending', 'processing', 'submitting', 'review'].includes(x.status)).length;
  const done = orders.filter(x => x.status === 'completed').length;
  view.innerHTML = `
    <div class="welcome"><div><h2>Welcome back, ${esc(user.username)} ✦</h2><p>Order services, manage your wallet and track deliveries.</p></div>
      <a class="btn" href="#/new-order">＋ New order</a></div>
    <div class="stats">
      <div class="stat"><small>Wallet balance</small><b>${naira(w.balance_kobo)}</b></div>
      <div class="stat"><small>Total orders</small><b>${num(orders.length)}</b></div>
      <div class="stat"><small>In progress</small><b>${num(active)}</b></div>
      <div class="stat"><small>Completed</small><b>${num(done)}</b></div>
    </div>
    <div class="card"><h3 style="margin-bottom:14px">Recent orders</h3>${ordersTable(orders.slice(0, 5))}</div>
    <div class="stats" style="margin-top:20px;grid-template-columns:repeat(3,1fr)">
      <a class="stat" href="#/wallet"><small>Next step</small><b style="font-size:17px">Add funds →</b></a>
      <a class="stat" href="#/services"><small>Explore</small><b style="font-size:17px">Browse services →</b></a>
      <a class="stat" href="#/referrals"><small>Earn</small><b style="font-size:17px">Invite friends →</b></a>
    </div>`;
}

function ordersTable(orders) {
  if (!orders.length) return '<div class="empty">No orders yet. <a href="#/new-order">Place your first order</a>.</div>';
  return `<div class="scroll-x"><table class="tbl"><thead><tr><th>#</th><th>Service</th><th>Qty</th><th>Cost</th><th>Status</th><th>Date</th></tr></thead><tbody>
    ${orders.map(o => `<tr><td>${o.id}</td><td>${esc(o.service_name)}<br><small class="hint">${esc(o.link.slice(0, 48))}</small></td><td>${num(o.quantity)}</td>
    <td>${o.charge_kobo ? naira(o.charge_kobo) : 'Free'}</td><td>${badge(o.status === 'submitting' ? 'pending' : o.status)}</td><td>${when(o.created_at)}</td></tr>`).join('')}
  </tbody></table></div>`;
}

async function pNewOrder() {
  const [services, w] = await Promise.all([loadServices(), api('/api/wallet').catch(() => ({ balance_kobo: 0 }))]);
  const platforms = [...new Set(services.map(platformOf))].sort();
  view.innerHTML = head('Place an order', 'Pick a service, paste your public link and choose a quantity.') + `
  <div class="split">
    <form class="card" id="of" novalidate>
      <div class="field"><label for="plat">Platform</label><select id="plat"><option value="">All platforms</option>${platforms.map(p => `<option>${esc(p)}</option>`).join('')}</select></div>
      <div class="field"><label for="svc">Service</label><select id="svc"></select></div>
      <div class="field"><label for="link">Link</label><input id="link" type="url" placeholder="https://instagram.com/yourname" required></div>
      <div class="field"><label for="qty">Quantity</label><input id="qty" type="number" inputmode="numeric" required><span class="hint" id="range"></span></div>
      <p class="msg" id="omsg" role="status"></p>
      <button class="btn block" id="obtn" type="submit">Place order</button>
    </form>
    <aside class="card"><h3 style="margin-bottom:8px">Order summary</h3>
      <div class="sum-row"><span>Service</span><b id="sName">—</b></div>
      <div class="sum-row"><span>Price / 1,000</span><b id="sRate">—</b></div>
      <div class="sum-row"><span>Quantity</span><b id="sQty">—</b></div>
      <div class="sum-row"><span>Total</span><b class="total" id="sTot">₦0.00</b></div>
      <div class="sum-row"><span>Your balance</span><b id="sBal">${naira(w.balance_kobo)}</b></div>
      <p class="hint" style="margin:10px 0 0">Your profile or post must be public. Undelivered amounts are refunded automatically.</p>
    </aside>
  </div>`;
  const plat = $('plat'), svc = $('svc'), qty = $('qty');
  const byId = id => services.find(s => s.id === id);
  function fill() {
    const list = services.filter(s => !plat.value || platformOf(s) === plat.value).slice(0, 400);
    svc.innerHTML = '<option value="">Select a service…</option>' + list.map(s => `<option value="${esc(s.id)}">${esc(s.name)} — ${naira(s.price_kobo)}/1k</option>`).join('');
    if (preselect && byId(preselect)) { svc.value = preselect; } preselect = null; calc();
  }
  function calc() {
    const s = byId(svc.value), q = Number(qty.value) || 0;
    $('sName').textContent = s ? s.name.slice(0, 60) : '—';
    $('sRate').textContent = s ? naira(s.price_kobo) : '—';
    $('sQty').textContent = q ? num(q) : '—';
    $('sTot').textContent = s && q ? naira(Math.ceil(s.price_kobo * q / 1000)) : '₦0.00';
    $('range').textContent = s ? `Min ${num(s.min)} · Max ${num(s.max)}` : '';
    if (s) { qty.min = s.min; qty.max = s.max; if (!qty.value) qty.value = s.min; }
  }
  plat.onchange = fill; svc.onchange = () => { qty.value = ''; calc(); }; qty.oninput = calc; fill();
  $('of').addEventListener('submit', async e => {
    e.preventDefault(); const m = $('omsg'), b = $('obtn'); m.className = 'msg';
    const s = byId(svc.value), q = Number(qty.value);
    if (!s) { m.className = 'msg err'; m.textContent = 'Choose a service.'; return; }
    if (!Number.isInteger(q) || q < s.min || q > s.max) { m.className = 'msg err'; m.textContent = `Quantity must be between ${num(s.min)} and ${num(s.max)}.`; return; }
    b.disabled = true;
    try {
      const r = await api('/api/orders', { method: 'POST', body: { service: s.id, link: $('link').value.trim(), quantity: q } });
      toast(r.message); location.hash = '#/orders';
    } catch (err) {
      m.className = 'msg err';
      m.innerHTML = err.data?.code === 'insufficient_funds' ? `${esc(err.message)} <a href="#/wallet">Add funds →</a>` : esc(err.message);
      b.disabled = false;
    }
  });
}

async function pServices() {
  const services = await loadServices();
  const platforms = ['All', ...new Set(services.map(platformOf))].sort((a, b) => a === 'All' ? -1 : b === 'All' ? 1 : a.localeCompare(b));
  view.innerHTML = head('Services', `${num(services.length)} services available.`) + `
    <div class="chips" id="chips">${platforms.map((p, i) => `<button class="chip ${i ? '' : 'on'}" data-p="${esc(p)}">${esc(p)}</button>`).join('')}</div>
    <div class="field"><input id="q" type="search" placeholder="Search services…" aria-label="Search services"></div>
    <div class="card" id="list"></div><p style="text-align:center"><button class="btn light" id="more" hidden>Show more</button></p>`;
  let p = 'All', limit = 40;
  const draw = () => {
    const q = $('q').value.toLowerCase();
    const f = services.filter(s => (p === 'All' || platformOf(s) === p) && (!q || `${s.name} ${s.category}`.toLowerCase().includes(q)));
    $('list').innerHTML = f.length ? f.slice(0, limit).map(s => `<div class="svc"><div><h3>${esc(s.name)}</h3><small>${esc(s.category)} · Min ${num(s.min)} · Max ${num(s.max)}${s.refill ? ' · Refill' : ''}</small></div>
      <div class="pr"><b>${naira(s.price_kobo)}</b><small>per 1,000</small><br><button class="btn sm" data-o="${esc(s.id)}" style="margin-top:8px">Order</button></div></div>`).join('') : '<div class="empty">No matching services.</div>';
    $('more').hidden = f.length <= limit;
  };
  $('chips').onclick = e => { const b = e.target.closest('.chip'); if (!b) return; p = b.dataset.p; limit = 40; document.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b)); draw(); };
  $('q').oninput = () => { limit = 40; draw(); };
  $('more').onclick = () => { limit += 40; draw(); };
  $('list').onclick = e => { const b = e.target.closest('[data-o]'); if (b) { preselect = b.dataset.o; location.hash = '#/new-order'; } };
  draw();
}

async function pOrders() {
  view.innerHTML = head('My orders', 'Statuses update automatically.') + '<div class="card" id="ot"><div class="empty">Loading…</div></div>';
  const load = guard(async () => { $('ot').innerHTML = ordersTable((await api('/api/orders')).orders); });
  await load();
  const t = setInterval(() => { if (location.hash.startsWith('#/orders') && document.visibilityState === 'visible') load(); else if (!location.hash.startsWith('#/orders')) clearInterval(t); }, 30000);
}

async function pWallet() {
  const [w, t] = await Promise.all([api('/api/wallet'), api('/api/wallet/transactions')]);
  const sign = x => ['deposit', 'refund', 'commission'].includes(x.type) ? '+' : '−';
  view.innerHTML = head('Wallet', 'Top up with Paystack and spend on any service.') + `
  <div class="split"><div>
    <div class="welcome" style="background:linear-gradient(120deg,var(--purple-d),var(--purple2))"><div><p style="margin:0">Available balance</p><h2 style="font-size:34px">${naira(w.balance_kobo)}</h2></div></div>
    <div class="card"><h3 style="margin-bottom:14px">Transactions</h3>${t.transactions.length ? `<div class="scroll-x"><table class="tbl"><thead><tr><th>Date</th><th>Details</th><th>Amount</th></tr></thead><tbody>
      ${t.transactions.map(x => `<tr><td>${when(x.created_at)}</td><td>${esc(x.description || x.type)}</td><td><b style="color:${sign(x) === '+' ? 'var(--ok)' : 'var(--ink)'}">${sign(x)}${naira(x.amount_kobo)}</b></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No transactions yet.</div>'}</div>
  </div>
  <form class="card" id="tf" novalidate><h3 style="margin-bottom:12px">Add funds</h3>
    <div class="chips" id="quick">${[1000, 2000, 5000, 10000].map(a => `<button type="button" class="chip" data-a="${a}">₦${num(a)}</button>`).join('')}</div>
    <div class="field"><label for="amt">Amount (NGN)</label><input id="amt" type="number" min="100" max="1000000" step="1" inputmode="numeric" placeholder="Min ₦100"></div>
    <p class="msg" id="tmsg" role="status"></p><button class="btn block" id="tbtn" type="submit">Pay with Paystack</button>
    <p class="hint" style="margin-top:10px">You’ll be redirected to Paystack. Your wallet is credited only after the payment is verified on our server.</p></form></div>`;
  $('quick').onclick = e => { const b = e.target.closest('[data-a]'); if (b) $('amt').value = b.dataset.a; };
  $('tf').addEventListener('submit', async e => {
    e.preventDefault(); const m = $('tmsg'), b = $('tbtn'), amount = Number($('amt').value); m.className = 'msg';
    if (!Number.isSafeInteger(amount) || amount < 100 || amount > 1000000) { m.className = 'msg err'; m.textContent = 'Enter a whole amount between ₦100 and ₦1,000,000.'; return; }
    b.disabled = true;
    try { const r = await api('/api/wallet/topup', { method: 'POST', body: { amount } }); location.href = r.authorization_url; }
    catch (err) { m.className = 'msg err'; m.textContent = err.message; b.disabled = false; }
  });
}

async function pReferrals() {
  const r = await api('/api/referrals');
  const bonus = r.welcome_bonus_status;
  view.innerHTML = head('Referrals', `Earn ${r.commission_percent}% commission when people you invite complete orders.`) + `
  <div class="stats" style="grid-template-columns:repeat(3,1fr)">
    <div class="stat"><small>Invited</small><b>${num(r.total_referrals)}</b></div>
    <div class="stat"><small>Total earned</small><b>${naira(r.earned_kobo)}</b></div>
    <div class="stat"><small>Ready to claim</small><b>${naira(r.claimable_kobo)}</b></div></div>
  <div class="split"><div>
    <div class="card" style="margin-bottom:20px"><h3 style="margin-bottom:12px">Your referral link</h3>
      <div class="copy"><input id="rl" readonly value="${esc(r.referral_link || '')}"><button class="btn sm" id="rc">Copy</button></div>
      <p style="margin:16px 0 0"><button class="btn" id="claim" ${r.claimable_kobo > 0 ? '' : 'disabled'}>Move ${naira(r.claimable_kobo)} to wallet</button></p></div>
    <div class="card"><h3 style="margin-bottom:12px">People you invited</h3>${r.history.length ? `<table class="tbl"><thead><tr><th>User</th><th>Joined</th><th>Earned</th></tr></thead><tbody>
      ${r.history.map(h => `<tr><td>${esc(h.referred_username)}</td><td>${when(h.created_at)}</td><td>${naira(h.commission_kobo)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No one has joined with your link yet.</div>'}</div>
  </div>
  <div class="card"><h3 style="margin-bottom:6px">🎁 Welcome boost</h3>${
    bonus === 'eligible' ? `<p class="ps">You’re one of our first 100 members. Claim 500 free followers <i>or</i> 500 free likes — one time only.</p>
      <form id="bf"><div class="field"><label for="bc">Choose one</label><select id="bc"><option value="followers">500 followers</option><option value="likes">500 likes</option></select></div>
      <div class="field"><label for="bl">Public profile / post link</label><input id="bl" type="url" placeholder="https://" required></div>
      <p class="msg" id="bm"></p><button class="btn block" type="submit">Claim my boost</button></form>`
    : bonus === 'claimed' ? '<p class="ps">You’ve already claimed your welcome boost. Thank you!</p>'
    : '<p class="ps">The welcome boost was for our first 100 members. You can still earn through referrals.</p>'}</div></div>`;
  bindCopy($('rc'), $('rl'));
  $('claim').onclick = guard(async () => { const c = await api('/api/referrals/claim', { method: 'POST', body: {} }); toast(`${naira(c.claimed_kobo)} added to your wallet`); route(); });
  $('bf')?.addEventListener('submit', async e => {
    e.preventDefault(); const m = $('bm'); m.className = 'msg';
    try { const c = await api('/api/referrals/bonus', { method: 'POST', body: { choice: $('bc').value, link: $('bl').value.trim() } }); toast(c.message); route(); }
    catch (err) { m.className = 'msg err'; m.textContent = err.message; }
  });
}

async function pSupport() {
  const { tickets } = await api('/api/tickets');
  view.innerHTML = head('Support', 'Open a ticket and we’ll reply here.') + `<div class="split"><div id="tl">${tickets.length ? tickets.map(t => `
    <div class="thread"><div style="display:flex;justify-content:space-between;gap:10px"><b>${esc(t.subject)}</b>${badge(t.status)}</div>
      ${t.messages.map(m => `<div class="bubble ${m.author === 'support' ? 'support' : ''}"><small>${esc(m.author)} · ${when(m.created_at)}</small>${esc(m.body)}</div>`).join('')}
      ${t.status !== 'closed' ? `<form class="rf" data-id="${t.id}" style="margin-top:10px;display:flex;gap:8px"><input placeholder="Reply…" required maxlength="3000" style="flex:1;padding:10px 12px;border:1px solid var(--line);border-radius:10px"><button class="btn sm">Send</button></form>` : ''}</div>`).join('') : '<div class="card empty">No tickets yet.</div>'}</div>
    <form class="card" id="nf"><h3 style="margin-bottom:12px">New ticket</h3>
      <div class="field"><label for="ts">Subject</label><input id="ts" maxlength="120" required></div>
      <div class="field"><label for="tm">How can we help?</label><textarea id="tm" maxlength="3000" required></textarea></div>
      <p class="msg" id="sm"></p><button class="btn block">Submit ticket</button></form></div>`;
  $('nf').addEventListener('submit', async e => {
    e.preventDefault(); const m = $('sm'); m.className = 'msg';
    try { await api('/api/tickets', { method: 'POST', body: { subject: $('ts').value.trim(), message: $('tm').value.trim() } }); toast('Ticket sent'); route(); }
    catch (err) { m.className = 'msg err'; m.textContent = err.message; }
  });
  document.querySelectorAll('.rf').forEach(f => f.addEventListener('submit', guard(async e => {
    e.preventDefault(); await api('/api/tickets', { method: 'POST', body: { ticket_id: Number(f.dataset.id), message: f.querySelector('input').value.trim() } }); route();
  })));
}

/* ---------- boot ---------- */
(async () => {
  user = await currentUser();
  if (!user) return location.replace('/login.html');
  $('uname').textContent = user.username; $('av').textContent = user.username[0].toUpperCase();
  if (user.role === 'admin') $('adminLink').hidden = false;

  // Back from Paystack: confirm the payment server-side, then show the wallet.
  const q = new URLSearchParams(location.search), reference = q.get('reference') || q.get('trxref');
  if (reference && /^SL_[a-f0-9]{32}$/i.test(reference)) {
    history.replaceState(null, '', '/dashboard.html#/wallet');
    try { const r = await api('/api/wallet/verify', { method: 'POST', body: { reference } }); toast(r.already_processed ? 'Payment already confirmed.' : `Payment confirmed. Balance: ${naira(r.balance_kobo)}`, 5000); }
    catch (e) { toast(e.message, 6000); }
  }
  route();
})();
                                          
