import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import express from 'express';
import { habitCalendar } from '../office-tracker/src/driverHabits.js';
import { readLateDownload, writeLateDownload } from '../office-tracker/src/lateRoutesDownload.js';
import { prepareLateRoutes, registerLateRoutes } from '../office-tracker/src/lateRoutesHttp.js';
import { WAYFINDER_SIGN_IN } from '../office-tracker/src/routefinderLoginStatus.js';

const MORNING = new Date('2026-12-10T18:00:00.000Z');
const EVENING = new Date('2026-12-11T01:00:00.000Z');
const TODAY = '2026-12-10';

function memoryStore(days = {}) {
  const saved = { days: { ...days } };
  return {
    async read() {
      return { days: saved.days };
    },
    async saveDay(date, day) {
      saved.days[date] = day;
      return day;
    },
  };
}

describe('late stop download', () => {
  it('remembers the school day that was already downloaded', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'late-download-'));
    try {
      assert.equal((await readLateDownload(dir)).date, '');
      await writeLateDownload(dir, TODAY);
      assert.equal((await readLateDownload(dir)).date, TODAY);
      await assert.rejects(() => writeLateDownload(dir, 'tomorrow'), /not a date/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('does not call Wayfinder in the morning or after the evening pass is saved', async () => {
    const calendar = habitCalendar(TODAY);
    assert.equal(calendar.schoolDays.includes(TODAY), true);
    let calls = 0;
    const collect = async () => {
      calls += 1;
    };
    const store = memoryStore();
    let mark = { date: '' };
    const shared = {
      store,
      today: TODAY,
      collect,
      readMark: async () => mark,
      writeMark: async (date) => {
        mark = { date };
      },
      signedIn: true,
    };
    const morning = await prepareLateRoutes({ ...shared, now: MORNING });
    assert.equal(calls, 0);
    assert.equal(morning.downloaded, undefined);
    assert.equal(morning.downloadError, undefined);

    const evening = await prepareLateRoutes({ ...shared, now: EVENING });
    assert.equal(calls, 1);
    assert.equal(evening.downloaded, TODAY);
    assert.equal(mark.date, TODAY);

    const saved = memoryStore({ [TODAY]: { note: '', routes: [] } });
    const collectSaved = async (target, date) => {
      calls += 1;
      await target.saveDay(date, { note: '', routes: [] });
    };
    calls = 0;
    mark = { date: '' };
    const first = await prepareLateRoutes({ ...shared, store: saved, collect: collectSaved, now: EVENING });
    assert.equal(calls, 1);
    assert.equal(first.downloaded, TODAY);
    assert.equal(first.days[0].date, TODAY);
    assert.equal(first.days[0].forAlert, false);
    const second = await prepareLateRoutes({ ...shared, store: saved, collect: collectSaved, now: EVENING });
    assert.equal(calls, 1);
    assert.equal(second.downloaded, undefined);
  });

  it('asks for the shared Wayfinder login without calling Wayfinder', async () => {
    let calls = 0;
    const report = await prepareLateRoutes({
      store: memoryStore(),
      today: TODAY,
      now: EVENING,
      collect: async () => {
        calls += 1;
      },
      readMark: async () => ({ date: '' }),
      writeMark: async () => {},
      signedIn: false,
    });
    assert.equal(calls, 0);
    assert.equal(report.downloadError, WAYFINDER_SIGN_IN);
  });

  it('downloads a missing evening once, even when two visitors open the page together', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'late-routes-http-'));
    let calls = 0;
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const app = express();
    registerLateRoutes(app, {
      dataDir: dir,
      pagePath: path.join(dir, 'missing.html'),
      now: () => EVENING,
      signedIn: () => true,
      collect: async (store, date) => {
        calls += 1;
        await gate;
        await store.saveDay(date, { note: '', routes: [] });
      },
    });
    const server = app.listen(0);
    try {
      await once(server, 'listening');
      const port = server.address().port;
      const first = fetch(`http://127.0.0.1:${port}/api/late-routes`);
      const second = fetch(`http://127.0.0.1:${port}/api/late-routes`);
      await new Promise((resolve) => setTimeout(resolve, 40));
      assert.equal(calls, 1);
      release();
      const [left, right] = await Promise.all([first, second]);
      assert.equal(left.status, 200);
      assert.equal(right.status, 200);
      const body = await left.json();
      assert.equal(body.downloaded, TODAY);
      assert.equal(body.today, TODAY);
      assert.equal((await readLateDownload(dir)).date, TODAY);
      const again = await fetch(`http://127.0.0.1:${port}/api/late-routes`);
      const repeat = await again.json();
      assert.equal(calls, 1);
      assert.equal(repeat.downloaded, undefined);
      assert.equal(repeat.days[0].forAlert, false);
    } finally {
      server.close();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
