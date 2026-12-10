import {
  createSessionToken,
  getAdminCredentials,
  sessionCookie,
  verifyAdminPassword
} from '../_lib/auth.js';
import { jsonResponse, storageError } from '../_lib/store.js';

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch (_) {
    return jsonResponse({ ok: false, message: 'সঠিক JSON পাসওয়ার্ড পাঠান।' }, 400);
  }

  const password = typeof body?.password === 'string' ? body.password : '';
  try {
    const credentials = await getAdminCredentials(env);
    if (!await verifyAdminPassword(password, credentials)) {
      return jsonResponse({ ok: false, code: 'INVALID_PASSWORD', message: 'এডমিন পাসওয়ার্ড সঠিক নয়।' }, 401);
    }

    const token = await createSessionToken(env);
    return jsonResponse({ ok: true, authenticated: true, message: 'লগইন সফল হয়েছে।' }, 200, {
      'Set-Cookie': sessionCookie(request, token)
    });
  } catch (error) {
    if (error?.code === 'KV_NOT_CONFIGURED') return storageError(error);
    console.error('Rahmah Shop admin credential failure:', error?.message || error);
    return jsonResponse({
      ok: false,
      code: error?.code || 'ADMIN_AUTH_STORAGE_ERROR',
      message: 'এডমিন পাসওয়ার্ড ডেটাবেস থেকে যাচাই করা যায়নি। RAHMAH_KV সংযোগ পরীক্ষা করুন।'
    }, 503);
  }
}
