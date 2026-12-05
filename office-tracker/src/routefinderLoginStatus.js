import { ROUTEFINDER_CLIENT } from './routefinderSession.js';

// The board can show the user name. The password stays out of the page.
export function loginStatus(login, saved = false) {
  const user = String(login?.user || '').trim();
  const password = String(login?.password || '');
  const client = String(login?.client || ROUTEFINDER_CLIENT).trim() || ROUTEFINDER_CLIENT;
  if (!user || !password) return { connected: false, user: '', client, saved: false };
  return { connected: true, user, client, saved: Boolean(saved) };
}
