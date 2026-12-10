import { requireKV } from './store.js';

const COOKIE_NAME = 'rahmah_admin_session';
const SESSION_SECONDS = 12 * 60 * 60;
const ADMIN_CREDENTIALS_KEY = 'rahmah-admin-credentials-v1';
const ADMIN_SESSION_KEY_PREFIX = 'rahmah-admin-session-v1:';
const DEFAULT_ADMIN_PASSWORD = 'Rahmah2026';
const PASSWORD_ITERATIONS = 210000;
const encoder = new TextEncoder();

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function fromHex(value) {
  if (typeof value !== 'string' || !/^(?:[0-9a-f]{2})+$/i.test(value)) return null;
  const bytes = new Uint8Array(value.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function derivePasswordHash(password, saltHex, iterations = PASSWORD_ITERATIONS) {
  const salt = fromHex(saltHex);
  if (!salt) throw new Error('Admin credential salt is invalid.');
  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    keyMaterial,
    256
  );
  return toHex(bits);
}

function isValidCredentialRecord(record) {
  return !!record && record.version === 1 &&
    record.algorithm === 'PBKDF2-SHA-256' &&
    Number.isInteger(record.iterations) && record.iterations >= 100000 && record.iterations <= 1000000 &&
    typeof record.salt === 'string' && record.salt.length === 32 && !!fromHex(record.salt) &&
    typeof record.passwordHash === 'string' && record.passwordHash.length === 64 && !!fromHex(record.passwordHash);
}

// The previously supplied ZIP used this same KV key with a Base64 `salt`/`hash`
// record and required ADMIN_SESSION_SECRET. Recognize it so it can be reset/migrated.
function isLegacyCredentialRecord(record) {
  return !!record && record.version === 1 && record.algorithm === 'PBKDF2-SHA256' &&
    typeof record.salt === 'string' && record.salt.length > 0 &&
    typeof record.hash === 'string' && record.hash.length > 0;
}

async function createDefaultCredentialRecord() {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const saltHex = toHex(salt);
  return {
    version: 1,
    algorithm: 'PBKDF2-SHA-256',
    iterations: PASSWORD_ITERATIONS,
    salt: saltHex,
    passwordHash: await derivePasswordHash(DEFAULT_ADMIN_PASSWORD, saltHex),
    createdAt: new Date().toISOString()
  };
}

/**
 * Read or initialize the private admin credential record in the shop's existing KV database.
 * The default password is written only as a salted PBKDF2 hash; it is never stored as plaintext.
 */
export async function getAdminCredentials(env) {
  const kv = requireKV(env);
  const existing = await kv.get(ADMIN_CREDENTIALS_KEY, 'json');
  if (isValidCredentialRecord(existing)) return existing;
  if (existing !== null && existing !== undefined && !isLegacyCredentialRecord(existing)) {
    const error = new Error('Admin credential record is invalid.');
    error.code = 'ADMIN_CREDENTIALS_INVALID';
    throw error;
  }

  // First login seeds the default password. A legacy password record is migrated
  // to the requested default and new session key without touching shop data.
  const record = await createDefaultCredentialRecord();
  await kv.put(ADMIN_CREDENTIALS_KEY, JSON.stringify(record));
  return record;
}

export async function verifyAdminPassword(password, credentials) {
  if (typeof password !== 'string' || !isValidCredentialRecord(credentials)) return false;
  const candidate = await derivePasswordHash(password, credentials.salt, credentials.iterations);
  return constantTimeEqual(candidate, credentials.passwordHash);
}

function readCookie(request, name) {
  const cookieHeader = request.headers.get('Cookie') || '';
  for (const item of cookieHeader.split(';')) {
    const [key, ...rest] = item.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return '';
}

export async function createSessionToken(env) {
  const kv = requireKV(env);
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  // A fresh random key per session avoids KV's cached missing/old credential lookups.
  const sessionId = toHex(crypto.getRandomValues(new Uint8Array(32)));
  await kv.put(
    `${ADMIN_SESSION_KEY_PREFIX}${sessionId}`,
    JSON.stringify({ version: 1, expiresAt }),
    { expirationTtl: SESSION_SECONDS + 60 }
  );
  return `${expiresAt}.${sessionId}`;
}

export async function isAdminRequest(request, env) {
  const token = readCookie(request, COOKIE_NAME);
  const separator = token.indexOf('.');
  if (separator < 1 || separator !== token.lastIndexOf('.')) return false;
  const expiresAt = Number(token.slice(0, separator));
  const sessionId = token.slice(separator + 1);
  if (!Number.isFinite(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) return false;
  if (!/^[0-9a-f]{64}$/i.test(sessionId)) return false;

  try {
    const kv = requireKV(env);
    const session = await kv.get(`${ADMIN_SESSION_KEY_PREFIX}${sessionId}`, 'json');
    return !!session && session.version === 1 && Number(session.expiresAt) === expiresAt && expiresAt > Math.floor(Date.now() / 1000);
  } catch (_) {
    return false;
  }
}

export function sessionCookie(request, token) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE_NAME}=${token}; HttpOnly; Path=/api; Max-Age=${SESSION_SECONDS}; SameSite=Strict${secure}`;
}

export function clearSessionCookie(request) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE_NAME}=; HttpOnly; Path=/api; Max-Age=0; SameSite=Strict${secure}`;
}
