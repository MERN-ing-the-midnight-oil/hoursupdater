// The board can show the user name. The password stays on the server.
export function loginStatus(login, saved = false) {
  const user = String(login?.user || '').trim();
  const password = String(login?.password || '');
  const client = String(login?.client || 'bellinghamschools').trim() || 'bellinghamschools';
  if (!user || !password) return { connected: false, user: '', client, saved: false };
  return { connected: true, user, client, saved: Boolean(saved) };
}
