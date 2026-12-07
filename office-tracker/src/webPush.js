// Web Push (RFC 8291) with a VAPID signature. Uses Web Crypto so the Pages
// Function and the tests share one sender.

function bytesToB64url(bytes) {
  const list = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (const byte of list) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function b64urlToBytes(value) {
  const text = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = text + '='.repeat((4 - (text.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function subtle() {
  const crypto = globalThis.crypto;
  if (!crypto?.subtle || !crypto.getRandomValues) throw new Error('Web Crypto is not available.');
  return crypto;
}

async function hkdf(ikm, salt, info, length) {
  const key = await subtle().subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await subtle().subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info },
    key,
    length * 8
  );
  return new Uint8Array(bits);
}

function concat(parts) {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export async function createVapidKeys() {
  const pair = await subtle().subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
  const jwk = await subtle().subtle.exportKey('jwk', pair.privateKey);
  const raw = new Uint8Array(await subtle().subtle.exportKey('raw', pair.publicKey));
  return { publicKey: bytesToB64url(raw), privateKey: jwk.d };
}

async function importVapidPrivate(publicKey, privateKey) {
  const raw = b64urlToBytes(publicKey);
  if (raw.length !== 65 || raw[0] !== 4) throw new Error('The push key is not a P-256 public key.');
  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    d: privateKey,
    x: bytesToB64url(raw.subarray(1, 33)),
    y: bytesToB64url(raw.subarray(33, 65)),
  };
  return subtle().subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
}

async function vapidAuthorization({ endpoint, publicKey, privateKey, subject, exp }) {
  const audience = new URL(endpoint).origin;
  const header = bytesToB64url(new TextEncoder().encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const payload = bytesToB64url(
    new TextEncoder().encode(JSON.stringify({ aud: audience, exp, sub: subject }))
  );
  const data = new TextEncoder().encode(`${header}.${payload}`);
  const key = await importVapidPrivate(publicKey, privateKey);
  const signature = new Uint8Array(await subtle().subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, data));
  return `vapid t=${header}.${payload}.${bytesToB64url(signature)}, k=${publicKey}`;
}

function unpadRecord(bytes) {
  let end = bytes.length;
  while (end > 0 && bytes[end - 1] === 0) end -= 1;
  if (end < 1 || bytes[end - 1] !== 2) throw new Error('The push message padding is wrong.');
  return bytes.subarray(0, end - 1);
}

export async function encryptWebPushBody(plaintext, subscription, { localPublic, localPrivate, salt }) {
  const clientPub = b64urlToBytes(subscription?.keys?.p256dh);
  const auth = b64urlToBytes(subscription?.keys?.auth);
  const serverPub = localPublic instanceof Uint8Array ? localPublic : b64urlToBytes(localPublic);
  const clientKey = await subtle().subtle.importKey('raw', clientPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const localKey = await subtle().subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      d: typeof localPrivate === 'string' ? localPrivate : bytesToB64url(localPrivate),
      x: bytesToB64url(serverPub.subarray(1, 33)),
      y: bytesToB64url(serverPub.subarray(33, 65)),
    },
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits']
  );
  const shared = new Uint8Array(await subtle().subtle.deriveBits({ name: 'ECDH', public: clientKey }, localKey, 256));
  const keyInfo = concat([new TextEncoder().encode('WebPush: info\0'), clientPub, serverPub]);
  const ikm = await hkdf(shared, auth, keyInfo, 32);
  const saltBytes = salt instanceof Uint8Array ? salt : b64urlToBytes(salt);
  const cek = await hkdf(ikm, saltBytes, new TextEncoder().encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(ikm, saltBytes, new TextEncoder().encode('Content-Encoding: nonce\0'), 12);
  const record = concat([new TextEncoder().encode(plaintext), new Uint8Array([2])]);
  const aes = await subtle().subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cipher = new Uint8Array(await subtle().subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, record));
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096);
  return concat([saltBytes, rs, new Uint8Array([serverPub.length]), serverPub, cipher]);
}

export async function decryptWebPushBody(body, clientPrivateJwk, authSecret) {
  const bytes = body instanceof Uint8Array ? body : new Uint8Array(body);
  const salt = bytes.subarray(0, 16);
  const idLen = bytes[20];
  const serverPub = bytes.subarray(21, 21 + idLen);
  const cipher = bytes.subarray(21 + idLen);
  const clientKey = await subtle().subtle.importKey('jwk', clientPrivateJwk, { name: 'ECDH', namedCurve: 'P-256' }, false, [
    'deriveBits',
  ]);
  const serverKey = await subtle().subtle.importKey('raw', serverPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await subtle().subtle.deriveBits({ name: 'ECDH', public: serverKey }, clientKey, 256));
  const clientPub = b64urlToBytes(clientPrivateJwk.x).length
    ? concat([new Uint8Array([4]), b64urlToBytes(clientPrivateJwk.x), b64urlToBytes(clientPrivateJwk.y)])
    : new Uint8Array();
  const keyInfo = concat([new TextEncoder().encode('WebPush: info\0'), clientPub, serverPub]);
  const ikm = await hkdf(shared, b64urlToBytes(authSecret), keyInfo, 32);
  const cek = await hkdf(ikm, salt, new TextEncoder().encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(ikm, salt, new TextEncoder().encode('Content-Encoding: nonce\0'), 12);
  const aes = await subtle().subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const clear = new Uint8Array(await subtle().subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aes, cipher));
  return new TextDecoder().decode(unpadRecord(clear));
}

async function ephemeralEcdh() {
  const pair = await subtle().subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const jwk = await subtle().subtle.exportKey('jwk', pair.privateKey);
  const raw = new Uint8Array(await subtle().subtle.exportKey('raw', pair.publicKey));
  return { localPublic: raw, localPrivate: jwk.d };
}

export async function sendWebPush({
  subscription,
  payload,
  publicKey,
  privateKey,
  subject = 'https://teamster-time-changes.pages.dev',
  fetchImpl = globalThis.fetch,
  ttl = 60 * 60 * 4,
  urgency = 'normal',
} = {}) {
  const endpoint = String(subscription?.endpoint || '');
  if (!endpoint || !publicKey || !privateKey) return 'skipped';
  const { localPublic, localPrivate } = await ephemeralEcdh();
  const salt = subtle().getRandomValues(new Uint8Array(16));
  const body = await encryptWebPushBody(typeof payload === 'string' ? payload : JSON.stringify(payload), subscription, {
    localPublic,
    localPrivate,
    salt,
  });
  const exp = Math.floor(Date.now() / 1000) + 12 * 60 * 60;
  const authorization = await vapidAuthorization({ endpoint, publicKey, privateKey, subject, exp });
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      authorization,
      'content-encoding': 'aes128gcm',
      'content-type': 'application/octet-stream',
      ttl: String(ttl),
      urgency: urgency || 'normal',
    },
    body,
  });
  if (response.status === 404 || response.status === 410) return 'gone';
  if (!response.ok) return 'skipped';
  return 'sent';
}
