import assert from 'node:assert/strict';
import { mock, describe, it } from 'node:test';
import { applyStudentZones, clearZonarBoardCache, currentBusZones, inspectionsFromXml, inspectionsToday, pacificDayEpoch, pacificMinutesOf, powerEventsFromXml, studentCheckZoneFromXml } from '../office-tracker/src/zonarBoard.js';

describe('zonar inspections', () => {
  it('reads a completed inspection as Pacific minutes', () => {
    const epoch = Date.parse('2026-11-24T00:10:00Z') / 1000;
    assert.equal(pacificMinutesOf(epoch), 16 * 60 + 10);
    const xml = `<insplist><insp timestamp="${epoch}" endtime="${epoch}" stat="G" fleet="40" verified="1" config="STUDENT-1.0" cfglabel="Student Check">55</insp></insplist>`;
    assert.deepEqual(inspectionsFromXml(xml), [
      {
        id: '55',
        fleet: '40',
        label: 'Student Check',
        config: 'STUDENT-1.0',
        endAt: 16 * 60 + 10,
        verified: true,
        stat: 'G',
      },
    ]);
  });

  it('keeps an unfinished inspection from counting as done', () => {
    const epoch = Date.parse('2026-11-24T00:10:00Z') / 1000;
    const xml = `<insplist><insp endtime="${epoch}" stat="R" fleet="41" verified="0" cfglabel="Post Trip" /></insplist>`;
    const [row] = inspectionsFromXml(xml);
    assert.equal(row.fleet, '41');
    assert.equal(row.verified, false);
    assert.equal(row.label, 'Post Trip');
  });

  it('reads the Student Check zone inside a post-trip and ignores a report with no zones', () => {
    const epoch = Date.parse('2026-11-24T00:12:00Z') / 1000;
    const xml = `<inspinfo><zone name="DRIVERS SEAT AREA" timestamp="${epoch - 120}" status="ZOV"/><zone name="INSIDE BUS/STUDENT CHECK" timestamp="${epoch}" status="ZOV"/></inspinfo>`;
    assert.deepEqual(studentCheckZoneFromXml(xml), { name: 'INSIDE BUS/STUDENT CHECK', endAt: 16 * 60 + 12 });
    assert.equal(studentCheckZoneFromXml('<inspinfo><stat>R</stat></inspinfo>'), null);
    const rows = applyStudentZones(
      [
        { id: '9', fleet: '40', label: 'BUS POST-TRIP', endAt: 16 * 60 + 20, verified: true, stat: 'G' },
        { id: '10', fleet: '41', label: 'BUS POST-TRIP', endAt: 16 * 60 + 20, verified: false, stat: 'R' },
        { id: '11', fleet: '42', label: 'STUDENT CHECK', endAt: 16 * 60 + 3, verified: true, stat: 'G' },
      ],
      new Map([['9', { name: 'INSIDE BUS/STUDENT CHECK', endAt: 16 * 60 + 12 }]])
    );
    assert.equal(rows[0].studentZone.endAt, 16 * 60 + 12);
    assert.equal(rows[0].id, undefined);
    assert.equal(rows[1].studentZone, undefined);
    assert.equal(rows[2].label, 'STUDENT CHECK');
    assert.equal(rows[2].studentZone, undefined);
  });
});

describe('zonar power events', () => {
  it('reads a clock and a dated Power On', () => {
    assert.deepEqual(powerEventsFromXml('<event time="06:50" reasons="12"/>'), [{ at: 6 * 60 + 50, on: true, off: false }]);
    assert.deepEqual(powerEventsFromXml('<event time="2026-12-08 06:22:00" reasons="12"/><event time="2026-12-08 08:01:00" reasons="7"/>'), [
      { at: 6 * 60 + 22, on: true, off: false, date: '2026-12-08' },
      { at: 8 * 60 + 1, on: false, off: true, date: '2026-12-08' },
    ]);
  });

  it('reads an epoch as Pacific time', () => {
    const epoch = pacificDayEpoch('2026-12-08', 6 * 60 + 22);
    const [event] = powerEventsFromXml(`<event time="${epoch}" reasons="12"/>`);
    assert.equal(event.date, '2026-12-08');
    assert.equal(event.at, 6 * 60 + 22);
    assert.equal(event.on, true);
  });
});

describe('zonar board traffic', () => {
  const auth = { customer: 'yard', username: 'office', password: 'secret' };

  it('downloads the fleet position once and shares it', async () => {
    clearZonarBoardCache();
    let calls = 0;
    const xml = '<fleet><asset id="9" fleet="61"><loi>Transportation</loi></asset><asset id="8" fleet="42"><loi>School</loi></asset></fleet>';
    mock.method(globalThis, 'fetch', async () => {
      calls += 1;
      return new Response(xml, { status: 200 });
    });
    try {
      const [first, second] = await Promise.all([currentBusZones(auth), currentBusZones(auth)]);
      assert.equal(calls, 1);
      assert.deepEqual(first, [
        { id: '9', fleet: '61', zone: 'Transportation' },
        { id: '8', fleet: '42', zone: 'School' },
      ]);
      assert.deepEqual(second, first);
      await currentBusZones(auth);
      assert.equal(calls, 1);
      await currentBusZones({ ...auth, customer: 'other' });
      assert.equal(calls, 2);
    } finally {
      mock.restoreAll();
      clearZonarBoardCache();
    }
  });

  it('reads a stopped bus from the position feed', async () => {
    clearZonarBoardCache();
    const xml = '<fleet><asset id="9" fleet="61"><speed>0</speed><loi>School</loi></asset><asset id="8" fleet="42"><speed>28</speed><loi></loi></asset></fleet>';
    mock.method(globalThis, 'fetch', async () => new Response(xml, { status: 200 }));
    try {
      const buses = await currentBusZones(auth, { maxAge: 0 });
      assert.equal(buses[0].speed, 0);
      assert.equal(buses[1].speed, 28);
    } finally {
      mock.restoreAll();
      clearZonarBoardCache();
    }
  });

  it('keeps today\'s inspection list for five minutes', async () => {
    clearZonarBoardCache();
    let calls = 0;
    const epoch = Date.parse('2026-11-24T00:10:00Z') / 1000;
    const xml = `<insplist><insp timestamp="${epoch}" endtime="${epoch}" stat="G" fleet="40" verified="1" config="STUDENT-1.0" cfglabel="Student Check">55</insp></insplist>`;
    mock.method(globalThis, 'fetch', async () => {
      calls += 1;
      return new Response(xml, { status: 200 });
    });
    try {
      const first = await inspectionsToday(auth);
      const second = await inspectionsToday(auth);
      assert.equal(calls, 1);
      assert.equal(first.length, 1);
      assert.equal(second[0].fleet, '40');
      assert.equal(second[0].endAt, 16 * 60 + 10);
    } finally {
      mock.restoreAll();
      clearZonarBoardCache();
    }
  });
});