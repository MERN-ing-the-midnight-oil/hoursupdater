import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

function fileFor(dir) {
  return path.join(dir, 'hallway-board.json');
}

async function readFileStore(dir) {
  try {
    const parsed = JSON.parse(await readFile(fileFor(dir), 'utf8'));
    return {
      snapshot: parsed?.snapshot || null,
      watch: parsed?.watch || null,
      subscriptions: Array.isArray(parsed?.subscriptions) ? parsed.subscriptions : [],
    };
  } catch (error) {
    if (error?.code === 'ENOENT') return { snapshot: null, subscriptions: [] };
    throw error;
  }
}

async function writeFileStore(dir, data) {
  await mkdir(dir, { recursive: true });
  await writeFile(fileFor(dir), `${JSON.stringify(data, null, 2)}\n`);
}

export function fileHallwayStore(dir) {
  return {
    async readSnapshot() {
      return (await readFileStore(dir)).snapshot;
    },
    async writeSnapshot(next) {
      const current = await readFileStore(dir);
      current.snapshot = next;
      await writeFileStore(dir, current);
    },
    async readWatch() {
      return (await readFileStore(dir)).watch;
    },
    async writeWatch(next) {
      const current = await readFileStore(dir);
      current.watch = next;
      await writeFileStore(dir, current);
    },
    async listSubscriptions() {
      return (await readFileStore(dir)).subscriptions;
    },
    async saveSubscription(entry) {
      const current = await readFileStore(dir);
      current.subscriptions = current.subscriptions.filter((row) => row.endpoint !== entry.endpoint);
      current.subscriptions.push(entry);
      await writeFileStore(dir, current);
    },
    async deleteSubscription(endpoint) {
      const current = await readFileStore(dir);
      current.subscriptions = current.subscriptions.filter((row) => row.endpoint !== endpoint);
      await writeFileStore(dir, current);
    },
  };
}
