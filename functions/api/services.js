export async function onRequestGet({ env }) {
  if (!env.RSS_API_KEY) {
    return Response.json({ error: 'Provider API key is not configured.' }, { status: 503 });
  }
  try {
    const body = new URLSearchParams({ key: env.RSS_API_KEY, action: 'services' });
    const upstream = await fetch('https://reallysimplesocial.com/api/v2', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    });
    const raw = await upstream.text();
    let data;
    try { data = JSON.parse(raw); } catch { return Response.json({ error: 'Provider returned an invalid response.' }, { status: 502 }); }
    if (!upstream.ok || data.error) {
      return Response.json({ error: 'Provider could not return the service catalogue.' }, { status: 502 });
    }
    if (!Array.isArray(data)) {
      return Response.json({ error: 'Unexpected provider service response.' }, { status: 502 });
    }
    const services = data.map(s => ({
      service: s.service, name: s.name, type: s.type, category: s.category,
      rate: s.rate, min: s.min, max: s.max, refill: s.refill, cancel: s.cancel
    }));
    return Response.json({ services }, { headers: { 'Cache-Control': 'public, max-age=300' } });
  } catch {
    return Response.json({ error: 'Could not reach the service provider.' }, { status: 502 });
  }
}
