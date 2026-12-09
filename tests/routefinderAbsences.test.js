import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ABSENCE_NO_TRANSPORTATION_ID,
  absenceRequirementBody,
  absenceRequirementPlans,
  requirementIdsOf,
  tripIdsForAbsencePlan,
} from '../office-tracker/src/routefinderAbsences.js';

describe('absence requirements for Wayfinder', () => {
  it('covers one part of one day', () => {
    const plans = absenceRequirementPlans([{ date: '2026-12-03', when: 'AM' }]);
    assert.equal(plans.length, 1);
    assert.equal(plans[0].sessionId, 0);
    assert.equal(plans[0].start, '2026-12-03');
    assert.equal(plans[0].end, '2026-12-03');
    assert.equal(plans[0].weekdays.Thursday, true);
    assert.equal(plans[0].weekdays.Friday, false);
  });

  it('keeps a consecutive run as one requirement and splits a gap', () => {
    const together = absenceRequirementPlans([
      { date: '2026-12-03', when: 'PM' },
      { date: '2026-12-04', when: 'PM' },
    ]);
    assert.equal(together.length, 1);
    assert.equal(together[0].sessionId, 1);
    assert.equal(together[0].start, '2026-12-03');
    assert.equal(together[0].end, '2026-12-04');
    assert.equal(together[0].weekdays.Thursday, true);
    assert.equal(together[0].weekdays.Friday, true);
    assert.equal(together[0].weekdays.Saturday, false);

    const gap = absenceRequirementPlans([
      { date: '2026-12-04', when: 'AM' },
      { date: '2026-12-07', when: 'AM' },
    ]);
    assert.deepEqual(
      gap.map((plan) => [plan.start, plan.end, plan.weekdays.Friday, plan.weekdays.Monday, plan.weekdays.Saturday]),
      [
        ['2026-12-04', '2026-12-04', true, false, false],
        ['2026-12-07', '2026-12-07', false, true, false],
      ]
    );
  });

  it('gives each part of the day its own session, including a month boundary', () => {
    const plans = absenceRequirementPlans([
      { date: '2026-11-30', when: 'BOTH' },
      { date: '2026-12-01', when: 'AM,MID' },
    ]);
    assert.deepEqual(
      plans.map((plan) => [plan.sessionId, plan.start, plan.end]),
      [
        [0, '2026-11-30', '2026-12-01'],
        [1, '2026-11-30', '2026-11-30'],
        [2, '2026-12-01', '2026-12-01'],
      ]
    );
  });

  it('builds an additional requirement and leaves the default route alone', () => {
    const [plan] = absenceRequirementPlans([{ date: '2026-12-03', when: 'PM' }]);
    const body = absenceRequirementBody(plan, { studentId: 42, dbid: '71' });
    assert.equal(body.Type, 1);
    assert.equal(body.Id, 0);
    assert.equal(body.StudentId, 42);
    assert.equal(body.DBID, 71);
    assert.equal(body.SessionID, 1);
    assert.equal(body.NoTransportationId, ABSENCE_NO_TRANSPORTATION_ID);
    assert.equal(body.StartDate, '2026-12-03T00:00:00');
    assert.equal(body.EndDate, '2026-12-03T00:00:00');
    assert.equal(body.SchoolCode, null);
    assert.equal(body.Thursday, true);
    assert.equal(body.Friday, false);
    assert.deepEqual(requirementIdsOf([4, '4', 0, -1, 9, 4]), [4, 9]);
  });

  it('connects the absence to the trips that run that part of the day', () => {
    const week = { Sunday: false, Monday: true, Tuesday: true, Wednesday: true, Thursday: true, Friday: true, Saturday: false };
    const notThursday = { ...week, Thursday: false };
    const thursday = { Sunday: false, Monday: false, Tuesday: false, Wednesday: false, Thursday: true, Friday: false, Saturday: false };
    const trips = [
      { id: 42, name: 'S 04 AM Columbia', session: 0, start: '07:15:00', ...week },
      { id: 77, name: 'S 04 PM COL', session: 1, start: '14:30:00', ...notThursday },
      { id: 88, name: 'S 04 PM COL Early Release', session: 1, start: '12:20:00', ...thursday },
      { id: 19, name: 'MD 04 Shuttle', session: 2, start: '11:40:00', ...week },
    ];
    const [thursdayAfternoon] = absenceRequirementPlans([{ date: '2026-12-03', when: 'PM' }]);
    assert.deepEqual(tripIdsForAbsencePlan(trips, thursdayAfternoon), [88]);
    const [weekOfAfternoons] = absenceRequirementPlans([
      { date: '2026-12-07', when: 'PM' },
      { date: '2026-12-08', when: 'PM' },
      { date: '2026-12-09', when: 'PM' },
      { date: '2026-12-10', when: 'PM' },
      { date: '2026-12-11', when: 'PM' },
    ]);
    assert.deepEqual(tripIdsForAbsencePlan(trips, weekOfAfternoons), [77, 88]);
    const [morning] = absenceRequirementPlans([{ date: '2026-12-03', when: 'AM' }]);
    assert.deepEqual(tripIdsForAbsencePlan(trips, morning), [42]);
    assert.deepEqual(
      tripIdsForAbsencePlan([{ id: 9, name: '61 AM WHATCOM', session: 0, start: '08:00:00' }], morning),
      [9]
    );
  });
});
