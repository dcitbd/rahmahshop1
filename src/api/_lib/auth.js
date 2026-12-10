const COOKIE_NAME = 'rahmah_admin_session';
const SESSION_SECONDS = 12 * 60 * 60;
const PASSWORD_ITERATIONS = 210000;
const PASSWORD_SALT_HEX = '426243db14648adc1d1a535173840e5f';
const PASSWORD_HASH_HEX = 'a02e1340cb198bf28ecde0bf0b6e1c35612d8772fb67b5378754ab8c97f0cd03';
// Server-side signing material. Keep the source repository private.
const SESSION_SIGNING_SECRET = '041ec096e6ba635ef7ceb7d66e78cf36e114e330101d7de1044147300ca1b648';
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  let diff = a.length ^ b.length;
  const maxLength = Math.max(a.length, b.length);
  for (let i = 0; i < maxLength; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function toBase64Url(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < view.length; i++) binary += String.fromCharCode(view[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch (_) {
    return null;
  }
}

async function derivePasswordHash(password) {
  const salt = new Uint8Array(PASSWORD_SALT_HEX.match(/.{2}/g).map((byte) => parseInt(byte, 16)));
  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PASSWORD_ITERATIONS },
    keyMaterial,
    256
  );
  return toHex(bits);
}

async function getSessionSigningKey() {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(SESSION_SIGNING_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

function readCookie(request, name) {
  const cookieHeader = request.headers.get('Cookie') || '';
  for (const item of cookieHeader.split(';')) {
    const [key, ...rest] = item.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return '';
}

// The default password is stored as a fixed PBKDF2 hash in Worker code.
// Login and session validation do not read or write Cloudflare KV.
export async function verifyAdminPassword(password) {
  if (typeof password !== 'string' || !password) return false;
  const candidate = await derivePasswordHash(password);
  return constantTimeEqual(candidate, PASSWORD_HASH_HEX);
}

export async function createSessionToken() {
  const payload = {
    version: 1,
    expiresAt: Math.floor(Date.now() / 1000) + SESSION_SECONDS,
    nonce: toBase64Url(crypto.getRandomValues(new Uint8Array(16)))
  };
  const payloadPart = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await getSessionSigningKey();
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadPart));
  return `${payloadPart}.${toBase64Url(signature)}`;
}

export async function isAdminRequest(request) {
  const token = readCookie(request, COOKIE_NAME);
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return false;

  const signature = fromBase64Url(parts[1]);
  const payloadBytes = fromBase64Url(parts[0]);
  if (!signature || !payloadBytes) return false;

  try {
    const key = await getSessionSigningKey();
    const signatureValid = await crypto.subtle.verify('HMAC', key, signature, encoder.encode(parts[0]));
    if (!signatureValid) return false;

    const payload = JSON.parse(decoder.decode(payloadBytes));
    const now = Math.floor(Date.now() / 1000);
    return payload?.version === 1 &&
      Number.isFinite(payload.expiresAt) && payload.expiresAt > now &&
      typeof payload.nonce === 'string' && payload.nonce.length >= 20;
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
