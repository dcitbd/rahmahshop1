import { onRequestGet as getStore } from './src/api/routes/store.js';
import { onRequestGet as getAdminData, onRequestPost as postAdminData } from './src/api/routes/admin-data.js';
import { onRequestPost as postAdminLogin } from './src/api/routes/admin-login.js';
import { onRequestPost as postAdminLogout } from './src/api/routes/admin-logout.js';
import { onRequestGet as getAdminSession } from './src/api/routes/admin-session.js';
import { onRequestPost as postOrder } from './src/api/routes/orders.js';
import { onRequestGet as getOrderTrack } from './src/api/routes/order-track.js';
import { jsonResponse } from './src/api/_lib/store.js';

const API_ROUTES = {
  '/api/store': { GET: getStore },
  '/api/admin-data': { GET: getAdminData, POST: postAdminData },
  '/api/admin-login': { POST: postAdminLogin },
  '/api/admin-logout': { POST: postAdminLogout },
  '/api/admin-session': { GET: getAdminSession },
  '/api/orders': { POST: postOrder },
  '/api/order-track': { GET: getOrderTrack }
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const route = API_ROUTES[url.pathname];
      if (!route) {
        return jsonResponse({ ok: false, code: 'NOT_FOUND', message: 'API route পাওয়া যায়নি।' }, 404);
      }

      const handler = route[request.method];
      if (!handler) {
        return jsonResponse(
          { ok: false, code: 'METHOD_NOT_ALLOWED', message: 'এই API method সমর্থিত নয়।' },
          405,
          { Allow: Object.keys(route).join(', ') }
        );
      }

      try {
        return await handler({
          request,
          env,
          params: {},
          waitUntil: ctx?.waitUntil?.bind(ctx),
          passThroughOnException: ctx?.passThroughOnException?.bind(ctx)
        });
      } catch (error) {
        // Keep secrets and request bodies out of logs, but preserve the stack
        // trace so Cloudflare Observability can reveal the actual failure.
        const requestId = request.headers.get('cf-ray') || 'unavailable';
        console.error('Rahmah Shop API failure:', {
          path: url.pathname,
          method: request.method,
          requestId,
          name: error?.name || 'Error',
          message: error?.message || String(error),
          stack: error?.stack || ''
        });
        return jsonResponse(
          {
            ok: false,
            code: 'INTERNAL_ERROR',
            message: 'সার্ভারে সমস্যা হয়েছে। Cloudflare Worker Logs-এ বিস্তারিত দেখুন।',
            requestId
          },
          500
        );
      }
    }

    if (!env?.ASSETS || typeof env.ASSETS.fetch !== 'function') {
      return new Response('Static asset binding ASSETS is not configured.', { status: 500 });
    }
    return env.ASSETS.fetch(request);
  }
};
