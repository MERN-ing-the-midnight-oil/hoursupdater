import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeDeltaMinutes } from '../src/logic/timeUtils.js';
import { EMPLOYEE_ROUTE_ID } from '../employee-tracker/src/snapshot.js';
import { prepareCalendar } from '../employee-tracker/web/publicHistory.js';
import {
  LOCAL_CONTRACT_SNAP_KEY,
  contractViewFromPayload,
  localContractSnapChoice,
  publicContractSnapOptions,
  rememberLocalContractSnap,
  contractHoursDecimal,
  matchesContractSearch,
  suggestedContractItems,
  suggestedContractsHtml,
} from '../employee-tracker/web/suggestedContracts.js';

function event(routeId, driver, segment, previous, next, date, index, note) {
  const delta = computeDeltaMinutes(previous, next);
  return {
    id: `${routeId}-${index}`,
    route_id: EMPLOYEE_ROUTE_ID,
    driver_name: driver,
    segment,
    submitted_at: `${date}T12:00:00.${String(index).padStart(3, '0')}Z`,
    effective_date: date,
    previous_time: previous,
    new_time: next,
    computed_delta_minutes: delta,
    delta_minutes: delta,
    note,
  };
}

function route(name, driver, changes, asOf) {
  const start = '2026-08-31';
  const seeds = [
    ['AM', '6:00-8:00'],
    ['MIDDAY', '11:00-12:00'],
    ['PM', '14:00-16:00'],
  ].map(([segment, range], index) =>
    event(name, driver, segment, range, range, start, index, 'Starting schedule')
  );
  return {
    id: `route-${name}`,
    name,
    driver_name: driver,
    start_date: start,
    view_as_of: asOf,
    assignments: [{ driver_name: driver, from: start, until: null }],
    changeLog: [...seeds, ...changes],
  };
}

function assertReadOnly(html) {
  assert.doesNotMatch(html, /<button/i);
  assert.doesNotMatch(html, /<form/i);
  assert.doesNotMatch(html, /<input/i);
  assert.doesNotMatch(html, /<textarea/i);
  assert.doesNotMatch(html, /<select/i);
  assert.doesNotMatch(html, /contenteditable/i);
  assert.doesNotMatch(html, /<a\b/i);
  assert.match(html, /teamster union rules/);
  assert.match(html, /Snap contract times off/);
  assert.match(html, /Snap Contract times on/);
}

describe('suggested contract time-changes', () => {
  it('uses the office snap defaults and keeps under-30 changes pending until recorded', () => {
    prepareCalendar(null);
    assert.equal(publicContractSnapOptions({}).snapContractClocks, true);
    assert.equal(publicContractSnapOptions({}).requireAcceptForStable, true);
    assert.equal(publicContractSnapOptions({ contractQuarterHourSnap: false }).snapContractClocks, false);
    const profile = route(
      '12',
      'Ada Lovelace',
      [event('12', 'Ada Lovelace', 'AM', '6:00-8:00', '6:00-8:15', '2026-10-06', 4, 'AM grew a little')],
      '2026-10-08'
    );
    const items = suggestedContractItems([profile], { asOf: '2026-10-08', snap: {} });
    assert.equal(items.length, 1);
    assert.equal(items[0].routeName, '12');
    assert.equal(items[0].accepted, false);
    assert.equal(items[0].resolved, false);
    assert.match(items[0].reasonLabel, /30 minutes increase/);
    assert.match(items[0].timesLabel, /8:15 AM/);
    const late = suggestedContractItems([profile], { asOf: '2027-06-01', snap: {} });
    assert.equal(late[0].overdue, true);
    const html = suggestedContractsHtml([profile], { asOf: '2026-10-08', snap: {} });
    assert.match(html, /Route 12/);
    assert.doesNotMatch(html, /Ada Lovelace/);
    assert.match(html, /Pending/);
    assert.match(html, /New contract hours/);
    assert.match(html, /<strong>5\.25<\/strong>/);
    assert.equal(
      contractHoursDecimal({ AM: '6:50-8:40', MIDDAY: null, PM: '14:10-16:25' }),
      '4.00'
    );
    assert.equal(
      contractHoursDecimal(
        { AM: '6:50-8:40', MIDDAY: null, PM: '14:10-16:25' },
        { snapContractClocks: true }
      ),
      '4.25'
    );
    assert.match(html, /Calculated effective/);
    assert.match(html, /Rules used:/);
    assert.doesNotMatch(html, /Awarded/);
    assert.match(html, /waiting for the office to record/);
    assert.doesNotMatch(html, /Record this Contract Change/);
    assert.doesNotMatch(html, /Payroll/);
    assertReadOnly(html);
  });

  it('lists a 30-minute increase as a suggested bid for every driver to see', () => {
    prepareCalendar(null);
    const profile = route(
      '4',
      'Grace Hopper',
      [event('4', 'Grace Hopper', 'AM', '6:00-8:00', '6:00-8:40', '2026-10-06', 4, 'AM grew')],
      '2026-10-08'
    );
    const items = suggestedContractItems([profile], { asOf: '2026-10-08', snap: {} });
    assert.equal(items.length, 1);
    assert.match(items[0].reasonLabel, /bid/);
    assert.match(suggestedContractsHtml([profile], { asOf: '2026-10-08', snap: {} }), /Route 4/);
  });

  it('marks a recorded change and keeps an office-set change that is not in the clock log', () => {
    prepareCalendar(null);
    const profile = route(
      '12',
      'Ada Lovelace',
      [event('12', 'Ada Lovelace', 'AM', '6:00-8:00', '6:00-8:15', '2026-10-06', 4, 'AM grew a little')],
      '2026-10-08'
    );
    const view = contractViewFromPayload({
      contractAcceptances: {
        '12-4': {
          changeId: '12-4',
          routeId: 'route-12',
          routeName: '12',
          effectiveDate: '2026-10-27',
          times: { AM: '6:00-8:15', MIDDAY: '11:00-12:00', PM: '14:00-16:00' },
          source: 'suggestion',
          acceptedBy: 'Pat Office',
        },
        'set-1': {
          changeId: 'set-1',
          routeId: 'route-12',
          routeName: '12',
          effectiveDate: '2026-11-02',
          times: { AM: '6:00-8:30', MIDDAY: null, PM: '14:00-16:00' },
          source: 'arbitrary_set',
        },
      },
      contractSnap: { contractQuarterHourSnap: false },
    });
    const items = suggestedContractItems([profile], { asOf: '2026-10-08', ...view });
    assert.equal(items.length, 2);
    assert.equal(items[0].changeId, 'set-1');
    assert.equal(items[0].accepted, true);
    assert.equal(items[1].changeId, '12-4');
    assert.equal(items[1].accepted, true);
    const html = suggestedContractsHtml([profile], { asOf: '2026-10-08', ...view });
    assert.match(html, /Recorded/);
    assert.match(html, /8:30 AM/);
    assert.doesNotMatch(html, /Pat Office/);
    assert.match(html, /date ranges/);
    assertReadOnly(html);
  });

  it('changes contract dates on this device when snap is turned on or off', () => {
    prepareCalendar(null);
    const profile = route(
      '7',
      'Katherine Johnson',
      [event('7', 'Katherine Johnson', 'AM', '6:00-8:00', '6:52-8:36', '2026-09-15', 4, 'AM moved')],
      '2026-09-16'
    );
    const office = { contractQuarterHourSnap: true, bidBumpUseSnappedContractTimes: true };
    const storage = {
      value: null,
      getItem() {
        return this.value;
      },
      setItem(key, value) {
        this.saved = { key, value };
        this.value = value;
      },
    };
    assert.equal(localContractSnapChoice(storage, office), null);
    const followingOffice = suggestedContractItems([profile], {
      asOf: '2026-09-16',
      snap: office,
      snapEnabled: null,
    });
    const written = suggestedContractItems([profile], {
      asOf: '2026-09-16',
      snap: office,
      snapEnabled: false,
    });
    assert.equal(followingOffice.length, 1);
    assert.equal(written.length, 1);
    assert.notEqual(followingOffice[0].becomesOn, written[0].becomesOn);
    assert.notEqual(followingOffice[0].reason, written[0].reason);
    rememberLocalContractSnap(storage, false);
    assert.deepEqual(storage.saved, { key: LOCAL_CONTRACT_SNAP_KEY, value: 'off' });
    assert.equal(localContractSnapChoice(storage, office), false);
    const html = suggestedContractsHtml([profile], {
      asOf: '2026-09-16',
      snap: office,
      snapEnabled: false,
    });
    assert.match(html, /written clock times/);
    assert.match(html, /office setting stays as it is/);
    assert.doesNotMatch(html, /Save Settings/);
    assertReadOnly(html);
  });

  it('searches by route number', () => {
    prepareCalendar(null);
    const ada = route(
      '12',
      'Ada Lovelace',
      [event('12', 'Ada Lovelace', 'AM', '6:00-8:00', '6:00-8:15', '2026-10-06', 4, 'AM grew a little')],
      '2026-10-08'
    );
    const grace = route(
      'S 13',
      'Grace Hopper',
      [event('S 13', 'Grace Hopper', 'AM', '6:00-8:00', '6:00-8:40', '2026-10-06', 4, 'AM grew')],
      '2026-10-08'
    );
    const byName = suggestedContractsHtml([ada, grace], { asOf: '2026-10-08', snap: {}, query: 'ada' });
    assert.match(byName, /No contract time-changes match that route/);
    assert.doesNotMatch(byName, /Ada Lovelace/);
    assert.doesNotMatch(byName, /Grace Hopper/);
    const byRoute = suggestedContractsHtml([ada, grace], { asOf: '2026-10-08', snap: {}, query: 's13' });
    assert.match(byRoute, /Route S 13/);
    assert.doesNotMatch(byRoute, /Route 12/);
    assert.doesNotMatch(byRoute, /Grace Hopper/);
    assert.equal(matchesContractSearch({ routeName: 'S 13', driverName: 'Grace Hopper' }, 'S 13'), true);
    assert.equal(matchesContractSearch({ routeName: '12', driverName: 'Ada Lovelace' }, 'ada'), false);
    const none = suggestedContractsHtml([ada, grace], { asOf: '2026-10-08', snap: {}, query: 'nobody' });
    assert.match(none, /No contract time-changes match that route/);
    assertReadOnly(byRoute);
  });

  it('says when nothing is suggested', () => {
    prepareCalendar(null);
    const profile = route('9', 'Katherine Johnson', [], '2026-10-08');
    const html = suggestedContractsHtml([profile], { asOf: '2026-10-08', snap: {} });
    assert.match(html, /No suggested contract time-changes yet/);
    assertReadOnly(html);
  });
});
