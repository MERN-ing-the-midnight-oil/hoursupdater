import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { normalizeOptIn } from './routeTextAlerts.js';

function fileFor(dir) {
  return path.join(dir, 'route-text-opt-ins.json');
}

export async function readRouteTextOptIns(dir) {
  try {
    const raw = await readFile(fileFor(dir), 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.optIns) ? parsed.optIns : [];
  } catch (error) {
    if (error?.code === 'ENOENT') return [];
    throw error;
  }
}

export async function saveRouteTextOptIn(dir, entry, assignments) {
  const next = normalizeOptIn(entry, assignments);
  const optIns = await readRouteTextOptIns(dir);
  const kept = optIns.filter((row) => String(row?.driver || '').toLowerCase() !== next.driver.toLowerCase());
  const saved = [...kept, next];
  await mkdir(dir, { recursive: true });
  await writeFile(fileFor(dir), `${JSON.stringify({ optIns: saved }, null, 2)}\n`);
  return saved;
}
