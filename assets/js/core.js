export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const naira = kobo => '₦' + (Number(kobo || 0) / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const num = n => Number(n || 0).toLocaleString('en-NG');
export const when = s => { const d = new Date(String(s).replace(' ', 'T') + (String(s).includes('Z') ? '' : 'Z')); return isNaN(d) ? '—' : d.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }); };

export async function api(url, { method = 'GET', body } = {}) {
  const res = await fetch(url, {
    method, credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) {
  const e = new Error(
    data.debug
      ? `${data.error} Details: ${data.debug}`
      : data.error || `Request failed (${res.status})`
  ); e.status = res.status; e.data = data; throw e; }
  return data;
}

export function toast(text, ms = 3200) {
  document.querySelector('.toast')?.remove();
  const t = Object.assign(document.createElement('div'), { className: 'toast', textContent: text });
  document.body.append(t); setTimeout(() => t.remove(), ms);
}

export async function currentUser() {
  try { return (await api('/api/auth/me')).user; } catch { return null; }
}

export async function logout() {
  try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch {}
  location.href = '/';
}

export function bindCopy(btn, input) {
  btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(input.value); toast('Copied'); } catch { input.select(); toast('Press copy on your keyboard'); }
  });
}

// Loads the public, server-priced catalogue once per page.
let _svc;
export const loadServices = () => (_svc ||= api('/api/services').then(d => d.services));

export function platformOf(s) {
  const t = `${s.category} ${s.name}`.toLowerCase();
  const list = ['Instagram', 'TikTok', 'YouTube', 'Facebook', 'Telegram', 'Twitter', 'Spotify', 'Twitch', 'Discord', 'Threads', 'LinkedIn', 'Snapchat', 'WhatsApp'];
  const hit = list.find(p => t.includes(p.toLowerCase()) || (p === 'Twitter' && /\bx\b/.test(t)));
  return hit === 'Twitter' ? 'X / Twitter' : hit || 'Other';
}
