import { checkLogin, clearTripCache, endSession } from '../../../office-tracker/src/routefinderBoard.js';
import { loginStatus, needsWayfinderSignIn } from '../../../office-tracker/src/routefinderLoginStatus.js';
import {
  clearLoginCookie,
  loginCookie,
  loginFromCookieHeader,
  routefinderAccount,
} from '../../../office-tracker/src/routefinderSession.js';

function json(body, status = 200, setCookie = '') {
  const headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  if (setCookie) headers['set-cookie'] = setCookie;
  return new Response(JSON.stringify(body), { status, headers });
}

export async function onRequestGet(context) {
  const login = loginFromCookieHeader(context.request.headers.get('cookie'));
  return json(login ? loginStatus(login, true) : loginStatus(null));
}

export async function onRequestPut(context) {
  let body = {};
  try {
    body = await context.request.json();
  } catch {
    body = {};
  }
  const login = routefinderAccount(body?.user, body?.password);
  if (!login) return json({ error: 'Enter the Routefinder user and password.' }, 400);
  try {
    await endSession();
    clearTripCache();
    await checkLogin(login);
    return json(loginStatus(login, true), 200, loginCookie(login));
  } catch (error) {
    const message = error?.message || 'That Routefinder sign-in was not accepted.';
    const status = /not accepted|in use/.test(message) || needsWayfinderSignIn(message) ? 401 : 502;
    return json({ error: message }, status);
  }
}

export async function onRequestDelete() {
  await endSession();
  clearTripCache();
  return json(loginStatus(null), 200, clearLoginCookie());
}
