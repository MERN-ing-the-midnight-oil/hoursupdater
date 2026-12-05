// Bellingham's Routefinder site. The user types the account on Dispatch Dash.
export const ROUTEFINDER_CLIENT = 'bellinghamschools';
export const ROUTEFINDER_DBID = '71';

const COOKIE = 'routefinder';
const MONTH = 30 * 24 * 60 * 60;

export function routefinderAccount(user, password) {
  const name = String(user || '').trim();
  const secret = String(password || '');
  if (!name || !secret) return null;
  return {
    user: name,
    password: secret,
    client: ROUTEFINDER_CLIENT,
    dbid: ROUTEFINDER_DBID,
  };
}

function readCookie(header, name) {
  const parts = String(header || '').split(';');
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() !== name) continue;
    return part.slice(eq + 1).trim();
  }
  return '';
}

// The password stays in an HttpOnly cookie. JavaScript on the page cannot read it.
export function loginFromCookieHeader(header) {
  const raw = readCookie(header, COOKIE);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw));
    return routefinderAccount(parsed?.user, parsed?.password);
  } catch {
    return null;
  }
}

export function authFromRequest(request) {
  return loginFromCookieHeader(request?.headers?.get?.('cookie') || '') || {
    client: ROUTEFINDER_CLIENT,
    user: '',
    password: '',
    dbid: ROUTEFINDER_DBID,
  };
}

function cookieHeader(value, maxAge) {
  return `${COOKIE}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/api/the-board; Max-Age=${maxAge}`;
}

export function loginCookie(login) {
  const value = encodeURIComponent(JSON.stringify({
    user: login.user,
    password: login.password,
  }));
  return cookieHeader(value, MONTH);
}

export function clearLoginCookie() {
  return cookieHeader('', 0);
}
