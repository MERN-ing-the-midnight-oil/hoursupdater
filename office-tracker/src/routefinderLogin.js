import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const loginPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data/routefinder-login.json');

function savedLogin(parsed) {
  const user = String(parsed?.user || '').trim();
  const password = String(parsed?.password || '');
  if (!user || !password) return null;
  return {
    user,
    password,
    client: String(parsed?.client || 'bellinghamschools').trim() || 'bellinghamschools',
    dbid: String(parsed?.dbid || '71').trim() || '71',
  };
}

export function readSavedLogin() {
  try {
    return savedLogin(JSON.parse(fs.readFileSync(loginPath, 'utf8')));
  } catch {
    return null;
  }
}

function officeLogin() {
  const user = String(process.env.TRANSFINDER_USER || '').trim();
  const password = String(process.env.TRANSFINDER_PASSWORD || '');
  if (!user || !password) return null;
  return {
    user,
    password,
    client: String(process.env.TRANSFINDER_CLIENT || 'bellinghamschools').trim() || 'bellinghamschools',
    dbid: String(process.env.TRANSFINDER_DBID || '71').trim() || '71',
  };
}

// A sign-in saved on this computer wins. Otherwise the office account in the environment is used.
export function activeLogin() {
  return readSavedLogin() || officeLogin();
}

// The board can show the user name. The password stays on the server.
export function loginStatus(login, saved = false) {
  const user = String(login?.user || '').trim();
  const password = String(login?.password || '');
  const client = String(login?.client || 'bellinghamschools').trim() || 'bellinghamschools';
  if (!user || !password) return { connected: false, user: '', client, saved: false };
  return { connected: true, user, client, saved: Boolean(saved) };
}

export function publicLogin() {
  const saved = readSavedLogin();
  if (saved) return loginStatus(saved, true);
  return loginStatus(officeLogin(), false);
}

export function saveLogin(login) {
  const next = savedLogin(login);
  if (!next) throw new Error('Enter the Routefinder user and password.');
  fs.mkdirSync(path.dirname(loginPath), { recursive: true });
  fs.writeFileSync(loginPath, `${JSON.stringify(next)}\n`, { mode: 0o600 });
  return loginStatus(next, true);
}

export function clearLogin() {
  fs.rmSync(loginPath, { force: true });
  return publicLogin();
}
