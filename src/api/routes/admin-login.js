import {
  createSessionToken,
  getAdminAuthRecord,
  sessionCookie,
  verifyAdminPassword
} from '../_lib/auth.js';
import { jsonResponse } from '../_lib/store.js';

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch (_) {
    return jsonResponse({ ok: false, message: 'সঠিক JSON পাসওয়ার্ড পাঠান।' }, 400);
  }

  const password = typeof body?.password === 'string' ? body.password : '';
  if (!password) {
    return jsonResponse({ ok: false, code: 'PASSWORD_REQUIRED', message: 'এডমিন পাসওয়ার্ড লিখুন।' }, 400);
  }

  let authRecord;
  try {
    authRecord = await getAdminAuthRecord(env);
  } catch (error) {
    const requestId = request.headers.get('cf-ray') || 'unavailable';
    console.error('Rahmah Shop admin credential database unavailable:', {
      requestId,
      code: error?.code || 'KV_READ_FAILED',
      message: error?.message || String(error)
    });
    return jsonResponse({
      ok: false,
      code: error?.code || 'ADMIN_DATABASE_UNAVAILABLE',
      message: 'এডমিন পাসওয়ার্ডের ডেটাবেস (RAHMAH_KV) পাওয়া যাচ্ছে না। Cloudflare Worker-এর KV Binding পরীক্ষা করুন।',
      requestId
    }, 503);
  }

  if (!authRecord) {
    return jsonResponse({
      ok: false,
      code: 'ADMIN_CREDENTIALS_NOT_INITIALIZED',
      message: 'এডমিন পাসওয়ার্ড এখনো ডেটাবেসে সেট করা হয়নি। ZIP-এর tools/admin-auth-generator.html দিয়ে পাসওয়ার্ড রেকর্ড তৈরি করে RAHMAH_KV-তে rahmah-admin-auth-v1 Key হিসেবে যোগ করুন।'
    }, 503);
  }

  try {
    const valid = await verifyAdminPassword(password, authRecord);
    if (!valid) {
      return jsonResponse({ ok: false, code: 'INVALID_PASSWORD', message: 'এডমিন পাসওয়ার্ড সঠিক নয়।' }, 401);
    }

    const token = await createSessionToken(authRecord.sessionSecret);
    return jsonResponse({ ok: true, authenticated: true, message: 'লগইন সফল হয়েছে।' }, 200, {
      'Set-Cookie': sessionCookie(request, token)
    });
  } catch (error) {
    const requestId = request.headers.get('cf-ray') || 'unavailable';
    console.error('Rahmah Shop admin-login failed:', {
      requestId,
      name: error?.name || 'Error',
      message: error?.message || String(error),
      stack: error?.stack || ''
    });
    return jsonResponse({
      ok: false,
      code: 'ADMIN_LOGIN_FAILED',
      message: 'সার্ভার নিরাপদ লগইন সম্পন্ন করতে পারেনি। Cloudflare Worker Logs পরীক্ষা করুন।',
      requestId
    }, 500);
  }
}
