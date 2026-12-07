import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PAGE_PASSWORD } from '../employee-tracker/web/publicHistory.js';
import {
  HALLWAY_READ_PASSWORD,
  buildHallwaySnapshot,
  hallwayAdditions,
  hallwayAlertCopy,
  hallwayFreshness,
  hallwayNotices,
  hallwayPasswordOk,
  hallwayRouteChoices,
  normalizeHallwaySubscription,
  phoneHallwayMarkup,
} from '../office-tracker/src/hallwaySnapshot.js';
import { memoryHallwayStore, publishHallway } from '../office-tracker/src/hallwayStore.js';

const DAY = '2026-12-06';

function board(extra = {}) {
  return buildHallwaySnapshot({
    date: DAY,
    publishedAt: '2026-12-06T15:00:00.000Z',
    absences: [],
    outOfService: [],
    assignments: [{ route: '17', bus: '80', run: 'AM' }, { route: '6', bus: '11', run: 'AM' }],
    announcements: [],
    announcementTypes: [],
    ...extra,
  });
}

describe('hallway snapshot', () => {
  it('uses the Teamster Tools password', () => {
    assert.equal(HALLWAY_READ_PASSWORD, PAGE_PASSWORD);
    assert.equal(hallwayPasswordOk('6111'), true);
    assert.equal(hallwayPasswordOk('nope'), false);
  });

  it('alerts a new absence on route 17', () => {
    const previous = board();
    const next = board({
      absences: [{ id: 'jane', name: 'Jane Doe', route: '17', when: 'AM', kind: 'student' }],
    });
    const added = hallwayAdditions(previous, next, '17');
    assert.equal(added.length, 1);
    assert.equal(hallwayAlertCopy(added).body, 'RT 17 AM J.D. NOT RIDING');
    assert.equal(hallwayAdditions(previous, next, '6').length, 0);
  });

  it('stays quiet when the same board is published again', () => {
    const snapshot = board({
      absences: [{ id: 'jane', name: 'Jane Doe', route: '17', when: 'AM', kind: 'student' }],
    });
    assert.deepEqual(hallwayAdditions(snapshot, snapshot, '17'), []);
    assert.equal(
      hallwayNotices(snapshot, snapshot, [{ endpoint: 'https://push.example/a', route: '17' }]).length,
      0
    );
  });

  it('does not alert a note on a different route', () => {
    const previous = board();
    const next = board({
      absences: [{ id: 'note-6', name: 'Gate is locked', route: '6', when: 'AM', kind: 'note' }],
    });
    assert.deepEqual(hallwayAdditions(previous, next, '17'), []);
    const onSix = hallwayAdditions(previous, next, '6');
    assert.equal(onSix.length, 1);
    assert.equal(hallwayAlertCopy(onSix).body, 'RT 6 AM NEW NOTE');
  });

  it('treats a rewritten note as an edit', () => {
    const previous = board({
      absences: [{ id: 'note-vest', name: 'Bring vest', route: '17', when: 'AM', kind: 'note' }],
    });
    const next = board({
      absences: [{ id: 'note-radio', name: 'Bring radio', route: '17', when: 'AM', kind: 'note' }],
    });
    assert.deepEqual(hallwayAdditions(previous, next, '17'), []);
  });

  it('alerts a new spare bus and keeps several additions in one notice', () => {
    const previous = board({
      absences: [{ id: 'jane', name: 'Jane Doe', route: '17', when: 'AM', kind: 'student' }],
    });
    const next = board({
      absences: [
        { id: 'jane', name: 'Jane Doe', route: '17', when: 'AM', kind: 'student' },
        { id: 'sam', name: 'Sam Lee', route: '17', when: 'PM', kind: 'student' },
      ],
      outOfService: [{ usualBus: '80', route: '17', spareBus: '42' }],
    });
    const copy = hallwayAlertCopy(hallwayAdditions(previous, next, '17'));
    assert.match(copy.body, /RT 17 PM S\.L\. NOT RIDING/);
    assert.match(copy.body, /SPARE 42/);
    assert.equal(copy.body.includes('\n'), true);
    assert.equal(copy.title, 'MeepleUp, LLC');
  });

  it('does not alert on the first publish', async () => {
    const store = memoryHallwayStore();
    await store.saveSubscription({
      endpoint: 'https://push.example/a',
      route: '17',
      keys: { p256dh: 'p', auth: 'a' },
    });
    const sent = [];
    const result = await publishHallway(
      store,
      board({ absences: [{ id: 'jane', name: 'Jane Doe', route: '17', when: 'AM' }] }),
      async (notice) => {
        sent.push(notice);
        return 'sent';
      }
    );
    assert.equal(result.sent, 0);
    assert.deepEqual(sent, []);
    await publishHallway(
      store,
      board({
        publishedAt: '2026-12-06T15:10:00.000Z',
        absences: [{ id: 'jane', name: 'Jane Doe', route: '17', when: 'AM' }],
      }),
      async (notice) => {
        sent.push(notice);
        return 'sent';
      }
    );
    assert.deepEqual(sent, []);
  });

  it('waits 5 minutes, and skips a change the office takes down', async () => {
    const store = memoryHallwayStore();
    await store.saveSubscription({
      endpoint: 'https://push.example/a',
      route: '17',
      keys: { p256dh: 'p', auth: 'a' },
      strength: 'quiet',
    });
    const sent = [];
    const send = async (notice) => {
      sent.push(notice);
      return 'sent';
    };
    const jane = { id: 'jane', name: 'Jane Doe', route: '17', when: 'AM', kind: 'student' };
    await publishHallway(store, board({ publishedAt: '2026-12-06T15:00:00.000Z' }), send);
    await publishHallway(
      store,
      board({ publishedAt: '2026-12-06T15:01:00.000Z', absences: [jane] }),
      send
    );
    assert.equal(sent.length, 0);
    await publishHallway(store, board({ publishedAt: '2026-12-06T15:06:00.000Z' }), send);
    assert.equal(sent.length, 0);
    await publishHallway(store, board({ publishedAt: '2026-12-06T15:07:00.000Z', absences: [jane] }), send);
    await publishHallway(store, board({ publishedAt: '2026-12-06T15:12:00.000Z', absences: [jane] }), send);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].body, 'RT 17 AM J.D. NOT RIDING');
    assert.equal(sent[0].strength, 'quiet');
    assert.equal(sent[0].urgency, 'low');
  });

  it('includes a new announcement for whichever single route the phone picked', async () => {
    const store = memoryHallwayStore();
    await store.saveSubscription({
      endpoint: 'https://push.example/a',
      route: '6',
      keys: { p256dh: 'p', auth: 'a' },
    });
    const sent = [];
    const send = async (notice) => {
      sent.push(notice.body);
      return 'sent';
    };
    const announcement = { id: 'a1', text: 'Yard meeting at 2', typeId: '', addedAt: '2026-12-06T15:01:00.000Z' };
    const jane = { id: 'jane', name: 'Jane Doe', route: '17', when: 'AM', kind: 'student' };
    await publishHallway(store, board({ publishedAt: '2026-12-06T15:00:00.000Z' }), send);
    await publishHallway(
      store,
      board({ publishedAt: '2026-12-06T15:01:00.000Z', announcements: [announcement], absences: [jane] }),
      send
    );
    await publishHallway(
      store,
      board({ publishedAt: '2026-12-06T15:06:00.000Z', announcements: [announcement], absences: [jane] }),
      send
    );
    assert.deepEqual(sent, ['Announcement: Yard meeting at 2']);
  });

  it('keeps a wording fix on the same clock and does not alert it twice', async () => {
    const store = memoryHallwayStore();
    await store.saveSubscription({
      endpoint: 'https://push.example/a',
      route: '17',
      keys: { p256dh: 'p', auth: 'a' },
    });
    const sent = [];
    const send = async (notice) => {
      sent.push(notice.body);
      return 'sent';
    };
    await publishHallway(store, board({ publishedAt: '2026-12-06T15:00:00.000Z' }), send);
    await publishHallway(
      store,
      board({
        publishedAt: '2026-12-06T15:01:00.000Z',
        absences: [{ id: 'note-vest', name: 'Bring vest', route: '17', when: 'AM', kind: 'note' }],
      }),
      send
    );
    await publishHallway(
      store,
      board({
        publishedAt: '2026-12-06T15:03:00.000Z',
        absences: [{ id: 'note-radio', name: 'Bring radio', route: '17', when: 'AM', kind: 'note' }],
      }),
      send
    );
    await publishHallway(
      store,
      board({
        publishedAt: '2026-12-06T15:06:00.000Z',
        absences: [{ id: 'note-radio', name: 'Bring radio', route: '17', when: 'AM', kind: 'note' }],
      }),
      send
    );
    assert.deepEqual(sent, ['RT 17 AM NEW NOTE']);
    await publishHallway(
      store,
      board({
        publishedAt: '2026-12-06T15:12:00.000Z',
        absences: [{ id: 'note-map', name: 'Bring the map', route: '17', when: 'AM', kind: 'note' }],
      }),
      send
    );
    assert.deepEqual(sent, ['RT 17 AM NEW NOTE']);
  });

  it('keeps one route on a phone', async () => {
    const store = memoryHallwayStore();
    const first = { endpoint: 'https://push.example/a', route: '17', keys: { p256dh: 'p', auth: 'a' } };
    await store.saveSubscription(first);
    await store.saveSubscription({ ...first, route: '6' });
    const rows = await store.listSubscriptions();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].route, '6');
    await store.deleteSubscription(first.endpoint);
    assert.equal((await store.listSubscriptions()).length, 0);
  });

  it('draws the route card without a signup code', () => {
    const html = phoneHallwayMarkup(
      board({
        absences: [{ id: 'jane', name: 'Jane Doe', route: '17', when: 'AM', kind: 'student' }],
        announcements: [{ id: 'a1', text: 'Yard meeting at 2', typeId: '', addedAt: '2026-12-06T15:00:00.000Z' }],
      })
    );
    assert.match(html, /board-route-name">17</);
    assert.match(html, /Jane Doe/);
    assert.match(html, /Yard meeting at 2/);
    assert.doesNotMatch(html, /data-scan-url|sms\/signup/);
  });

  it('says when the office browser has stopped publishing', () => {
    const fresh = hallwayFreshness('2026-12-06T15:00:00.000Z', Date.parse('2026-12-06T15:00:30.000Z'));
    assert.equal(fresh.stale, false);
    assert.match(fresh.label, /published this at/);
    const stale = hallwayFreshness('2026-12-06T15:00:00.000Z', Date.parse('2026-12-06T15:04:00.000Z'));
    assert.equal(stale.stale, true);
    assert.match(stale.label, /not updating/);
  });

  it('lists routes from the posted sheet', () => {
    assert.deepEqual(
      hallwayRouteChoices(board()).map((row) => row.label),
      ['6', '17']
    );
  });

  it('lists one route that has nothing on the board', () => {
    const labels = hallwayRouteChoices(board({ routes: ['22', 'S-01'] }), ['40']).map((row) => row.label);
    assert.deepEqual(labels, ['6', '17', '22', '40', 'S-01']);
  });

  it('stores one strength with the one route', () => {
    const quiet = normalizeHallwaySubscription({
      endpoint: 'https://push.example/a',
      keys: { p256dh: 'p', auth: 'a' },
      route: '17',
      strength: 'quiet',
    });
    assert.equal(quiet.route, '17');
    assert.equal(quiet.strength, 'quiet');
    const usual = normalizeHallwaySubscription({
      endpoint: 'https://push.example/a',
      keys: { p256dh: 'p', auth: 'a' },
      route: '22',
      strength: 'loud',
    });
    assert.equal(usual.strength, 'normal');
  });
});
