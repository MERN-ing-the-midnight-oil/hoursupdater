import { hallwayRead, hallwayWrite } from '../../../office-tracker/src/hallwayApi.js';
import { hallwayJson, hallwaySender, hallwayStore, passFrom } from './_hallway.js';

export function onRequestOptions(context) {
  return hallwayJson(context.request, null, 204);
}

export async function onRequestGet(context) {
  const store = hallwayStore(context.env);
  if (!store) return hallwayJson(context.request, { error: 'The hallway board is not available from this page yet.' }, 503);
  const result = hallwayRead(await store.readSnapshot(), passFrom(context.request));
  return hallwayJson(context.request, result.body, result.status);
}

export async function onRequestPost(context) {
  const store = hallwayStore(context.env);
  if (!store) return hallwayJson(context.request, { error: 'The hallway board is not available from this page yet.' }, 503);
  let payload = {};
  try {
    payload = await context.request.json();
  } catch {
    payload = {};
  }
  const result = await hallwayWrite(store, {
    secret: context.request.headers.get('x-hallway-secret') || '',
    expected: context.env?.HALLWAY_PUBLISH_SECRET || '',
    payload,
    send: hallwaySender(context.env),
  });
  return hallwayJson(context.request, result.body, result.status);
}
