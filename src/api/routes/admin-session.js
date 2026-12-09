import { isAdminRequest } from '../_lib/auth.js';
import { jsonResponse } from '../_lib/store.js';

export async function onRequestGet({ request, env }) {
  const authenticated = await isAdminRequest(request, env);
  return jsonResponse({ ok: true, authenticated });
}
