import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BELLINGHAM_SCHOOLS,
  arrivalIsLate,
  consistentLateMatches,
  isLateEvening,
  lateRouteTally,
  lateRoutesReport,
  pacificMinutes,
  shouldDownloadLateStops,
} from '../office-tracker/src/lateRoutes.js';

function day(routes) {
  return { note: '', routes };
}

describe('late route tallies', () => {
  it('records each route once, as minutes after that school Bell', () => {
    const tally = lateRouteTally(
      day([
        {
          route: '12',
          portion: 'AM',
          bus: '214',
          watched: true,
          stops: [
            { school: 'LOW', kind: 'school', status: 'late', scheduled: 7 * 60 + 40, minutesLate: 26 },
            { school: 'LOW', kind: 'school', status: 'late', scheduled: 7 * 60 + 40, minutesLate: 26 },
            { school: 'SHS', kind: 'school', status: 'on-time', scheduled: 8 * 60 + 20, minutesLate: 0 },
            { school: '', kind: 'yard', status: 'late', scheduled: 6 * 60 + 30, minutesLate: 12 },
          ],
        },
        {
          route: '3',
          portion: 'AM',
          watched: true,
          stops: [{ school: 'LOW', kind: 'school', status: 'late', scheduled: 7 * 60 + 30, minutesLate: 8 }],
        },
        {
          route: '4',
          portion: 'AM',
          watched: true,
          stops: [{ school: 'LOW', kind: 'school', status: 'early', scheduled: 7 * 60 + 40, minutesLate: 15 }],
        },
        {
          route: '79',
          portion: 'AM',
          watched: true,
          stops: [{ school: 'BLHS', kind: 'school', status: 'on-time', label: 'BLAINE HIGH SCHOOL', scheduled: 8 * 60 + 20, minutesLate: 0 }],
        },
        {
          route: '51',
          portion: 'PM',
          watched: true,
          stops: [{ school: 'LOW', kind: 'school', status: 'late', scheduled: 14 * 60 + 20, minutesLate: 20 }],
        },
        {
          route: '8',
          portion: 'MID',
          watched: true,
          stops: [{ school: 'LOW', kind: 'school', status: 'late' }],
        },
        {
          route: '9',
          portion: 'AM',
          watched: false,
          stops: [{ school: 'LOW', kind: 'school', status: 'late' }],
        },
      ])
    );
    const lowell = tally.find((school) => school.code === 'LOW');
    const sehome = tally.find((school) => school.code === 'SHS');
    assert.deepEqual(
      lowell.am.map((item) => item.route),
      ['3', '4', '12']
    );
    const routeTwelve = lowell.am.find((item) => item.route === '12');
    assert.equal(routeTwelve.minutesAfterBell, 6);
    assert.equal(routeTwelve.bus, '214');
    assert.deepEqual(routeTwelve.schools, ['Lowell', 'Sehome']);
    assert.equal(routeTwelve.arrived, 8 * 60 + 6);
    assert.equal(lowell.am.find((item) => item.route === '3').minutesAfterBell, -22);
    assert.deepEqual(
      lowell.pm.map((item) => [item.route, item.minutesAfterBell]),
      [['51', 10]]
    );
    assert.equal(sehome.am[0].minutesAfterBell, -10);
    assert.equal(sehome.level, 'high');
    assert.equal(lowell.level, 'elementary');
    assert.equal(tally.length, BELLINGHAM_SCHOOLS.length);
    assert.equal(tally.filter((school) => school.level === 'elementary').length, 14);
    assert.equal(tally.find((school) => school.code === 'BLHS'), undefined);
    assert.equal(tally.find((school) => school.name === 'Wade King').am.length, 0);
    const outside = lateRouteTally(
      day([
        { route: '79', portion: 'AM', watched: true, stops: [{ school: 'BLHS', kind: 'school', scheduled: 8 * 60, minutesLate: 40 }] },
        { route: '80', portion: 'AM', watched: true, stops: [{ school: 'IRE', kind: 'school', scheduled: 8 * 60, minutesLate: 40 }] },
        { route: '81', portion: 'AM', watched: true, stops: [{ school: 'SWHS', kind: 'school', scheduled: 8 * 60, minutesLate: 40 }] },
        { route: '68', portion: 'AM', watched: true, stops: [{ school: 'CORD', kind: 'school', scheduled: 8 * 60 + 6, minutesLate: 0 }] },
      ])
    );
    assert.equal(outside.find((school) => school.code === 'COR').am[0].route, '68');
    assert.equal(outside.some((school) => ['BLHS', 'IRE', 'SWHS', 'BPS', 'BMS'].includes(school.code)), false);
    const missed = lateRouteTally(
      day([{ route: '60', portion: 'PM', watched: true, stops: [{ school: 'KMS', kind: 'school', status: 'missed', scheduled: 15 * 60 + 52, minutesLate: null }] }])
    );
    assert.deepEqual(missed.find((school) => school.code === 'KMS').pm, []);
  });

  it('lists saved school days with the newest day first', () => {
    const report = lateRoutesReport({
      today: '2026-12-09',
      schoolDays: ['2026-12-08', '2026-12-09', '2026-12-10'],
      earlyRelease: (date) => date === '2026-12-03',
      savedDays: {
        '2026-12-08': day([
          { route: '12', portion: 'AM', watched: true, stops: [{ school: 'BHS', kind: 'school', status: 'on-time', scheduled: 8 * 60, minutesLate: 40 }] },
        ]),
        '2026-12-09': { note: 'no-gps', routes: [] },
        '2026-12-10': day([]),
      },
    });
    assert.deepEqual(
      report.days.map((day) => day.date),
      ['2026-12-09', '2026-12-08']
    );
    assert.equal(report.days[0].forAlert, false);
    assert.equal(report.days[1].forAlert, true);
    assert.equal(report.days[0].note, 'no-gps');
    assert.equal(report.bells.elementary.am, 8 * 60);
    assert.equal(report.bells.elementary.earlyPm, 12 * 60 + 20);
    const bellingham = report.days[1].schools.find((school) => school.code === 'BHS');
    assert.equal(bellingham.name, 'Bellingham High');
    assert.equal(bellingham.am[0].route, '12');
    assert.equal(bellingham.am[0].minutesAfterBell, 10);
    assert.equal(report.days[1].schools.length, BELLINGHAM_SCHOOLS.length);
  });

  it('treats the cutoff as the Bell plus the sensitivity, including the cutoff minute', () => {
    assert.equal(arrivalIsLate(-1, -1), true);
    assert.equal(arrivalIsLate(-1, 0), false);
    assert.equal(arrivalIsLate(0, 1), false);
    assert.equal(arrivalIsLate(1, 1), true);
    const stop = { school: 'LOW', kind: 'school', status: 'on-time', scheduled: 12 * 60, minutesLate: 24 };
    const early = lateRouteTally(day([{ route: '12', portion: 'PM', watched: true, stops: [stop] }]), { earlyRelease: true });
    assert.equal(early.find((school) => school.code === 'LOW').pm[0].minutesAfterBell, 4);
    const regular = lateRouteTally(day([{ route: '12', portion: 'PM', watched: true, stops: [{ ...stop, minutesLate: 26 }] }]));
    assert.equal(regular.find((school) => school.code === 'LOW').pm[0].minutesAfterBell, 12 * 60 + 26 - (14 * 60 + 30));
  });

  it('holds today out of the alert until the next school morning', () => {
    const arrival = (route, scheduled, minutesLate) => ({
      route,
      bus: '3',
      arrived: scheduled + minutesLate,
      scheduled,
      minutesLate,
    });
    const school = (am) => ({ code: 'SB', name: 'Silver Beach', level: 'elementary', am, pm: [] });
    const days = [
      { date: '2026-12-10', forAlert: false, schools: [school([arrival('51', 7 * 60 + 27, 12)])] },
      { date: '2026-12-09', forAlert: true, schools: [school([arrival('51', 7 * 60 + 27, 10)])] },
      { date: '2026-12-08', forAlert: true, schools: [school([arrival('51', 7 * 60 + 27, 10)])] },
      { date: '2026-12-07', forAlert: true, schools: [school([arrival('51', 7 * 60 + 27, 9)])] },
    ];
    const matches = consistentLateMatches(days, { minutes: 10, times: 3, limit: 5 });
    assert.equal(matches.length, 0);
    const nextMorning = consistentLateMatches(
      days.map((day) => ({ ...day, forAlert: day.date < '2026-12-11' })),
      { minutes: 10, times: 3, limit: 5 }
    );
    assert.equal(nextMorning.length, 1);
    assert.equal(nextMorning[0].route, '51');
    assert.equal(nextMorning[0].arrivals.length, 3);
    assert.deepEqual(
      nextMorning[0].arrivals.map((item) => item.date),
      ['2026-12-10', '2026-12-09', '2026-12-08']
    );
  });
});

describe('evening stop download', () => {
  it('starts at 5:00 p.m. Pacific and skips a day that was already saved', () => {
    const before = new Date('2026-12-11T00:59:00.000Z');
    const evening = new Date('2026-12-11T01:00:00.000Z');
    assert.equal(pacificMinutes(before), 16 * 60 + 59);
    assert.equal(isLateEvening(before), false);
    assert.equal(pacificMinutes(evening), 17 * 60);
    assert.equal(isLateEvening(evening), true);
    assert.equal(shouldDownloadLateStops({ schoolDay: true, evening: false, downloadedOn: '', today: '2026-12-10' }), false);
    assert.equal(shouldDownloadLateStops({ schoolDay: false, evening: true, downloadedOn: '', today: '2026-12-12' }), false);
    assert.equal(shouldDownloadLateStops({ schoolDay: true, evening: true, downloadedOn: '2026-12-10', today: '2026-12-10' }), false);
    assert.equal(shouldDownloadLateStops({ schoolDay: true, evening: true, downloadedOn: '2026-12-09', today: '2026-12-10' }), true);
  });
});
