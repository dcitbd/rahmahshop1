const COOKIE_NAME = 'rahmah_admin_session';
const SESSION_SECONDS = 12 * 60 * 60;
const PASSWORD_KEYS = ['rahmah-admin-password-1', 'rahmah-admin-password-2'];
const SESSION_SECRET_KEY = 'rahmah-admin-session-secret';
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

function parsePasswordEntry(value) {
  if (typeof value !== 'string') return null;
  const parts = value.split('|');
  if (parts.length !== 5 || parts[0] !== 'v1' || parts[1] !== PBKDF2_ALGORITHM) return null;
  const iterations = Number(parts[2]);
  const salt = parts[3];
  const passwordHash = parts[4];
  if (!Number.isInteger(iterations) || iterations < 100000 || iterations > 1000000) return null;
  try {
    if (decodeBase64(salt).length < 16 || decodeBase64(passwordHash).length !== 32) return null;
  } catch (_) {
    return null;
  }
  return { iterations, salt, passwordHash };
}

function isValidAdminAuthRecord(record) {
  return Boolean(
    record &&
    Array.isArray(record.passwords) &&
    record.passwords.length === 2 &&
    record.passwords.every(Boolean) &&
    typeof record.sessionSecret === 'string' &&
    record.sessionSecret.length >= 40
  );
}

export async function getAdminAuthRecord(env) {
  if (!env?.RAHMAH_KV || typeof env.RAHMAH_KV.get !== 'function') {
    const error = new Error('Cloudflare KV binding "RAHMAH_KV" is not configured.');
    error.code = 'KV_NOT_CONFIGURED';
    throw error;
  }

  const [passwordValue1, passwordValue2, sessionSecret] = await Promise.all([
    env.RAHMAH_KV.get(PASSWORD_KEYS[0], 'text'),
    env.RAHMAH_KV.get(PASSWORD_KEYS[1], 'text'),
    env.RAHMAH_KV.get(SESSION_SECRET_KEY, 'text')
  ]);

  const record = {
    passwords: [parsePasswordEntry(passwordValue1), parsePasswordEntry(passwordValue2)],
    sessionSecret
  };
  return isValidAdminAuthRecord(record) ? record : null;
}

async function verifyPasswordEntry(password, entry) {
  const material = await crypto.subtle.importKey(
    'raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']
  );
  const actual = new Uint8Array(await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    salt: decodeBase64(entry.salt),
    iterations: entry.iterations,
    hash: 'SHA-256'
  }, material, 256));
  return constantTimeBytesEqual(actual, decodeBase64(entry.passwordHash));
}

export async function verifyAdminPassword(password, record) {
  if (typeof password !== 'string' || !password || !isValidAdminAuthRecord(record)) return false;
  let matched = false;
  for (const entry of record.passwords) {
    const valid = await verifyPasswordEntry(password, entry);
    matched = valid || matched;
  }
  return matched;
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
