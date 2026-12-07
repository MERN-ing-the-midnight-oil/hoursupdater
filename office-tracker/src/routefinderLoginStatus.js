import { ROUTEFINDER_CLIENT } from './routefinderSession.js';

export const WAYFINDER_SIGN_IN = 'Sign in with your Wayfinder login to use this.';

export function needsWayfinderSignIn(message) {
  const text = String(message || '');
  return /not connected/i.test(text) || text.includes('Wayfinder login');
}

// The board can show the user name. The password stays out of the page.
export function loginStatus(login, saved = false) {
  const user = String(login?.user || '').trim();
  const password = String(login?.password || '');
  const client = String(login?.client || ROUTEFINDER_CLIENT).trim() || ROUTEFINDER_CLIENT;
  if (!user || !password) return { connected: false, user: '', client, saved: false };
  return { connected: true, user, client, saved: Boolean(saved) };
}
