export const STORE_KEY = 'rahmah-shop-state-v1';

export function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      'Pragma': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders
    }
  });
}

export function requireKV(env) {
  if (!env || !env.RAHMAH_KV || typeof env.RAHMAH_KV.get !== 'function') {
    const error = new Error('Cloudflare KV binding "RAHMAH_KV" is not configured.');
    error.code = 'KV_NOT_CONFIGURED';
    throw error;
  }
  return env.RAHMAH_KV;
}

export async function readStore(env) {
  const kv = requireKV(env);
  const data = await kv.get(STORE_KEY, 'json');
  if (!data || typeof data !== 'object') return null;
  return normalizeStore(data);
}

export function normalizeStore(data) {
  const state = data && typeof data === 'object' ? data : {};
  const settings = { ...(state.settings || {}) };
  // Never store client-side admin credentials in publicly readable shop data.
  delete settings.adminPassword;
  return {
    version: 1,
    settings,
    products: Array.isArray(state.products) ? state.products : [],
    orders: Array.isArray(state.orders) ? state.orders : [],
    revision: Number(state.revision) || 0,
    updatedAt: typeof state.updatedAt === 'string' ? state.updatedAt : ''
  };
}

export async function writeStore(env, data) {
  const kv = requireKV(env);
  const previous = await readStore(env);
  const state = normalizeStore(data);
  state.revision = (previous?.revision || 0) + 1;
  state.updatedAt = new Date().toISOString();
  await kv.put(STORE_KEY, JSON.stringify(state));
  return state;
}

export function storageError(error) {
  if (error?.code === 'KV_NOT_CONFIGURED') {
    return jsonResponse({
      ok: false,
      kvAvailable: false,
      code: error.code,
      message: 'Cloudflare KV binding RAHMAH_KV সেট করা হয়নি। Cloudflare Workers & Pages → rahmahshop Worker → Settings → Bindings-এ RAHMAH_KV নামে KV namespace binding যোগ করুন।'
    }, 503);
  }
  return jsonResponse({ ok: false, kvAvailable: false, code: 'STORAGE_ERROR', message: 'Cloudflare storage থেকে ডেটা পড়া বা সেভ করা যায়নি।' }, 500);
}

export function sanitizeOrderForTracking(order) {
  return {
    id: order.id,
    items: (order.items || []).map((item) => ({
      name: item.name,
      color: item.color,
      size: item.size,
      qty: item.qty,
      price: item.price,
      image: item.image
    })),
    subtotal: order.subtotal,
    deliveryCharge: order.deliveryCharge,
    total: order.total,
    status: order.status,
    adminNote: order.adminNote || '',
    createdAt: order.createdAt,
    updatedAt: order.updatedAt
  };
}
