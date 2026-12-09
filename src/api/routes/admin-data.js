import { isAdminRequest } from '../_lib/auth.js';
import { jsonResponse, readStore, storageError, writeStore, normalizeStore } from '../_lib/store.js';

export async function onRequestGet({ request, env }) {
  if (!(await isAdminRequest(request, env))) {
    return jsonResponse({ ok: false, code: 'UNAUTHORIZED', message: 'সেশন শেষ হয়েছে। আবার এডমিন লগইন করুন।' }, 401);
  }
  try {
    const data = await readStore(env);
    return jsonResponse({ ok: true, kvAvailable: true, data });
  } catch (error) {
    return storageError(error);
  }
}

export async function onRequestPost({ request, env }) {
  if (!(await isAdminRequest(request, env))) {
    return jsonResponse({ ok: false, code: 'UNAUTHORIZED', message: 'সেশন শেষ হয়েছে। আবার এডমিন লগইন করুন।' }, 401);
  }
  let body;
  try { body = await request.json(); } catch (_) {
    return jsonResponse({ ok: false, message: 'ডেটা সঠিক JSON নয়।' }, 400);
  }
  if (!body || !Array.isArray(body.products) || !Array.isArray(body.orders) || !body.settings || typeof body.settings !== 'object') {
    return jsonResponse({ ok: false, message: 'স্টোর ডেটার ফরম্যাট সঠিক নয়।' }, 400);
  }
  try {
    const current = await readStore(env);
    const expectedRevision = Number(body.revision) || 0;
    if (current && expectedRevision !== current.revision) {
      return jsonResponse({
        ok: false,
        code: 'DATA_CONFLICT',
        message: 'অন্য একটি ব্রাউজার থেকে ডেটা আপডেট হয়েছে। সর্বশেষ ডেটা লোড করতে পেজ রিফ্রেশ করে আবার চেষ্টা করুন।'
      }, 409);
    }
    const saved = await writeStore(env, normalizeStore(body));
    return jsonResponse({ ok: true, kvAvailable: true, saved: true, revision: saved.revision, updatedAt: saved.updatedAt });
  } catch (error) {
    return storageError(error);
  }
}
