import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BELLINGHAM_SCHOOLS } from '../office-tracker/src/lateRoutes.js';
import {
  BUS_YARD,
  assembleFieldTripTicket,
  busYardQuery,
  fieldTripSchool,
  flowSnapshot,
  estimatedTotalLabel,
  formatClock,
  nearestFiveMinutes,
  pacificHourMinute,
  pacificInstant,
  readFieldTripInput,
  readFlowInput,
} from '../office-tracker/src/fieldTripTicket.js';
import {
  FIELD_MASK,
  ROUTES_ENDPOINT,
  drivingRequest,
  durationToMinutes,
  previewFieldTrip,
  quoteFieldTrip,
} from '../office-tracker/src/fieldTripRoutes.js';

const NOW = new Date('2026-12-10T18:00:00.000Z');

function input(overrides = {}) {
  return readFieldTripInput({
    date: '2026-12-15',
    schoolCode: 'BW',
    schoolDeparture: '09:00',
    site: 'Whatcom Museum, 121 Prospect St, Bellingham, WA',
    siteDeparture: '13:00',
    clockInLeadMinutes: 10,
    unloadMinutes: 10,
    postTripMinutes: 10,
    ...overrides,
  });
}

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function mockFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    const call = {
      url,
      body,
      fieldMask: init.headers['X-Goog-FieldMask'],
      apiKey: init.headers['X-Goog-Api-Key'],
    };
    calls.push(call);
    return handler(call);
  };
  return { fetchImpl, calls };
}

describe('field trip ticket times', () => {
  it('has a driving address for every Bellingham school code', () => {
    for (const school of BELLINGHAM_SCHOOLS) {
      const match = fieldTripSchool(school.code);
      assert.ok(match, school.code);
      assert.match(match.address, /Bellingham, WA/);
      for (const alias of school.aliases || []) {
        assert.equal(fieldTripSchool(alias).code, school.code);
      }
    }
    assert.match(busYardQuery(), new RegExp(BUS_YARD.name));
  });

  it('rounds a drive up to the next minute', () => {
    assert.equal(durationToMinutes('600s'), 10);
    assert.equal(durationToMinutes('601s'), 11);
    assert.equal(durationToMinutes('0s'), 0);
    assert.equal(durationToMinutes('90.2s'), 2);
    assert.equal(durationToMinutes(''), null);
  });

  it('asks Compute Routes Pro for traffic when the departure is still ahead', () => {
    const departure = pacificInstant(2026, 12, 15, 9 * 60);
    const live = drivingRequest({
      origin: 'Yard',
      destination: 'School',
      departure,
      live: true,
    });
    assert.equal(live.routingPreference, 'TRAFFIC_AWARE');
    assert.equal(live.departureTime, departure.toISOString());
    assert.equal(live.travelMode, 'DRIVE');
    const typical = drivingRequest({ origin: 'Yard', destination: 'School', departure, live: false });
    assert.equal(typical.routingPreference, 'TRAFFIC_UNAWARE');
    assert.equal(typical.departureTime, undefined);
  });

  it('builds the ticket from the four drives and the allotments', async () => {
    const trip = input();
    const school = trip.school.address;
    const site = trip.site;
    const yard = busYardQuery();
    const { fetchImpl, calls } = mockFetch((call) => {
      const pair = `${call.body.origin.address} -> ${call.body.destination.address}`;
      const yardToSchool = `${yard} -> ${school}`;
    const loadStart = pacificInstant(2026, 12, 15, 9 * 60 - 5).toISOString();
    const minutes = pair === yardToSchool && call.body.departureTime !== loadStart
      ? 12 * 60
      : 10 * 60;
      return jsonResponse({ routes: [{ duration: `${minutes}s`, distanceMeters: 8046.72 }] });
    });

    const ticket = await quoteFieldTrip(trip, { fetchImpl, apiKey: 'test-key', now: NOW });
    const byId = Object.fromEntries(ticket.rows.map((row) => [row.id, row.time]));
    assert.equal(ticket.rows[0].label, 'Clock in Time');
    assert.equal(byId.yardClockIn, '8:35 a.m.');
    assert.equal(byId.yardDeparture, '8:43 a.m.');
    assert.equal(byId.siteArrival, '9:10 a.m.');
    assert.equal(byId.schoolDeparture, '9:00 a.m.');
    assert.equal(byId.siteDeparture, '1:00 p.m.');
    assert.equal(byId.clockOut, '1:40 p.m.');
    assert.equal(byId.schoolReturn, undefined);
    assert.match(ticket.trafficNote, /Compute Routes Pro/);
    assert.match(ticket.rows[1].detail, /12 min/);
    assert.match(ticket.rows[1].detail, /5\.0 mi/);

    const yardCalls = calls.filter((call) => call.body.origin.address === yard && call.body.destination.address === school);
    assert.equal(yardCalls.length, 2);
    assert.equal(yardCalls[0].body.routingPreference, 'TRAFFIC_AWARE');
    assert.equal(yardCalls[1].body.departureTime, pacificInstant(2026, 12, 15, 9 * 60 - 5 - 10).toISOString());
    assert.equal(calls[0].fieldMask, FIELD_MASK);
    assert.equal(calls[0].url, ROUTES_ENDPOINT);
    assert.equal(calls[0].apiKey, 'test-key');

    const back = calls.find((call) => call.body.origin.address === school && call.body.destination.address === yard);
    assert.equal(back.body.departureTime, pacificInstant(2026, 12, 15, 13 * 60 + 20).toISOString());
    assert.equal(calls.filter((call) => call.body.destination.address === site).length, 1);
  });

  it('rolls a site departure at or before the school departure onto the next day', () => {
    const ticket = assembleFieldTripTicket(input({ schoolDeparture: '15:00', siteDeparture: '08:00' }), {
      yardToSchool: { minutes: 15, distanceMeters: 5000, traffic: 'live' },
      schoolToSite: { minutes: 40, distanceMeters: 20000, traffic: 'live' },
      siteToSchool: { minutes: 40, distanceMeters: 20000, traffic: 'typical' },
      schoolToYard: { minutes: 15, distanceMeters: 5000, traffic: 'typical' },
    });
    const byId = Object.fromEntries(ticket.rows.map((row) => [row.id, row.time]));
    assert.equal(byId.siteDeparture, 'Wed, Dec 16, 8:00 a.m.');
    assert.equal(byId.clockOut, 'Wed, Dec 16, 9:15 a.m.');
    assert.match(ticket.trafficNote, /still ahead/);
  });

  it('keeps Leave Destination on the chosen date', () => {
    const legs = {
      yardToSchool: { minutes: 15, distanceMeters: 5000, traffic: 'live' },
      schoolToSite: { minutes: 40, distanceMeters: 20000, traffic: 'live' },
      siteToSchool: { minutes: 40, distanceMeters: 20000, traffic: 'typical' },
      schoolToYard: { minutes: 15, distanceMeters: 5000, traffic: 'typical' },
    };
    const sameDay = assembleFieldTripTicket(input({
      schoolDeparture: '15:00',
      siteDeparture: '08:00',
      siteDepartureDate: '2026-12-15',
    }), legs);
    const nextDay = assembleFieldTripTicket(input({
      schoolDeparture: '15:00',
      siteDeparture: '08:00',
      siteDepartureDate: '2026-12-16',
    }), legs);
    const time = (ticket) => ticket.rows.find((row) => row.id === 'siteDeparture').time;
    assert.equal(time(sameDay), '8:00 a.m.');
    assert.equal(time(nextDay), 'Wed, Dec 16, 8:00 a.m.');
  });

  it('puts clock in on the previous evening when the yard departure is just after midnight', () => {
    const ticket = assembleFieldTripTicket(input({ schoolDeparture: '00:10', siteDeparture: '09:00' }), {
      yardToSchool: { minutes: 20, distanceMeters: null, traffic: 'typical' },
      schoolToSite: { minutes: 30, distanceMeters: null, traffic: 'typical' },
      siteToSchool: { minutes: 30, distanceMeters: null, traffic: 'typical' },
      schoolToYard: { minutes: 20, distanceMeters: null, traffic: 'typical' },
    });
    const byId = Object.fromEntries(ticket.rows.map((row) => [row.id, row.time]));
    assert.equal(byId.yardClockIn, 'Mon, Dec 14, 11:35 p.m.');
    assert.equal(byId.yardDeparture, 'Mon, Dec 14, 11:45 p.m.');
    assert.equal(byId.siteArrival, '12:40 a.m.');
  });

  it('warns when the bus would still be driving at the site departure', () => {
    const ticket = assembleFieldTripTicket(input({ schoolDeparture: '09:00', siteDeparture: '09:05' }), {
      yardToSchool: { minutes: 10, distanceMeters: 1000, traffic: 'live' },
      schoolToSite: { minutes: 40, distanceMeters: 1000, traffic: 'live' },
      siteToSchool: { minutes: 40, distanceMeters: 1000, traffic: 'live' },
      schoolToYard: { minutes: 10, distanceMeters: 1000, traffic: 'live' },
    });
    assert.equal(ticket.warnings.length, 1);
    assert.match(ticket.warnings[0], /Leave Destination is before the bus is estimated to arrive/);
  });

  it('uses a typical drive time once, with no departure, when the trip is already past', async () => {
    const { fetchImpl, calls } = mockFetch(() => jsonResponse({
      routes: [{ duration: '600s', distanceMeters: 1000 }],
    }));
    const ticket = await quoteFieldTrip(input(), {
      fetchImpl,
      apiKey: 'test-key',
      now: new Date('2026-12-16T18:00:00.000Z'),
    });
    assert.equal(calls.length, 4);
    assert.ok(calls.every((call) => call.body.routingPreference === 'TRAFFIC_UNAWARE'));
    assert.ok(calls.every((call) => call.body.departureTime === undefined));
    assert.match(ticket.trafficNote, /typical driving times/);
    assert.equal(formatClock(pacificInstant(2026, 12, 15, 8 * 60 + 40)), '8:40 a.m.');
    assert.equal(pacificHourMinute(pacificInstant(2026, 12, 16, 19 * 60 + 30)), '19:30');
  });

  it('falls back to a typical drive when traffic rejects the departure time', async () => {
    const { fetchImpl, calls } = mockFetch((call) => {
      if (call.body.departureTime) {
        return jsonResponse({ error: { message: 'departure time must be in the future' } }, 400);
      }
      return jsonResponse({ routes: [{ duration: '300s', distanceMeters: 1609 }] });
    });
    const ticket = await quoteFieldTrip(input(), { fetchImpl, apiKey: 'test-key', now: NOW });
    assert.ok(calls.some((call) => call.body.routingPreference === 'TRAFFIC_AWARE'));
    assert.ok(calls.some((call) => call.body.routingPreference === 'TRAFFIC_UNAWARE'));
    assert.match(ticket.rows.find((row) => row.id === 'yardDeparture').detail, /typical drive time/);
  });

  it('rejects a ticket that has no school, site, or allotment in range', () => {
    assert.throws(() => input({ schoolCode: '' }), /Choose a school/);
    assert.throws(() => input({ schoolCode: 'OTHER', schoolLocation: '' }), /school location/);
    assert.throws(() => input({ site: 'a' }), /destination/);
    assert.throws(() => input({ leg: 'to_only', schoolDeparture: '' }), /Depart School/);
    assert.throws(() => input({ leg: 'return_only', siteDeparture: '' }), /Leave Destination/);
    const toOnly = input({ leg: 'to_only', siteDeparture: '' });
    assert.equal(toOnly.leg, 'to_only');
    assert.equal(toOnly.siteDepartureMinutes, null);
    assert.throws(() => input({ postTripMinutes: 10.5 }), /Post-trip allotment/);
    const other = input({ schoolCode: 'OTHER', schoolLocation: 'Civic Field, Bellingham, WA' });
    assert.equal(other.school.address, 'Civic Field, Bellingham, WA');
    const defaults = input({ clockInLeadMinutes: '', unloadMinutes: '', postTripMinutes: '' });
    assert.equal(defaults.clockInLeadMinutes, 10);
    assert.equal(defaults.loadMinutes, 5);
    assert.equal(defaults.unloadMinutes, 10);
    assert.equal(defaults.postTripMinutes, 10);
    assert.equal(defaults.roundClockIn, true);
    assert.equal(defaults.roundClockOut, true);
    assert.equal(input({ roundClockIn: false, roundClockOut: 'off' }).roundClockIn, false);
    assert.equal(input({ roundClockIn: false, roundClockOut: 'off' }).roundClockOut, false);
  });

  it('rounds clock in and clock out to the nearest 5 minutes', () => {
    assert.equal(nearestFiveMinutes(38), 40);
    assert.equal(nearestFiveMinutes(37), 35);
    assert.equal(nearestFiveMinutes(43), 45);
    assert.equal(nearestFiveMinutes(-18), -20);
    assert.equal(nearestFiveMinutes(-17), -15);
    const legs = {
      yardToSchool: { minutes: 12, distanceMeters: 5000, traffic: 'live' },
      schoolToSite: { minutes: 10, distanceMeters: 8000, traffic: 'live' },
      siteToSchool: { minutes: 10, distanceMeters: 8000, traffic: 'live' },
      schoolToYard: { minutes: 12, distanceMeters: 7000, traffic: 'live' },
    };
    const rounded = assembleFieldTripTicket(input(), legs);
    const byId = Object.fromEntries(rounded.rows.map((row) => [row.id, row.time]));
    assert.equal(byId.yardClockIn, '8:35 a.m.');
    assert.equal(byId.yardDeparture, '8:43 a.m.');
    assert.equal(byId.clockOut, '1:40 p.m.');
    const clockInStep = rounded.steps.find((item) => item.title === 'Clock in Time');
    assert.match(clockInStep.text, /8:33 a\.m\./);
    assert.match(clockInStep.text, /Rounded to 8:35 a\.m\./);
    assert.match(rounded.steps.find((item) => item.title === 'Clock out').text, /Rounded to 1:40 p\.m\./);
    const exact = assembleFieldTripTicket(input({ roundClockIn: false, roundClockOut: false }), legs);
    const exactTimes = Object.fromEntries(exact.rows.map((row) => [row.id, row.time]));
    assert.equal(exactTimes.yardClockIn, '8:33 a.m.');
    assert.equal(exactTimes.clockOut, '1:42 p.m.');
    assert.equal(exact.steps.some((item) => /Rounded to /.test(item.text)), false);
    const clockOutOnly = assembleFieldTripTicket(input({ roundClockIn: false }), legs);
    const clockOutOnlyTimes = Object.fromEntries(clockOutOnly.rows.map((row) => [row.id, row.time]));
    assert.equal(clockOutOnlyTimes.yardClockIn, '8:33 a.m.');
    assert.equal(clockOutOnlyTimes.clockOut, '1:40 p.m.');
  });

  it('writes the estimated total from clock in to clock out', () => {
    const clockIn = '2026-12-15T22:43:00.000Z';
    const clockOut = '2026-12-16T04:08:00.000Z';
    assert.equal(estimatedTotalLabel(clockIn, clockOut), '5.5 hr');
    assert.equal(estimatedTotalLabel('2026-12-15T22:42:00.000Z', '2026-12-16T04:08:00.000Z'), '5.5 hr');
    assert.equal(estimatedTotalLabel('2026-12-15T22:00:00.000Z', '2026-12-16T03:44:00.000Z'), '5.75 hr');
    assert.equal(estimatedTotalLabel('2026-12-15T22:00:00.000Z', '2026-12-16T03:07:00.000Z'), '5.0 hr');
    assert.equal(estimatedTotalLabel('2026-12-15T22:00:00.000Z', '2026-12-16T03:22:00.000Z'), '5.25 hr');
    assert.equal(estimatedTotalLabel('2026-12-15T22:00:00.000Z', '2026-12-15T23:00:00.000Z'), '1.0 hr');
    assert.equal(estimatedTotalLabel('', clockOut), '');
    assert.equal(estimatedTotalLabel(clockOut, clockIn), '');
  });

  it('sends a To Only bus straight back to the yard five minutes after arrival', () => {
    const ticket = assembleFieldTripTicket(input({ leg: 'to_only', siteDeparture: '' }), {
      yardToSchool: { minutes: 12, distanceMeters: 5000, traffic: 'live' },
      schoolToSite: { minutes: 10, distanceMeters: 8000, traffic: 'live' },
      siteToYard: { minutes: 20, distanceMeters: 12000, traffic: 'live' },
    });
    const byId = Object.fromEntries(ticket.rows.map((row) => [row.id, row.time]));
    assert.equal(byId.yardClockIn, '8:35 a.m.');
    assert.equal(byId.yardDeparture, '8:43 a.m.');
    assert.equal(byId.siteArrival, '9:10 a.m.');
    assert.equal(byId.schoolDeparture, '9:00 a.m.');
    assert.equal(byId.siteDeparture, '9:15 a.m.');
    assert.equal(byId.clockOut, '9:45 a.m.');
    assert.match(ticket.rows.find((row) => row.id === 'siteDeparture').detail, /straight back to the yard/);
    assert.match(ticket.steps.find((item) => item.title === 'Leave Destination').text, /5 minutes/);
    assert.match(ticket.steps.find((item) => item.title === 'Clock out').text, /9:45 a\.m\./);
    assert.equal(ticket.steps.some((item) => /[ap]\.m\.\./.test(item.text)), false);
  });

  it('starts a Return Only trip at the destination and finishes at the school', () => {
    const ticket = assembleFieldTripTicket(input({ leg: 'return_only', schoolDeparture: '' }), {
      yardToSite: { minutes: 15, distanceMeters: 8000, traffic: 'live' },
      siteToSchool: { minutes: 10, distanceMeters: 6000, traffic: 'live' },
      schoolToYard: { minutes: 12, distanceMeters: 7000, traffic: 'live' },
    });
    const byId = Object.fromEntries(ticket.rows.map((row) => [row.id, row.time]));
    assert.equal(byId.yardClockIn, '12:35 p.m.');
    assert.equal(byId.yardDeparture, '12:45 p.m.');
    assert.equal(byId.siteArrival, '1:00 p.m.');
    assert.equal(byId.schoolDeparture, '');
    assert.equal(byId.siteDeparture, '1:00 p.m.');
    assert.equal(byId.clockOut, '1:40 p.m.');
    assert.match(ticket.rows.find((row) => row.id === 'schoolDeparture').detail, /does not pick the students up/);
  });

  it('estimates the destination drive as soon as the school and destination are known', async () => {
    const partial = readFlowInput({
      date: '2026-12-16',
      schoolCode: 'SHS',
      leg: 'whole',
      site: 'Civic Field, Bellingham, WA',
    });
    const { fetchImpl, calls } = mockFetch(() => jsonResponse({
      routes: [{ duration: '960s', distanceMeters: 5000 }],
    }));
    const preview = await previewFieldTrip(partial, { fetchImpl, apiKey: 'test-key', now: NOW });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].body.routingPreference, 'TRAFFIC_UNAWARE');
    assert.equal(calls[0].body.departureTime, undefined);
    assert.equal(preview.drives.schoolToSite.minutes, 16);
    const snap = flowSnapshot(partial, preview.drives);
    assert.equal(snap.stops.destinationArrive.time, '16 min');
    assert.equal(snap.stops.destinationArrive.ready, false);
    assert.match(snap.stops.destinationArrive.detail, /Depart School Loaded/);
    assert.equal(snap.stops.schoolDepartFull.link, '16 min · 3.1 mi');
    assert.equal(snap.ticket, null);
  });

  it('fills the flowchart clocks from the drives that are already known', () => {
    const trip = input();
    const snap = flowSnapshot(trip, {
      yardToSchool: { minutes: 12, distanceMeters: 8000, traffic: 'live' },
      schoolToSite: { minutes: 10, distanceMeters: 6000, traffic: 'live' },
    });
    assert.equal(snap.stops.pretrip.time, '8:35 a.m.');
    assert.match(snap.stops.pretrip.detail, /Rounded to 8:35 a\.m\.$/);
    assert.equal(snap.stops.pretrip.detail.includes('m..'), false);
    assert.equal(snap.stops.yardDepart.time, '8:43 a.m.');
    assert.equal(snap.stops.schoolArrive.time, '8:55 a.m.');
    assert.equal(snap.stops.destinationArrive.time, '9:10 a.m.');
    assert.equal(snap.stops.schoolReturn.time, '');
    assert.equal(snap.stops.pretrip.link, '10 min pre-trip');
    assert.equal(snap.stops.yardDepart.link, '12 min · 5.0 mi');
    assert.equal(snap.stops.schoolDepartFull.link, '10 min · 3.7 mi');
    assert.equal(snap.stops.pretrip.ready, true);
    assert.equal(snap.stops.destinationArrive.ready, true);
    assert.equal(snap.stops.schoolDepartFull.ready, false);
    assert.equal(snap.stops.clockOut.ready, true);
    assert.equal(snap.ticket, null);
    const toOnly = flowSnapshot(input({ leg: 'to_only', siteDeparture: '' }), {});
    assert.equal(toOnly.stops.destinationDepart.ready, true);
    assert.equal(toOnly.stops.schoolReturn.ready, false);
  });

  it('refuses to call Maps without a key', async () => {
    await assert.rejects(
      () => quoteFieldTrip(input(), { apiKey: '', now: NOW }),
      (error) => error.status === 503 && /GOOGLE_MAPS_API_KEY/.test(error.message)
    );
  });
});
