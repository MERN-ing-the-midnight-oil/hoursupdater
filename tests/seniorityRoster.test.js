import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SENIORITY_ROSTER,
  rosterForDriver,
  signupRoster,
  stampHireDates,
} from '../office-tracker/src/seniorityRoster.js';

test('the posted seniority list has every driver from the paper', () => {
  assert.equal(SENIORITY_ROSTER.length, 65);
  assert.deepEqual(
    SENIORITY_ROSTER.map((row) => row.seniority),
    Array.from({ length: 65 }, (_, index) => index + 1)
  );
  const bob = SENIORITY_ROSTER[0];
  assert.equal(bob.sheetName, 'Blakeslee, Bob');
  assert.equal(bob.hireDate, '1998-11-23');
  assert.equal(SENIORITY_ROSTER.at(-1).sheetName, 'Levin, Nick');
  assert.equal(SENIORITY_ROSTER.at(-1).hireDate, '2026-08-31');
  const nonBidding = SENIORITY_ROSTER.filter((row) => !row.bidding).map((row) => row.sheetName);
  assert.deepEqual(nonBidding, ['Lane, Tina', 'West, Jessica', 'Danielson, Christian', 'Martin, Ford']);
});

test('same-day hires keep the order written on the paper', () => {
  const august = SENIORITY_ROSTER.filter((row) => row.hireDate === '2023-08-31');
  assert.deepEqual(
    august.map((row) => [row.sheetName, row.tieBreak]),
    [
      ['Hakeman, Aaron', 1],
      ['Rose, Darryl', 2],
      ['Kaur, Iqbal', 3],
    ]
  );
  const signup = signupRoster();
  const names = signup.map((row) => row.sheetName);
  assert.ok(names.indexOf('Rose, Darryl') < names.indexOf('Kaur, Iqbal'));
  assert.equal(names.indexOf('Blakeslee, Bob'), 0);
  assert.equal(names.at(-1), 'Levin, Nick');
});

test('office names match the paper even when the spelling differs', () => {
  assert.equal(rosterForDriver({ name: 'Ahmed Kaker' }).hireDate, '2023-03-21');
  assert.equal(rosterForDriver({ name: 'Billa Inderjit' }).sheetName, 'Inderjit, Inderjit');
  assert.equal(rosterForDriver({ name: 'Jessika West' }).bidding, false);
  assert.equal(rosterForDriver({ name: 'Matt Peterson' }).hireDate, '2025-09-02');
  assert.equal(rosterForDriver({ name: 'charl' }), null);
});

test('overnight and mountain marks start from the posted signup sheet', () => {
  const byName = new Map(SENIORITY_ROSTER.map((row) => [row.sheetName, row]));
  assert.equal(byName.get('Blakeslee, Bob').overnight, true);
  assert.equal(byName.get('Blakeslee, Bob').mountain, true);
  assert.equal(SENIORITY_ROSTER.filter((row) => row.overnight).length, 1);
  for (const name of ['Vanderyacht, Becky', 'West, Jessica', 'de Vries, Johanna', 'Rodriguez-Aranzasti, Natalia']) {
    assert.equal(byName.get(name).mountain, true, name);
    assert.equal(byName.get(name).overnight, false, name);
  }
  for (const name of ['McAuley, Sheila', 'DeGraaff, Lisa', 'Tanner, Cydney', 'Cruikshank, Terri', 'Smoker, Rhys', 'Tulk, Scott', 'Levin, Nick']) {
    assert.equal(byName.get(name).mountain, false, name);
  }
});

test('stamping fills an empty hire date and leaves a saved date alone', () => {
  const state = {
    drivers: [
      { name: 'Bob Blakeslee' },
      { name: 'Darryl Rose' },
      { name: 'Iqbal Kaur', hire_date: '2024-01-02', tie_break: 9 },
      { name: 'charl' },
    ],
  };
  assert.equal(stampHireDates(state), true);
  assert.equal(state.drivers[0].hire_date, '1998-11-23');
  assert.equal(state.drivers[1].hire_date, '2023-08-31');
  assert.equal(state.drivers[1].tie_break, 2);
  assert.equal(state.drivers[2].hire_date, '2024-01-02');
  assert.equal(state.drivers[2].tie_break, 9);
  assert.equal(state.drivers[3].hire_date, undefined);
  assert.equal(stampHireDates(state), false);
});
