import { BID_THRESHOLD_MINUTES, SEGMENTS, WINDOW_SCHOOL_DAYS } from '../../src/logic/constants.js';
import { addSchoolDays, daysRemainingInWindow, getSchoolDays } from '../../src/logic/calendar.js';
import {
  buildSeeTheMathFromSegments,
  describeOpenWindowContractHours,
} from '../../src/logic/changeReport.js';
import {
  contractWindowPlan,
  forcedOctober1ContractPlan,
  isForcedOctober1Contract,
} from '../../src/logic/contractWindows.js';
import {
  applyChangeToRoute,
  rebuildRouteStateFromChangeLog,
  windowFinalizationOutcome,
} from '../../src/logic/stateMachine.js';
import {
  buildPayrollRoundingBreakdown,
  computeDeltaMinutes,
  contractHoursModeForDate,
  contractRoundingForDate,
  toDateString,
} from '../../src/logic/timeUtils.js';
import {
  bidPostingPhrase,
  bidPostingSpan,
  bidPostingSpanText,
} from './clockHistory.js';
import {
  dayAfter,
  formatDurationLabel,
  formatSegmentRange,
  splitSegmentRange,
} from './clockTimes.js';

export const EMPLOYEE_ROUTE_ID = 'SELF';

const STATUS_COPY = {
  STABLE: {
    label: 'Stable',
    summary:
      'No open review window. Your contracted hours match the last time they were automatically contracted (or your starting schedule).',
  },
  ACCUMULATING: {
    label: 'Accumulating',
    summary:
      'A review window is open. A later change under 30 minutes is added in and the countdown starts over. A later change that leaves an already-qualified 30-minute increase at or above 30 minutes does not move the bid date. That change runs its own countdown.',
  },
  BID_PENDING: {
    label: 'Bid pending',
    summary:
      'The window closed with an increase of 30 minutes or more. Under the contract this assignment would be posted for bid.',
  },
  BUMP_ELIGIBLE: {
    label: 'Bump eligible',
    summary:
      'The window closed with a decrease of 30 minutes or more. Under the contract you would have a bump option.',
  },
  NEEDS_REVIEW: {
    label: 'Needs review',
    summary: 'A later correction would change an outcome that already finalized.',
  },
  LOCKED_PENDING: {
    label: 'Locked pending',
    summary: 'Window closed; waiting on a lock-in outcome.',
  },
};

const WINDOW_RULE_HEADLINE = {
  pre_october_1_lock:
    'Before October 1 a change under 30 minutes becomes contracted on October 1 (Art. 3.08(a)(8)(c)).',
  pre_october_1_bid:
    'Before October 1 a 30-minute increase that has lasted 15 school days is posted for bid (Art. 3.08(a)(8)(a)).',
  pre_october_1_bump:
    'Before October 1 a 30-minute decrease is bump-eligible on the written determination date (Art. 3.08(a)(8)(b)).',
  post_october_1_increase_lock:
    'After October 1 a 15-minute increase becomes contracted the workday after it has lasted 15 school days (Art. 3.08(b)(3)).',
  post_october_1_decrease_lock:
    'After October 1 a decrease under 30 minutes is counted with any other change in the same 15 school days, then becomes contracted the next school day (Art. 3.08(b)(4)).',
  post_october_1_bid:
    'After October 1 a 30-minute increase is posted for bid during the last five school days of the month, October through April (Art. 3.08(b)(1)).',
  post_october_1_bump:
    'After October 1 a 30-minute decrease is bump-eligible after it has lasted 15 school days (Art. 3.08(b)(2)).',
  forced_october_1_contract:
    'This schedule becomes contracted on October 1. The size of the change and the 15-school-day countdown are not used.',
  forced_contract_on:
    'An office Accept set these contracted hours on the chosen date. Report that same date and hours to Payroll.',
};

const FORCED_OCT1_COPY = {
  label: 'Contracted on October 1',
  detail:
    'This schedule becomes contracted on October 1. The size of the change and the 15-school-day countdown are not used.',
};

const FORCED_ACCEPT_COPY = {
  label: 'Accepted contracted hours',
  detail:
    'An office Accept set these contracted hours. Report that same date and hours to Bellingham Schools Payroll.',
};

const OUTCOME_COPY = {
  STABLE: {
    label: 'Automatically contracted',
    detail:
      'The accumulated difference is under 30 minutes, so the new clock times are automatically contracted. Each run is rounded to the nearest 15 minutes, those amounts are added, and that sum is rounded again.',
  },
  BID_PENDING: {
    label: 'Posted for bid',
    detail:
      'The accumulated difference is an increase of 30 minutes or more. The new contracted figure is calculated, but the assignment would be posted for bid.',
  },
  BUMP_ELIGIBLE: {
    label: 'Bump eligible',
    detail:
      'The accumulated difference is a decrease of 30 minutes or more. You would have a contract bump option.',
  },
};

export function rebuildEmployeeRouteState(
  changeLog,
  calendar,
  asOfDate,
  prior = {},
  options = {}
) {
  const map = rebuildRouteStateFromChangeLog(
    changeLog,
    {},
    calendar,
    asOfDate,
    {
      priorRouteState: prior,
      snapContractClocks: options.snapContractClocks === true,
      bidBumpUseSnappedTimes: options.bidBumpUseSnappedTimes === true,
      requireAcceptForStable: options.requireAcceptForStable === true,
      ...(options.contractSnapBreaks
        ? { contractSnapBreaks: options.contractSnapBreaks }
        : {}),
    }
  );
  return map[EMPLOYEE_ROUTE_ID] ?? null;
}

export function describeSchedule(segments) {
  const out = {};
  for (const segment of SEGMENTS) {
    out[segment] = splitSegmentRange(segments?.[segment] ?? null);
  }
  return out;
}

// Segments map from a schedule_history row's describeSchedule shape.
function segmentsFromSchedule(schedule) {
  const segments = {};
  for (const segment of SEGMENTS) {
    const range = schedule?.[segment]?.range;
    if (range) segments[segment] = range;
  }
  return segments;
}

function payrollRoundedTotal(segments, rounding = {}) {
  return buildPayrollRoundingBreakdown(segments || {}, rounding)
    .payroll_rounded_total_minutes;
}

// When contract-clock snap is on, the Change column uses the same snapped
// daily total as Scheduled Hours — not exact wall-clock minute deltas.
function applySnappedChangeColumnLabels(rows, rounding) {
  if (!rows?.length) return;
  if (!rows.some((row) => row?.kind === 'change' && contractHoursModeForDate(row.date, rounding) === 'snap')) {
    return;
  }
  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index];
    if (row?.kind !== 'change' || contractHoursModeForDate(row.date, rounding) !== 'snap') continue;
    const previous = payrollRoundedTotal(
      segmentsFromSchedule(rows[index - 1].schedule),
      contractRoundingForDate(rows[index - 1]?.date, rounding)
    );
    const current = payrollRoundedTotal(
      segmentsFromSchedule(row.schedule),
      contractRoundingForDate(row.date, rounding)
    );
    const delta = current - previous;
    row.delta_minutes = delta;
    row.delta_label = formatSignedMinutes(delta);
  }
}

// Snapped daily-total effect of undoing `changes` from `segmentsAfter`.
function snappedUndoDelta(segmentsAfter, changes, rounding) {
  const before = { ...(segmentsAfter || {}) };
  for (const change of [...(changes || [])].reverse()) {
    if (!change?.segment || !SEGMENTS.includes(change.segment)) continue;
    before[change.segment] = change.previous_time || null;
  }
  return payrollRoundedTotal(segmentsAfter, rounding) - payrollRoundedTotal(before, rounding);
}

function changeByIdMap(changeLog) {
  const byId = new Map();
  for (const entry of changeLog || []) {
    if (entry?.id && (!entry.type || entry.type === 'CHANGE')) {
      byId.set(entry.id, entry);
    }
  }
  return byId;
}

function isSeedChange(change) {
  return (
    change &&
    change.delta_minutes === 0 &&
    change.previous_time === change.new_time
  );
}

function dateSortKey(value) {
  const text = value == null ? '' : String(value).trim();
  if (!text || text.toLowerCase() === 'null') return '';
  return text;
}

function chronologicalChangeCompare(a, b) {
  const dateCompare = dateSortKey(a.effective_date).localeCompare(dateSortKey(b.effective_date));
  if (dateCompare !== 0) {
    return dateCompare;
  }
  return String(a.submitted_at).localeCompare(String(b.submitted_at));
}

function reportChangeIds(report) {
  return (report?.contributing_changes ?? []).map((item) => item.id);
}

// One row for the established starting schedule, then one row per later schedule.
// AM, midday, and PM moves that start on the same date are one row: the contract
// totals the route, so the row's minutes are the sum. A blank date is not known
// to be that same day, and those stay separate unless they were saved together.
// Oldest first, so the most recent schedule is last.
export function buildScheduleHistory(changeLog, entry, window, startDate) {
  const events = (changeLog ?? [])
    .filter((item) => !item.type || item.type === 'CHANGE')
    .slice()
    .sort(chronologicalChangeCompare);
  const seeds = events.filter(isSeedChange);
  const later = events.filter((item) => !isSeedChange(item));
  if (!seeds.length && !later.length) {
    return [];
  }

  const running = { AM: null, MIDDAY: null, PM: null };
  const sources = { AM: null, MIDDAY: null, PM: null };
  for (const seed of seeds) {
    running[seed.segment] = seed.new_time;
    sources[seed.segment] = 'initial';
  }

  const reports = entry?.change_reports ?? [];
  const openIds = entry?.contributing_change_ids ?? [];
  const lastOpenId = openIds.at(-1) ?? null;
  const sideWindows = entry?.side_windows ?? [];

  const rows = [
    {
      id: 'initial',
      kind: 'initial',
      date: startDate || seeds[0]?.effective_date || null,
      change_id: null,
      segment: null,
      previous_time: null,
      new_time: null,
      previous: null,
      next: null,
      delta_minutes: null,
      delta_label: null,
      cumulative_drift_minutes: null,
      cumulative_drift_label: null,
      note: '',
      schedule: describeSchedule(running),
      time_sources: { ...sources },
      contracted: {
        status: 'established',
        becomes_on: null,
        projected_outcome: null,
        projected_outcome_label: null,
        label: 'Established starting schedule',
        detail: null,
      },
    },
  ];

  const groups = [];
  for (const change of later) {
    const key = historyGroupKey(change);
    const current = groups.at(-1);
    if (current && current.key === key) current.changes.push(change);
    else groups.push({ key, changes: [change] });
  }

  for (const group of groups) {
    const segments = [];
    let last = group.changes[0];
    for (const change of group.changes) {
      running[change.segment] = change.new_time || null;
      sources[change.segment] = change.id;
      if (!segments.includes(change.segment)) segments.push(change.segment);
      last = change;
    }
    const date = dateSortKey(last.effective_date) || null;
    rows.push({
      id: last.id,
      kind: 'change',
      date,
      change_id: last.id,
      change_ids: group.changes.map((change) => change.id),
      segment: segments.length === 1 ? segments[0] : null,
      segments,
      previous_time: last.previous_time,
      new_time: last.new_time,
      previous: splitSegmentRange(last.previous_time),
      next: splitSegmentRange(last.new_time),
      delta_minutes: group.changes.reduce((sum, change) => sum + (change.delta_minutes || 0), 0),
      delta_by_id: Object.fromEntries(
        group.changes.map((change) => [change.id, change.delta_minutes || 0])
      ),
      delta_label: formatSignedMinutes(
        group.changes.reduce((sum, change) => sum + (change.delta_minutes || 0), 0)
      ),
      cumulative_drift_minutes: null,
      cumulative_drift_label: null,
      note: group.changes.map((change) => change.note).filter(Boolean).filter((note, index, all) => all.indexOf(note) === index).join(' '),
      force_oct1_contract: group.changes.some((change) => isForcedOctober1Contract(change.force_oct1_contract)),
      schedule: describeSchedule(running),
      time_sources: { ...sources },
      contracted: contractedStatusForChanges(group.changes, {
        reports,
        openIds,
        lastOpenId,
        entry,
        window,
        sideWindows,
      }),
    });
  }

  annotateCumulativeDrift(rows, entry);
  return rows;
}

// Changes with a recorded date share one schedule row.
// A blank date only shares a row with the runs saved in that same edit.
function historyGroupKey(change) {
  const date = dateSortKey(change.effective_date);
  if (date) return `date:${date}`;
  return `undated:${change.schedule_id || change.id}`;
}

// Running exact-minute total inside each review window, as of that change.
// A later change in the same window keeps the earlier changes in the sum.
// Several runs on one row each add their own minutes once.
function annotateCumulativeDrift(rows, entry) {
  const byId = new Map();
  for (const row of rows) {
    if (row.kind !== 'change') continue;
    const ids = row.change_ids?.length ? row.change_ids : row.change_id ? [row.change_id] : [];
    for (const id of ids) {
      if (id) byId.set(id, row);
    }
  }
  if (!byId.size) return;

  const groups = [];
  const covered = new Set();
  for (const report of entry?.change_reports ?? []) {
    const ids = (report.contributing_changes ?? [])
      .map((item) => item.id)
      .filter((id) => byId.has(id) && !covered.has(id));
    if (!ids.length) continue;
    groups.push(ids);
    for (const id of ids) covered.add(id);
  }

  const openIds = (entry?.contributing_change_ids ?? []).filter(
    (id) => byId.has(id) && !covered.has(id)
  );

  // A side countdown did not replace the bid. Its row still shows the
  // running total after that change, including the open bid and earlier
  // side changes.
  const sideGroups = [];
  for (const side of entry?.side_windows ?? []) {
    const ids = (side.contributing_change_ids ?? []).filter(
      (id) => byId.has(id) && !covered.has(id)
    );
    if (ids.length) sideGroups.push(ids);
  }

  const writeSum = (ids, start) => {
    let sum = start;
    for (const id of ids) {
      const row = byId.get(id);
      const piece = row.delta_by_id?.[id];
      sum += typeof piece === 'number' ? piece : row.delta_minutes ?? 0;
      row.cumulative_drift_minutes = sum;
      row.cumulative_drift_label = formatSignedMinutes(sum);
    }
    return sum;
  };

  for (const ids of groups) writeSum(ids, 0);
  let carried = writeSum(openIds, 0);
  for (const ids of sideGroups) carried = writeSum(ids, carried);
}

// Changes dated after `date` have not happened yet for this history row.
// Undated changes and adjustments stay, because they anchor to an earlier day.
function logThroughDate(changeLog, date) {
  return (changeLog || []).filter((entry) => {
    if (entry?.type && entry.type !== 'CHANGE') return true;
    const effective = String(entry?.effective_date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effective)) return true;
    return effective <= date;
  });
}

function earliestChangeDate(ids, datesById) {
  let earliest = null;
  for (const id of ids || []) {
    const date = datesById.get(id);
    if (date && (!earliest || date < earliest)) earliest = date;
  }
  return earliest;
}

// One open countdown keeps the date its clock first opened, and its own
// minutes. A later change added into that clock does not rename it.
// A change that does not move an already-qualified bid is a separate
// countdown, named for the day that change started.
// With snapContractClocks, minutes follow the snapped Scheduled Hours total
// for that countdown's changes — not exact wall-clock deltas.
function countdownsFromState(state, datesById, changeLog, calendar, rounding = {}) {
  if (!state) return [];
  const snap = rounding.snapContractClocks === true;
  const byId = snap ? changeByIdMap(changeLog) : null;
  const countdowns = [];
  const windowOpen =
    state.status === 'ACCUMULATING' &&
    (state.contributing_change_ids?.length || state.window_opened_date);
  if (windowOpen) {
    const started =
      state.window_opened_date || earliestChangeDate(state.contributing_change_ids, datesById);
    if (started) {
      let minutes = state.cumulative_drift_minutes ?? 0;
      if (snap) {
        const changes = (state.contributing_change_ids || [])
          .map((id) => byId.get(id))
          .filter(Boolean)
          .sort(chronologicalChangeCompare);
        const after = { ...(state.baseline_segments || {}) };
        for (const change of changes) {
          if (change.segment && SEGMENTS.includes(change.segment)) {
            after[change.segment] = change.new_time || null;
          }
        }
        minutes =
          payrollRoundedTotal(after, rounding) -
          payrollRoundedTotal(state.baseline_segments, rounding);
      }
      countdowns.push({
        started_on: started,
        minutes,
      });
    }
  }
  const sides = [...(state.side_windows ?? [])].sort((a, b) =>
    String(a.opened_date || '').localeCompare(String(b.opened_date || ''))
  );
  for (const side of sides) {
    const started = side.opened_date || earliestChangeDate(side.contributing_change_ids, datesById);
    if (!started) continue;
    let minutes = side.drift_minutes ?? 0;
    if (snap && calendar) {
      const sideState = rebuildEmployeeRouteState(
        logThroughDate(changeLog, started),
        calendar,
        started,
        {},
        rounding
      );
      const changes = (side.contributing_change_ids || [])
        .map((id) => byId.get(id))
        .filter(Boolean);
      minutes = snappedUndoDelta(sideState?.segments, changes, rounding);
    }
    countdowns.push({
      started_on: started,
      minutes,
    });
  }
  return countdowns;
}

// As of each schedule row, every countdown still open that day.
export function annotateOpenCountdowns(rows, changeLog, calendar, rounding = {}) {
  if (!calendar || !rows?.length) return rows;
  const datesById = new Map();
  for (const change of changeLog || []) {
    const date = String(change?.effective_date || '').slice(0, 10);
    if (change?.id && /^\d{4}-\d{2}-\d{2}$/.test(date)) datesById.set(change.id, date);
  }
  for (const row of rows) {
    if (row?.kind !== 'change' || !row.date) continue;
    const state = rebuildEmployeeRouteState(
      logThroughDate(changeLog, row.date),
      calendar,
      row.date,
      {},
      rounding
    );
    row.countdowns = countdownsFromState(state, datesById, changeLog, calendar, rounding);
  }
  return rows;
}

// A same-day row can mix the open bid with a later change that did not
// move it. The date column follows the bid (predicted or already posted),
// not that later side countdown.
function contractedStatusForChanges(changes, context) {
  const statuses = changes.map((change) => contractedStatusForChange(change, context));
  const standing = statuses.find((item) => item.status === 'predicted' && item.becomes_on);
  if (standing) return standing;
  const posted = statuses.find(
    (item) =>
      item.status === 'bid_pending' ||
      item.status === 'bump_eligible' ||
      item.status === 'became_contracted'
  );
  if (posted) return posted;
  return statuses.at(-1);
}

function contractedStatusForChange(change, { reports, openIds, lastOpenId, entry, window, sideWindows = [] }) {
  for (const report of reports) {
    const ids = reportChangeIds(report);
    if (!ids.includes(change.id)) {
      continue;
    }
    if (ids.at(-1) === change.id) {
      const becomesOn = String(report.finalized_at || '').slice(0, 10) || null;
      if (report.separate_countdown) {
        return {
          status: 'separate_countdown',
          becomes_on: becomesOn,
          projected_outcome: null,
          projected_outcome_label: null,
          label: becomesOn
            ? `Own countdown finished ${prettyDate(becomesOn)}. The bid date did not move.`
            : 'Own countdown finished. The bid date did not move.',
          detail: null,
        };
      }
      const outcomeCopy = OUTCOME_COPY[report.outcome];
    if (report.outcome === 'STABLE') {
      const forcedOct1 = Boolean(report.forced_october_1);
      const forcedAccept = Boolean(report.forced_contract_on);
      const copy = forcedOct1
        ? FORCED_OCT1_COPY
        : forcedAccept
          ? FORCED_ACCEPT_COPY
          : outcomeCopy;
      return {
        status: 'became_contracted',
        becomes_on: becomesOn,
        projected_outcome: report.outcome,
        projected_outcome_label: copy?.label ?? null,
        label: becomesOn
          ? `Became contracted on ${prettyDate(becomesOn)}`
          : 'Became contracted',
        detail: copy?.detail ?? report.contracted_hours_statement ?? null,
      };
    }
      return {
        status:
          report.outcome === 'BID_PENDING'
            ? 'bid_pending'
            : report.outcome === 'BUMP_ELIGIBLE'
              ? 'bump_eligible'
              : String(report.outcome).toLowerCase(),
        becomes_on: becomesOn,
        projected_outcome: report.outcome,
        projected_outcome_label: outcomeCopy?.label ?? null,
        label: becomesOn
          ? `Window closed ${prettyDate(becomesOn)} · ${
              outcomeCopy?.label?.toLowerCase() ?? report.outcome
            }`
          : outcomeCopy?.label ?? report.outcome,
        detail: outcomeCopy?.detail ?? report.contracted_hours_statement ?? null,
      };
    }
    return {
      status: 'superseded',
      becomes_on: null,
      projected_outcome: null,
      projected_outcome_label: null,
      label: 'Replaced by a later change in that window',
      detail: null,
    };
  }

  const side = sideWindows.find((item) =>
    (item.contributing_change_ids ?? []).includes(change.id)
  );
  if (side) {
    const becomesOn = side.becomes_on ?? null;
    return {
      status: 'side_countdown',
      becomes_on: becomesOn,
      projected_outcome: null,
      projected_outcome_label: null,
      label: becomesOn
        ? `Own countdown through ${prettyDate(becomesOn)}. The bid date does not move.`
        : 'Own countdown. The bid date does not move.',
      detail: null,
    };
  }

  if (entry?.status === 'ACCUMULATING' && openIds.includes(change.id)) {
    if (change.id === lastOpenId) {
      const becomesOn = window?.becomes_contracted_on ?? null;
      const forcedOct1 = window?.window_rule === 'forced_october_1_contract';
      const forcedAccept = window?.window_rule === 'forced_contract_on';
      const forcedCopy = forcedOct1
        ? FORCED_OCT1_COPY
        : forcedAccept
          ? FORCED_ACCEPT_COPY
          : null;
      return {
        status: 'predicted',
        becomes_on: becomesOn,
        projected_outcome: window?.projected_outcome ?? null,
        projected_outcome_label: forcedCopy
          ? forcedCopy.label
          : window?.projected_outcome_label ?? null,
        label: becomesOn
          ? `Predicted to become contracted on ${prettyDate(becomesOn)}`
          : 'Predicted to become contracted',
        detail: forcedCopy ? forcedCopy.detail : window?.projected_outcome_detail ?? null,
      };
    }
    return {
      status: 'superseded',
      becomes_on: null,
      projected_outcome: null,
      projected_outcome_label: null,
      label: 'Later change reset this window',
      detail: null,
    };
  }

  if (
    (entry?.status === 'BID_PENDING' || entry?.status === 'BUMP_ELIGIBLE') &&
    change.id === lastOpenId
  ) {
    const outcomeCopy = OUTCOME_COPY[entry.status];
    return {
      status:
        entry.status === 'BID_PENDING' ? 'bid_pending' : 'bump_eligible',
      becomes_on: null,
      projected_outcome: entry.status,
      projected_outcome_label: outcomeCopy?.label ?? null,
      label: outcomeCopy?.label ?? entry.status,
      detail: outcomeCopy?.detail ?? null,
    };
  }

  return {
    status: 'superseded',
    becomes_on: null,
    projected_outcome: null,
    projected_outcome_label: null,
    label: 'Replaced by a later change',
    detail: null,
  };
}

// The date the rounded hours on this row change, or are predicted to change.
// A monthly bid changes on the 15th school day after the change. Other rows
// use the day those hours become the contract.
function annotateContractHoursChange(history, schoolDays) {
  for (const row of history || []) {
    const contracted = row?.contracted;
    if (!contracted) continue;
    const on = contractHoursChangeOn(row, schoolDays);
    if (on) contracted.hours_change_on = on;
  }
}

function contractHoursChangeOn(row, schoolDays) {
  const contracted = row?.contracted;
  if (!contracted) return null;
  const isBid =
    contracted.projected_outcome === 'BID_PENDING' || contracted.status === 'bid_pending';
  const changeDate = String(row.date || '').slice(0, 10);
  if (isBid && /^\d{4}-\d{2}-\d{2}$/.test(changeDate)) {
    try {
      return addSchoolDays(schoolDays, changeDate, WINDOW_SCHOOL_DAYS);
    } catch {
      // A calendar that runs out keeps the stored contract date below.
    }
  }
  const on = String(contracted.becomes_on || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(on) ? on : null;
}

// A monthly bid keeps the first posting day and the last school day of that
// window, so the column can say "Predicted up for bid 11/20–11/30".
function annotateBidPosting(history, schoolDays) {
  for (const row of history || []) {
    const contracted = row?.contracted;
    if (!contracted?.becomes_on) continue;
    const isBid =
      contracted.projected_outcome === 'BID_PENDING' || contracted.status === 'bid_pending';
    if (!isBid) continue;
    const span = bidPostingSpan(schoolDays, contracted.becomes_on);
    if (!span) continue;
    contracted.bid_through = span.end;
    if (contracted.status === 'predicted') {
      contracted.label = bidPostingPhrase(span);
    } else if (contracted.status === 'bid_pending') {
      contracted.label = bidPostingPhrase(span, 'posted');
    }
  }
}

export function officialContractedMinutes(entry, options = {}) {
  if (!entry) {
    return null;
  }
  const source =
    entry.status === 'ACCUMULATING'
      ? entry.baseline_segments
      : entry.segments;
  // When the office passes the contract-snap setting (on or off), recompute
  // so a toggle updates hours without waiting for the next finalization.
  if (Object.prototype.hasOwnProperty.call(options, 'snapContractClocks') && source) {
    return buildPayrollRoundingBreakdown(source, options).payroll_rounded_total_minutes;
  }
  if (entry.payroll_rounded_total_minutes != null) {
    return entry.payroll_rounded_total_minutes;
  }
  return buildPayrollRoundingBreakdown(source, options).payroll_rounded_total_minutes;
}

export function buildEmployeeSnapshot({
  profile,
  changeLog,
  entry,
  calendar,
  asOfDate,
  calendarSummary,
  calendarSource,
  snapContractClocks,
  bidBumpUseSnappedTimes,
  contractSnapBreaks,
  contractHoursMethodRanges,
}) {
  const asOf = toDateString(asOfDate);
  const rounding =
    snapContractClocks === undefined &&
    bidBumpUseSnappedTimes === undefined &&
    contractSnapBreaks === undefined &&
    contractHoursMethodRanges === undefined
      ? {}
      : {
          ...(snapContractClocks === undefined
            ? {}
            : { snapContractClocks: snapContractClocks === true }),
          ...(bidBumpUseSnappedTimes === undefined
            ? {}
            : { bidBumpUseSnappedTimes: bidBumpUseSnappedTimes === true }),
          ...(contractSnapBreaks === undefined
            ? {}
            : { contractSnapBreaks }),
          ...(contractHoursMethodRanges === undefined
            ? {}
            : { contractHoursMethodRanges }),
        };
  const latestChangeDate = (changeLog || [])
    .filter((item) => !item?.type || item.type === 'CHANGE')
    .map((item) => String(item.effective_date || '').slice(0, 10))
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))
    .sort()
    .at(-1);
  const setup_complete = Boolean(profile && entry);
  const changes = changeLog
    .filter((item) => !item.type || item.type === 'CHANGE')
    .map((change) => ({
      id: change.id,
      segment: change.segment,
      change_date: change.effective_date,
      previous_time: change.previous_time,
      new_time: change.new_time,
      previous: splitSegmentRange(change.previous_time),
      next: splitSegmentRange(change.new_time),
      delta_minutes: change.delta_minutes,
      delta_label: formatSignedMinutes(change.delta_minutes),
      note: change.note || '',
      force_oct1_contract: isForcedOctober1Contract(change.force_oct1_contract),
      is_seed: change.delta_minutes === 0 && change.previous_time === change.new_time,
      submitted_at: change.submitted_at,
    }))
    .sort((a, b) => {
      const dateCompare = dateSortKey(b.change_date).localeCompare(dateSortKey(a.change_date));
      if (dateCompare !== 0) return dateCompare;
      return String(b.submitted_at).localeCompare(String(a.submitted_at));
    });

  const schedule = describeSchedule(entry?.segments ?? {});
  const standingRounding = contractRoundingForDate(latestChangeDate || asOf, rounding);
  const scheduledExact = entry
    ? buildPayrollRoundingBreakdown(entry.segments, standingRounding)
    : null;
  const contractedMinutes = officialContractedMinutes(entry, standingRounding);
  const window = entry ? buildWindowView(entry, calendar, asOf, rounding) : null;
  const schedule_history = buildScheduleHistory(
    changeLog,
    entry,
    window,
    profile?.start_date ?? null
  );
  annotateOpenCountdowns(schedule_history, changeLog, calendar, rounding);
  applySnappedChangeColumnLabels(schedule_history, rounding);
  const snappedRows = schedule_history.some(
    (row) => row?.kind === 'change' && contractHoursModeForDate(row.date, rounding) === 'snap'
  );
  if (snappedRows) {
    // Countdown minutes already used snap above; refresh Change · labels from
    // consecutive snapped Scheduled Hours, then rebuild cumulative labels from
    // those row deltas so hover copy matches the column.
    for (const row of schedule_history) {
      if (row?.kind !== 'change' || contractHoursModeForDate(row.date, rounding) !== 'snap') continue;
      if (row.change_ids?.length > 1) {
        // One snapped total for the whole same-day edit; attribute it to the
        // last change id so cumulative sums still advance once per row.
        row.delta_by_id = Object.fromEntries(
          row.change_ids.map((id) => [id, id === row.change_id ? row.delta_minutes : 0])
        );
      } else if (row.change_id) {
        row.delta_by_id = { [row.change_id]: row.delta_minutes };
      }
    }
    annotateCumulativeDrift(schedule_history, entry);
  }
  const schoolDays = getSchoolDays(calendar);
  annotateBidPosting(schedule_history, schoolDays);
  annotateContractHoursChange(schedule_history, schoolDays);

  return {
    setup_complete,
    as_of: asOf,
    employee: {
      name: profile?.name?.trim() || '',
      start_date: profile?.start_date ?? null,
    },
    calendar: {
      school_year: calendar.school_year ?? '2026-2027',
      first_day: calendarSummary?.first_day ?? '2026-08-31',
      last_day: calendarSummary?.last_day ?? '2027-06-11',
      school_day_count:
        calendarSummary?.school_day_count ?? calendar.school_days?.length ?? null,
      source: calendarSource ?? null,
    },
    schedule,
    scheduled: scheduledExact
      ? {
          exact_minutes: scheduledExact.exact_total_minutes,
          exact_label: formatDurationLabel(scheduledExact.exact_total_minutes),
          if_locked_minutes: scheduledExact.payroll_rounded_total_minutes,
          if_locked_label: formatDurationLabel(
            scheduledExact.payroll_rounded_total_minutes
          ),
        }
      : null,
    contracted:
      contractedMinutes == null
        ? null
        : {
            minutes: contractedMinutes,
            label: formatDurationLabel(contractedMinutes),
            source:
              entry?.payroll_rounded_total_minutes != null
                ? 'last_finalization'
                : 'starting_schedule',
          },
    window,
    schedule_history,
    changes,
    reports: (entry?.change_reports ?? []).map(shapeReport).reverse(),
    bid_threshold_minutes: BID_THRESHOLD_MINUTES,
    window_length_school_days: 15,
  };
}

function buildWindowView(entry, calendar, asOf, rounding = {}) {
  const status = entry.status;
  const copy = STATUS_COPY[status] ?? {
    label: status,
    summary: '',
  };
  const open = status === 'ACCUMULATING' && entry.window_expires_date;
  const drift = entry.cumulative_drift_minutes ?? 0;
  const forcedOct1 = entry.window_rule === 'forced_october_1_contract';
  const forcedAccept = entry.window_rule === 'forced_contract_on';
  const forced = forcedOct1 || forcedAccept;
  const daysRemaining = open
    ? daysRemainingInWindow(calendar, asOf, entry.window_expires_date)
    : null;
  const becomesOn = open ? dayAfter(entry.window_expires_date) : null;
  const projectedOutcome = open ? (forced ? 'STABLE' : windowFinalizationOutcome(drift)) : null;
  const bidSpan =
    projectedOutcome === 'BID_PENDING' && becomesOn
      ? bidPostingSpan(getSchoolDays(calendar), becomesOn)
      : null;
  const bidPhrase = bidSpan ? bidPostingPhrase(bidSpan) : null;
  const outcomeCopy = forcedOct1
    ? FORCED_OCT1_COPY
    : forcedAccept
      ? FORCED_ACCEPT_COPY
      : projectedOutcome
        ? OUTCOME_COPY[projectedOutcome]
        : null;
  const math = open
    ? buildSeeTheMathFromSegments(entry.baseline_segments, entry.segments, rounding)
    : null;
  const currentContractMinutes = Object.prototype.hasOwnProperty.call(
    rounding,
    'snapContractClocks'
  )
    ? officialContractedMinutes(entry, rounding)
    : typeof entry.payroll_rounded_total_minutes === 'number'
      ? entry.payroll_rounded_total_minutes
      : math?.before?.payroll_rounded_total_minutes;
  const openWindowStatement =
    open && math && typeof currentContractMinutes === 'number'
      ? describeOpenWindowContractHours(
          currentContractMinutes,
          math.after.payroll_rounded_total_minutes
        )
      : null;

  let headline = copy.summary;
  if (open && bidPhrase) {
    const ruleNote =
      WINDOW_RULE_HEADLINE[entry.window_rule] ??
      'After October 1 a 30-minute increase is posted for bid during the last five school days of the month, October through April (Art. 3.08(b)(1)).';
    headline =
      `${ruleNote} If you do not log another change, the route is predicted up for bid ${bidPostingSpanText(bidSpan)}.`;
  } else if (open && becomesOn && outcomeCopy) {
    const ruleNote =
      WINDOW_RULE_HEADLINE[entry.window_rule] ??
      'If you do not log another change, these times become contracted on the date below.';
    headline =
      `${ruleNote} If you do not log another change, that date is ${prettyDate(becomesOn)}. ` +
      `Projected result: ${outcomeCopy.label.toLowerCase()}.`;
  } else if (status === 'STABLE' && entry.payroll_rounded_total_minutes != null) {
    headline =
      'Your latest window was automatically contracted. The contracted hours below are official under the contract rules.';
  } else if (status === 'STABLE') {
    headline =
      'These are your starting clock times. Log a change to open a review window.';
  }

  return {
    status,
    status_label: copy.label,
    headline,
    summary: copy.summary,
    opened_date: entry.window_opened_date ?? null,
    expires_date: entry.window_expires_date ?? null,
    window_rule: entry.window_rule ?? null,
    becomes_contracted_on: becomesOn,
    bid_posting_phrase: bidPhrase,
    bid_through: bidSpan?.end ?? null,
    days_remaining: daysRemaining,
    cumulative_drift_minutes: drift,
    cumulative_drift_label: formatSignedMinutes(drift),
    projected_outcome: projectedOutcome,
    projected_outcome_label: outcomeCopy?.label ?? null,
    projected_outcome_detail: outcomeCopy?.detail ?? null,
    contracted_hours_would_change: math?.contracted_hours_changed ?? null,
    contracted_hours_delta_minutes: math?.contracted_hours_delta_minutes ?? null,
    contracted_hours_statement: openWindowStatement ?? math?.statement ?? null,
    side_windows: entry.side_windows ?? [],
    side_window_note: describeSideWindowNote(entry.side_windows),
    see_the_math: math,
  };
}

function describeSideWindowNote(sideWindows) {
  if (!sideWindows?.length) return null;
  return sideWindows
    .map((side) => {
      const amount = formatSignedMinutes(side.drift_minutes);
      const when = side.becomes_on ? prettyDate(side.becomes_on) : 'its own date';
      const clock = String(side.rule ?? '').endsWith('_bid')
        ? `its own bid countdown, through ${when}`
        : `its own 15 school day countdown, through ${when}`;
      return `A later change of ${amount} keeps the route at 30 minutes or more, so the bid date stays. That change runs ${clock}.`;
    })
    .join(' ');
}

function shapeReport(report) {
  return {
    id: report.id,
    outcome: report.outcome,
    outcome_label: OUTCOME_COPY[report.outcome]?.label ?? report.outcome,
    finalized_at: report.finalized_at,
    window_opened_date: report.window_opened_date,
    contracted_hours_changed: report.contracted_hours_changed,
    contracted_hours_delta_minutes: report.contracted_hours_delta_minutes,
    contracted_hours_statement: report.contracted_hours_statement,
    see_the_math: report.see_the_math,
    before_segments: report.before?.segments ?? null,
    after_segments: report.after?.segments ?? null,
    contributing_changes: report.contributing_changes ?? [],
  };
}

export function formatSignedMinutes(minutes) {
  if (typeof minutes !== 'number' || Number.isNaN(minutes)) {
    return '—';
  }
  if (minutes === 0) {
    return '0 min';
  }
  const sign = minutes > 0 ? '+' : '−';
  return `${sign}${formatDurationLabel(Math.abs(minutes))}`;
}

// Preview a not-yet-saved clock change using the same state machine.
export function previewEmployeeChange({
  entry,
  calendar,
  segment,
  clock_in,
  clock_out,
  change_date,
  force_oct1_contract = false,
  changeLog = null,
  snapContractClocks,
  bidBumpUseSnappedTimes,
  contractSnapBreaks,
}) {
  if (!entry) {
    throw new Error('Set up your starting schedule before previewing a change.');
  }
  if (!SEGMENTS.includes(segment)) {
    throw new Error(`segment must be one of: ${SEGMENTS.join(', ')}.`);
  }
  const previous = entry.segments[segment];
  if (!previous) {
    throw new Error(
      `No ${segment} times on file yet. Add that run to your starting schedule first.`
    );
  }
  const newTime = formatSegmentRange(clock_in, clock_out);
  const delta = computeDeltaMinutes(previous, newTime);
  const changeDate = toDateString(change_date);
  const hypothetical = {
    id: 'preview',
    route_id: EMPLOYEE_ROUTE_ID,
    driver_name: entry.driver_name ?? '',
    driver_id: entry.driver_id ?? null,
    segment,
    submitted_at: `${changeDate}T00:00:00.000Z`,
    effective_date: changeDate,
    previous_time: previous,
    new_time: newTime,
    computed_delta_minutes: delta,
    delta_minutes: delta,
    routing_adjustment: null,
    reason_category: 'OTHER',
    note: '',
    entered_by: 'Self',
    force_oct1_contract: isForcedOctober1Contract(force_oct1_contract),
  };
  const rounding =
    snapContractClocks === undefined &&
    bidBumpUseSnappedTimes === undefined &&
    contractSnapBreaks === undefined
      ? {}
      : {
          ...(snapContractClocks === undefined
            ? {}
            : { snapContractClocks: snapContractClocks === true }),
          ...(bidBumpUseSnappedTimes === undefined
            ? {}
            : { bidBumpUseSnappedTimes: bidBumpUseSnappedTimes === true }),
          ...(contractSnapBreaks === undefined ? {} : { contractSnapBreaks }),
        };
  const next = applyChangeToRoute(entry, hypothetical, calendar, changeDate, delta, {
    changeLog: [...(changeLog ?? []), hypothetical],
    ...rounding,
  });
  const closedReport = (next.change_reports ?? []).find(
    (report) =>
      report.forced_october_1 &&
      (report.contributing_changes ?? []).some((item) => item.id === hypothetical.id)
  );
  const forced = next.window_rule === 'forced_october_1_contract' || Boolean(closedReport);
  const nextDrift = closedReport
    ? (closedReport.contributing_changes ?? []).reduce(
        (sum, item) => sum + (item.delta_minutes || 0),
        0
      )
    : (next.cumulative_drift_minutes ?? delta);
  const aside = (next.side_windows ?? []).find((side) => side.id === 'preview');
  const plan = aside
    ? {
        window_expires_date: next.window_expires_date,
        becomes_effective_on: next.window_expires_date
          ? dayAfter(next.window_expires_date)
          : null,
      }
    : forced
      ? forcedOctober1ContractPlan(changeDate)
      : contractWindowPlan(calendar, changeDate, nextDrift);
  const outcome = forced ? 'STABLE' : windowFinalizationOutcome(nextDrift);
  const outcomeCopy = forced ? FORCED_OCT1_COPY : OUTCOME_COPY[outcome];
  const bidSpan =
    outcome === 'BID_PENDING'
      ? bidPostingSpan(getSchoolDays(calendar), plan.becomes_effective_on)
      : null;
  const compared = closedReport
    ? null
    : buildSeeTheMathFromSegments(next.baseline_segments, next.segments, rounding);
  const previewCurrentMinutes =
    Object.prototype.hasOwnProperty.call(rounding, 'snapContractClocks')
      ? officialContractedMinutes(entry, rounding)
      : typeof entry.payroll_rounded_total_minutes === 'number'
        ? entry.payroll_rounded_total_minutes
        : compared?.before?.payroll_rounded_total_minutes;
  const math = closedReport
    ? {
        contracted_hours_changed: closedReport.contracted_hours_changed,
        contracted_hours_delta_minutes: closedReport.contracted_hours_delta_minutes,
        statement: closedReport.contracted_hours_statement,
      }
    : {
        ...compared,
        statement:
          typeof previewCurrentMinutes === 'number'
            ? describeOpenWindowContractHours(
                previewCurrentMinutes,
                compared.after.payroll_rounded_total_minutes
              )
            : compared.statement,
      };

  return {
    previous_time: previous,
    new_time: newTime,
    previous: splitSegmentRange(previous),
    next: splitSegmentRange(newTime),
    delta_minutes: delta,
    delta_label: formatSignedMinutes(delta),
    window_expires_date: plan.window_expires_date,
    becomes_contracted_on: plan.becomes_effective_on,
    bid_posting_phrase: bidSpan ? bidPostingPhrase(bidSpan) : null,
    cumulative_drift_minutes: nextDrift,
    cumulative_drift_label: formatSignedMinutes(nextDrift),
    projected_outcome: outcome,
    projected_outcome_label: outcomeCopy.label,
    projected_outcome_detail: outcomeCopy.detail,
    contracted_hours_would_change: math.contracted_hours_changed,
    contracted_hours_delta_minutes: math.contracted_hours_delta_minutes,
    contracted_hours_statement: math.statement,
    side_window_note: describeSideWindowNote(next.side_windows),
  };
}

// Group calendar days by YYYY-MM for the UI.
function prettyDate(iso) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function groupCalendarByMonth(calendar) {
  const months = {};
  for (const day of calendar.days ?? []) {
    const month = day.date.slice(0, 7);
    if (!months[month]) {
      const [year, mon] = month.split('-');
      const label = new Date(Date.UTC(Number(year), Number(mon) - 1, 1))
        .toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
      months[month] = { month, label, days: [] };
    }
    months[month].days.push(day);
  }
  return Object.values(months).filter((month) =>
    month.days.some((day) => day.is_school_day)
  );
}
