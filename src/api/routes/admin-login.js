import { createSessionToken, sessionCookie } from '../_lib/auth.js';
import { jsonResponse } from '../_lib/store.js';

export async function onRequestPost({ request, env }) {
  if (!env?.ADMIN_PASSWORD || !env?.ADMIN_SESSION_SECRET) {
    return jsonResponse({
      ok: false,
      code: 'ADMIN_SECRETS_NOT_CONFIGURED',
      message: 'Cloudflare Workers & Pages → rahmahshop Worker → Settings → Variables and Secrets-এ ADMIN_PASSWORD এবং ADMIN_SESSION_SECRET সেট করুন।'
    }, 503);
  }

  let body;
  try { body = await request.json(); } catch (_) {
    return jsonResponse({ ok: false, message: 'সঠিক JSON পাসওয়ার্ড পাঠান।' }, 400);
  }
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!password || password !== env.ADMIN_PASSWORD) {
    return jsonResponse({ ok: false, code: 'INVALID_PASSWORD', message: 'এডমিন পাসওয়ার্ড সঠিক নয়।' }, 401);
  }

  const token = await createSessionToken(env.ADMIN_SESSION_SECRET);
  return jsonResponse({ ok: true, authenticated: true, message: 'লগইন সফল হয়েছে।' }, 200, {
    'Set-Cookie': sessionCookie(request, token)
  });
}

