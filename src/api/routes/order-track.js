import { jsonResponse, readStore, sanitizeOrderForTracking, storageError } from '../_lib/store.js';

export async function onRequestGet({ request, env }) {
  const query = (new URL(request.url).searchParams.get('q') || '').trim();
  if (!query) return jsonResponse({ ok: true, orders: [] });
  const normalized = query.toLowerCase().replace(/[\s+\-]/g, '');
  try {
    const state = await readStore(env);
    if (!state) return jsonResponse({ ok: true, orders: [] });
    const matches = state.orders.filter((order) => {
      const idMatch = String(order.id || '').toLowerCase().replace(/[\s+\-]/g, '') === normalized;
      const phoneMatch = String(order.phone || '').replace(/[\s+\-]/g, '').endsWith(normalized) && normalized.length >= 8;
      return idMatch || phoneMatch;
    });
    return jsonResponse({ ok: true, orders: matches.slice(0, 10).map(sanitizeOrderForTracking) });
  } catch (error) {
    return storageError(error);
  }
}
