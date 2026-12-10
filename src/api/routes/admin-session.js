import { isAdminRequest } from '../_lib/auth.js';
import { jsonResponse } from '../_lib/store.js';

export async function onRequestGet({ request }) {
  const authenticated = await isAdminRequest(request);
  return jsonResponse({ ok: true, authenticated });
}
