import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const FILE = 'wayfinder-trips.json';

export function habitTripCachePath(dir) {
  return path.join(dir, FILE);
}

// A saved catalog counts for the day it was read. Another day asks Wayfinder once.
export function habitTripsFromCache(saved, today) {
  if (!saved || saved.fetchedOn !== String(today || '')) return null;
  if (!Array.isArray(saved.trips) || !saved.trips.length) return null;
  return saved.trips;
}

export async function readHabitTripCache(dir) {
  try {
    return JSON.parse(await readFile(habitTripCachePath(dir), 'utf8'));
  } catch {
    return null;
  }
}

export async function writeHabitTripCache(dir, today, trips) {
  await mkdir(dir, { recursive: true });
  const body = { fetchedOn: String(today || ''), trips: Array.isArray(trips) ? trips : [] };
  await writeFile(habitTripCachePath(dir), `${JSON.stringify(body)}\n`);
  return body;
}
