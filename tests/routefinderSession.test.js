import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { onRequestDelete, onRequestGet, onRequestPut } from '../functions/api/the-board/routefinder.js';
import {
  ROUTEFINDER_CLIENT,
  ROUTEFINDER_DBID,
  authFromRequest,
  clearLoginCookie,
  loginCookie,
  loginFromCookieHeader,
  routefinderAccount,
} from '../office-tracker/src/routefinderSession.js';

describe('Routefinder account', () => {
  it('fixes the district site and keeps the typed user and password', () => {
    assert.deepEqual(routefinderAccount(' Training ', 'p@ss word'), {
      user: 'Training',
      password: 'p@ss word',
      client: ROUTEFINDER_CLIENT,
      dbid: ROUTEFINDER_DBID,
    });
    assert.equal(ROUTEFINDER_CLIENT, 'bellinghamschools');
    assert.equal(ROUTEFINDER_DBID, '71');
  });

  it('stays empty until both the user and the password are typed', () => {
    assert.equal(routefinderAccount('Training', ''), null);
    assert.equal(routefinderAccount('', '1234'), null);
  });
});

describe('Routefinder browser sign-in', () => {
  it('hides the password in an HttpOnly cookie and reads it back', () => {
    const login = routefinderAccount('Training', 'a "secret"; password');
    const cookie = loginCookie(login);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /Secure/);
    assert.match(cookie, /Path=\/api\/the-board/);
    assert.equal(cookie.includes('a "secret"'), false);
    const header = `other=1; ${cookie.split(';')[0]}`;
    assert.deepEqual(loginFromCookieHeader(header), login);
  });

  it('ignores a broken cookie', () => {
    assert.equal(loginFromCookieHeader('routefinder=not-json'), null);
    assert.equal(loginFromCookieHeader(''), null);
  });

  it('clears the cookie on sign-out', () => {
    assert.match(clearLoginCookie(), /Max-Age=0/);
  });
});

describe('live Routefinder sign-in', () => {
  it('ignores Cloudflare secrets and stays disconnected until someone signs in', async () => {
    const response = await onRequestGet({
      request: new Request('https://teamster-time-changes.pages.dev/api/the-board/routefinder'),
      env: {
        TRANSFINDER_USER: 'from-cloudflare',
        TRANSFINDER_PASSWORD: 'secret',
        TRANSFINDER_CLIENT: 'other',
      },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      connected: false,
      user: '',
      client: 'bellinghamschools',
      saved: false,
    });
  });

  it('asks for a user and password before calling Routefinder', async () => {
    const response = await onRequestPut({
      request: new Request('https://teamster-time-changes.pages.dev/api/the-board/routefinder', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ user: 'Training', password: '' }),
      }),
    });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error, 'Enter the Routefinder user and password.');
  });

  it('forgets the cookie on sign-out', async () => {
    const response = await onRequestDelete();
    assert.equal(response.status, 200);
    assert.match(response.headers.get('set-cookie'), /Max-Age=0/);
    assert.equal((await response.json()).connected, false);
  });
});

describe('live Routefinder calls', () => {
  it('uses the typed sign-in from the cookie', () => {
    const login = routefinderAccount('Training', '1234');
    const request = new Request('https://teamster-time-changes.pages.dev/api/the-board/students', {
      headers: { cookie: loginCookie(login).split(';')[0] },
    });
    assert.deepEqual(authFromRequest(request), login);
    assert.deepEqual(authFromRequest(new Request('https://teamster-time-changes.pages.dev/api/the-board/trips')), {
      client: ROUTEFINDER_CLIENT,
      user: '',
      password: '',
      dbid: ROUTEFINDER_DBID,
    });
  });
});
