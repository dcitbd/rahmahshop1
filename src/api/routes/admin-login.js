import { createSessionToken, sessionCookie, verifyAdminPassword } from '../_lib/auth.js';
import { jsonResponse } from '../_lib/store.js';

export async function onRequestPost({ request }) {
  let body;
  try { body = await request.json(); } catch (_) {
    return jsonResponse({ ok: false, message: 'পাসওয়ার্ড সঠিক নয়।' }, 400);
  }

  const password = typeof body?.password === 'string' ? body.password : '';
  try {
    if (!await verifyAdminPassword(password)) {
      return jsonResponse({ ok: false, code: 'INVALID_PASSWORD', message: 'এডমিন পাসওয়ার্ড সঠিক নয়।' }, 401);
    }

    const token = await createSessionToken();
    return jsonResponse({ ok: true, authenticated: true, message: 'লগইন সফল হয়েছে।' }, 200, {
      'Set-Cookie': sessionCookie(request, token)
    });
  } catch (error) {
    console.error('Rahmah Shop admin login failure:', error?.message || error);
    return jsonResponse({ ok: false, code: 'ADMIN_AUTH_ERROR', message: 'লগইন করা যায়নি। আবার চেষ্টা করুন।' }, 500);
  }
}
