import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const FILE = 'late-routes-download.json';

export function lateDownloadPath(dir) {
  return path.join(dir, FILE);
}

function isoDate(value) {
  const text = String(value || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
}

export async function readLateDownload(dir) {
  try {
    const parsed = JSON.parse(await readFile(lateDownloadPath(dir), 'utf8'));
    return { date: isoDate(parsed?.date) };
  } catch {
    return { date: '' };
  }
}

export async function writeLateDownload(dir, date) {
  const iso = isoDate(date);
  if (!iso) throw new Error('That school day is not a date.');
  await mkdir(dir, { recursive: true });
  const body = { date: iso };
  await writeFile(lateDownloadPath(dir), `${JSON.stringify(body)}\n`);
  return body;
}
