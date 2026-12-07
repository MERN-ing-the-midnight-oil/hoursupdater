import {
  buildHallwaySnapshot,
  hallwayPasswordOk,
  hallwayPublishAllowed,
  normalizeHallwaySubscription,
} from './hallwaySnapshot.js';
import { publishHallway } from './hallwayStore.js';

const HALLWAY_ORIGINS = new Set([
  'https://mern-ing-the-midnight-oil.github.io',
  'http://localhost:3848',
  'http://127.0.0.1:3848',
  'http://localhost:3847',
  'http://127.0.0.1:3847',
]);

export function hallwayCors(origin) {
  const allow = HALLWAY_ORIGINS.has(origin) ? origin : 'https://mern-ing-the-midnight-oil.github.io';
  return {
    'access-control-allow-origin': allow,
    'access-control-allow-headers': 'content-type, x-teamster-pass, x-hallway-secret',
    'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
    vary: 'Origin',
  };
}

export function hallwayRead(snapshot, pass) {
  if (!hallwayPasswordOk(pass)) return { status: 401, body: { error: 'That password is not right.' } };
  return { status: 200, body: { snapshot: snapshot || null } };
}

export async function hallwayWrite(store, { secret, expected, payload, send }) {
  if (!expected) return { status: 503, body: { error: 'Hallway publishing is not configured.' } };
  if (!hallwayPublishAllowed(secret, expected)) {
    return { status: 401, body: { error: 'The office key was not accepted.' } };
  }
  let snapshot;
  try {
    snapshot = buildHallwaySnapshot(payload);
  } catch (error) {
    return { status: 400, body: { error: error.message || 'That board could not be published.' } };
  }
  const result = await publishHallway(store, snapshot, send);
  return { status: 200, body: result };
}

export async function hallwaySaveAlert(store, pass, payload) {
  if (!hallwayPasswordOk(pass)) return { status: 401, body: { error: 'That password is not right.' } };
  try {
    const entry = normalizeHallwaySubscription(payload);
    await store.saveSubscription(entry);
    return { status: 200, body: { route: entry.route, strength: entry.strength } };
  } catch (error) {
    return { status: 400, body: { error: error.message || 'That alert could not be saved.' } };
  }
}

export async function hallwayRemoveAlert(store, pass, payload) {
  if (!hallwayPasswordOk(pass)) return { status: 401, body: { error: 'That password is not right.' } };
  const endpoint = String(payload?.endpoint || '').trim();
  if (!endpoint.startsWith('https://')) {
    return { status: 400, body: { error: 'That alert signup is missing a push address.' } };
  }
  await store.deleteSubscription(endpoint);
  return { status: 200, body: { ok: true } };
}
