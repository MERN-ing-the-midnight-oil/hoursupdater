import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createVapidKeys, decryptWebPushBody, encryptWebPushBody, sendWebPush } from '../office-tracker/src/webPush.js';

function bytesToB64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

describe('web push', () => {
  it('round-trips a notification body', async () => {
    const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const clientJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
    const clientPub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
    const auth = crypto.getRandomValues(new Uint8Array(16));
    const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const localJwk = await crypto.subtle.exportKey('jwk', local.privateKey);
    const localPub = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const payload = JSON.stringify({ title: 'MeepleUp, LLC', body: 'RT 17 AM J.D. NOT RIDING' });
    const body = await encryptWebPushBody(payload, {
      keys: { p256dh: bytesToB64url(clientPub), auth: bytesToB64url(auth) },
    }, {
      localPublic: localPub,
      localPrivate: localJwk.d,
      salt,
    });
    const clear = await decryptWebPushBody(body, clientJwk, bytesToB64url(auth));
    assert.equal(clear, payload);
  });

  it('posts one encrypted notice and drops a dead subscription', async () => {
    const keys = await createVapidKeys();
    const client = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const clientPub = new Uint8Array(await crypto.subtle.exportKey('raw', client.publicKey));
    const calls = [];
    const result = await sendWebPush({
      subscription: {
        endpoint: 'https://push.example/send/1',
        keys: {
          p256dh: bytesToB64url(clientPub),
          auth: bytesToB64url(crypto.getRandomValues(new Uint8Array(16))),
        },
      },
      payload: { title: 'MeepleUp, LLC', body: 'RT 17 AM J.D. NOT RIDING' },
      publicKey: keys.publicKey,
      privateKey: keys.privateKey,
      fetchImpl: async (url, options) => {
        calls.push({ url, options });
        return { ok: false, status: 410 };
      },
    });
    assert.equal(result, 'gone');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].options.method, 'POST');
    assert.match(calls[0].options.headers.authorization, /^vapid t=/);
    assert.equal(calls[0].options.headers['content-encoding'], 'aes128gcm');
  });
});
