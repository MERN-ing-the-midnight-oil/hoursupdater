import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { writeLateRoutesSnapshot } from '../office-tracker/src/lateRoutesPublish.js';

const savedDay = {
  note: '',
  routes: [
    {
      route: '12',
      portion: 'AM',
      bus: '214',
      watched: true,
      stops: [{ school: 'LOW', kind: 'school', scheduled: 7 * 60 + 40, minutesLate: 26 }],
    },
  ],
};

describe('late routes publish snapshot', () => {
  it('writes scored school days the page can open', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'late-routes-'));
    try {
      const result = await writeLateRoutesSnapshot(dir, {
        savedDays: { '2026-12-09': savedDay },
        schoolDays: ['2026-12-09'],
        today: '2026-12-10',
        earlyRelease: () => false,
      });
      const report = JSON.parse(await fs.readFile(result.file, 'utf8'));
      const lowell = report.days[0].schools.find((school) => school.code === 'LOW');
      assert.equal(result.scored, 1);
      assert.equal(result.newest, '2026-12-09');
      assert.equal(lowell.am[0].route, '12');
      assert.equal(lowell.am[0].bus, '214');
      assert.equal(lowell.name, 'Lowell');
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('refuses to publish a report with no arrivals', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'late-routes-'));
    try {
      await assert.rejects(
        () => writeLateRoutesSnapshot(dir, { savedDays: {}, schoolDays: [], today: '2026-12-10' }),
        /no saved school days/
      );
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});
