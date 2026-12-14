import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  availableDrivers,
  darkBusPills,
  minutesNow,
  noteSchoolVisits,
  sampleBoardPreview,
  studentCheckAlerts,
  studentChecksByRun,
  watchOutOfService,
} from '../office-tracker/src/theBoard.js';

describe('sample Dispatch Dash', () => {
  const when = new Date(2026, 11, 5, 11, 31);
  const preview = sampleBoardPreview(when);
  const now = minutesNow(when);

  it('fills the office lists with example people and keeps Routefinder notes marked as examples', () => {
    assert.ok(preview.absences.some((row) => row.name === 'Owen Price' && row.kind !== 'note'));
    assert.ok(preview.absences.some((row) => row.kind === 'note' && row.name === 'Gate code is on the clipboard.'));
    assert.ok(preview.absences.some((row) => row.kind === 'note' && /south doors/.test(row.name)));
    assert.deepEqual(
      preview.announcements.map((row) => row.text),
      [
        'Accident on I-5 North.',
        'The gate code has changed to 7111.',
        'Clock in 10 minutes early for icy windows.',
      ]
    );
    assert.deepEqual(
      preview.announcementTypes.map((row) => row.name),
      ['Traffic', 'Weather', 'Yard']
    );
    assert.ok(preview.outOfService.every((row) => String(row.note || '').startsWith('Example:')));
    assert.deepEqual(
      preview.outOfService.map((row) => row.usualBus).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
      ['2', '3', '5', '6', '7', '8', '9', '12', '14', '17', '18', '19', '21', '22', '25', '41', '47', '60']
    );
    assert.equal(preview.darkAlert.noise, false);
    assert.equal(preview.darkAlert.popup, true);
    assert.equal(preview.studentAlert.noise, false);
    assert.equal(preview.studentAlert.popup, true);
  });

  it('shows available drivers, a dark bus, and a student check from the example runs', () => {
    const day = '2026-12-05';
    const covered = watchOutOfService(preview.runs, preview.outOfService, {}, day);
    const schools = noteSchoolVisits(covered, now, preview.zones, preview.schoolVisitKeys);
    const available = availableDrivers(covered, now, preview.zones, schools, 5);
    assert.ok(available.some((row) => row.driver === 'Robin Hale' && row.location === 'Sehome'));
    assert.ok(available.some((row) => row.driver === 'Avery Cole'));
    const pills = darkBusPills(covered, now, preview.darkAlert.graceMinutes, []);
    assert.ok(pills.some((pill) => pill.route === '21' && pill.tone === 'dark'));
    assert.ok(pills.some((pill) => pill.route === '22' && pill.tone === 'on'));
    assert.ok(pills.some((pill) => pill.route === '23' && pill.tone === 'yellow'));
    const alerts = studentCheckAlerts(covered, now, preview.studentAlert.graceMinutes, {
      visits: preview.studentVisitKeys,
      departures: preview.studentDepartureKeys,
      returns: preview.studentReturns,
      checks: studentChecksByRun(covered, preview.inspections),
      inspectionsKnown: true,
    });
    assert.ok(alerts.some((alert) => alert.route === '21'));
    assert.ok(!alerts.some((alert) => alert.route === '24'));
  });
});
