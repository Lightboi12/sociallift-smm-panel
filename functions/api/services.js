import { getCatalogue, providerConfigured } from '../_lib/provider.js';
import { multiplier, perThousandKobo } from '../_lib/pricing.js';

export async function onRequestGet({ env }) {
  if (!providerConfigured(env)) return Response.json({ error: 'Services are not available right now.' }, { status: 503 });
  if (!multiplier(env)) return Response.json({ error: 'Pricing is not configured.' }, { status: 503 });
  try {
    const list = await getCatalogue(env);
    // Provider cost never leaves the server; only the customer price does.
    const services = list.map(s => ({
      id: s.id, name: s.name, category: s.category, min: s.min, max: s.max,
      refill: s.refill, cancel: s.cancel, price_kobo: perThousandKobo(env, s.rate)
    }));
    return Response.json({ services }, { headers: { 'Cache-Control': 'public, max-age=300' } });
  } catch {
    return Response.json({ error: 'Could not load services. Please try again shortly.' }, { status: 502 });
  }
}
