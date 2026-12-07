import { advanceHallwayWatch, hallwayNoticesForItems } from './hallwaySnapshot.js';

export async function hallwaySubscriptionKey(endpoint) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(endpoint || '')));
  return `hallway-sub:${[...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

export function memoryHallwayStore(initial = {}) {
  let snapshot = initial.snapshot || null;
  let watch = initial.watch || null;
  let subscriptions = Array.isArray(initial.subscriptions) ? initial.subscriptions.map((row) => ({ ...row })) : [];
  return {
    async readSnapshot() {
      return snapshot ? structuredClone(snapshot) : null;
    },
    async writeSnapshot(next) {
      snapshot = structuredClone(next);
    },
    async readWatch() {
      return watch ? structuredClone(watch) : null;
    },
    async writeWatch(next) {
      watch = next ? structuredClone(next) : null;
    },
    async listSubscriptions() {
      return subscriptions.map((row) => ({ ...row, keys: { ...row.keys } }));
    },
    async saveSubscription(entry) {
      subscriptions = subscriptions.filter((row) => row.endpoint !== entry.endpoint);
      subscriptions.push({ ...entry, keys: { ...entry.keys } });
    },
    async deleteSubscription(endpoint) {
      subscriptions = subscriptions.filter((row) => row.endpoint !== endpoint);
    },
  };
}

export function kvHallwayStore(kv) {
  return {
    async readSnapshot() {
      return kv.get('hallway-snapshot', 'json');
    },
    async writeSnapshot(next) {
      await kv.put('hallway-snapshot', JSON.stringify(next));
    },
    async readWatch() {
      return kv.get('hallway-watch', 'json');
    },
    async writeWatch(next) {
      await kv.put('hallway-watch', JSON.stringify(next));
    },
    async listSubscriptions() {
      const rows = [];
      let cursor;
      do {
        const listed = await kv.list({ prefix: 'hallway-sub:', cursor });
        for (const key of listed.keys || []) {
          const row = await kv.get(key.name, 'json');
          if (row?.endpoint) rows.push(row);
        }
        cursor = listed.list_complete ? '' : listed.cursor;
      } while (cursor);
      return rows;
    },
    async saveSubscription(entry) {
      await kv.put(await hallwaySubscriptionKey(entry.endpoint), JSON.stringify(entry));
    },
    async deleteSubscription(endpoint) {
      await kv.delete(await hallwaySubscriptionKey(endpoint));
    },
  };
}

// The first publish only stores the board. A later item alerts after it has stayed up for five minutes.
export async function publishHallway(store, snapshot, send = async () => 'skipped') {
  const subscriptions = await store.listSubscriptions();
  const clock = Date.parse(snapshot?.publishedAt);
  const plan = advanceHallwayWatch(store.readWatch ? await store.readWatch() : null, snapshot, Number.isFinite(clock) ? clock : Date.now());
  const notices = hallwayNoticesForItems(plan.due, subscriptions);
  await store.writeSnapshot(snapshot);
  if (store.writeWatch) await store.writeWatch(plan.watch);
  let sent = 0;
  for (const notice of notices) {
    const result = await send(notice);
    if (result === 'gone') await store.deleteSubscription(notice.subscription.endpoint);
    else if (result === 'sent') sent += 1;
  }
  return { publishedAt: snapshot.publishedAt, sent, notices: notices.length };
}
