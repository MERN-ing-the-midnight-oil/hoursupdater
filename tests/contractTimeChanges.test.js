import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildEmployeeSnapshot,
  rebuildEmployeeRouteState,
} from '../employee-tracker/src/snapshot.js';
import {
  forcedContractOnDate,
  forcedContractOnPlan,
} from '../src/logic/contractWindows.js';
import { applyChangeToRoute, applyWindowExpiration } from '../src/logic/stateMachine.js';
import {
  compareSuggestions,
  contractAcceptUrl,
  contractAcceptanceMap,
  normalizeContractAcceptance,
  snapSuggestionTimes,
  suggestionFromHistoryRow,
  suggestionStatusLabel,
  timesLabel,
  timesStackHtml,
} from '../office-tracker/src/contractTimeChanges.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const calendar = JSON.parse(
  await fs.readFile(path.join(__dirname, 'fixtures/school-calendar.json'), 'utf8')
);

function makeChange(overrides = {}) {
  const delta = overrides.delta_minutes ?? 15;
  return {
    id: overrides.id ?? 'change-1',
    route_id: 'SELF',
    driver_name: 'Jane Driver',
    segment: 'AM',
    submitted_at: overrides.submitted_at ?? '2025-10-06T08:00:00.000Z',
    effective_date: overrides.effective_date ?? '2025-10-06',
    previous_time: overrides.previous_time ?? '6:35-8:55',
    new_time: overrides.new_time ?? '6:35-9:10',
    computed_delta_minutes: delta,
    delta_minutes: delta,
    routing_adjustment: null,
    reason_category: 'OTHER',
    note: '',
    entered_by: 'Office',
    force_oct1_contract: false,
    ...overrides,
  };
}

function seedLog() {
  return [
    {
      id: 'seed-am',
      route_id: 'SELF',
      driver_name: 'Jane Driver',
      segment: 'AM',
      submitted_at: '2025-09-02T08:00:00.000Z',
      effective_date: '2025-09-02',
      previous_time: '6:35-8:55',
      new_time: '6:35-8:55',
      computed_delta_minutes: 0,
      delta_minutes: 0,
      reason_category: 'OTHER',
      note: '',
      entered_by: 'Office',
    },
  ];
}

describe('forcedContractOnPlan', () => {
  it('locks on the accepted date', () => {
    const plan = forcedContractOnPlan('2025-11-03', '2025-10-06');
    assert.equal(plan.rule, 'forced_contract_on');
    assert.equal(plan.becomes_effective_on, '2025-11-03');
    assert.equal(plan.window_expires_date, '2025-11-02');
    assert.equal(forcedContractOnDate('2025-11-03'), '2025-11-03');
  });
});

describe('requireAcceptForStable', () => {
  it('holds under-30 lock-in until force_contract_on is accepted', () => {
    const change = makeChange({ delta_minutes: 15 });
    let state = applyChangeToRoute(null, change, calendar, change.effective_date, 15, {
      changeLog: [change],
      requireAcceptForStable: true,
    });
    assert.equal(state.status, 'ACCUMULATING');

    state = applyWindowExpiration(state, '2025-12-01', {
      routeId: 'SELF',
      changeLog: [change],
      schoolCalendar: calendar,
      requireAcceptForStable: true,
    });
    assert.equal(state.status, 'ACCUMULATING');

    const accepted = { ...change, force_contract_on: '2025-10-28' };
    state = applyChangeToRoute(null, accepted, calendar, accepted.effective_date, 15, {
      changeLog: [accepted],
      requireAcceptForStable: true,
    });
    state = applyWindowExpiration(state, '2025-10-28', {
      routeId: 'SELF',
      changeLog: [accepted],
      schoolCalendar: calendar,
      requireAcceptForStable: true,
    });
    assert.equal(state.status, 'STABLE');
    assert.equal(state.change_reports.at(-1).outcome, 'STABLE');
    assert.equal(state.change_reports.at(-1).forced_contract_on, '2025-10-28');
  });

  it('still closes bid outcomes without Accept', () => {
    const change = makeChange({
      delta_minutes: 40,
      new_time: '6:35-9:35',
      effective_date: '2025-10-06',
      submitted_at: '2025-10-06T08:00:00.000Z',
    });
    let state = applyChangeToRoute(null, change, calendar, change.effective_date, 40, {
      changeLog: [change],
      requireAcceptForStable: true,
    });
    state = applyWindowExpiration(state, '2026-05-01', {
      routeId: 'SELF',
      changeLog: [change],
      schoolCalendar: calendar,
      requireAcceptForStable: true,
    });
    assert.equal(state.status, 'BID_PENDING');
  });
});

describe('contractTimeChanges helpers', () => {
  it('normalizes acceptances and builds deep links', () => {
    const record = normalizeContractAcceptance({
      changeId: 'c1',
      routeId: 'p1',
      effectiveDate: '2025-11-03',
      times: { AM: '6:35-9:10', MIDDAY: null, PM: '14:00-16:00' },
      acceptedBy: 'Pat',
    });
    assert.equal(record.reportedToPayroll, true);
    assert.equal(contractAcceptanceMap({ c1: record }).c1.routeId, 'p1');
    assert.match(
      contractAcceptUrl({
        origin: 'https://example.test',
        changeId: 'c1',
        pathname: '/office/',
      }),
      /sheet=contract-time-changes/
    );
  });

  it('marks overdue suggestions after becomes_on', () => {
    const change = makeChange({ id: 'open', delta_minutes: 15 });
    const log = [...seedLog(), change];
    const entry = rebuildEmployeeRouteState(log, calendar, '2025-10-06', {}, {
      requireAcceptForStable: true,
    });
    const snap = buildEmployeeSnapshot({
      profile: { name: '104', start_date: '2025-09-02' },
      changeLog: log,
      entry,
      calendar,
      asOfDate: '2025-10-06',
    });
    const row = (snap.schedule_history || []).find((item) => item.change_id === 'open');
    const pending = suggestionFromHistoryRow({
      profile: {
        id: 'p1',
        name: '104',
        driver_name: 'Jane Driver',
        start_date: '2025-09-02',
        assignments: [{ driver_name: 'Jane Driver', from: '2025-09-02', until: null }],
      },
      row,
      driverName: 'Jane Driver',
      asOf: '2025-10-06',
    });
    assert.equal(pending?.accepted, false);
    assert.equal(pending?.awardedOn, '2025-09-02');
    assert.equal(pending?.driverName, 'Jane Driver');
    const late = suggestionFromHistoryRow({
      profile: { id: 'p1', name: '104' },
      row,
      asOf: '2026-06-01',
    });
    assert.equal(late?.overdue, true);
    assert.equal(late?.resolved, false);
    assert.equal(suggestionStatusLabel(late), 'Past due');
    assert.equal(suggestionStatusLabel(pending), 'Pending');
    assert.ok(
      compareSuggestions(
        { becomesOn: '2025-11-25', changeDate: '2025-11-02', routeName: '10' },
        { becomesOn: '2025-10-01', changeDate: '2025-09-08', routeName: '10', overdue: true }
      ) < 0
    );
  });

  it('keeps a closed bid in the history and does not treat it as past due', () => {
    const change = makeChange({
      id: 'bid',
      delta_minutes: 40,
      new_time: '6:35-9:35',
      effective_date: '2025-10-06',
    });
    const log = [...seedLog(), change];
    const entry = rebuildEmployeeRouteState(log, calendar, '2026-05-01', {}, {
      requireAcceptForStable: true,
    });
    const snap = buildEmployeeSnapshot({
      profile: { name: '104', start_date: '2025-09-02' },
      changeLog: log,
      entry,
      calendar,
      asOfDate: '2026-05-01',
    });
    const row = (snap.schedule_history || []).find((item) => item.change_id === 'bid');
    const suggestion = suggestionFromHistoryRow({
      profile: { id: 'p1', name: '104' },
      row,
      asOf: '2026-05-01',
    });
    assert.equal(suggestion?.contractStatus, 'bid_pending');
    assert.equal(suggestion?.resolved, true);
    assert.equal(suggestion?.overdue, false);
    assert.equal(suggestionStatusLabel(suggestion), 'Up for bid');
    assert.ok(suggestion?.becomesOn);
  });

  it('snaps suggested Hours when quarter-hour contract snap is on', () => {
    const times = snapSuggestionTimes(
      { AM: '7:00-9:20', MIDDAY: null, PM: '14:05-16:50' },
      { snapContractClocks: true }
    );
    // Default bands: :20→:15, :05→:00, :50→:45.
    assert.deepEqual(times, { AM: '7:00-9:15', MIDDAY: null, PM: '14:00-16:45' });
    assert.equal(
      timesLabel(times),
      'AM 7:00 AM-9:15 AM · PM 2:00 PM-4:45 PM'
    );
    assert.deepEqual(
      snapSuggestionTimes(
        { AM: '7:00-9:20', MIDDAY: null, PM: '14:05-16:50' },
        { snapContractClocks: false }
      ),
      { AM: '7:00-9:20', MIDDAY: null, PM: '14:05-16:50' }
    );

    const change = makeChange({
      id: 'snap-hours',
      delta_minutes: 15,
      previous_time: '7:00-9:05',
      new_time: '7:00-9:20',
    });
    const log = [
      {
        ...seedLog()[0],
        previous_time: '7:00-9:05',
        new_time: '7:00-9:05',
      },
      {
        id: 'seed-pm',
        route_id: 'SELF',
        driver_name: 'Jane Driver',
        segment: 'PM',
        submitted_at: '2025-09-02T08:00:00.000Z',
        effective_date: '2025-09-02',
        previous_time: '14:05-16:50',
        new_time: '14:05-16:50',
        computed_delta_minutes: 0,
        delta_minutes: 0,
        reason_category: 'OTHER',
        note: '',
        entered_by: 'Office',
      },
      change,
    ];
    const entry = rebuildEmployeeRouteState(log, calendar, '2025-10-06', {}, {
      requireAcceptForStable: true,
    });
    const snap = buildEmployeeSnapshot({
      profile: { name: '104', start_date: '2025-09-02' },
      changeLog: log,
      entry,
      calendar,
      asOfDate: '2025-10-06',
    });
    const row = (snap.schedule_history || []).find((item) => item.change_id === 'snap-hours');
    const suggestion = suggestionFromHistoryRow({
      profile: { id: 'p1', name: '104' },
      row,
      asOf: '2025-10-06',
      snapContractClocks: true,
    });
    assert.equal(suggestion?.times?.AM, '7:00-9:15');
    assert.equal(suggestion?.times?.PM, '14:00-16:45');
    assert.match(suggestion?.timesLabel || '', /9:15 AM/);
    assert.match(suggestion?.timesLabel || '', /2:00 PM-4:45 PM/);
  });

  it('snaps only the routing dates inside a snapping range', () => {
    const change = makeChange({
      id: 'range-hours',
      delta_minutes: 15,
      previous_time: '7:00-9:05',
      new_time: '7:00-9:20',
    });
    const log = [
      {
        ...seedLog()[0],
        previous_time: '7:00-9:05',
        new_time: '7:00-9:05',
      },
      {
        id: 'seed-pm',
        route_id: 'SELF',
        driver_name: 'Jane Driver',
        segment: 'PM',
        submitted_at: '2025-09-02T08:00:00.000Z',
        effective_date: '2025-09-02',
        previous_time: '14:05-16:50',
        new_time: '14:05-16:50',
        computed_delta_minutes: 0,
        delta_minutes: 0,
        reason_category: 'OTHER',
        note: '',
        entered_by: 'Office',
      },
      change,
    ];
    const entry = rebuildEmployeeRouteState(log, calendar, '2025-10-06', {}, {
      requireAcceptForStable: true,
      snapContractClocks: false,
    });
    const snap = buildEmployeeSnapshot({
      profile: { name: '104', start_date: '2025-09-02' },
      changeLog: log,
      entry,
      calendar,
      asOfDate: '2025-10-06',
      snapContractClocks: false,
    });
    const row = (snap.schedule_history || []).find((item) => item.change_id === 'range-hours');
    const outside = suggestionFromHistoryRow({
      profile: { id: 'p1', name: '104' },
      row,
      asOf: '2025-10-06',
      snapContractClocks: false,
      contractHoursMethodRanges: [{ from: '2025-11-01', to: '2025-11-30', mode: 'snap' }],
    });
    const inside = suggestionFromHistoryRow({
      profile: { id: 'p1', name: '104' },
      row,
      asOf: '2025-10-06',
      snapContractClocks: false,
      contractHoursMethodRanges: [{ from: '2025-10-01', to: '2025-10-31', mode: 'snap' }],
    });
    assert.equal(outside?.times?.AM, '7:00-9:20');
    assert.equal(inside?.times?.AM, '7:00-9:15');
    assert.equal(inside?.times?.PM, '14:00-16:45');
  });

  it('rounds each run for the total when quarter-hour snapping is off', () => {
    // Raw sum is 115 + 75 + 145 = 335 minutes (5 hr 35 min).
    // Each run rounds on its own: 120 + 75 + 150 = 5 hr 45 min.
    const html = timesStackHtml({
      AM: '7:05-9:00',
      MIDDAY: '11:10-12:25',
      PM: '14:20-16:45',
    });
    assert.match(html, /7:05 AM/);
    assert.match(html, /TOTAL HOURS: 5 hr 45 min/);
    assert.doesNotMatch(html, /5 hr 35 min/);
  });

  it('totals snapped quarter-hour clocks as those durations', () => {
    const html = timesStackHtml({
      AM: '6:45-8:45',
      PM: '14:15-16:30',
    });
    assert.match(html, /TOTAL HOURS: 4 hr 15 min/);
  });
});
