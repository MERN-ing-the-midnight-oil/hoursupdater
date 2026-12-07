import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loginStatus } from '../office-tracker/src/routefinderLogin.js';
import { WAYFINDER_SIGN_IN, needsWayfinderSignIn } from '../office-tracker/src/routefinderLoginStatus.js';

describe('Routefinder login status', () => {
  it('shows the office user name and leaves the password off the board', () => {
    const status = loginStatus({
      user: ' Training ',
      password: '1234',
      client: 'bellinghamschools',
    });
    assert.deepEqual(status, {
      connected: true,
      user: 'Training',
      client: 'bellinghamschools',
      saved: false,
    });
    assert.equal('password' in status, false);
  });

  it('stays disconnected until both the user and the password are present', () => {
    assert.equal(loginStatus({ user: 'Training', password: '' }).connected, false);
    assert.equal(loginStatus({ user: '', password: '1234' }).connected, false);
  });

  it('marks a sign-in saved on this computer so it can be signed out', () => {
    assert.equal(loginStatus({ user: 'Training', password: '1234' }, true).saved, true);
  });

  it('tells a signed-out person to sign in with their Wayfinder login', () => {
    assert.equal(needsWayfinderSignIn('Routefinder is not connected.'), true);
    assert.equal(needsWayfinderSignIn(WAYFINDER_SIGN_IN), true);
    assert.equal(needsWayfinderSignIn('The Routefinder login is in use. Try again in a minute.'), false);
    assert.equal(needsWayfinderSignIn('Student search is not available right now.'), false);
  });
});
