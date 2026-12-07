import { hallwayCors } from '../../../office-tracker/src/hallwayApi.js';
import { kvHallwayStore } from '../../../office-tracker/src/hallwayStore.js';
import { sendWebPush } from '../../../office-tracker/src/webPush.js';

export function hallwayJson(request, body, status = 200) {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...hallwayCors(request.headers.get('origin') || ''),
    },
  });
}

export function hallwayStore(env) {
  const kv = env?.HALLWAY_BOARD || env?.TIMECARD_CAPTURE;
  return kv ? kvHallwayStore(kv) : null;
}

export function hallwaySender(env) {
  return (notice) =>
    sendWebPush({
      subscription: notice.subscription,
      payload: { title: notice.title, body: notice.body, strength: notice.strength || 'normal' },
      urgency: notice.urgency || 'normal',
      publicKey: env?.HALLWAY_VAPID_PUBLIC_KEY || '',
      privateKey: env?.HALLWAY_VAPID_PRIVATE_KEY || '',
      subject: env?.HALLWAY_VAPID_SUBJECT || 'https://teamster-time-changes.pages.dev',
    });
}

export function passFrom(request) {
  return request.headers.get('x-teamster-pass') || '';
}
