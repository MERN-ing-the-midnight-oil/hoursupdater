import { absenceDay, absencePortions } from './theBoard.js';

// Routefinder sessions. Midday on this board is a shuttle trip.
const SESSIONS = { AM: 0, PM: 1, MID: 2 };
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// "None" in the district's No Transportation list. An additional requirement
// uses it for the chosen days. The default requirement stays.
export const ABSENCE_NO_TRANSPORTATION_ID = 4;

function shiftDate(iso, days) {
  const match = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function weekdayName(iso) {
  const match = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return WEEKDAYS[date.getDay()];
}

function consecutiveDates(dates) {
  const groups = [];
  for (const date of [...new Set(dates)].sort()) {
    const group = groups[groups.length - 1];
    if (group && shiftDate(group[group.length - 1], 1) === date) group.push(date);
    else groups.push([date]);
  }
  return groups;
}

// One additional requirement per session and consecutive run of days.
// A Friday and the next Monday stay separate, so the weekend is not included.
export function absenceRequirementPlans(days) {
  const bySession = new Map();
  for (const item of days || []) {
    const date = absenceDay(item?.date);
    if (!date) continue;
    for (const portion of absencePortions(item?.when)) {
      const sessionId = SESSIONS[portion];
      const list = bySession.get(sessionId) || [];
      if (!list.includes(date)) list.push(date);
      bySession.set(sessionId, list);
    }
  }
  const plans = [];
  for (const [sessionId, dates] of bySession) {
    for (const group of consecutiveDates(dates)) {
      const weekdays = Object.fromEntries(WEEKDAYS.map((name) => [name, false]));
      for (const date of group) weekdays[weekdayName(date)] = true;
      plans.push({ sessionId, start: group[0], end: group[group.length - 1], weekdays });
    }
  }
  return plans.sort((a, b) => a.sessionId - b.sessionId || a.start.localeCompare(b.start));
}

export function absenceRequirementBody(plan, { studentId, dbid, id = 0 } = {}) {
  return {
    Id: Number(id) || 0,
    DBID: Number(dbid),
    StudentId: Number(studentId),
    SessionID: plan.sessionId,
    Type: 1,
    Sunday: Boolean(plan.weekdays.Sunday),
    Monday: Boolean(plan.weekdays.Monday),
    Tuesday: Boolean(plan.weekdays.Tuesday),
    Wednesday: Boolean(plan.weekdays.Wednesday),
    Thursday: Boolean(plan.weekdays.Thursday),
    Friday: Boolean(plan.weekdays.Friday),
    Saturday: Boolean(plan.weekdays.Saturday),
    StartDate: `${plan.start}T00:00:00`,
    EndDate: `${plan.end}T00:00:00`,
    SchoolCode: null,
    AltSiteID: null,
    LocationSchoolCode: null,
    ProhibitCross: false,
    NoTransportationId: ABSENCE_NO_TRANSPORTATION_ID,
    ApplySchoolCalendar: false,
    RecurEvery: 1,
    RecurType: 0,
    SetRecurrence: false,
    ShouldUpdateBothRequirements: false,
  };
}

export function requirementIdsOf(value) {
  const ids = [];
  for (const item of Array.isArray(value) ? value : []) {
    const id = Number(item);
    if (Number.isInteger(id) && id > 0 && !ids.includes(id)) ids.push(id);
  }
  return ids.slice(0, 80);
}
