import { api, currentUser } from './core.js';

const $ = id => document.getElementById(id);
let mode = location.hash === '#register' ? 'register' : 'login';

// Remember ?ref=CODE for the whole signup (sessionStorage is fine on a real site).
let ref = '';
try {
  const q = new URLSearchParams(location.search).get('ref');
  if (q && /^[A-Za-z0-9_-]{3,40}$/.test(q)) sessionStorage.setItem('sl_ref', q.toUpperCase());
  ref = sessionStorage.getItem('sl_ref') || '';
} catch {}
if (ref) { mode = 'register'; }

function render() {
  const reg = mode === 'register';
  $('tabLogin').classList.toggle('on', !reg); $('tabReg').classList.toggle('on', reg);
  $('uWrap').hidden = !reg; $('pwHint').hidden = !reg;
  $('title').textContent = reg ? 'Create your account' : 'Welcome back';
  $('sub').textContent = reg ? 'Free to join — the first 100 members get a welcome boost.' : 'Sign in to your account.';
  $('submit').textContent = reg ? 'Create account' : 'Sign in';
  $('password').autocomplete = reg ? 'new-password' : 'current-password';
  $('refNote').hidden = !(reg && ref); if (reg && ref) $('refNote').textContent = `Referral code applied: ${ref}`;
  $('msg').className = 'msg';
}
$('tabLogin').onclick = () => { mode = 'login'; history.replaceState(null, '', '#login'); render(); };
$('tabReg').onclick = () => { mode = 'register'; history.replaceState(null, '', '#register'); render(); };
render();
currentUser().then(u => { if (u) location.replace('/dashboard.html'); });

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  const msg = $('msg'), btn = $('submit');
  const body = { email: $('email').value.trim(), password: $('password').value };
  if (mode === 'register') {
    body.username = $('username').value.trim();
    if (ref) body.referral_code = ref;
    if (!/^[A-Za-z0-9_.-]{3,24}$/.test(body.username)) { msg.className = 'msg err'; msg.textContent = 'Choose a valid username (3–24 letters, numbers, _ . -).'; return; }
    if (body.password.length < 10) { msg.className = 'msg err'; msg.textContent = 'Password must be at least 10 characters.'; return; }
  }
  btn.disabled = true; msg.className = 'msg';
  try {
    const res = await api(mode === 'register' ? '/api/auth/register' : '/api/auth/login', { method: 'POST', body });
    msg.className = 'msg ok'; msg.textContent = 'Success! Redirecting…';
    location.href = res.user?.role === 'admin' ? '/admin.html' : '/dashboard.html';
  } catch (err) {
    msg.className = 'msg err'; msg.textContent = err.message; btn.disabled = false;
  }
});
        
