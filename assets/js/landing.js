import { esc, naira, num, loadServices, platformOf, currentUser } from './core.js';

document.getElementById('burger').onclick = () => document.getElementById('nav').classList.toggle('open');
document.querySelectorAll('#nav a').forEach(a => a.addEventListener('click', () => document.getElementById('nav').classList.remove('open')));

// If already signed in, the header buttons go straight to the dashboard.
currentUser().then(u => {
  if (!u) return;
  const nav = document.getElementById('nav');
  nav.querySelectorAll('a[href^="/login.html"]').forEach(a => a.remove());
  nav.insertAdjacentHTML('beforeend', '<a class="btn sm" href="/dashboard.html">Open dashboard →</a>');
});

loadServices().then(list => {
  document.getElementById('statServices').textContent = num(list.length) + '+';
  const popular = ['Instagram', 'TikTok', 'YouTube', 'Facebook', 'Telegram'];
  const picks = [];
  for (const p of popular) {
    const s = list.filter(x => platformOf(x) === p).sort((a, b) => a.price_kobo - b.price_kobo)[0];
    if (s) picks.push(s);
  }
  const rows = (picks.length ? picks : list.slice(0, 6));
  document.getElementById('svcRows').innerHTML = rows.map(s =>
    `<tr><td><b>${esc(s.name)}</b></td><td>${esc(platformOf(s))}</td><td>${num(s.min)} – ${num(s.max)}</td><td><b>${naira(s.price_kobo)}</b></td></tr>`).join('');
  document.getElementById('heroPrices').innerHTML = rows.slice(0, 4).map(s =>
    `<div class="mini"><span>${esc(platformOf(s))} · ${esc(s.name.length > 34 ? s.name.slice(0, 34) + '…' : s.name)}</span><b>${naira(s.price_kobo)}</b></div>`).join('');
}).catch(() => {
  document.getElementById('svcRows').innerHTML = '<tr><td colspan="4" class="empty">Prices are loading — sign in to see the full catalogue.</td></tr>';
  document.getElementById('heroPrices').innerHTML = '<div class="mini"><span>Sign in to view live prices</span></div>';
  document.getElementById('statServices').textContent = '1,000+';
});
