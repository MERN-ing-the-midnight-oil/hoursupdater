import { hallwayRemoveAlert, hallwaySaveAlert } from '../../../office-tracker/src/hallwayApi.js';
import { hallwayJson, hallwayStore, passFrom } from './_hallway.js';

async function bodyOf(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

export function onRequestOptions(context) {
  return hallwayJson(context.request, null, 204);
}

export async function onRequestPost(context) {
  const store = hallwayStore(context.env);
  if (!store) return hallwayJson(context.request, { error: 'Alerts are not available from this page yet.' }, 503);
  const result = await hallwaySaveAlert(store, passFrom(context.request), await bodyOf(context.request));
  return hallwayJson(context.request, result.body, result.status);
}

export async function onRequestDelete(context) {
  const store = hallwayStore(context.env);
  if (!store) return hallwayJson(context.request, { error: 'Alerts are not available from this page yet.' }, 503);
  const result = await hallwayRemoveAlert(store, passFrom(context.request), await bodyOf(context.request));
  return hallwayJson(context.request, result.body, result.status);
}
