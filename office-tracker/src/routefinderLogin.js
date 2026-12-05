import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loginStatus } from './routefinderLoginStatus.js';
import { routefinderAccount } from './routefinderSession.js';

export { loginStatus };

const loginPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data/routefinder-login.json');

function savedLogin(parsed) {
  return routefinderAccount(parsed?.user, parsed?.password);
}

export function readSavedLogin() {
  try {
    return savedLogin(JSON.parse(fs.readFileSync(loginPath, 'utf8')));
  } catch {
    return null;
  }
}

function officeLogin() {
  return routefinderAccount(process.env.TRANSFINDER_USER, process.env.TRANSFINDER_PASSWORD);
}

// A sign-in saved on this computer wins. Otherwise the office account in the environment is used.
export function activeLogin() {
  return readSavedLogin() || officeLogin();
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
