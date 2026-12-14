import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addressQuery,
  contactRole,
  mergeStudentMatches,
  phoneDigits,
  phoneStored,
  assignedBusesFromTrips,
  expandRunsWithTrips,
  disabledTripPieces,
  operatingTripPieces,
  runsWithAssignedBuses,
  schoolDepartures,
  portionsFromTrips,
  rankStudentMatches,
  routeFromTripName,
  routeIdentity,
  samePhone,
  studentMatchesQuery,
  studentQueryWords,
} from '../office-tracker/src/routefinderStudents.js';

describe('Routefinder student names', () => {
  const students = [
    { id: 1, name: 'Lien, Pau G', first: 'Pau', last: 'Lien', school: 'COL' },
    { id: 2, name: 'Lien, Camden T', first: 'Camden', last: 'Lien', school: 'WMS' },
    { id: 3, name: 'Li, Jayden', first: 'Jayden', last: 'Li', school: 'SMS' },
  ];

  it('reads a last name, a first name, or both', () => {
    assert.deepEqual(studentQueryWords('  li '), ['li']);
    assert.deepEqual(studentQueryWords('p'), []);
    assert.deepEqual(studentQueryWords('Pau Lien'), ['Pau', 'Lien']);
    assert.deepEqual(studentQueryWords('Lien, Pau'), ['Lien', 'Pau']);
  });

  it('keeps a student when each word starts a name', () => {
    assert.equal(studentMatchesQuery(students[0], ['pau']), true);
    assert.equal(studentMatchesQuery(students[0], ['lien']), true);
    assert.equal(studentMatchesQuery(students[0], ['pau', 'lien']), true);
    assert.equal(studentMatchesQuery(students[0], ['lien', 'pau']), true);
    assert.equal(studentMatchesQuery(students[1], ['pau', 'lien']), false);
    assert.deepEqual(
      rankStudentMatches(students, 'lien pau').map((student) => student.id),
      [1]
    );
    assert.deepEqual(
      rankStudentMatches(students, 'li').map((student) => student.name),
      ['Li, Jayden', 'Lien, Camden T', 'Lien, Pau G']
    );
  });
});

describe('Routefinder find fields', () => {
  it('keeps a 10-digit phone and a house-numbered street', () => {
    assert.equal(phoneDigits('(360) 555-0100'), '3605550100');
    assert.equal(phoneDigits('1 360 555 0100'), '3605550100');
    assert.equal(phoneStored('3605550100'), '360 5550100');
    assert.equal(samePhone('360 5550100', '(360) 555-0100'), true);
    assert.equal(phoneStored('555'), '');
    assert.equal(addressQuery('parkhurst'), '');
    assert.equal(addressQuery('12'), '');
    assert.equal(addressQuery('123 parkhurst'), '123 parkhurst');
  });
});

describe('Routefinder parent matches', () => {
  it('names a family role and keeps the student already found by name', () => {
    assert.equal(contactRole(3), 'Mother');
    assert.equal(contactRole(null), 'Parent');
    const merged = mergeStudentMatches(
      [{ id: 1, name: 'Lien, Pau G', school: 'COL' }],
      [
        { id: 1, name: 'Lien, Pau G', school: 'COL', contact: 'Lien, Ann', contactRole: 'Mother' },
        { id: 9, name: 'Nguyen, Mai', school: 'SHS', contact: 'Lien, Ann', contactRole: 'Mother' }
      ]
    );
    assert.deepEqual(merged.map((match) => match.id), [1, 9]);
    assert.equal(merged[0].contactRole, 'Mother');
  });
});

describe('Routefinder trip times', () => {
  const morning = {
    route: 'S-04',
    run: 'AM',
    driver: 'Rhys',
    bus: '12',
    note: 'COL',
    clockIn: '06:30',
    clockOut: '09:00',
  };

  it('splits a paid window into the trips Routefinder actually runs', () => {
    assert.equal(routeIdentity('S-04'), routeIdentity('S 04'));
    const runs = expandRunsWithTrips([morning], [
      { name: 'S 04 AM Columbia', session: 0, start: '07:15:00', end: '07:45:00', disabled: true },
      { name: 'S 04 AM Columbia', session: 0, start: '08:24:00', end: '09:00:00', disabled: true },
      { name: 'S 04 PM COL Early Release', session: 1, start: '12:20:00', end: '13:00:00' },
      { name: 'S 04 PM COL', session: 1, start: '14:30:00', end: '15:10:00', disabled: true },
    ]);
    const withAfternoon = expandRunsWithTrips(
      [morning, { ...morning, run: 'PM', clockIn: '14:00', clockOut: '17:00' }],
      [
        { name: 'S 04 AM Columbia', session: 0, start: '07:15:00', end: '07:45:00', disabled: true },
        { name: 'S 04 AM Columbia', session: 0, start: '08:24:00', end: '09:00:00', disabled: true },
        { name: 'S 04 PM COL Early Release', session: 1, start: '12:20:00', end: '13:00:00' },
        { name: 'S 04 PM COL', session: 1, start: '14:30:00', end: '15:10:00', disabled: true },
      ]
    );
    assert.deepEqual(
      withAfternoon.map((run) => [run.run, run.clockIn, run.clockOut, run.driver, run.bus]),
      [
        ['AM', '07:15', '07:45', 'Rhys', '12'],
        ['AM', '08:24', '09:00', 'Rhys', '12'],
        ['PM', '14:30', '15:10', 'Rhys', '12'],
      ]
    );
    assert.equal(runs[0].note, 'COL');
    const split = expandRunsWithTrips([morning], [
      { name: 'S 04 AM LOW', session: 0, start: '07:15:00', end: '07:45:00' },
      { name: 'S 04 AM SHS', session: 0, start: '08:24:00', end: '08:55:00' },
    ]);
    assert.deepEqual(split[0].stops, [
      { school: 'LOW', depart: '07:45' },
      { school: 'SHS', depart: '08:55' },
    ]);
    assert.deepEqual(split[1].stops, split[0].stops);
    const timed = expandRunsWithTrips([morning], [
      {
        name: 'S 04 AM Columbia',
        session: 0,
        start: '07:15:00',
        end: '09:00:00',
        stops: [{ school: 'COL', depart: '08:40:00' }],
      },
    ]);
    assert.deepEqual(timed[0].stops, [{ school: 'COL', depart: '08:40' }]);
    assert.deepEqual(
      schoolDepartures([
        { name: '61 AM WHATCOM', session: 0, start: '08:00:00', end: '08:40:00' },
      ]).size,
      0
    );
  });

  it('keeps the board window when Routefinder has no trip for that route', () => {
    assert.deepEqual(expandRunsWithTrips([morning], []), [morning]);
    const kept = expandRunsWithTrips([morning], [
      { name: '61 AM WHATCOM', session: 0, start: '08:00:00', end: '08:40:00' },
    ]);
    assert.equal(kept[0].clockIn, '06:30');
  });
});

describe('Routefinder trip routes', () => {
  it('reads the route number from the trip name', () => {
    assert.equal(routeFromTripName('MD 50 Cosmo W/Th'), '50');
    assert.equal(routeFromTripName('TH MD 12 CT'), '12');
    assert.equal(routeFromTripName('61 AM WHATCOM'), '61');
    assert.equal(routeFromTripName('S 04 AM Columbia'), 'S 04');
    assert.equal(routeFromTripName('S-4 PM'), 'S 04');
    assert.equal(routeFromTripName('WHATCOM'), '');
  });

  it('keeps the midday and afternoon trips that run that day', () => {
    const week = { Monday: true, Tuesday: true, Wednesday: true, Thursday: true, Friday: true };
    const notThursday = { Monday: true, Tuesday: true, Wednesday: true, Thursday: false, Friday: true };
    const thursday = { Monday: false, Tuesday: false, Wednesday: false, Thursday: true, Friday: false };
    const trips = [
      { name: 'MD 03 CT Take-home', session: 2, start: '11:40:00', end: '12:41:00', ...notThursday },
      { name: 'MD 50 Cosmo W/Th', session: 2, start: '11:40:00', end: '12:00:00', Wednesday: true, Thursday: true },
      { name: 'MD 17 SKA SC - AM RTN', session: 1, start: '10:40:00', end: '11:35:00', ...week },
      { name: 'TH MD 12 CT', session: 2, start: '12:07:00', end: '13:25:00', disabled: true, ...thursday },
      { name: '62 SHS to SQHS Softball Shuttle', session: 2, start: '15:22:00', end: '15:38:00', ...week },
      { name: '50 PM NORTHERN HEIGHTS Early Release', session: 1, start: '12:27:00', end: '13:11:00', ...thursday },
      { name: '50 PM NORTHERN HEIGHTS', session: 1, start: '14:37:00', end: '16:30:00', ...notThursday },
      { name: 'S 03 PM Carl Cozier Early Release', session: 1, start: '12:27:00', end: '12:57:00', ...thursday },
      { name: 'S 03 PM Carl Cozier', session: 1, start: '14:37:00', end: '15:13:00', ...notThursday },
    ];
    const stamp = (piece) => [piece.route, piece.portion, piece.clockIn].join(' ');
    const thursdayRuns = operatingTripPieces(trips, { date: '2026-12-03', earlyRelease: true }).map(stamp).sort();
    assert.deepEqual(thursdayRuns, ['12 MID 12:07', '17 MID 10:40', '50 MID 11:40', '50 PM 12:27', '62 PM 15:22', 'S 03 PM 12:27']);
    const wednesday = operatingTripPieces(trips, { date: '2026-11-25', earlyRelease: true }).map(stamp).sort();
    assert.deepEqual(wednesday, ['17 MID 10:40', '3 MID 11:40', '50 MID 11:40', '50 PM 12:27', '62 PM 15:22', 'S 03 PM 12:27']);
    const monday = expandRunsWithTrips(
      [{ route: '50', run: 'MID', clockIn: '12:00', clockOut: '13:00', driver: 'Rhys', bus: '82' }],
      trips,
      { date: '2026-12-07', earlyRelease: false }
    );
    assert.deepEqual(monday, []);
    const lowell = { name: 'S 10 PM Lowell (WC)', session: 1, start: '14:37:00', end: '15:17:00', bus: '49', disabled: true, ...notThursday };
    const live = { name: 'S 10 PM Lowell', session: 1, start: '14:10:00', end: '15:00:00', bus: '61', ...notThursday };
    const onlyDisabled = operatingTripPieces([lowell], { date: '2026-12-09', earlyRelease: false });
    assert.deepEqual(onlyDisabled.map((piece) => [piece.name, piece.bus, piece.clockIn]), [['S 10 PM Lowell (WC)', '49', '14:37']]);
    assert.equal(disabledTripPieces([lowell], { date: '2026-12-09', earlyRelease: false }).length, 0);
    assert.deepEqual(
      operatingTripPieces([lowell, live], { date: '2026-12-09', earlyRelease: false }).map((piece) => piece.name),
      ['S 10 PM Lowell']
    );
    assert.deepEqual(
      disabledTripPieces([lowell, live], { date: '2026-12-09', earlyRelease: false }).map((piece) => piece.name),
      ['S 10 PM Lowell (WC)']
    );
    const buses = assignedBusesFromTrips([lowell], { date: '2026-12-09', earlyRelease: false });
    assert.equal(buses.find((row) => row.route === 'S 10' && row.portion === 'PM')?.bus, '49');
    const preferred = assignedBusesFromTrips([lowell, live], { date: '2026-12-09', earlyRelease: false });
    assert.equal(preferred.find((row) => row.route === 'S 10' && row.portion === 'PM')?.bus, '61');
  });

  it('fills morning and afternoon and skips the early-release copy', () => {
    assert.deepEqual(
      portionsFromTrips([
        { name: 'S 04 PM COL/PV/ELC Early Release', session: 1, type: 'From school', start: '12:20:00' },
        { name: 'S 04 PM COL/PV/ELC', session: 1, type: 'From school', start: '14:30:00', disabled: true },
        { name: 'S 04 AM Columbia', session: 0, type: 'To school', start: '07:15:00', disabled: true },
      ]),
      { AM: 'S 04', MID: '', PM: 'S 04' }
    );
  });
});

describe('Wayfinder route vehicles', () => {
  const trips = [
    { name: '10 AM Whatcom', session: 0, start: '06:20:00', end: '08:40:00', bus: '61' },
    { name: '10 PM Whatcom', session: 1, start: '14:10:00', end: '16:20:00', bus: '49' },
    { name: 'S 04 AM Columbia', session: 0, start: '07:15:00', end: '09:00:00', bus: '12' },
  ];

  it('reads the vehicle on each route and part of the day', () => {
    const rows = assignedBusesFromTrips(trips, { date: '2026-12-09' });
    const bus = (route, portion) => rows.find((row) => row.route === route && row.portion === portion)?.bus;
    assert.equal(bus('10', 'AM'), '61');
    assert.equal(bus('10', 'PM'), '49');
    assert.equal(bus('S 04', 'AM'), '12');
  });

  it('replaces a stored bus with the Wayfinder vehicle and leaves a route-less start alone', () => {
    const runs = runsWithAssignedBuses(
      [
        { route: '10', run: 'AM', bus: '99', clockIn: '06:20' },
        { route: '4', run: 'PM', bus: '99', clockIn: '14:00' },
        { bus: '7', run: 'AM', clockIn: '06:00' },
      ],
      assignedBusesFromTrips(trips, { date: '2026-12-09' })
    );
    assert.equal(runs[0].bus, '61');
    assert.equal(runs[1].bus, '');
    assert.equal(runs[2].bus, '7');
    const waiting = runsWithAssignedBuses([{ route: '10', run: 'AM', bus: '99' }], [], { known: false });
    assert.equal(waiting[0].bus, '');
    assert.equal(waiting[0].vehiclePending, true);
  });

  it('puts the trip vehicle on the run it splits', () => {
    const split = expandRunsWithTrips(
      [{ route: '10', run: 'AM', bus: '99', clockIn: '06:00', clockOut: '09:00', driver: 'Rhys' }],
      [{ name: '10 AM Whatcom', session: 0, start: '06:20:00', end: '08:40:00', bus: '61' }]
    );
    assert.equal(split[0].bus, '61');
    assert.equal(split[0].driver, 'Rhys');
  });
});
