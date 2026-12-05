import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  absenceAlertText,
  absenceReminderLabel,
  alertsForAbsence,
  alertsForOutOfService,
  dueAbsenceReminders,
  freshAlerts,
  matchPostedDriver,
  normalizeTextAlertSettings,
  optInForDriver,
  outOfServiceAlertText,
  planAbsenceReminders,
  rememberAlerts,
  riderInitials,
  routeClockInMinutes,
} from '../office-tracker/src/routeTextAlerts.js';
import { readRouteTextOptIns, saveRouteTextOptIn } from '../office-tracker/src/routeTextStore.js';

const SHEET = [
  { route: '10', bus: '61', driver: 'Rhys' },
  { route: '6', bus: '11', driver: 'Jeremy' },
  { route: '7', bus: '21', driver: 'David B' },
  { route: '70', bus: '90', driver: 'David S' },
  { route: '22', bus: '52', driver: '' },
];

describe('route text alerts', () => {
  it('writes the rider initials the way the sample text does', () => {
    assert.equal(riderInitials('Jane Doe'), 'J.D.');
    assert.equal(riderInitials('J.D.'), 'J.D.');
    assert.equal(riderInitials('J D'), 'J.D.');
  });

  it('builds the two message shapes', () => {
    assert.equal(
      absenceAlertText({ route: '10', portion: 'AM', rider: 'Jane Doe' }),
      'MeepleUp, LLC: RT 10 AM J.D. NOT RIDING'
    );
    assert.equal(outOfServiceAlertText('11'), 'MeepleUp, LLC: B 11 OUT OF SERVICE');
  });

  it('matches one posted driver and refuses a shared first name', () => {
    assert.equal(matchPostedDriver(SHEET, 'rhys smoker'), 'Rhys');
    assert.equal(matchPostedDriver(SHEET, 'David B'), 'David B');
    assert.equal(matchPostedDriver(SHEET, 'David'), '');
  });

  it('texts the driver posted on that route, and nobody else', () => {
    const optIns = [{ driver: 'Rhys', phone: '3605550100' }];
    const sent = alertsForAbsence(
      { rider: 'Jane Doe', route: '10', portions: ['AM'] },
      SHEET,
      optIns
    );
    assert.deepEqual(sent.messages.map((row) => row.body), ['MeepleUp, LLC: RT 10 AM J.D. NOT RIDING']);
    assert.equal(sent.messages[0].driver, 'Rhys');
    assert.equal(sent.messages[0].phone, '3605550100');

    const fullNameSheet = [{ route: '10', bus: '61', driver: 'Rhys Smoker' }];
    assert.equal(optInForDriver(optIns, 'Rhys Smoker', fullNameSheet)?.phone, '3605550100');

    const other = alertsForAbsence({ rider: 'Jane Doe', route: '6', portions: ['PM'] }, SHEET, optIns);
    assert.equal(other.messages.length, 0);
    assert.match(other.reason, /Jeremy/);
  });

  it('texts the driver posted on the bus that is out of service', () => {
    const optIns = [
      { driver: 'Jeremy', phone: '3605550199' },
      { driver: 'Rhys', phone: '3605550100' },
    ];
    const sent = alertsForOutOfService('11', SHEET, optIns);
    assert.deepEqual(
      sent.messages.map((row) => ({ driver: row.driver, body: row.body })),
      [{ driver: 'Jeremy', body: 'MeepleUp, LLC: B 11 OUT OF SERVICE' }]
    );
  });

  it('does not queue the same text twice', () => {
    const message = {
      id: 'absence|10|am|j.d.|3605550100',
      body: 'MeepleUp, LLC: RT 10 AM J.D. NOT RIDING',
    };
    assert.equal(freshAlerts([], [message]).length, 1);
    const sent = rememberAlerts([], [message]);
    assert.equal(freshAlerts(sent, [message]).length, 0);
  });

  it('keeps a clock-in reminder until that route clocks in', () => {
    assert.equal(normalizeTextAlertSettings(null).absentAtClockIn, false);
    assert.equal(normalizeTextAlertSettings({ absentAtClockIn: true }).absentAtClockIn, true);
    const clocks = [
      { route: '10', run: 'AM', clockIn: '6:50' },
      { route: '10', run: 'PM', clockIn: '14:05' },
    ];
    assert.equal(routeClockInMinutes(clocks, '10', 'AM'), 6 * 60 + 50);
    assert.equal(routeClockInMinutes(clocks, '10', 'PM'), 14 * 60 + 5);

    const early = planAbsenceReminders({
      rider: 'Jane Doe',
      posts: [{ route: '10', date: '2026-12-03', portions: ['AM', 'PM'] }],
      assignments: clocks,
      today: '2026-12-03',
      nowMinutes: 6 * 60 + 40,
      pending: [],
    });
    assert.equal(early.sendNow.length, 0);
    assert.deepEqual(
      early.pending.map((item) => item.portion),
      ['AM', 'PM']
    );
    assert.match(early.notes[0], /6:50 AM/);
    assert.equal(
      absenceReminderLabel(early.pending[0], clocks, '2026-12-03'),
      'Jane Doe · Route 10 AM · 6:50 AM'
    );

    const again = planAbsenceReminders({
      rider: 'Jane Doe',
      posts: [{ route: '10', date: '2026-12-03', portions: ['AM'] }],
      assignments: clocks,
      today: '2026-12-03',
      nowMinutes: 6 * 60 + 40,
      pending: early.pending,
    });
    assert.equal(again.pending.length, 2);

    const due = dueAbsenceReminders(early.pending, {
      today: '2026-12-03',
      nowMinutes: 6 * 60 + 50,
      assignments: clocks,
    });
    assert.deepEqual(due.due.map((item) => item.portion), ['AM']);
    assert.deepEqual(due.waiting.map((item) => item.portion), ['PM']);

    const later = planAbsenceReminders({
      rider: 'Jane Doe',
      posts: [
        { route: '10', date: '2026-12-03', portions: ['AM'] },
        { route: '10', date: '2026-12-04', portions: ['AM'] },
      ],
      assignments: clocks,
      today: '2026-12-03',
      nowMinutes: 7 * 60,
      pending: [],
    });
    assert.deepEqual(later.sendNow, [{ route: '10', portions: ['AM'], date: '2026-12-03' }]);
    assert.equal(later.pending[0].date, '2026-12-04');
    assert.match(later.notes[0], /2026-12-04/);

    const noClock = planAbsenceReminders({
      rider: 'Jane Doe',
      posts: [{ route: '6', date: '2026-12-03', portions: ['MID'] }],
      assignments: clocks,
      today: '2026-12-03',
      nowMinutes: 8 * 60,
      pending: [],
    });
    assert.equal(noClock.sendNow.length, 1);
    assert.match(noClock.notes[0], /no clock-in/);

    const stale = dueAbsenceReminders(
      [{ id: 'old', rider: 'Jane Doe', route: '10', portion: 'AM', date: '2026-12-02' }],
      { today: '2026-12-03', nowMinutes: 8 * 60, assignments: clocks }
    );
    assert.equal(stale.due.length, 0);
    assert.equal(stale.waiting.length, 0);
  });

  it('gives each clock-in day its own text', () => {
    const optIns = [{ driver: 'Rhys', phone: '3605550100' }];
    const sent = alertsForAbsence(
      { rider: 'Jane Doe', route: '10', portions: ['AM'], date: '2026-12-03' },
      SHEET,
      optIns
    );
    assert.equal(sent.messages[0].id, 'absence|10|am|jane doe|3605550100|2026-12-03');
  });

  it('texts a later absence and a different student who shares those initials', () => {
    const optIns = [{ driver: 'Rhys', phone: '3605550100' }];
    const jane = alertsForAbsence(
      { rider: 'Jane Doe', route: '10', portions: ['AM'], date: '2026-12-03' },
      SHEET,
      optIns
    );
    const john = alertsForAbsence(
      { rider: 'John Doe', route: '10', portions: ['AM'], date: '2026-12-03' },
      SHEET,
      optIns
    );
    const later = alertsForAbsence(
      { rider: 'Jane Doe', route: '10', portions: ['AM'], dates: ['2026-12-10'] },
      SHEET,
      optIns
    );
    assert.equal(jane.messages[0].id, 'absence|10|am|jane doe|3605550100|2026-12-03');
    assert.equal(john.messages[0].id, 'absence|10|am|john doe|3605550100|2026-12-03');
    const sent = rememberAlerts([], jane.messages);
    assert.equal(freshAlerts(sent, jane.messages).length, 0);
    assert.equal(freshAlerts(sent, john.messages).length, 1);
    assert.equal(freshAlerts(sent, later.messages).length, 1);

    const today = alertsForOutOfService('11', SHEET, [{ driver: 'Jeremy', phone: '3605550199' }], '2026-12-03');
    const nextDay = alertsForOutOfService('11', SHEET, [{ driver: 'Jeremy', phone: '3605550199' }], '2026-12-04');
    const marked = rememberAlerts([], today.messages);
    assert.equal(freshAlerts(marked, today.messages).length, 0);
    assert.equal(freshAlerts(marked, nextDay.messages).length, 1);
  });

  it('keeps a sign-up under the posted driver name', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'route-text-'));
    const saved = await saveRouteTextOptIn(dir, { driver: 'Rhys Smoker', phone: '(360) 555-0100' }, SHEET);
    assert.equal(saved[0].driver, 'Rhys');
    assert.equal(saved[0].phone, '3605550100');
    const again = await saveRouteTextOptIn(dir, { driver: 'Rhys', phone: '3605550101' }, SHEET);
    assert.equal(again.length, 1);
    assert.equal(again[0].phone, '3605550101');
    assert.equal(optInForDriver(await readRouteTextOptIns(dir), 'Rhys', SHEET).phone, '3605550101');
    const raw = await readFile(path.join(dir, 'route-text-opt-ins.json'), 'utf8');
    assert.match(raw, /3605550101/);
  });
});
