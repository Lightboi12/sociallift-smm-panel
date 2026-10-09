import { getCurrentUser, json } from './_shared.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: 'Database binding DB is not configured.' }, 503, { 'Cache-Control': 'no-store' });
  try {
    const user = await getCurrentUser(request, env);
    if (!user) return json({ user: null }, 200, { 'Cache-Control': 'no-store' });
    return json({ user }, 200, { 'Cache-Control': 'no-store' });
  } catch {
    return json({ error: 'Could not check the current session.' }, 500, { 'Cache-Control': 'no-store' });
  }
}
