import { assignmentOnDate, driverForDate } from '../../office-tracker/src/assignments.js';
import {
  compareSuggestions,
  contractAcceptanceMap,
  contractChangeReasonLabel,
  effectiveDateHoverText,
  suggestionFromHistoryRow,
  suggestionStatusLabel,
  timesLabel,
} from '../../office-tracker/src/contractTimeChanges.js';
import { escapeHtml, prettyDate } from '../../office-tracker/src/historyMarkup.js';
import {
  buildPayrollRoundingBreakdown,
  normalizeContractHoursMethodRanges,
  normalizeContractSnapBreaks,
} from '../../src/logic/timeUtils.js';
import { buildSnapshot, getAsOfDate } from './engine.js';

// Saved on this device only. It never writes the office Snap Contract Times switch.
export const LOCAL_CONTRACT_SNAP_KEY = 'teamster-tools-contract-snap';

// Same defaults as the office Contract time-changes list. A missing switch
// means snap is on. Under-30 lock-ins stay suggested until the office records them.
export function publicContractSnapOptions(settings) {
  const source = settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : {};
  const snapContractClocks = source.contractQuarterHourSnap !== false;
  const contractSnapBreaks = normalizeContractSnapBreaks(source.contractSnapBreaks);
  const contractHoursMethodRanges = normalizeContractHoursMethodRanges(source.contractHoursMethodRanges);
  const snapSomewhere = snapContractClocks || contractHoursMethodRanges.some((range) => range.mode === 'snap');
  return {
    snapContractClocks,
    bidBumpUseSnappedTimes: snapSomewhere && source.bidBumpUseSnappedContractTimes !== false,
    requireAcceptForStable: true,
    ...(snapSomewhere ? { contractSnapBreaks } : {}),
    ...(contractHoursMethodRanges.length ? { contractHoursMethodRanges } : {}),
  };
}

// A driver's on/off choice for this view. Office bands are used when snap is on.
// Bid and bump dates follow those snapped hours, so the contract date can move.
export function viewContractSnapOptions(officeSnap, snapEnabled) {
  if (snapEnabled !== true && snapEnabled !== false) return publicContractSnapOptions(officeSnap);
  const source = officeSnap && typeof officeSnap === 'object' && !Array.isArray(officeSnap) ? officeSnap : {};
  if (snapEnabled !== true) {
    return {
      snapContractClocks: false,
      bidBumpUseSnappedTimes: false,
      requireAcceptForStable: true,
    };
  }
  return {
    snapContractClocks: true,
    bidBumpUseSnappedTimes: true,
    requireAcceptForStable: true,
    contractSnapBreaks: normalizeContractSnapBreaks(source.contractSnapBreaks),
  };
}

// No saved choice follows the office switch. A saved choice stays on this device.
export function localContractSnapChoice(storage, officeSnap) {
  let saved = null;
  try {
    saved = storage?.getItem?.(LOCAL_CONTRACT_SNAP_KEY) ?? null;
  } catch {
    saved = null;
  }
  if (saved === 'on') return true;
  if (saved === 'off') return false;
  return null;
}

export function rememberLocalContractSnap(storage, enabled) {
  if (enabled !== true && enabled !== false) {
    storage?.removeItem?.(LOCAL_CONTRACT_SNAP_KEY);
    return;
  }
  storage?.setItem?.(LOCAL_CONTRACT_SNAP_KEY, enabled ? 'on' : 'off');
}

export function contractSnapHint(enabled) {
  if (enabled !== true && enabled !== false) {
    return 'This list follows the office Snap Contract Times choice, including any date ranges. Choose Snapping or Rounding to preview the whole history one way. The office setting stays as it is.';
  }
  return enabled
    ? 'Snap contract times is on for this device. Each clock moves onto a quarter hour, and the contract dates are figured again from those hours. This preview ignores office date ranges. The office setting stays as it is.'
    : 'Snap contract times is off for this device. Dates follow the written clock times. This preview ignores office date ranges. The office setting stays as it is.';
}

export function contractViewFromPayload(payload) {
  const source = payload && typeof payload === 'object' ? payload : {};
  const acceptances =
    source.contractAcceptances && typeof source.contractAcceptances === 'object'
      ? source.contractAcceptances
      : {};
  const snap =
    source.contractSnap && typeof source.contractSnap === 'object' && !Array.isArray(source.contractSnap)
      ? source.contractSnap
      : {};
  return { acceptances, snap };
}

function acceptanceOnlyItem(record, profiles) {
  const reasonKey =
    record.source === 'arbitrary_set'
      ? 'arbitrary_set'
      : record.source === 'suggestion_edit'
        ? 'suggestion_edit'
        : 'forced_contract_on';
  const reasonLabel = contractChangeReasonLabel(reasonKey, 'Office recorded these contracted hours');
  const profile =
    (profiles || []).find((item) => String(item?.id || '') === String(record.routeId || '')) || null;
  const onEffective = profile ? assignmentOnDate(profile, record.effectiveDate) : null;
  return {
    changeId: record.changeId,
    changeIds: [record.changeId],
    routeId: record.routeId,
    routeName: record.routeName || record.routeId,
    driverName:
      onEffective?.driver_name || (profile ? driverForDate(profile, record.effectiveDate) : '') || 'Unassigned',
    awardedOn: onEffective?.from || '',
    changeDate: record.effectiveDate,
    becomesOn: record.effectiveDate,
    times: record.times,
    timesLabel: timesLabel(record.times) || 'Recorded hours',
    outcome: 'STABLE',
    outcomeLabel: reasonLabel,
    reason: reasonKey,
    reasonLabel,
    effectiveHover: effectiveDateHoverText({
      windowRule: reasonKey,
      changeDate: record.effectiveDate,
      becomesOn: record.effectiveDate,
      source: record.source || '',
    }),
    accepted: true,
    overdue: false,
    resolved: true,
    acceptance: record,
    contractStatus: 'became_contracted',
  };
}

// Every suggested or recorded contract time-change, newest effective date first.
// This is the office queue without record, payroll, or notice actions.
export function suggestedContractItems(profiles, { asOf, acceptances, snap, snapEnabled } = {}) {
  const day = String(asOf || getAsOfDate() || '').slice(0, 10);
  const snapOpts = viewContractSnapOptions(snap, snapEnabled);
  const acceptanceMap = contractAcceptanceMap(acceptances);
  const items = [];
  const seen = new Set();
  for (const profile of profiles || []) {
    if (!profile || typeof profile !== 'object') continue;
    let built;
    try {
      built = buildSnapshot(profile, day, snapOpts);
    } catch {
      continue;
    }
    for (const row of built?.schedule_history || []) {
      const acceptance = acceptanceMap[row?.change_id] || null;
      const onChange = assignmentOnDate(profile, row.date);
      const item = suggestionFromHistoryRow({
        profile,
        row,
        driverName: onChange?.driver_name || driverForDate(profile, row.date),
        awardedOn: onChange?.from || '',
        asOf: day,
        acceptance,
        ...snapOpts,
        windowRule: built?.window?.window_rule || '',
        openedDate: built?.window?.opened_date || '',
      });
      if (!item?.changeId || seen.has(item.changeId)) continue;
      seen.add(item.changeId);
      items.push(item);
    }
  }
  for (const record of Object.values(acceptanceMap)) {
    if (!record?.changeId || seen.has(record.changeId)) continue;
    seen.add(record.changeId);
    items.push(acceptanceOnlyItem(record, profiles));
  }
  return items.sort(compareSuggestions);
}

function statusClass(item) {
  const label = suggestionStatusLabel(item);
  if (label === 'Past due') return 'past-due';
  if (label === 'Recorded') return 'recorded';
  if (label === 'Pending') return 'pending';
  if (label === 'Up for bid') return 'bid';
  if (label === 'Bump') return 'bump';
  if (label === 'Contracted') return 'contracted';
  return 'closed';
}

function compactSearch(value) {
  return String(value || '').toLowerCase().replace(/\s+/g, '');
}

// Route number (including "S 13" as "s13") or driver name.
export function matchesContractSearch(item, query) {
  const raw = String(query || '').trim().toLowerCase();
  if (!raw) return true;
  const folded = compactSearch(raw);
  const route = compactSearch(item?.routeName);
  const driver = String(item?.driverName || '').toLowerCase();
  return route.includes(folded) || driver.includes(raw) || compactSearch(driver).includes(folded);
}

// Official contracted hours: round each run to the nearest quarter hour, add
// those, then round the sum. When snap is on, each clock snaps first.
export function contractHoursDecimal(times, snapOptions = {}) {
  const segments = {};
  for (const key of ['AM', 'MIDDAY', 'PM']) {
    const text = String(times?.[key] || '').trim();
    if (text) segments[key] = text;
  }
  if (!Object.keys(segments).length) return '';
  const minutes = buildPayrollRoundingBreakdown(segments, {
    snapContractClocks: snapOptions.snapContractClocks === true,
    ...(snapOptions.contractSnapBreaks ? { contractSnapBreaks: snapOptions.contractSnapBreaks } : {}),
  }).payroll_rounded_total_minutes;
  return (minutes / 60).toFixed(2);
}

function hoursLine(item, snapOptions) {
  const ranges = item.timesLabel || 'No clock times';
  const decimal = contractHoursDecimal(item.times, snapOptions);
  if (!decimal) return escapeHtml(ranges);
  return `<strong>${escapeHtml(decimal)}</strong> ${escapeHtml(ranges)}`;
}

function cardHtml(item, snapOptions) {
  const status = suggestionStatusLabel(item);
  const driver = item.driverName ? `<p class="coming-driver">${escapeHtml(item.driverName)}</p>` : '';
  const rule = String(item.reasonLabel || item.outcomeLabel || '').trim();
  const logic = String(item.effectiveHover || '').trim();
  const rules = rule || logic || 'Teamster contract countdown';
  const logicLine = logic && logic !== rules ? `<p>${escapeHtml(logic)}</p>` : '';
  return `<article class="contract-suggestion is-${statusClass(item)}">
    <p class="coming-kicker">${escapeHtml(status)}</p>
    <h2>${escapeHtml(`Route ${item.routeName || 'Route'}`)}</h2>
    ${driver}
    <p><span class="route-result-kicker">New contract hours</span> ${hoursLine(item, snapOptions)}</p>
    <p><span class="route-result-kicker">Calculated effective</span> ${escapeHtml(prettyDate(item.becomesOn))}</p>
    <p><span class="route-result-kicker">Rules used:</span> ${escapeHtml(rules)}</p>
    ${logicLine}
  </article>`;
}

export function suggestedContractsHtml(profiles, options = {}) {
  const snapOptions = viewContractSnapOptions(options.snap, options.snapEnabled);
  const snapChoice =
    options.snapEnabled === true || options.snapEnabled === false ? options.snapEnabled : null;
  const all = suggestedContractItems(profiles, options);
  const query = String(options.query || '');
  const items = all.filter((item) => matchesContractSearch(item, query));
  const snapHint = contractSnapHint(snapChoice);
  const waiting = items.filter((item) => !item.accepted && !item.resolved);
  const countLabel = query.trim()
    ? `${items.length} of ${all.length}`
    : items.length === 1
      ? '1 contract time-change'
      : `${items.length} contract time-changes`;
  const summary = items.length
    ? waiting.length
      ? `${countLabel}. ${waiting.length} still waiting for the office to record ${
          waiting.length === 1 ? 'it' : 'them'
        }.`
      : `${countLabel}.`
    : '';
  const cards = items.length
    ? items.map((item) => cardHtml(item, snapOptions)).join('')
    : `<p class="empty">${escapeHtml(
        query.trim()
          ? 'No contract time-changes match that route or name.'
          : 'No suggested contract time-changes yet.'
      )}</p>`;
  return `<p class="lead">${escapeHtml(
    'This app calculates all the contract hour changes that should occur due to the real changes made by routing. It should follow the teamster union rules. "Snap contract times off" and "Snap Contract times on" can give different results.'
  )}</p>
    <p class="hint">${escapeHtml(snapHint)}</p>
    ${summary ? `<p class="hint">${escapeHtml(summary)}</p>` : ''}
    <div class="coming-list">${cards}</div>`;
}
