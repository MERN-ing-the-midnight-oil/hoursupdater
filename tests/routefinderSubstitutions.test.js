import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mergeRoutefinderOutOfService, outOfServiceMarkup } from '../office-tracker/src/theBoard.js';
import {
  planSubstitutionSync,
  rowsFromSubstitutions,
  substitutionBody,
} from '../office-tracker/src/routefinderSubstitutions.js';

const weekdays = {
  Sunday: false,
  Monday: true,
  Tuesday: true,
  Wednesday: true,
  Thursday: true,
  Friday: true,
  Saturday: false,
};

const vehicles = [
  { id: 100, bus: '42', inactive: false },
  { id: 200, bus: '9', inactive: false },
  { id: 201, bus: '9', inactive: true },
  { id: 300, bus: '8', inactive: false },
];

const trips = [
  {
    id: 10,
    name: '42 AM Whatcom',
    session: 0,
    type: 'To School',
    startTime: '07:10:00',
    endTime: '08:20:00',
    vehicleId: 100,
    driverId: 7,
    aideId: 0,
  },
  {
    id: 11,
    name: '42 PM Whatcom',
    session: 1,
    type: 'From School',
    startTime: '14:10:00',
    endTime: '15:40:00',
    vehicleId: 100,
    driverId: 7,
    aideId: 0,
  },
];

const amSubstitution = {
  id: 5,
  tripId: 10,
  vehicleId: 200,
  vehicleName: '9',
  driverId: 7,
  aideId: 0,
  start: '2026-11-30',
  end: '2026-12-04',
  weekdays,
  isTripLevel: false,
};

function boardRow() {
  return rowsFromSubstitutions({
    trips,
    resources: [amSubstitution],
    vehicles,
    today: '2026-11-30',
  })[0];
}

describe('Routefinder substitution rows', () => {
  it('shows a spare on the portion that changed and leaves the other portions on the usual bus', () => {
    const row = boardRow();
    assert.equal(row.usualBus, '42');
    assert.equal(row.route, '');
    assert.deepEqual(row.spares, { AM: '9', MID: '42', PM: '42' });
    assert.deepEqual(row.periods, [{ start: '2026-11-30', end: '2026-12-04' }]);
    assert.equal(row.weekdaysByPortion.AM.Monday, true);
    assert.equal(row.weekdaysByPortion.AM.Sunday, false);
    const markup = outOfServiceMarkup([
      { id: 'bus|42', usualBus: '42', spares: row.spares, periods: row.periods },
    ], '2026-11-30');
    assert.match(markup, /42-9/);
    assert.equal(markup.match(/42-42/g), null);
  });

  it('reads an open-ended substitution as indefinitely', () => {
    const [row] = rowsFromSubstitutions({
      trips,
      resources: [{ ...amSubstitution, end: '9999-12-31' }],
      vehicles,
      today: '2026-11-30',
    });
    assert.equal(row.periods[0].end, 'indefinitely');
  });

  it('ignores the planned bus and a driver-only change', () => {
    const rows = rowsFromSubstitutions({
      trips,
      resources: [
        { ...amSubstitution, id: 1, isTripLevel: true },
        { ...amSubstitution, id: 2, vehicleId: 100, vehicleName: '42', driverId: 8 },
      ],
      vehicles,
      today: '2026-11-30',
    });
    assert.deepEqual(rows, []);
  });

  it('files an afternoon shuttle as PM and a late-morning shuttle as mid day', () => {
    const shuttleTrips = [
      {
        id: 62,
        name: '62 Softball Shuttle',
        session: 2,
        type: 'Shuttle',
        startTime: '15:22:00',
        endTime: '16:30:00',
        vehicleId: 620,
        driverId: 1,
        aideId: 0,
      },
      {
        id: 63,
        name: '62 Lunch Shuttle',
        session: 2,
        type: 'Shuttle',
        startTime: '11:40:00',
        endTime: '12:20:00',
        vehicleId: 620,
        driverId: 1,
        aideId: 0,
      },
    ];
    const shuttleVehicles = [
      { id: 620, bus: '62', inactive: false },
      { id: 200, bus: '9', inactive: false },
    ];
    const read = rowsFromSubstitutions({
      trips: shuttleTrips,
      resources: [
        {
          id: 1,
          tripId: 62,
          vehicleId: 200,
          vehicleName: '9',
          start: '2026-12-03',
          end: '2026-12-03',
          weekdays,
          isTripLevel: false,
        },
      ],
      vehicles: shuttleVehicles,
      today: '2026-12-03',
    });
    assert.equal(read[0].spares.PM, '9');
    assert.equal(read[0].spares.MID, '62');
    const plan = planSubstitutionSync({
      rows: [
        {
          usualBus: '62',
          spares: { AM: '62', MID: '62', PM: '9' },
          periods: [{ start: '2026-12-03', end: '2026-12-03' }],
        },
      ],
      previousBuses: ['62'],
      trips: shuttleTrips,
      resources: [],
      vehicles: shuttleVehicles,
      today: '2026-12-03',
    });
    assert.deepEqual(
      plan.create.map((entry) => entry.tripId),
      [62]
    );
  });
});

describe('Routefinder substitution writes', () => {
  it('sends a temporary vehicle and does not rewrite the planned bus', () => {
    const plan = planSubstitutionSync({
      rows: [
        {
          usualBus: '42',
          spares: { AM: '9', MID: '', PM: '42' },
          periods: [{ start: '2026-11-30', end: '2026-12-04' }],
        },
      ],
      previousBuses: [],
      trips,
      resources: [],
      vehicles,
      today: '2026-11-30',
    });
    assert.deepEqual(plan.create.map((entry) => entry.tripId), [10]);
    assert.equal(plan.create[0].vehicleId, 200);
    assert.deepEqual(plan.removeIds, []);
    const body = substitutionBody(plan.create[0], '71');
    assert.equal(body.ShouldNotUpdateTrip, true);
    assert.equal(body.IsTripLevel, false);
    assert.equal(body.VehicleId, 200);
    assert.equal(body.originalVehicleId, 100);
    assert.equal(body.DriverId, 7);
    assert.equal(body.Monday, true);
    assert.equal(body.Sunday, false);
    assert.equal(body.StartDate, '2026-11-30T00:00:00');
  });

  it('keeps a matching substitution and clears a stale spare on a bus the board owns', () => {
    const row = boardRow();
    const plan = planSubstitutionSync({
      rows: [row],
      previousBuses: ['42'],
      trips,
      resources: [
        amSubstitution,
        {
          id: 8,
          tripId: 11,
          vehicleId: 300,
          start: '2026-11-30',
          end: '2026-12-04',
          weekdays,
          isTripLevel: false,
        },
        {
          id: 9,
          tripId: 11,
          vehicleId: 100,
          driverId: 8,
          start: '2026-11-30',
          end: '2026-12-04',
          weekdays,
          isTripLevel: false,
        },
        { ...amSubstitution, id: 12, isTripLevel: true, vehicleId: 300 },
      ],
      vehicles,
      today: '2026-11-30',
    });
    assert.deepEqual(plan.create, []);
    assert.deepEqual(plan.removeIds, [8]);
  });

  it('removes a substitution when the bus goes back in service', () => {
    const plan = planSubstitutionSync({
      rows: [],
      previousBuses: ['42'],
      trips,
      resources: [amSubstitution],
      vehicles,
      today: '2026-11-30',
    });
    assert.deepEqual(plan.create, []);
    assert.deepEqual(plan.removeIds, [5]);
  });

  it('leaves a bus alone when the board has not taken it', () => {
    const plan = planSubstitutionSync({
      rows: [],
      previousBuses: [],
      trips,
      resources: [amSubstitution],
      vehicles,
      today: '2026-11-30',
    });
    assert.deepEqual(plan.removeIds, []);
    assert.deepEqual(plan.create, []);
  });

  it('names a bus Routefinder cannot match', () => {
    const plan = planSubstitutionSync({
      rows: [
        {
          usualBus: '77',
          spares: { AM: '9', MID: '', PM: '' },
          periods: [{ start: '2026-11-30', end: '2026-11-30' }],
        },
      ],
      previousBuses: [],
      trips,
      resources: [],
      vehicles,
      today: '2026-11-30',
    });
    assert.deepEqual(plan.unmatched, ['77']);
    assert.match(plan.missing[0], /not a Routefinder vehicle/);
  });
});

describe('out of service merge', () => {
  it('keeps the note and a blank portion, and takes a new Routefinder bus', () => {
    const remote = boardRow();
    const merged = mergeRoutefinderOutOfService(
      [{ id: 'bus|42', usualBus: '42', route: '12', note: 'Brakes', spares: { AM: '9', MID: '', PM: '' }, periods: remote.periods }],
      [remote]
    );
    assert.equal(merged[0].note, 'Brakes');
    assert.equal(merged[0].route, '12');
    assert.equal(merged[0].spares.AM, '9');
    assert.equal(merged[0].spares.MID, '');
    assert.equal(merged[0].spares.PM, '');
  });

  it('takes down a spare the board already sent when Routefinder no longer has it', () => {
    const local = [
      {
        id: 'bus|42',
        usualBus: '42',
        note: 'Brakes',
        spares: { AM: '9', MID: '42', PM: '42' },
        periods: [{ start: '2026-11-30', end: '2026-12-04' }],
      },
      {
        id: 'bus|14',
        usualBus: '14',
        spares: { AM: '', MID: '', PM: '' },
        periods: [{ start: '2026-11-30', end: '2026-11-30' }],
      },
    ];
    const merged = mergeRoutefinderOutOfService(local, [], { dropBuses: ['42'] });
    assert.deepEqual(merged.map((row) => row.usualBus), ['14']);
  });
});
