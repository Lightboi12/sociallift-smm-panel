// Provider adapter for any SMM panel that speaks the standard "API v2" protocol
// (POST form: key + action = services | add | status | balance).
// Configure with PROVIDER_API_URL and PROVIDER_API_KEY (secret). Nothing else in the
// project knows which provider is used, so switching provider = changing two variables.

export class ProviderError extends Error {
  // kind: 'rejected' (provider said no: safe to refund) | 'unknown' (outcome unclear: do NOT auto-refund)
  constructor(message, kind = 'unknown') { super(message); this.kind = kind; }
}

export const providerConfigured = env => Boolean(env.PROVIDER_API_URL && env.PROVIDER_API_KEY);

async function call(env, params, timeoutMs = 20000) {
  if (!providerConfigured(env)) throw new ProviderError('Provider is not configured.', 'rejected');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(env.PROVIDER_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ key: env.PROVIDER_API_KEY, ...params }),
      signal: ctrl.signal
    });
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { throw new ProviderError('Provider returned an unreadable response.', 'unknown'); }
    if (!res.ok && !(data && data.error)) throw new ProviderError(`Provider error (${res.status}).`, 'unknown');
    return data;
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    throw new ProviderError('Could not reach the provider.', 'unknown');
  } finally { clearTimeout(timer); }
}

export function normalizeStatus(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'completed' || s === 'complete') return 'completed';
  if (s === 'partial') return 'partial';
  if (s === 'canceled' || s === 'cancelled' || s === 'refunded' || s === 'fail' || s === 'failed') return 'canceled';
  if (s === 'in progress' || s === 'processing' || s === 'running') return 'processing';
  return 'pending';
}

// Only plain "Default" services (link + quantity) are supported; comment/package types are skipped.
export async function getCatalogue(env) {
  const key = new Request('https://catalogue.sociallift.internal/services');
  try {
    const hit = await caches.default.match(key);
    if (hit) return await hit.json();
  } catch {}
  const data = await call(env, { action: 'services' });
  if (data && data.error) throw new ProviderError('Provider could not return services.', 'rejected');
  if (!Array.isArray(data)) throw new ProviderError('Unexpected provider catalogue.', 'unknown');
  const list = data
    .filter(s => s && String(s.type || 'Default').toLowerCase() === 'default')
    .map(s => ({
      id: String(s.service),
      name: String(s.name || '').slice(0, 200),
      category: String(s.category || 'Other').slice(0, 120),
      rate: Number(s.rate),
      min: Number(s.min),
      max: Number(s.max),
      refill: Boolean(s.refill),
      cancel: Boolean(s.cancel)
    }))
    .filter(s => /^\d+$/.test(s.id) && Number.isFinite(s.rate) && s.rate >= 0 && s.min >= 1 && s.max >= s.min);
  try {
    await caches.default.put(key, new Response(JSON.stringify(list), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=300' }
    }));
  } catch {}
  return list;
}

export async function placeOrder(env, { service, link, quantity }) {
  const data = await call(env, { action: 'add', service: String(service), link, quantity: String(quantity) });
  if (data && data.error) throw new ProviderError(typeof data.error === 'string' ? data.error : 'Provider rejected the order.', 'rejected');
  if (!data || data.order == null) throw new ProviderError('Provider did not confirm the order.', 'unknown');
  return String(data.order);
}

export async function orderStatus(env, providerOrderId) {
  const data = await call(env, { action: 'status', order: String(providerOrderId) });
  if (!data || data.error) throw new ProviderError('Status unavailable.', 'unknown');
  return { status: normalizeStatus(data.status), remains: Number(data.remains ?? 0) || 0, start_count: Number(data.start_count ?? 0) || 0 };
}

export async function providerBalance(env) {
  const data = await call(env, { action: 'balance' });
  if (!data || data.error) throw new ProviderError('Balance unavailable.', 'unknown');
  return { balance: Number(data.balance), currency: String(data.currency || '') };
      }
