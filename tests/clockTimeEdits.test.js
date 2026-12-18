import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clockScheduleChanges,
  normalizeClockTimeEdits,
  recordClockTimeEdit,
} from '../office-tracker/src/clockTimeEdits.js';
import { setupProfile, updateStartingSchedule } from '../employee-tracker/web/engine.js';
import { getCurrentProfile, saveProfile } from '../employee-tracker/web/store.js';

const at = '2026-12-17T20:07:00.000Z';
const rachel = { id: 'user-1', name: 'Rachel Smith' };

function memoryStorage() {
  const data = {};
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = String(value);
    },
  };
}

const before = {
  name: '104',
  driver: 'Alex Driver',
  startDate: '2026-09-08',
  runs: { AM: '6:30-8:15', PM: '14:00-16:30' },
};

test('a clock-time edit lists only the fields that changed', () => {
  assert.deepEqual(clockScheduleChanges(before, before), []);
  assert.deepEqual(
    clockScheduleChanges(before, {
      ...before,
      driver: 'alex driver',
      runs: { AM: '6:45-8:15', PM: '14:00-16:30' },
    }),
    [{ label: 'AM', before: '6:30-8:15', after: '6:45-8:15' }]
  );
  const moved = clockScheduleChanges(before, {
    name: '105',
    driver: 'Sam Office',
    startDate: '2026-09-09',
    runs: { AM: '6:30-8:15', MIDDAY: '11:00-12:00', PM: '14:00-16:30' },
  });
  assert.deepEqual(
    moved.map((change) => change.label),
    ['Route number', 'Driver', 'Started on', 'Midday']
  );
});

test('saving an edit records the note and who made it', () => {
  const changes = clockScheduleChanges(before, {
    ...before,
    runs: { ...before.runs, AM: '6:45-8:15' },
  });
  assert.throws(() => recordClockTimeEdit([], { account: rachel, note: '  ', changes, at }), /Leave a note/);
  assert.throws(
    () => recordClockTimeEdit([], { account: null, typedName: '', note: 'Typo', changes, at }),
    /Enter your name/
  );
  const saved = recordClockTimeEdit([], {
    account: rachel,
    typedName: 'Someone Else',
    note: '  Typo in the AM start  ',
    changes,
    at,
  });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].action, 'change');
  assert.equal(saved[0].by, 'Rachel Smith');
  assert.equal(saved[0].by_user_id, 'user-1');
  assert.equal(saved[0].note, 'Typo in the AM start');
  assert.equal(saved[0].at, at);
  assert.deepEqual(saved[0].changes, [{ label: 'AM', before: '6:30-8:15', after: '6:45-8:15' }]);
  assert.deepEqual(recordClockTimeEdit(saved, { account: rachel, note: 'No diff', changes: [], at }), saved);
});

test('a stored edit keeps its note and drops a blank one', () => {
  const kept = normalizeClockTimeEdits([
    {
      action: 'change',
      note: 'Typo',
      by: 'Rachel Smith',
      by_user_id: 'user-1',
      at,
      changes: [{ label: 'AM', before: '6:30-8:15', after: '6:45-8:15' }],
    },
    { action: 'change', note: '   ', by: 'Rachel Smith', at, changes: [{ label: 'AM', before: 'a', after: 'b' }] },
  ]);
  assert.equal(kept.length, 1);
  assert.equal(kept[0].note, 'Typo');
});

test('correcting the starting schedule keeps earlier edit records', () => {
  const storage = memoryStorage();
  setupProfile(
    {
      name: '104',
      start_date: '2026-09-08',
      am_in: '06:30',
      am_out: '08:15',
    },
    storage
  );
  const profile = getCurrentProfile(storage);
  profile.clock_time_edits = recordClockTimeEdit([], {
    account: rachel,
    note: 'Typo in the AM start',
    changes: [{ label: 'AM', before: '6:20-8:15', after: '6:30-8:15' }],
    at,
  });
  saveProfile(profile, storage);
  updateStartingSchedule(
    {
      name: '104',
      start_date: '2026-09-08',
      am_in: '06:45',
      am_out: '08:15',
    },
    storage
  );
  const next = getCurrentProfile(storage);
  assert.equal(next.clock_time_edits[0].note, 'Typo in the AM start');
  assert.equal(next.changeLog.find((entry) => entry.segment === 'AM').new_time, '6:45-8:15');
});
