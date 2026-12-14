import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { driverHabitsPassOk } from '../office-tracker/src/driverHabitsAccess.js';
import { collectNextHabitDay } from '../office-tracker/src/driverHabitsCollect.js';
import {
  driverHabitsMarkup,
  driverZoomMarkup,
  flagSignificantlyLate,
  habitCalendar,
  habitLetter,
  habitReport,
  isHabit,
  lastYardDepartureChange,
  lateTailProbability,
  pathPointsFromXml,
  schoolLevel,
  scoreHabitDay,
  studentTUpperProbability,
} from '../office-tracker/src/driverHabits.js';
import { fileHabitStore } from '../office-tracker/src/driverHabitsStore.js';

const DATES = [
  '2026-09-01',
  '2026-09-02',
  '2026-09-03',
  '2026-09-04',
  '2026-09-08',
  '2026-09-09',
  '2026-09-10',
  '2026-09-11',
  '2026-09-14',
  '2026-09-15',
];

const street = { label: '1200 Grant St', school: '', scheduled: 7 * 60 + 5, lat: 48.751, lon: -122.448 };
const school = { label: 'Lowell', school: 'LOW', scheduled: 7 * 60 + 40, lat: 48.76, lon: -122.45 };

function trip(places = [street, school]) {
  return { name: '12 AM Lowell', session: 0, start: '06:30:00', end: '08:30:00', bus: '41', places };
}

function point(minutes, lat, lon, speed = 0) {
  return { minutes, lat, lon, speed, loi: '' };
}

function findStop(day, match) {
  return day.routes[0].stops.find(match);
}

function onTimePoints() {
  return [point(7 * 60 + 5, 48.751, -122.448), point(7 * 60 + 40, 48.76, -122.45)];
}

function lateSchoolPoints() {
  return [point(7 * 60 + 5, 48.751, -122.448), point(7 * 60 + 48, 48.76, -122.45)];
}

function savedFrom(lateOn) {
  const saved = {};
  for (const [index, date] of DATES.entries()) {
    saved[date] = scoreHabitDay({
      date,
      trips: [trip()],
      pathsByBus: { '041': lateOn(index) ? lateSchoolPoints() : onTimePoints() },
    });
  }
  return saved;
}

function reportFrom(saved, periodDays = 10) {
  return habitReport({
    schoolYear: '2026-2027',
    firstDay: '2026-08-31',
    lastDay: '2027-06-11',
    schoolDays: [...DATES, '2026-09-16'],
    today: '2026-09-15',
    periodDays,
    savedDays: saved,
  });
}

function hasCoordinate(value) {
  if (!value || typeof value !== 'object') return false;
  if ('lat' in value || 'lon' in value || 'latitude' in value || 'longitude' in value) return true;
  return Object.values(value).some(hasCoordinate);
}

describe('driver habit scoring', () => {
  it('treats five minutes as on time and six minutes as late', () => {
    const onTime = scoreHabitDay({
      date: '2026-09-01',
      trips: [trip([school])],
      pathsByBus: { 41: [point(7 * 60 + 45, 48.76, -122.45)] },
    });
    assert.equal(findStop(onTime, (stop) => stop.school === 'LOW').status, 'on-time');
    assert.equal(findStop(onTime, (stop) => stop.kind === 'yard').status, 'unchecked');
    const late = scoreHabitDay({
      date: '2026-09-01',
      trips: [trip([school])],
      pathsByBus: { 41: [point(7 * 60 + 46, 48.76, -122.45)] },
    });
    assert.equal(findStop(late, (stop) => stop.school === 'LOW').status, 'late');
    assert.equal(findStop(late, (stop) => stop.school === 'LOW').minutesLate, 6);
  });

  it('does not count a drive-by as making the stop', () => {
    const day = scoreHabitDay({
      date: '2026-09-01',
      trips: [trip([street])],
      pathsByBus: { 41: [point(7 * 60 + 5, 48.751, -122.448, 35), point(7 * 60 + 20, 48.7, -122.4)] },
    });
    assert.equal(day.routes[0].watched, true);
    assert.equal(findStop(day, (stop) => stop.label === '1200 Grant St').status, 'missed');
  });

  it('counts a spare that makes the stops', () => {
    const day = scoreHabitDay({
      date: '2026-09-01',
      trips: [trip()],
      pathsByBus: { 36: onTimePoints() },
    });
    assert.equal(day.routes[0].bus, '36');
    assert.equal(day.routes[0].followed, true);
  });

  it('leaves a day with no GPS out of the habit counts', () => {
    const day = scoreHabitDay({ date: '2026-09-01', trips: [trip()], pathsByBus: {} });
    assert.equal(day.note, 'no-gps');
    assert.equal(day.routes[0].watched, false);
    assert.equal(hasCoordinate(day), false);
  });

  it('matches a school zone when the stop has no coordinates', () => {
    const day = scoreHabitDay({
      date: '2026-09-01',
      trips: [trip([{ label: 'Lowell', school: 'LOW', scheduled: 7 * 60 + 40 }])],
      pathsByBus: { 41: [{ minutes: 7 * 60 + 48, lat: null, lon: null, speed: 0, loi: 'Lowell Elementary' }] },
    });
    assert.equal(findStop(day, (stop) => stop.school === 'LOW').status, 'late');
  });

  it('flags a route whose stops are out of order', () => {
    const day = scoreHabitDay({
      date: '2026-09-01',
      trips: [trip()],
      pathsByBus: {
        41: [point(7 * 60 + 30, 48.751, -122.448), point(7 * 60 + 10, 48.76, -122.45)],
      },
    });
    assert.equal(day.routes[0].outOfOrder, true);
    assert.equal(day.routes[0].reason, 'order');
  });

  it('uses the early-release trip on an early-release day', () => {
    const regular = { label: 'Lowell', school: 'LOW', scheduled: 15 * 60 + 10, lat: 48.76, lon: -122.45 };
    const early = { label: 'Lowell', school: 'LOW', scheduled: 12 * 60 + 20, lat: 48.77, lon: -122.46 };
    const day = scoreHabitDay({
      date: '2026-12-03',
      earlyRelease: true,
      trips: [
        { name: '12 PM Lowell', session: 1, start: '14:30:00', end: '16:10:00', bus: '41', places: [regular] },
        { name: '12 PM Lowell Early Release', session: 1, start: '11:55:00', end: '13:00:00', bus: '41', places: [early] },
      ],
      pathsByBus: { 41: [point(12 * 60 + 20, 48.77, -122.46)] },
    });
    assert.equal(day.routes.length, 1);
    assert.equal(findStop(day, (stop) => stop.school === 'LOW').status, 'on-time');
    assert.equal(day.routes[0].followed, true);
  });

  it('keeps a disabled trip when a stop was arrived at', () => {
    const week = { Monday: true, Tuesday: true, Wednesday: true, Thursday: true, Friday: true };
    const lowell = { label: 'Lowell Elementary', school: 'LOW', scheduled: 14 * 60 + 37, lat: 48.76, lon: -122.45 };
    const fairhaven = { label: 'Fairhaven', school: 'FMS', scheduled: 15 * 60 + 52, lat: 48.72, lon: -122.49 };
    const day = scoreHabitDay({
      date: '2026-09-01',
      trips: [
        trip(),
        {
          name: 'S 10 PM Live',
          session: 1,
          start: '14:10:00',
          end: '15:00:00',
          bus: '50',
          ...week,
          places: [],
        },
        {
          name: 'S 10 PM Lowell (WC)',
          session: 1,
          start: '14:37:00',
          end: '15:17:00',
          bus: '61',
          disabled: true,
          ...week,
          places: [lowell],
        },
        {
          name: 'S 10 PM Fairhaven 1',
          session: 1,
          start: '15:52:00',
          end: '16:45:00',
          bus: '61',
          disabled: true,
          ...week,
          places: [fairhaven],
        },
      ],
      pathsByBus: { 41: onTimePoints(), 61: [point(14 * 60 + 37, 48.76, -122.45)] },
    });
    const arrived = day.routes.find((route) => route.route === 'S 10' && route.disabled);
    assert.equal(arrived.portion, 'PM');
    assert.equal(arrived.bus, '61');
    assert.equal(arrived.stops.find((stop) => stop.school === 'LOW').minutesLate, 0);
    assert.equal(day.routes.some((route) => route.stops.some((stop) => stop.school === 'FMS')), false);
    const report = reportFrom({ '2026-09-01': day });
    assert.equal(report.year.summary.watchedRoutes, 1);
  });

  it('scores a disabled trip when it is the only trip for a tracker route', () => {
    const week = { Monday: true, Tuesday: true, Wednesday: true, Thursday: true, Friday: true };
    const lowell = { label: 'Lowell Elementary', school: 'LOW', scheduled: 14 * 60 + 37, lat: 48.76, lon: -122.45 };
    const disabled = {
      name: 'S 10 PM Lowell (WC)',
      session: 1,
      start: '14:37:00',
      end: '15:17:00',
      bus: '61',
      disabled: true,
      ...week,
      places: [lowell],
    };
    const hidden = scoreHabitDay({
      date: '2026-09-01',
      trips: [disabled],
      pathsByBus: { 61: [point(14 * 60 + 37, 48.76, -122.45)] },
    });
    assert.equal(hidden.routes.some((route) => route.route === 'S 10'), false);
    const day = scoreHabitDay({
      date: '2026-09-01',
      routes: ['S 10'],
      trips: [disabled],
      pathsByBus: { 61: [point(14 * 60 + 37, 48.76, -122.45)] },
    });
    const scored = day.routes.find((route) => route.route === 'S 10');
    assert.equal(scored.portion, 'PM');
    assert.equal(scored.bus, '61');
    assert.equal(scored.disabled, undefined);
    assert.equal(scored.stops.find((stop) => stop.school === 'LOW').minutesLate, 0);
  });

  it('counts leaving the yard from the clock-in, and only after that clock-in changes', () => {
    const paths = {
      41: [
        { minutes: 6 * 60 + 20, lat: null, lon: null, speed: 0, loi: 'Transportation' },
        { minutes: 6 * 60 + 42, lat: null, lon: null, speed: 18, loi: 'Road' },
        ...onTimePoints(),
      ],
    };
    const saved = {};
    for (const date of DATES) {
      saved[date] = scoreHabitDay({ date, trips: [trip()], pathsByBus: paths });
    }
    const open = reportFrom(saved);
    assert.equal(open.year.summary.yardLate.length, 1);
    assert.match(open.year.summary.yardLate[0].detail, /Left the yard late on 10 of 10/);
    assert.match(open.year.summary.yardLate[0].detail, /usually 12 min late/);
    const cut = reportFrom(saved);
    cut.year.summary = habitReport({
      schoolYear: '2026-2027',
      firstDay: '2026-08-31',
      lastDay: '2027-06-11',
      schoolDays: [...DATES, '2026-09-16'],
      today: '2026-09-15',
      periodDays: 10,
      savedDays: saved,
      yardSince: { 'r12|AM': '2026-09-14' },
    }).year.summary;
    assert.equal(cut.year.summary.yardLate.length, 0);
    const kept = habitReport({
      schoolYear: '2026-2027',
      firstDay: '2026-08-31',
      lastDay: '2027-06-11',
      schoolDays: [...DATES, '2026-09-16'],
      today: '2026-09-15',
      periodDays: 10,
      savedDays: saved,
      yardSince: { 'r12|AM': '2026-09-11' },
    });
    assert.match(kept.year.summary.yardLate[0].detail, /3 of 3/);
    assert.match(kept.year.summary.yardLate[0].detail, /Since Sep 11, 2026, when the time changed to 6:30 AM/);
    const stayed = scoreHabitDay({
      date: '2026-09-01',
      trips: [trip([school])],
      pathsByBus: {
        41: [
          { minutes: 6 * 60 + 20, lat: null, lon: null, speed: 0, loi: 'Transportation' },
          { minutes: 6 * 60 + 50, lat: null, lon: null, speed: 0, loi: 'Transportation' },
          point(7 * 60 + 40, 48.76, -122.45),
        ],
      },
    });
    assert.equal(findStop(stayed, (stop) => stop.kind === 'yard').status, 'missed');
  });
});

describe('driver habit summaries', () => {
  it('flags a school that is late on most watched days and ignores an occasional late day', () => {
    assert.equal(isHabit(2, 10), false);
    assert.equal(isHabit(6, 10), true);
    const regular = reportFrom(savedFrom((index) => index < 8));
    assert.equal(regular.year.summary.ranks[0].name, 'Route 12');
    assert.equal(regular.year.summary.ranks[0].late, 8);
    assert.equal(regular.year.summary.ranks[0].timed, 10);
    assert.ok(Math.abs(regular.year.summary.ranks[0].mean - 6.4) < 0.01);
    assert.equal(regular.year.summary.lateSchools.length, 1);
    assert.match(regular.year.summary.lateSchools[0].detail, /Lowell was late on 8 of 10/);
    assert.match(regular.year.summary.lateSchools[0].detail, /usually 8 min late/);
    assert.equal(regular.year.summary.unfollowed.length, 1);
    assert.match(regular.year.summary.unfollowed[0].detail, /school stop was late/);
    const occasional = reportFrom(savedFrom((index) => index < 2));
    assert.equal(occasional.year.summary.lateSchools.length, 0);
    assert.equal(occasional.year.summary.unfollowed.length, 0);
    assert.equal(hasCoordinate(regular), false);
  });

  it('flags stops that are regularly missed or regularly off the scheduled time', () => {
    const saved = {};
    for (const [index, date] of DATES.entries()) {
      const missed = index < 7;
      const points = missed
        ? [point(7 * 60 + 40, 48.76, -122.45), point(7 * 60 + 20, 48.7, -122.4)]
        : onTimePoints();
      saved[date] = scoreHabitDay({ date, trips: [trip()], pathsByBus: { 41: points } });
    }
    const missedReport = reportFrom(saved);
    assert.equal(missedReport.year.summary.missedStops.length, 1);
    assert.match(missedReport.year.summary.missedStops[0].detail, /1200 Grant St at 7:05 AM was not made on 7 of 10/);
    assert.equal(missedReport.year.summary.unfollowed.length, 1);

    const offTime = {};
    for (const [index, date] of DATES.entries()) {
      const points =
        index < 8
          ? [point(7 * 60 + 20, 48.751, -122.448), point(7 * 60 + 40, 48.76, -122.45)]
          : onTimePoints();
      offTime[date] = scoreHabitDay({ date, trips: [trip()], pathsByBus: { 41: points } });
    }
    const offReport = reportFrom(offTime);
    assert.equal(offReport.year.summary.offTimeStops.length, 1);
    assert.match(offReport.year.summary.offTimeStops[0].detail, /off the scheduled time on 8 of 10/);
  });

  it('keeps the school year together and slices the next blocks from the setting', () => {
    const saved = savedFrom((index) => index < 8);
    const tens = reportFrom(saved, 10);
    assert.equal(tens.periods.filter((period) => period.kind === 'complete').length, 1);
    assert.equal(tens.periods.at(-1).kind, 'next');
    const fives = reportFrom(saved, 5);
    assert.equal(fives.periods.filter((period) => period.kind === 'complete').length, 2);
    assert.equal(fives.year.summary.lateSchools.length, 1);
    assert.equal(fives.periods[0].summary.lateSchools.length, 1);
    const html = driverHabitsMarkup(tens);
    assert.match(html, /Last 30 school days/);
    assert.match(html, /habit-rank/);
    assert.match(html, /Elementary AM arrival/);
    assert.match(html, /Route 12/);
    assert.match(html, /8 of 10 \(80%\)/);
    assert.match(html, /6\.4 min late/);
    assert.doesNotMatch(html, /Significantly late/);
  });

  it('escapes stop text in the summary', () => {
    const html = driverHabitsMarkup({
      schoolYear: '2026-2027',
      through: '2026-12-09',
      year: {
        start: '2026-08-31',
        end: '2026-12-09',
        schoolDays: 10,
        collected: 10,
        summary: {
          ranks: [],
          categories: {
            'am-elementary': [{ route: '12', name: '<script>', timed: 4, late: 2, rate: 0.5, mean: 3, significant: false }],
          },
        },
      },
      periods: [],
      warnings: [],
    });
    assert.match(html, /&lt;script&gt;/);
    assert.doesNotMatch(html, /<script>/);
  });

  it('summarizes the current Bellingham school year and leaves the next block open', () => {
    const calendar = habitCalendar('2026-12-09');
    assert.equal(calendar.schoolYear, '2026-2027');
    assert.equal(calendar.schoolDays[0], '2026-08-31');
    assert.equal(calendar.schoolDays.includes('2026-09-07'), false);
    assert.equal(calendar.earlyRelease('2026-12-03'), true);
    const report = habitReport({
      schoolYear: calendar.schoolYear,
      firstDay: calendar.first,
      lastDay: calendar.last,
      schoolDays: calendar.schoolDays,
      today: '2026-12-09',
      periodDays: 10,
      savedDays: {},
    });
    assert.equal(report.year.schoolDays, 30);
    assert.equal(report.progress.collected, 0);
    assert.equal(report.periods.at(-1).kind, 'next');
    assert.match(driverHabitsMarkup(report), /No timed runs for elementary am arrival/);
    assert.equal(report.progress.elapsed, 30);
    assert.equal(report.year.start, '2026-10-26');
  });

  it('drops late days from before a school arrival time changed', () => {
    const saved = {};
    for (const [index, date] of DATES.entries()) {
      const scheduled = index < 8 ? 7 * 60 + 40 : 7 * 60 + 55;
      const late = index < 8;
      saved[date] = scoreHabitDay({
        date,
        trips: [trip([{ ...school, scheduled }])],
        pathsByBus: { 41: [point(scheduled + (late ? 8 : 0), 48.76, -122.45)] },
      });
    }
    const quiet = reportFrom(saved);
    assert.equal(quiet.year.summary.lateSchools.length, 0);
    assert.equal(quiet.year.summary.unfollowed.length, 0);

    const flagged = {};
    for (const [index, date] of DATES.entries()) {
      const scheduled = index < 6 ? 7 * 60 + 40 : 7 * 60 + 55;
      flagged[date] = scoreHabitDay({
        date,
        trips: [trip([{ ...school, scheduled }])],
        pathsByBus: { 41: [point(scheduled + 8, 48.76, -122.45)] },
      });
    }
    const report = reportFrom(flagged);
    assert.equal(report.year.summary.lateSchools.length, 1);
    assert.match(report.year.summary.lateSchools[0].detail, /4 of 4/);
    assert.match(report.year.summary.lateSchools[0].detail, /Since Sep 10, 2026, when the time changed to 7:55 AM/);
    assert.equal(report.year.summary.ranks[0].timed, 4);
    assert.equal(report.year.summary.ranks[0].late, 4);

    const named = habitReport({
      schoolYear: '2026-2027',
      firstDay: '2026-09-01',
      lastDay: '2026-09-16',
      schoolDays: DATES,
      today: '2026-09-15',
      periodDays: 10,
      savedDays: {
        '2026-09-01': scoreHabitDay({
          date: '2026-09-01',
          trips: [trip([school])],
          pathsByBus: { 41: [point(7 * 60 + 50, 48.76, -122.45)] },
        }),
        '2026-09-02': scoreHabitDay({
          date: '2026-09-02',
          trips: [{ ...trip([school]), name: '4 AM Lowell', bus: '36' }],
          pathsByBus: { 36: [point(7 * 60 + 42, 48.76, -122.45)] },
        }),
      },
      profiles: [
        { name: '12', driver_name: 'Ada Late' },
        { name: '4', driver_name: 'Bea Ontime' },
      ],
    });
    assert.deepEqual(
      named.year.summary.ranks.map((rank) => rank.name),
      ['Ada Late', 'Bea Ontime']
    );
    assert.ok(named.year.summary.ranks[0].mean > named.year.summary.ranks[1].mean);
  });

  it('uses a clock-in change for the yard, and leaves an end-only change out', () => {
    const log = [
      {
        segment: 'AM',
        effective_date: '2026-08-31',
        new_time: '6:10-8:40',
        previous_time: '6:10-8:40',
        submitted_at: '2026-08-31T12:00:00.000Z',
      },
      {
        segment: 'AM',
        effective_date: '2026-09-11',
        new_time: '6:10-8:55',
        previous_time: '6:10-8:40',
        submitted_at: '2026-09-11T15:00:00.000Z',
      },
    ];
    assert.equal(lastYardDepartureChange(log, 'AM'), '');
    log.push({
      segment: 'AM',
      effective_date: '2026-10-01',
      new_time: '6:25-8:55',
      previous_time: '6:10-8:55',
      submitted_at: '2026-10-01T15:00:00.000Z',
    });
    assert.equal(lastYardDepartureChange(log, 'AM'), '2026-10-01');
  });

  it('writes a driver letter from the selected sections and routes', () => {
    const summary = {
      yardLate: [{ route: '12', portion: 'AM', label: 'Route 12 · Morning', detail: 'Left the yard late on 4 of 4 watched days.' }],
      lateSchools: [{ route: '12', portion: 'AM', label: 'Route 12 · Morning', detail: 'Lowell was late on 4 of 4 watched days.' }],
      missedSchools: [],
      missedStops: [{ route: '4', portion: 'AM', label: 'Route 4 · Morning', detail: 'Skipped a stop.' }],
      offTimeStops: [],
      unfollowed: [],
      yardMissed: [],
    };
    const letter = habitLetter({
      driverName: 'Aspi Variava',
      summary,
      include: { yardLate: true, lateSchools: false },
      routes: ['12'],
      schoolYear: '2026-2027',
      through: '2026-12-09',
    });
    assert.match(letter.subject, /Aspi Variava/);
    assert.match(letter.body, /Left the yard late/);
    assert.match(letter.body, /Late leaving the yard/);
    assert.doesNotMatch(letter.body, /Lowell/);
    assert.doesNotMatch(letter.body, /Late arriving at school/);
    assert.doesNotMatch(letter.body, /Skipped a stop/);
  });
});

describe('driver habits access', () => {
  it('accepts only the office passcode', () => {
    assert.equal(driverHabitsPassOk('TimeChanges2026'), true);
    assert.equal(driverHabitsPassOk('timechanges2026'), false);
    assert.equal(driverHabitsPassOk('TimeChanges2026 '), false);
    assert.equal(driverHabitsPassOk(''), false);
  });

  it('shows Driver Habits in the office header and keeps the passcode off the pages', async () => {
    const office = await readFile(path.join(process.cwd(), 'office-tracker/web/index.html'), 'utf8');
    const app = await readFile(path.join(process.cwd(), 'office-tracker/web/app.js'), 'utf8');
    assert.match(office, /id="driver-habits-tab" hidden/);
    assert.match(office, /Late to School/);
    assert.match(office, /late-routes-tab/);
    assert.match(app, /\/late-routes/);
    const files = [
      'office-tracker/web/index.html',
      'employee-tracker/web/index.html',
      'docs/index.html',
      'office-tracker/web/driver-habits.html',
      'office-tracker/web/driverHabitsPage.js',
      'office-tracker/src/driverHabits.js',
    ];
    for (const file of ['employee-tracker/web/index.html', 'docs/index.html']) {
      const text = await readFile(path.join(process.cwd(), file), 'utf8');
      assert.equal(text.includes('Driver Habits'), false, file);
      assert.equal(text.includes('driver-habits'), false, file);
    }
    for (const file of files) {
      const text = await readFile(path.join(process.cwd(), file), 'utf8');
      assert.equal(text.includes('TimeChanges2026'), false, file);
    }
  });

  it('flags a route whose average is significantly past the late line', () => {
    assert.equal(schoolLevel('LOW'), 'elementary');
    assert.equal(schoolLevel('KMS'), 'middle');
    assert.equal(schoolLevel('BHS'), 'high');
    assert.equal(schoolLevel('SWHS'), 'high');
    assert.equal(schoolLevel('BGCL'), '');
    assert.ok(Math.abs(studentTUpperProbability(1.812461123, 10) - 0.05) < 0.002);
    assert.equal(lateTailProbability(Array(10).fill(12)), 0);
    assert.equal(lateTailProbability(Array(10).fill(4)), 1);
    const steady = Array.from({ length: 10 }, () => ({ route: '12', name: 'Ada Late', timed: 10, late: 10, p: 0, significant: false }));
    const noisy = { route: '4', name: 'Bea Ontime', timed: 10, late: 2, p: 0.2, significant: false };
    flagSignificantlyLate([steady[0], noisy]);
    assert.equal(steady[0].significant, true);
    assert.equal(noisy.significant, false);
    const saved = {};
    for (const date of DATES) {
      saved[date] = scoreHabitDay({
        date,
        trips: [
          trip([{ label: 'Lowell', school: 'LOW', scheduled: 7 * 60 + 40, lat: 48.76, lon: -122.45 }]),
          {
            name: '4 PM Bellingham',
            session: 1,
            start: '14:30:00',
            end: '16:10:00',
            bus: '36',
            places: [{ label: 'Bellingham High', school: 'BHS', scheduled: 15 * 60 + 5, lat: 48.75, lon: -122.48 }],
          },
        ],
        pathsByBus: {
          41: [point(7 * 60 + 52, 48.76, -122.45)],
          36: [point(15 * 60 + 5, 48.75, -122.48)],
        },
      });
    }
    const report = reportFrom(saved);
    const elementary = report.year.summary.categories['am-elementary'];
    const high = report.year.summary.categories['pm-high'];
    assert.equal(elementary.length, 1);
    assert.equal(elementary[0].route, '12');
    assert.equal(elementary[0].significant, true);
    assert.equal(high[0].significant, false);
    assert.equal(report.year.summary.categories['am-high'].length, 0);
    assert.match(driverHabitsMarkup(report), /Significantly late/);
    const history = report.year.summary.drivers.find((driver) => driver.name === 'Route 12');
    assert.equal(history.events.length, 10);
    assert.equal(history.events.every((event) => event.place === 'Lowell' && event.status === 'late'), true);
    assert.equal(history.flags[0].category, 'Elementary AM arrival');
    const zoom = driverZoomMarkup(history);
    assert.match(zoom, /Tardiness history/);
    assert.match(zoom, /Lowell/);
    assert.match(zoom, /12\.0 min late/);
    assert.doesNotMatch(zoom, /Bellingham High/);
  });

  it('saves scored days without coordinates', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'driver-habits-'));
    try {
      const store = fileHabitStore(dir);
      const scored = scoreHabitDay({
        date: '2026-09-01',
        trips: [trip()],
        pathsByBus: { 41: lateSchoolPoints() },
      });
      scored.routes[0].stops[0].lat = 48.76;
      await store.saveDay('2026-09-01', scored);
      const saved = await store.read();
      const schoolStop = saved.days['2026-09-01'].routes[0].stops.find((stop) => stop.school === 'LOW');
      assert.equal(schoolStop.status, 'late');
      assert.equal(hasCoordinate(saved), false);
      const withSince = scoreHabitDay({
        date: '2026-09-02',
        trips: [trip()],
        pathsByBus: { 41: lateSchoolPoints() },
        yardSince: { 'r12|AM': '2026-10-01' },
      });
      await store.saveDay('2026-09-02', withSince);
      const yard = (await store.read()).days['2026-09-02'].routes[0].stops.find((stop) => stop.kind === 'yard');
      assert.equal(yard.since, '2026-10-01');
      assert.equal(await store.savePeriodDays(8), 8);
      assert.equal(await store.savePeriodDays(80), 30);
      await store.saveSettings({ mail: { lateSchools: false } });
      const settings = await store.read();
      assert.equal(settings.periodDays, 30);
      assert.equal(settings.mail.lateSchools, false);
      assert.equal(settings.mail.yardLate, true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('reads one school day from Wayfinder and Zonar without keeping the path', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'driver-habits-'));
    try {
      const store = fileHabitStore(dir);
      const epoch = Date.parse('2026-08-31T14:40:00Z') / 1000;
      const xml = `<pathevents><event time="${epoch}" lat="48.76" long="-122.45" speed="0" loi="Lowell"/></pathevents>`;
      const result = await collectNextHabitDay(store, {
        today: '2026-08-31',
        dependencies: {
          tripsForHabits: async () => [
            {
              name: '12 AM Lowell',
              session: 0,
              start: '06:30:00',
              end: '08:30:00',
              bus: '41',
              tripStops: [{ SchoolCode: 'LOW', StopTime: '07:40:00', Ycoord: 48.76, Xcoord: -122.45 }],
            },
          ],
          currentBusZones: async () => [{ id: '9', fleet: '041' }],
          assetPathXml: async (id, _auth, start, end) => {
            assert.equal(id, '9');
            assert.ok(start < epoch && end > epoch);
            return xml;
          },
        },
      });
      assert.equal(result.date, '2026-08-31');
      assert.equal(result.report.progress.collected, 1);
      assert.equal(result.report.year.summary.lateSchools.length, 0);
      assert.equal(hasCoordinate(result), false);
      const points = pathPointsFromXml(`${xml}<event time="${epoch + 86400}" lat="1" long="2" speed="0"/>`, '2026-08-31');
      assert.equal(points.length, 1);
      assert.equal(points[0].minutes, 7 * 60 + 40);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
