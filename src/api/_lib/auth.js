const COOKIE_NAME = 'rahmah_admin_session';
const SESSION_SECONDS = 12 * 60 * 60;
export const ADMIN_AUTH_KEY = 'rahmah-admin-auth-v1';
const encoder = new TextEncoder();
const PBKDF2_ALGORITHM = 'PBKDF2-SHA-256';

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function decodeBase64(value) {
  if (typeof value !== 'string' || !value) return new Uint8Array();
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function constantTimeBytesEqual(a, b) {
  if (!(a instanceof Uint8Array) || !(b instanceof Uint8Array) || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function isValidAdminAuthRecord(record) {
  if (!record || typeof record !== 'object') return false;
  if (record.version !== 1 || record.algorithm !== PBKDF2_ALGORITHM) return false;
  if (!Number.isInteger(record.iterations) || record.iterations < 100000 || record.iterations > 1000000) return false;
  if (typeof record.salt !== 'string' || typeof record.passwordHash !== 'string') return false;
  if (typeof record.sessionSecret !== 'string' || record.sessionSecret.length < 40) return false;
  try {
    return decodeBase64(record.salt).length >= 16 && decodeBase64(record.passwordHash).length === 32;
  } catch (_) {
    return false;
  }
}

export async function getAdminAuthRecord(env) {
  if (!env?.RAHMAH_KV || typeof env.RAHMAH_KV.get !== 'function') {
    const error = new Error('Cloudflare KV binding "RAHMAH_KV" is not configured.');
    error.code = 'KV_NOT_CONFIGURED';
    throw error;
  }
  const record = await env.RAHMAH_KV.get(ADMIN_AUTH_KEY, 'json');
  return isValidAdminAuthRecord(record) ? record : null;
}

export async function verifyAdminPassword(password, record) {
  if (typeof password !== 'string' || !password || !isValidAdminAuthRecord(record)) return false;
  const material = await crypto.subtle.importKey(
    'raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']
  );
  const actual = new Uint8Array(await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    salt: decodeBase64(record.salt),
    iterations: record.iterations,
    hash: 'SHA-256'
  }, material, 256));
  return constantTimeBytesEqual(actual, decodeBase64(record.passwordHash));
}

async function sign(value, secret) {
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(value)));
}

function constantTimeStringEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function readCookie(request, name) {
  const cookieHeader = request.headers.get('Cookie') || '';
  for (const item of cookieHeader.split(';')) {
    const [key, ...rest] = item.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return '';
}

export async function createSessionToken(secret) {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const payload = `${expiresAt}.${crypto.randomUUID()}`;
  return `${payload}.${await sign(payload, secret)}`;
}

export async function isAdminRequest(request, env) {
  let record;
  try {
    record = await getAdminAuthRecord(env);
  } catch (_) {
    return false;
  }
  if (!record) return false;

  const token = readCookie(request, COOKIE_NAME);
  const lastDot = token.lastIndexOf('.');
  if (!token || lastDot < 1) return false;
  const payload = token.slice(0, lastDot);
  const signature = token.slice(lastDot + 1);
  const separator = payload.indexOf('.');
  if (separator < 1) return false;
  const expiresAt = Number(payload.slice(0, separator));
  if (!Number.isFinite(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) return false;
  const expected = await sign(payload, record.sessionSecret);
  return constantTimeStringEqual(signature, expected);
}

export function sessionCookie(request, token) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE_NAME}=${token}; HttpOnly; Path=/api; Max-Age=${SESSION_SECONDS}; SameSite=Strict${secure}`;
}

export function clearSessionCookie(request) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE_NAME}=; HttpOnly; Path=/api; Max-Age=0; SameSite=Strict${secure}`;
}
