import { schoolDestinationLabel } from '../../src/logic/earlyRelease.js';
import { getSchoolDays } from '../../src/logic/calendar.js';
import { builtinSchoolYear, schoolYearGeneration, schoolYearMarks } from '../../src/logic/schoolYear.js';
import { disabledTripPieces, operatingTripPieces, routeIdentity } from './routefinderStudents.js';

// A habit is regular. One late morning, or two, stays out of the flags.
export const HABIT_MIN_DAYS = 3;
export const HABIT_SHARE = 0.6;
export const LATE_GRACE_MINUTES = 5;
export const EARLY_GRACE_MINUTES = 20;
export const STOP_RADIUS_METERS = 180;
export const YARD_RADIUS_METERS = 250;
export const STOPPED_MPH = 12;
export const FOLLOW_SHARE = 0.8;
export const DEFAULT_PERIOD_DAYS = 10;
export const FOCUS_SCHOOL_DAYS = 30;
export const SIGNIFICANT_MIN_TIMED = 8;
export const SIGNIFICANT_FALSE_DISCOVERY = 0.05;
export const HABIT_RULE =
  'Routes are ranked by average minutes late in the category you pick, over the last 30 school days. Late means more than 5 minutes after the scheduled time. A route is flagged when its average is past that line and a one-sided t-test says the lateness is unlikely to be chance, after checking every route in the list. Fewer than 8 timed runs is not enough to flag. Each stop is measured from the last time its scheduled time changed. The average includes on-time and early runs.';

export const HABIT_CATEGORIES = [
  { id: 'am-yard', label: 'AM yard departure' },
  { id: 'am-elementary', label: 'Elementary AM arrival' },
  { id: 'am-high', label: 'High school AM arrival' },
  { id: 'am-middle', label: 'Middle school AM arrival' },
  { id: 'pm-yard', label: 'PM yard departure' },
  { id: 'pm-elementary', label: 'PM elementary arrival' },
  { id: 'pm-high', label: 'PM high school arrival' },
  { id: 'pm-middle', label: 'PM middle school arrival' },
];

// Bellingham schools, plus the out-of-district schools these routes actually serve.
// A transit stop or a club is not an elementary, middle, or high school arrival.
const ELEMENTARY_SCHOOLS = new Set([
  'AW', 'BW', 'CC', 'COL', 'COR', 'CORD', 'GEN', 'GN', 'HV', 'LOW', 'NH', 'PV', 'ROO', 'ROOS', 'SB', 'SL', 'SUN', 'WK',
  'BPS', 'CASC', 'FISH', 'IRE',
]);
const MIDDLE_SCHOOLS = new Set(['FMS', 'KMS', 'SMS', 'WMS', 'BMS', 'MMS']);
const HIGH_SCHOOLS = new Set(['BHS', 'SHS', 'SQHS', 'OPT', 'BLHS', 'MBHS', 'MHS', 'SWHS', 'SSKC']);

export function schoolLevel(code) {
  const key = String(code || '').trim().toUpperCase();
  if (ELEMENTARY_SCHOOLS.has(key)) return 'elementary';
  if (MIDDLE_SCHOOLS.has(key)) return 'middle';
  if (HIGH_SCHOOLS.has(key)) return 'high';
  return '';
}

export function focusSchoolDays(schoolDays, today, count = FOCUS_SCHOOL_DAYS) {
  const elapsed = (Array.isArray(schoolDays) ? schoolDays : []).filter((day) => day <= String(today || '').slice(0, 10));
  const size = Number.isInteger(count) && count > 0 ? count : FOCUS_SCHOOL_DAYS;
  return elapsed.slice(-size);
}

export const HABIT_MAIL_SECTIONS = [
  { id: 'yardLate', label: 'Late leaving the yard' },
  { id: 'lateSchools', label: 'Late arriving at school' },
];

export function defaultMailInclude() {
  return Object.fromEntries(HABIT_MAIL_SECTIONS.map((section) => [section.id, true]));
}

export function clampMailInclude(value) {
  const include = defaultMailInclude();
  if (!value || typeof value !== 'object') return include;
  for (const section of HABIT_MAIL_SECTIONS) {
    if (typeof value[section.id] === 'boolean') include[section.id] = value[section.id];
  }
  return include;
}

const PORTION_LABEL = { AM: 'Morning', MID: 'Midday', PM: 'Afternoon' };

export function clampPeriodDays(value) {
  const number = Number(value);
  if (!Number.isInteger(number)) return DEFAULT_PERIOD_DAYS;
  return Math.min(30, Math.max(1, number));
}

// The last day the route's clock-in changed. A seed, or a change that only
// moves the end of the range, does not move the yard departure.
export function lastYardDepartureChange(changeLog, portion) {
  const segment = portion === 'MID' ? 'MIDDAY' : portion;
  const events = [...(changeLog || [])]
    .filter((event) => event?.segment === segment && event?.effective_date && event?.new_time)
    .sort(
      (a, b) =>
        String(a.effective_date).localeCompare(String(b.effective_date)) ||
        String(a.submitted_at || '').localeCompare(String(b.submitted_at || ''))
    );
  let previousStart = null;
  let since = '';
  for (const event of events) {
    const start = rangeStartMinutes(event.new_time);
    if (start == null) continue;
    if (previousStart != null && start !== previousStart) since = String(event.effective_date).slice(0, 10);
    previousStart = start;
  }
  return since;
}

export function yardChangesFromProfiles(profiles) {
  const map = {};
  for (const profile of profiles || []) {
    const route = routeIdentity(profile?.name || profile?.route || '');
    if (!route) continue;
    for (const portion of ['AM', 'MID', 'PM']) {
      const since = lastYardDepartureChange(profile?.changeLog, portion);
      if (since) map[`${route}|${portion}`] = since;
    }
  }
  return map;
}

export function driversFromOfficeState(state, today) {
  const iso = String(today || '').slice(0, 10);
  const profiles = state?.profiles && typeof state.profiles === 'object' ? Object.values(state.profiles) : [];
  const byName = new Map();
  for (const profile of profiles) {
    const name = driverOnDate(profile, iso);
    const route = String(profile?.name || '').trim();
    if (!name || !route) continue;
    const routes = byName.get(name) || [];
    if (!routes.includes(route)) routes.push(route);
    byName.set(name, routes);
  }
  return [...byName.entries()]
    .map(([name, routes]) => ({ name, routes }))
    .sort((a, b) => a.name.localeCompare(b.name) || String(a.routes[0]).localeCompare(String(b.routes[0])));
}

export function isHabit(count, observed) {
  return observed >= HABIT_MIN_DAYS && count >= HABIT_MIN_DAYS && count / observed >= HABIT_SHARE;
}

export function habitCalendar(today) {
  const year = builtinSchoolYear();
  const generated = schoolYearGeneration(year);
  const schoolDays = getSchoolDays(generated.calendar);
  const early = new Set(schoolYearMarks(year).early);
  return {
    schoolYear: year.school_year,
    first: year.first_day,
    last: year.last_day,
    schoolDays,
    today: String(today || '').slice(0, 10),
    earlyRelease(date) {
      return early.has(date);
    },
  };
}

export function placesFromRawStops(stops) {
  const places = [];
  const list = Array.isArray(stops) ? stops : [];
  for (const stop of list) {
    const scheduled = scheduledMinutes(stop?.scheduled ?? stop?.StopTime ?? stop?.Time ?? stop?.DepartTime);
    if (scheduled == null) continue;
    const school = String(stop?.school ?? stop?.SchoolCode ?? stop?.SchlCode ?? '')
      .trim()
      .toUpperCase();
    const label = String(stop?.label ?? stop?.StopName ?? stop?.Name ?? stop?.Street ?? stop?.Comment ?? '').trim();
    const lat = finiteNumber(stop?.lat ?? stop?.Ycoord ?? stop?.YCoord ?? stop?.Latitude ?? stop?.Lat);
    const lon = finiteNumber(stop?.lon ?? stop?.Xcoord ?? stop?.XCoord ?? stop?.Longitude ?? stop?.Long);
    places.push({
      sequence: Number(stop?.sequence ?? stop?.Sequence ?? stop?.SequenceNumber ?? places.length + 1) || places.length + 1,
      label: label || schoolDestinationLabel(school) || 'Stop',
      school,
      scheduled,
      lat,
      lon,
    });
  }
  return places.sort((a, b) => a.scheduled - b.scheduled || a.sequence - b.sequence);
}

export function pathPointsFromXml(xml, isoDate) {
  const wanted = String(isoDate || '').slice(0, 10);
  const points = [];
  for (const chunk of String(xml || '').split(/<event\b/i).slice(1)) {
    const splitAt = chunk.indexOf('>');
    const head = splitAt >= 0 ? chunk.slice(0, splitAt) : chunk;
    const body = splitAt >= 0 ? chunk.slice(splitAt + 1) : '';
    const rawTime = attrOf(head, 'time') || attrOf(head, 'timestamp') || textOf(body, 'time') || textOf(body, 'timestamp');
    const clock = clockFromPathTime(rawTime, wanted);
    if (!clock) continue;
    const minutes = clock.minutes;
    const lat = finiteNumber(attrOf(head, 'lat') || textOf(body, 'lat'));
    const lon = finiteNumber(attrOf(head, 'long') || attrOf(head, 'lng') || textOf(body, 'long') || textOf(body, 'lng'));
    const speedValue = attrOf(head, 'speed') || textOf(body, 'speed');
    const speed = speedValue === '' ? null : finiteNumber(speedValue);
    const loi = attrOf(head, 'loi') || textOf(body, 'loi') || textOf(body, 'location');
    points.push({ minutes, lat, lon, speed, loi });
  }
  return points;
}

function trackerRouteSet(routes) {
  const set = new Set();
  for (const route of routes || []) {
    const id = routeIdentity(typeof route === 'string' ? route : route?.name || route?.route || '');
    if (id) set.add(id);
  }
  return set;
}

// One school day. Coordinates are used here and left out of the result.
// A disabled trip is scored when it is the only trip for a Teamster Tracker route.
// A disabled trip that conflicts with an enabled trip stays on the arrival path.
export function scoreHabitDay({ date, trips, pathsByBus, earlyRelease = false, yardSince = {}, yardCenter = null, routes: trackerRoutes = [] }) {
  const tracker = trackerRouteSet(trackerRoutes);
  const scoredTrips = tripsForScoring(trips);
  const pieces = operatingTripPieces(scoredTrips, { date, earlyRelease });
  const groups = new Map();
  for (const piece of pieces) {
    const key = `${routeIdentity(piece.route)}|${piece.portion}`;
    const list = groups.get(key) || [];
    list.push(piece);
    groups.set(key, list);
  }
  const routes = [];
  let sawPlaces = false;
  for (const list of groups.values()) {
    const disabledOnly = list.every((piece) => piece.disabled);
    if (disabledOnly && !tracker.has(routeIdentity(list[0].route))) continue;
    const ordered = list.slice().sort((a, b) => a.clockIn.localeCompare(b.clockIn));
    const places = dedupePlaces(ordered.flatMap((piece) => piece.places || []));
    const piece = ordered[0];
    if (places.length || scheduledMinutes(piece?.clockIn) != null) sawPlaces = true;
    routes.push(scoreRoute(piece, places, pathsByBus, yardSince, yardCenter));
  }
  for (const piece of disabledTripPieces(scoredTrips, { date, earlyRelease })) {
    const places = dedupePlaces(piece.places || []);
    const scored = scoreRoute(piece, places, pathsByBus, yardSince, yardCenter);
    if (!routeHasArrival(scored)) continue;
    if (places.length) sawPlaces = true;
    routes.push({ ...scored, disabled: true });
  }
  let note = '';
  if (!routes.length) note = 'no-trips';
  else if (!sawPlaces) note = 'no-stops';
  else if (routes.every((route) => !route.watched)) note = 'no-gps';
  return { note, routes };
}

export function habitReport({
  schoolYear,
  firstDay,
  lastDay,
  schoolDays,
  today,
  periodDays,
  savedDays,
  mail,
  yardSince,
  profiles,
}) {
  const block = clampPeriodDays(periodDays);
  const days = Array.isArray(schoolDays) ? schoolDays : [];
  const elapsed = days.filter((day) => day <= today);
  const focus = focusSchoolDays(days, today);
  const upcoming = days.filter((day) => day > today);
  const saved = savedDays && typeof savedDays === 'object' ? savedDays : {};
  const periods = [];
  for (let index = 0; index < focus.length; index += block) {
    const span = focus.slice(index, index + block);
    periods.push(periodCard(span, block, span.length === block ? 'complete' : 'current', saved, yardSince, profiles));
  }
  if (upcoming.length) {
    periods.push(periodCard(upcoming.slice(0, block), block, 'next', saved, yardSince, profiles));
  }
  const warnings = [];
  if (Object.values(saved).some((day) => day?.note === 'no-stops')) {
    warnings.push('Wayfinder did not include stop locations for a saved day, so those routes could not be scored.');
  }
  if (Object.values(saved).some((day) => day?.note === 'no-gps')) {
    warnings.push('Zonar had no path for a saved day, so that day was not scored.');
  }
  return {
    schoolYear: schoolYear || '',
    firstDay: firstDay || elapsed[0] || '',
    lastDay: lastDay || days[days.length - 1] || '',
    today,
    through: elapsed[elapsed.length - 1] || '',
    periodDays: block,
    mail: clampMailInclude(mail),
    progress: {
      collected: focus.filter((day) => saved[day]).length,
      elapsed: focus.length,
      remaining: focus.filter((day) => !saved[day]).length,
    },
    warnings,
    year: {
      start: focus[0] || '',
      end: focus[focus.length - 1] || '',
      schoolDays: focus.length,
      collected: focus.filter((day) => saved[day]).length,
      summary: summarize(focus, saved, yardSince, profiles),
    },
    periods,
  };
}

export function driverHabitsMarkup(report) {
  const year = report?.year;
  const started = Boolean(year?.schoolDays);
  const yearTitle = 'Last 30 school days';
  const yearLead = started
    ? `${prettyDate(year.start, true)} through ${prettyDate(year.end, true)}. Bus data for ${year.collected} of ${year.schoolDays} school days.`
    : 'This school year has not started.';
  const warnings = (report?.warnings || []).map((warning) => `<p class="habit-warn">${escapeHtml(warning)}</p>`).join('');
  return `<article class="habit-card habit-year"><h2>${escapeHtml(yearTitle)}</h2><p>${escapeHtml(yearLead)}</p><p class="habit-rule">${escapeHtml(HABIT_RULE)}</p>${warnings}${started ? categoryMarkup(year.summary) : ''}</article>`;
}

export function summaryForRoutes(summary, routes) {
  const wanted = new Set((routes || []).map((route) => routeIdentity(route)));
  const keep = (flag) => wanted.has(routeIdentity(flag?.route));
  const picked = {};
  for (const section of HABIT_MAIL_SECTIONS) {
    picked[section.id] = (summary?.[section.id] || []).filter(keep);
  }
  return picked;
}

export function habitLetter({ driverName, summary, include, schoolYear, through, routes }) {
  const name = String(driverName || '').trim() || 'Driver';
  const chosen = clampMailInclude(include);
  const filtered = summaryForRoutes(summary, routes);
  const routeList = [...new Set((routes || []).map((route) => String(route || '').trim()).filter(Boolean))];
  const lines = [
    `Hi ${name},`,
    '',
    `This is a habit summary for your routes${schoolYear ? ` in the ${schoolYear} school year` : ''}${through ? `, through ${prettyDate(through, true)}` : ''}.`,
    'A habit is counted only when it happens on at least 3 school days and on 60% or more of the watched days. Days before a stop time changed are left out.',
    '',
    routeList.length ? `Routes: ${routeList.join(', ')}.` : 'Routes: none matched.',
    '',
  ];
  const selected = HABIT_MAIL_SECTIONS.filter((section) => chosen[section.id]);
  if (!selected.length) {
    lines.push('No parts of the report were selected for this letter.');
    lines.push('');
  }
  for (const section of selected) {
    const flags = filtered[section.id] || [];
    lines.push(section.label);
    if (!flags.length) lines.push('None.');
    else for (const flag of flags) lines.push(`- ${flag.label}: ${flag.detail}`);
    lines.push('');
  }
  lines.push('This draft is for you to review before it is sent.');
  return { subject: `Driving habits for ${name}`, body: lines.join('\n') };
}

export function nextMissingHabitDate(schoolDays, savedDays, today) {
  const saved = savedDays && typeof savedDays === 'object' ? savedDays : {};
  return (schoolDays || []).find((day) => day <= today && !saved[day]) || '';
}

function routeHasArrival(route) {
  return (route?.stops || []).some(
    (stop) => stop?.kind !== 'yard' && Number.isFinite(stop?.minutesLate) && stop.status !== 'missed' && stop.status !== 'unchecked'
  );
}

function tripsForScoring(trips) {
  return (trips || []).map((trip) => ({
    ...trip,
    places: placesFromRawStops(trip?.places || trip?.tripStops || trip?.stops),
  }));
}

function scoreRoute(piece, places, pathsByBus, yardSince = {}, yardCenter = null) {
  const plannedBus = busKey(piece?.bus);
  const planned = placesForRoute(piece, places, yardSince, yardCenter);
  const paths = normalizePaths(pathsByBus);
  if (!planned.length) {
    return routeShell(piece, plannedBus, false);
  }
  const scoredBuses = [];
  for (const [bus, points] of paths) {
    const scored = scoreStops(planned, points);
    const made = scored.stops.filter((stop) => stop.status !== 'missed' && stop.status !== 'unchecked').length;
    if (!made) continue;
    const onTime = scored.stops.filter((stop) => stop.status === 'on-time').length;
    scoredBuses.push({ bus, ...scored, made, onTime });
  }
  scoredBuses.sort((a, b) => b.onTime - a.onTime || b.made - a.made || a.bus.localeCompare(b.bus));
  if (scoredBuses[0]) return finishRoute(piece, scoredBuses[0].bus, scoredBuses[0]);
  const plannedPoints = paths.get(plannedBus) || [];
  const start = planned[0].scheduled;
  const end = planned[planned.length - 1].scheduled;
  if (!busWasOut(plannedPoints, start, end)) return routeShell(piece, plannedBus, false);
  return finishRoute(piece, plannedBus, scoreStops(planned, plannedPoints));
}

function finishRoute(piece, bus, scored) {
  const checkable = scored.stops.filter((stop) => stop.status !== 'unchecked');
  if (!checkable.length) return routeShell(piece, bus, false);
  const onTime = checkable.filter((stop) => stop.status === 'on-time').length;
  const followed = onTime / checkable.length >= FOLLOW_SHARE && !scored.outOfOrder;
  return {
    route: piece.route,
    portion: piece.portion,
    bus: bus || '',
    watched: true,
    followed,
    outOfOrder: scored.outOfOrder,
    reason: followed ? '' : dayReason(checkable, scored.outOfOrder),
    stops: scored.stops.map(publicStop),
  };
}

function routeShell(piece, bus, watched) {
  return {
    route: piece?.route || '',
    portion: piece?.portion || '',
    bus: bus || '',
    watched,
    followed: false,
    outOfOrder: false,
    reason: '',
    stops: [],
  };
}

function scoreStops(places, points) {
  const stops = places.map((place) => scorePlace(place, points));
  let previous = null;
  let outOfOrder = false;
  for (const stop of stops) {
    if (stop.arrival == null) continue;
    if (previous != null && stop.arrival + 3 < previous) outOfOrder = true;
    previous = stop.arrival;
  }
  return { stops, outOfOrder };
}

function scorePlace(place, points) {
  const base = {
    key: place.key,
    label: place.label,
    school: place.school || '',
    kind: stopKind(place),
    since: isoDate(place.since),
    scheduled: place.scheduled,
  };
  if (stopKind(place) === 'yard') return scoreYard({ ...base, lat: place.lat, lon: place.lon }, points);
  if (!canCheck(place, points)) {
    return { ...base, status: 'unchecked', minutesLate: null, arrival: null };
  }
  const windowed = points.filter(
    (point) => point.minutes >= place.scheduled - 30 && point.minutes <= place.scheduled + 40
  );
  const stopped = windowed.filter((point) => samePlace(place, point) && (point.speed == null || point.speed <= STOPPED_MPH));
  if (!stopped.length) return { ...base, status: 'missed', minutesLate: null, arrival: null };
  const arrival = Math.min(...stopped.map((point) => point.minutes));
  const minutesLate = arrival - place.scheduled;
  let status = 'on-time';
  if (minutesLate > LATE_GRACE_MINUTES) status = 'late';
  else if (minutesLate < -EARLY_GRACE_MINUTES) status = 'early';
  return { ...base, status, minutesLate, arrival };
}

function dayReason(stops, outOfOrder) {
  if (stops.some((stop) => stop.status === 'missed')) return 'missed';
  if (stops.some((stop) => stopKind(stop) === 'yard' && stop.status === 'late')) return 'late-yard';
  if (stops.some((stop) => stop.school && stop.status === 'late')) return 'late-school';
  if (outOfOrder) return 'order';
  return 'off-time';
}

function publicStop(stop) {
  return {
    key: stop.key,
    label: stop.label,
    school: stop.school || '',
    kind: stopKind(stop),
    since: isoDate(stop.since),
    scheduled: stop.scheduled,
    status: stop.status,
    minutesLate: Number.isFinite(stop.minutesLate) ? stop.minutesLate : null,
  };
}

function scoreYard(base, points) {
  const windowed = points.filter((point) => point.minutes >= base.scheduled - 30 && point.minutes <= base.scheduled + 40);
  const ordered = windowed
    .filter((point) => String(point.loi || '').trim() || (Number.isFinite(point.lat) && Number.isFinite(point.lon)))
    .sort((a, b) => a.minutes - b.minutes);
  if (!ordered.some((point) => pointInYard(point, base))) {
    return { ...base, status: 'unchecked', minutesLate: null, arrival: null };
  }
  let seenYard = false;
  let left = null;
  for (const point of ordered) {
    if (pointInYard(point, base)) {
      seenYard = true;
      continue;
    }
    if (seenYard) {
      left = point.minutes;
      break;
    }
  }
  if (left == null) return { ...base, status: 'missed', minutesLate: null, arrival: null };
  return { ...base, ...timedStatus(left, base.scheduled), arrival: left };
}

function pointInYard(point, place) {
  if (isYardLoi(point.loi)) return true;
  if (!Number.isFinite(place?.lat) || !Number.isFinite(place?.lon)) return false;
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon)) return false;
  return haversineMeters(place.lat, place.lon, point.lat, point.lon) <= YARD_RADIUS_METERS;
}

function timedStatus(arrival, scheduled) {
  const minutesLate = arrival - scheduled;
  let status = 'on-time';
  if (minutesLate > LATE_GRACE_MINUTES) status = 'late';
  else if (minutesLate < -EARLY_GRACE_MINUTES) status = 'early';
  return { status, minutesLate };
}

function canCheck(place, points) {
  if (Number.isFinite(place.lat) && Number.isFinite(place.lon)) return true;
  return points.some((point) => nameMatch(place, point.loi));
}

function samePlace(place, point) {
  if (Number.isFinite(place.lat) && Number.isFinite(place.lon)) {
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon)) return false;
    if (Math.abs(place.lat - point.lat) > 0.0025 || Math.abs(place.lon - point.lon) > 0.004) return false;
    return haversineMeters(place.lat, place.lon, point.lat, point.lon) <= STOP_RADIUS_METERS;
  }
  return nameMatch(place, point.loi);
}

function nameMatch(place, loi) {
  const zone = normalizePlace(loi);
  if (zone.length < 3) return false;
  const names = [place.label, place.school, schoolDestinationLabel(place.school)]
    .map(normalizePlace)
    .filter((name) => name.length >= 3);
  return names.some((name) => zone.includes(name) || name.includes(zone));
}

function busWasOut(points, start, end) {
  return points.some((point) => point.minutes >= start - 40 && point.minutes <= end + 50);
}

function normalizePaths(pathsByBus) {
  const paths = new Map();
  for (const [bus, points] of Object.entries(pathsByBus || {})) {
    const key = busKey(bus);
    if (!key) continue;
    const list = paths.get(key) || [];
    list.push(...(points || []));
    paths.set(key, list);
  }
  return paths;
}

function placesForRoute(piece, places, yardSince, yardCenter) {
  const scheduled = scheduledMinutes(piece?.clockIn);
  if (scheduled == null) return places;
  const since = yardSince?.[`${routeIdentity(piece?.route)}|${piece?.portion}`] || '';
  return [
    {
      kind: 'yard',
      key: 'yard',
      label: 'Yard',
      school: '',
      scheduled,
      sequence: -1,
      since: isoDate(since),
      lat: Number.isFinite(yardCenter?.lat) ? yardCenter.lat : null,
      lon: Number.isFinite(yardCenter?.lon) ? yardCenter.lon : null,
    },
    ...places,
  ];
}

function dedupePlaces(places) {
  const byKey = new Map();
  for (const place of places) {
    const key = placeKey(place);
    if (!byKey.has(key)) byKey.set(key, { ...place, key });
  }
  return [...byKey.values()].sort((a, b) => a.scheduled - b.scheduled || a.sequence - b.sequence);
}

function placeKey(place) {
  if (place.school) return `school:${place.school}`;
  const bucket = Math.floor(place.scheduled / 15) * 15;
  return `stop:${normalizePlace(place.label)}:${bucket}`;
}

function periodCard(span, blockSize, kind, saved, yardSince, profiles) {
  return {
    kind,
    blockSize,
    start: span[0] || '',
    end: span[span.length - 1] || '',
    schoolDays: span.length,
    collected: span.filter((day) => saved[day]).length,
    summary: summarize(span, saved, yardSince, profiles),
  };
}

function summarize(dates, savedDays, yardSince = {}, profiles = []) {
  const stops = new Map();
  const routes = new Map();
  for (const date of dates) {
    const saved = savedDays?.[date];
    if (!saved) continue;
    for (const route of saved.routes || []) {
      if (!route?.watched || route.disabled) continue;
      const routeKey = `${route.route}|${route.portion}`;
      const bucket = routes.get(routeKey) || { route: route.route, portion: route.portion, days: [] };
      bucket.days.push({
        date,
        outOfOrder: Boolean(route.outOfOrder),
        stops: route.stops || [],
      });
      routes.set(routeKey, bucket);
      for (const stop of route.stops || []) {
        if (!stop || stop.status === 'unchecked') continue;
        const key = `${routeKey}|${stop.key}`;
        const kind = stopKind(stop);
        const row = stops.get(key) || {
          key: stop.key,
          route: route.route,
          portion: route.portion,
          label: stop.label,
          school: stop.school || '',
          kind,
          scheduled: stop.scheduled,
          days: [],
        };
        row.label = stop.label || row.label;
        row.kind = kind;
        row.days.push({
          date,
          status: stop.status,
          minutesLate: stop.minutesLate,
          scheduled: stop.scheduled,
          since: isoDate(stop.since) || yardSinceFor(route, stop, yardSince),
        });
        stops.set(key, row);
      }
    }
  }
  const retired = retiredStopKeys(stops);
  const yardLate = [];
  const yardMissed = [];
  const lateSchools = [];
  const missedSchools = [];
  const missedStops = [];
  const offTimeStops = [];
  for (const row of stops.values()) {
    const identity = `${row.route}|${row.portion}|${row.key}`;
    if (retired.has(identity)) continue;
    const window = measureWindow(row.days);
    row.days = window.days;
    row.scheduled = window.scheduled;
    row.changed = window.changed;
    row.from = window.from;
    const observed = row.days.length;
    if (!observed) continue;
    const late = row.days.filter((day) => day.status === 'late');
    const missed = row.days.filter((day) => day.status === 'missed');
    const early = row.days.filter((day) => day.status === 'early');
    const offTime =
      row.kind === 'school' || row.kind === 'yard'
        ? early
        : row.days.filter((day) => day.status === 'late' || day.status === 'early');
    if (row.kind === 'yard' && isHabit(late.length, observed)) {
      yardLate.push(stopFlag(row, late.length, observed, yardLateDetail(row, late)));
    }
    if (row.kind === 'yard' && isHabit(missed.length, observed)) {
      yardMissed.push(
        stopFlag(row, missed.length, observed, withChange(`Did not leave the yard on ${missed.length} of ${observed} watched days.`, row))
      );
    }
    if (row.kind === 'school' && isHabit(late.length, observed)) {
      lateSchools.push(stopFlag(row, late.length, observed, lateDetail(row, late)));
    }
    if (row.kind !== 'yard' && isHabit(missed.length, observed)) {
      const detail = row.school
        ? `${stopName(row)} was not arrived at on ${missed.length} of ${observed} watched days.`
        : `${stopName(row)} was not made on ${missed.length} of ${observed} watched days.`;
      (row.school ? missedSchools : missedStops).push(stopFlag(row, missed.length, observed, withChange(detail, row)));
    }
    if (isHabit(offTime.length, observed)) offTimeStops.push(stopFlag(row, offTime.length, observed, offTimeDetail(row, offTime)));
  }
  const unfollowed = [];
  for (const row of routes.values()) {
    const judged = [];
    for (const day of row.days) {
      const active = (day.stops || []).filter((stop) => {
        if (!stop || stop.status === 'unchecked') return false;
        const identity = `${row.route}|${row.portion}|${stop.key}`;
        if (retired.has(identity)) return false;
        const window = measureWindow(stops.get(identity)?.days || []);
        return window.days.some((item) => item.date === day.date);
      });
      if (!active.length) continue;
      const onTime = active.filter((stop) => stop.status === 'on-time').length;
      const followed = onTime / active.length >= FOLLOW_SHARE && !day.outOfOrder;
      judged.push({ followed, reason: followed ? '' : dayReason(active, day.outOfOrder) });
    }
    const bad = judged.filter((day) => !day.followed);
    if (!isHabit(bad.length, judged.length)) continue;
    unfollowed.push({
      route: row.route,
      portion: row.portion,
      label: routeLabel(row.route, row.portion),
      count: bad.length,
      observed: judged.length,
      rate: bad.length / judged.length,
      detail: `Not followed on ${bad.length} of ${judged.length} watched days. ${reasonPhrase(usualReason(bad.map((day) => day.reason)))}`,
    });
  }
  const categories = categoryRanks(stops, profiles, retired);
  return {
    ranks: punctualityRanks(stops, profiles),
    categories,
    drivers: noteSignificantDrivers(driverHistories(stops, profiles, retired), categories),
    yardLate: sortFlags(yardLate),
    yardMissed: sortFlags(yardMissed),
    lateSchools: sortFlags(lateSchools),
    missedSchools: sortFlags(missedSchools),
    missedStops: sortFlags(missedStops),
    offTimeStops: sortFlags(offTimeStops),
    unfollowed: sortFlags(unfollowed),
    watchedRoutes: routes.size,
  };
}

function punctualityRanks(stops, profiles) {
  const totals = new Map();
  for (const row of stops.values()) {
    if (row.kind !== 'school') continue;
    for (const day of row.days || []) {
      if (day.status !== 'late' && day.status !== 'on-time' && day.status !== 'early') continue;
      if (!Number.isFinite(day.minutesLate)) continue;
      const name = driverNameFor(profiles, row.route, day.date);
      const bucket = totals.get(name) || { name, timed: 0, late: 0, minutes: 0 };
      bucket.timed += 1;
      bucket.minutes += day.minutesLate;
      if (day.status === 'late') bucket.late += 1;
      totals.set(name, bucket);
    }
  }
  return [...totals.values()]
    .map((bucket) => ({
      name: bucket.name,
      timed: bucket.timed,
      late: bucket.late,
      rate: bucket.late / bucket.timed,
      mean: bucket.minutes / bucket.timed,
    }))
    .sort((a, b) => b.mean - a.mean || b.rate - a.rate || a.name.localeCompare(b.name));
}

function driverNameFor(profiles, route, date) {
  const id = routeIdentity(route);
  const profile = (profiles || []).find((item) => routeIdentity(item?.name || item?.route || '') === id);
  if (!profile) return `Route ${route}`;
  return driverOnDate(profile, date) || `Route ${route}`;
}

function measureWindow(days) {
  const ordered = days.slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
  if (!ordered.length) return { days: [], changed: false, from: '', scheduled: null };
  const current = ordered[ordered.length - 1].scheduled;
  let startIndex = 0;
  for (let index = ordered.length - 1; index >= 0; index -= 1) {
    if (ordered[index].scheduled !== current) {
      startIndex = index + 1;
      break;
    }
  }
  let kept = ordered.slice(startIndex);
  const since = kept
    .map((day) => day.since)
    .filter(Boolean)
    .sort()
    .at(-1);
  if (since) kept = kept.filter((day) => day.date >= since);
  const changed = Boolean(kept.length && kept[0].date > ordered[0].date);
  return { days: kept, changed, from: kept[0]?.date || '', scheduled: current };
}

function retiredStopKeys(stops) {
  const retired = new Set();
  const rows = [...stops.values()];
  for (const row of rows) {
    if (row.kind !== 'stop') continue;
    const ordered = row.days.slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const last = ordered.at(-1);
    if (!last) continue;
    const replaced = rows.some((other) => {
      if (other === row || other.kind !== 'stop') return false;
      if (other.route !== row.route || other.portion !== row.portion) return false;
      if (normalizePlace(other.label) !== normalizePlace(row.label)) return false;
      const otherLast = other.days.slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).at(-1);
      return otherLast && otherLast.scheduled !== last.scheduled && otherLast.date > last.date;
    });
    if (replaced) retired.add(`${row.route}|${row.portion}|${row.key}`);
  }
  return retired;
}

function yardSinceFor(route, stop, yardSince) {
  if (stopKind(stop) !== 'yard') return '';
  return isoDate(yardSince?.[`${routeIdentity(route?.route)}|${route?.portion}`]);
}

function stopFlag(row, count, observed, detail) {
  return {
    route: row.route,
    portion: row.portion,
    label: routeLabel(row.route, row.portion),
    count,
    observed,
    rate: count / observed,
    detail,
  };
}

function lateDetail(row, late) {
  const usual = median(late.map((day) => day.minutesLate).filter((value) => Number.isFinite(value)));
  const usualText = usual == null ? '' : `, usually ${usual} min late`;
  return withChange(`${stopName(row)} was late on ${late.length} of ${row.days.length} watched days${usualText}.`, row);
}

function yardLateDetail(row, late) {
  const usual = median(late.map((day) => day.minutesLate).filter((value) => Number.isFinite(value)));
  const usualText = usual == null ? '' : `, usually ${usual} min late`;
  return withChange(`Left the yard late on ${late.length} of ${row.days.length} watched days${usualText}.`, row);
}

function withChange(text, row) {
  if (!row?.changed || !row.from) return text;
  const when = prettyDate(row.from, true);
  if (!when) return text;
  const clock = Number.isFinite(row.scheduled) ? formatHabitClock(row.scheduled) : '';
  const change = clock ? ` Since ${when}, when the time changed to ${clock}.` : ` Since ${when}, when the time changed.`;
  return `${text}${change}`;
}

function offTimeDetail(row, offTime) {
  const late = offTime.filter((day) => day.status === 'late');
  const early = offTime.filter((day) => day.status === 'early');
  const towardLate = late.length >= early.length;
  const samples = (towardLate ? late : early).map((day) => Math.abs(day.minutesLate)).filter((value) => Number.isFinite(value));
  const usual = median(samples);
  const usualText = usual == null ? '' : `, usually ${usual} min ${towardLate ? 'late' : 'early'}`;
  return withChange(`${stopName(row)} was off the scheduled time on ${offTime.length} of ${row.days.length} watched days${usualText}.`, row);
}

function stopName(row) {
  if (row.kind === 'yard') {
    const clock = Number.isFinite(row.scheduled) ? ` at ${formatHabitClock(row.scheduled)}` : '';
    return `Leaving the yard${clock}`;
  }
  if (row.school) return schoolDestinationLabel(row.school);
  const clock = Number.isFinite(row.scheduled) ? ` at ${formatHabitClock(row.scheduled)}` : '';
  return `${row.label || 'Stop'}${clock}`;
}

function reasonPhrase(reason) {
  if (reason === 'missed') return 'Stops were missed on most of those days.';
  if (reason === 'late-yard') return 'The bus left the yard late on most of those days.';
  if (reason === 'late-school') return 'A school stop was late on most of those days.';
  if (reason === 'order') return 'Stops were out of order on most of those days.';
  return 'Stops were off the scheduled time on most of those days.';
}

function usualReason(reasons) {
  const counts = new Map();
  for (const reason of reasons) {
    if (!reason) continue;
    counts.set(reason, (counts.get(reason) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
}

function sortFlags(flags) {
  return flags.slice().sort((a, b) => b.rate - a.rate || b.count - a.count || routeSort(a, b));
}

function routeSort(a, b) {
  const aSped = /^s/i.test(a.route) ? 1 : 0;
  const bSped = /^s/i.test(b.route) ? 1 : 0;
  const aNumber = Number(String(a.route).replace(/\D/g, '')) || 0;
  const bNumber = Number(String(b.route).replace(/\D/g, '')) || 0;
  return aSped - bSped || aNumber - bNumber || String(a.portion).localeCompare(String(b.portion));
}

function routeLabel(route, portion) {
  return `Route ${route} · ${PORTION_LABEL[portion] || portion}`;
}

function categoryRanks(stops, profiles, retired) {
  const totals = new Map();
  for (const row of stops.values()) {
    const identity = `${row.route}|${row.portion}|${row.key}`;
    if (retired?.has(identity)) continue;
    const category = categoryId(row);
    if (!category) continue;
    for (const day of row.days || []) {
      if (day.status !== 'late' && day.status !== 'on-time' && day.status !== 'early') continue;
      if (!Number.isFinite(day.minutesLate)) continue;
      const name = driverNameFor(profiles, row.route, day.date);
      const key = `${category}|${row.route}|${name}`;
      const bucket = totals.get(key) || { category, route: row.route, name, timed: 0, late: 0, minutes: [] };
      bucket.timed += 1;
      bucket.minutes.push(day.minutesLate);
      if (day.status === 'late') bucket.late += 1;
      totals.set(key, bucket);
    }
  }
  const grouped = Object.fromEntries(HABIT_CATEGORIES.map((category) => [category.id, []]));
  for (const bucket of totals.values()) {
    if (!grouped[bucket.category]) grouped[bucket.category] = [];
    grouped[bucket.category].push(bucket);
  }
  for (const category of Object.keys(grouped)) {
    const rows = grouped[category].map((bucket) => ({
      route: bucket.route,
      name: bucket.name,
      timed: bucket.timed,
      late: bucket.late,
      rate: bucket.late / bucket.timed,
      mean: bucket.minutes.reduce((sum, value) => sum + value, 0) / bucket.timed,
      p: lateTailProbability(bucket.minutes),
      significant: false,
    }));
    flagSignificantlyLate(rows);
    rows.sort((a, b) => b.mean - a.mean || b.rate - a.rate || String(a.route).localeCompare(String(b.route)) || a.name.localeCompare(b.name));
    grouped[category] = rows;
  }
  return grouped;
}

function categoryId(row) {
  const portion = row?.portion === 'AM' ? 'am' : row?.portion === 'PM' ? 'pm' : '';
  if (!portion) return '';
  if (row.kind === 'yard') return `${portion}-yard`;
  const level = schoolLevel(row.school);
  return level ? `${portion}-${level}` : '';
}

export function lateTailProbability(minutes) {
  const values = (minutes || []).filter((value) => Number.isFinite(value));
  const count = values.length;
  if (count < 2) return 1;
  const mean = values.reduce((sum, value) => sum + value, 0) / count;
  if (mean <= LATE_GRACE_MINUTES) return 1;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (count - 1);
  if (variance <= 1e-12) return 0;
  const t = (mean - LATE_GRACE_MINUTES) / Math.sqrt(variance / count);
  return studentTUpperProbability(t, count - 1);
}

export function studentTUpperProbability(t, df) {
  if (!Number.isFinite(t) || !Number.isFinite(df) || df <= 0) return 1;
  if (t <= 0) return 1;
  const x = df / (df + t * t);
  return 0.5 * regularizedIncompleteBeta(x, df / 2, 0.5);
}

export function flagSignificantlyLate(rows) {
  const eligible = (rows || []).filter((row) => row.timed >= SIGNIFICANT_MIN_TIMED && Number.isFinite(row.p) && row.p < 1);
  const ordered = eligible.slice().sort((a, b) => a.p - b.p);
  const family = ordered.length;
  let cutoff = -1;
  for (let index = 0; index < family; index += 1) {
    if (ordered[index].p <= ((index + 1) / family) * SIGNIFICANT_FALSE_DISCOVERY) cutoff = index;
  }
  const flagged = new Set(cutoff >= 0 ? ordered.slice(0, cutoff + 1) : []);
  for (const row of rows || []) row.significant = flagged.has(row);
  return rows;
}

function logGamma(z) {
  const coefficients = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  const shifted = z - 1;
  let series = 0.99999999999980993;
  for (let index = 0; index < coefficients.length; index += 1) series += coefficients[index] / (shifted + index + 1);
  const base = shifted + coefficients.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(base) - base + Math.log(series);
}

function regularizedIncompleteBeta(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const logFront = Math.log(x) * a + Math.log(1 - x) * b - (logGamma(a) + logGamma(b) - logGamma(a + b));
  if (x < (a + 1) / (a + b + 2)) return (Math.exp(logFront) / a) * betaContinuedFraction(x, a, b);
  return 1 - (Math.exp(logFront) / b) * betaContinuedFraction(1 - x, b, a);
}

function betaContinuedFraction(x, a, b) {
  const maxSteps = 200;
  const epsilon = 3e-14;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < 1e-30) d = 1e-30;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= maxSteps; m += 1) {
    const step = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + step) * (a + step));
    d = 1 + aa * d;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    c = 1 + aa / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + step) * (qap + step));
    d = 1 + aa * d;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    c = 1 + aa / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < epsilon) break;
  }
  return h;
}

function driverHistories(stops, profiles, retired) {
  const order = new Map(HABIT_CATEGORIES.map((category, index) => [category.id, index]));
  const byName = new Map();
  for (const row of stops.values()) {
    const identity = `${row.route}|${row.portion}|${row.key}`;
    if (retired?.has(identity)) continue;
    const category = categoryId(row);
    if (!category) continue;
    const categoryLabel = HABIT_CATEGORIES.find((item) => item.id === category)?.label || category;
    for (const day of row.days || []) {
      if (day.status !== 'late' && day.status !== 'on-time' && day.status !== 'early') continue;
      if (!Number.isFinite(day.minutesLate)) continue;
      const name = driverNameFor(profiles, row.route, day.date);
      const bucket = byName.get(name) || { name, routes: new Set(), events: [] };
      bucket.routes.add(String(row.route));
      bucket.events.push({
        date: day.date,
        category,
        categoryLabel,
        route: row.route,
        place: stopName(row),
        status: day.status,
        minutesLate: day.minutesLate,
      });
      byName.set(name, bucket);
    }
  }
  return [...byName.values()]
    .map((bucket) => {
      const minutes = bucket.events.reduce((sum, event) => sum + event.minutesLate, 0);
      return {
        name: bucket.name,
        routes: [...bucket.routes].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
        timed: bucket.events.length,
        late: bucket.events.filter((event) => event.status === 'late').length,
        mean: minutes / bucket.events.length,
        flags: [],
        events: bucket.events.sort(
          (a, b) =>
            String(a.date).localeCompare(String(b.date)) ||
            (order.get(a.category) ?? 0) - (order.get(b.category) ?? 0) ||
            String(a.route).localeCompare(String(b.route)) ||
            String(a.place).localeCompare(String(b.place))
        ),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function noteSignificantDrivers(drivers, categories) {
  const flags = new Map();
  for (const category of HABIT_CATEGORIES) {
    for (const rank of categories?.[category.id] || []) {
      if (!rank.significant) continue;
      const list = flags.get(rank.name) || [];
      list.push({ category: category.label, route: rank.route });
      flags.set(rank.name, list);
    }
  }
  for (const driver of drivers) driver.flags = flags.get(driver.name) || [];
  return drivers;
}

export function driverZoomMarkup(driver) {
  if (!driver) return '';
  const routes = (driver.routes || []).join(', ');
  const flags = (driver.flags || [])
    .map((flag) => `${flag.category}, route ${flag.route}`)
    .join('; ');
  const flagLine = flags ? `<p class="habit-zoom-flag">Significantly late: ${escapeHtml(flags)}.</p>` : '';
  const rows = (driver.events || [])
    .map((event) => {
      const late = event.status === 'late' ? ' is-late' : '';
      return `<tr class="${late.trim()}"><td>${escapeHtml(prettyDate(event.date, true))}</td><td>${escapeHtml(event.categoryLabel)}</td><td>${escapeHtml(event.route)}</td><td>${escapeHtml(event.place)}</td><td>${escapeHtml(historyResult(event))}</td></tr>`;
    })
    .join('');
  return `<article class="habit-zoom-card"><div class="habit-zoom-head"><h3>${escapeHtml(driver.name)}</h3><button type="button" data-habit-zoom-close>Close</button></div><p>Routes ${escapeHtml(routes)}. Late on ${escapeHtml(oftenText(driver))}. Average ${escapeHtml(meanText(driver.mean))}.</p>${flagLine}<table class="habit-rank"><caption>Tardiness history</caption><thead><tr><th>Date</th><th>Category</th><th>Route</th><th>Stop</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table></article>`;
}

function historyResult(event) {
  const rounded = Math.round(Number(event.minutesLate) * 10) / 10;
  const amount = Math.abs(rounded).toFixed(1);
  if (event.status === 'late') return `${amount} min late`;
  if (event.status === 'early') return `${amount} min early`;
  if (rounded > 0.05) return `${amount} min, on time`;
  if (rounded < -0.05) return `${amount} min early, on time`;
  return 'On time';
}

function categoryMarkup(summary) {
  const categories = summary?.categories || {};
  const drivers = summary?.drivers || [];
  const options = drivers
    .map((driver) => `<option value="${escapeHtml(driver.name)}">${escapeHtml(driver.name)}</option>`)
    .join('');
  const pick = `<label class="habit-zoom-pick">Zoom in on a driver <select data-habit-zoom><option value="">Choose a driver</option>${options}</select></label>`;
  const buttons = HABIT_CATEGORIES.map(
    (category, index) =>
      `<button type="button" class="habit-category${index === 0 ? ' is-selected' : ''}" data-habit-category="${category.id}" aria-pressed="${index === 0 ? 'true' : 'false'}">${escapeHtml(category.label)}</button>`
  ).join('');
  const panels = HABIT_CATEGORIES.map((category, index) => {
    const hidden = index === 0 ? '' : ' hidden';
    return `<div class="habit-category-panel" data-habit-panel="${category.id}"${hidden}>${rankMarkup(categories[category.id], category.label)}</div>`;
  }).join('');
  return `${pick}<div class="habit-categories" role="group" aria-label="Timeliness category">${buttons}</div>${panels}<div id="habit-zoom" class="habit-zoom" hidden></div>`;
}

function rankMarkup(ranks, caption) {
  if (!ranks?.length) return `<p class="habit-clear">No timed runs for ${escapeHtml(caption).toLowerCase()} in this span.</p>`;
  const rows = ranks
    .map((rank, index) => {
      const flag = rank.significant ? 'Significantly late' : '';
      return `<tr class="${rank.significant ? 'is-flagged' : ''}"><td>${index + 1}</td><td>${escapeHtml(rank.route)}</td><td><button type="button" class="habit-driver-link" data-habit-driver="${escapeHtml(rank.name)}">${escapeHtml(rank.name)}</button></td><td>${escapeHtml(oftenText(rank))}</td><td>${escapeHtml(meanText(rank.mean))}</td><td>${escapeHtml(flag)}</td></tr>`;
    })
    .join('');
  return `<table class="habit-rank"><caption>${escapeHtml(caption)}</caption><thead><tr><th>Rank</th><th>Route</th><th>Driver</th><th>How often late</th><th>Average minutes late</th><th>Flag</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function oftenText(rank) {
  const rate = Number.isFinite(rank?.rate) ? rank.rate : rank?.timed ? rank.late / rank.timed : 0;
  const percent = Math.round(rate * 100);
  return `${rank.late} of ${rank.timed} (${percent}%)`;
}

function meanText(mean) {
  const rounded = Math.round(Number(mean) * 10) / 10;
  const amount = Math.abs(rounded).toFixed(1);
  if (rounded > 0.05) return `${amount} min late`;
  if (rounded < -0.05) return `${amount} min early`;
  return '0.0 min';
}

function flagSection(title, flags) {
  const list = flags || [];
  const body = list.length
    ? `<ul class="habit-flags">${list
        .map(
          (flag) =>
            `<li class="habit-flag"><strong>${escapeHtml(flag.label)}</strong><span>${escapeHtml(flag.detail)}</span></li>`
        )
        .join('')}</ul>`
    : '<p class="habit-clear">None in this span.</p>';
  return `<section class="habit-section"><h3>${escapeHtml(title)}</h3>${body}</section>`;
}

function median(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function driverOnDate(profile, iso) {
  const assignments = Array.isArray(profile?.assignments) ? profile.assignments : [];
  const match = [...assignments]
    .reverse()
    .find((item) => item?.from && item.from <= iso && (!item.until || iso < item.until));
  return String(match?.driver_name || profile?.driver_name || '').trim();
}

function stopKind(stop) {
  if (stop?.kind === 'yard' || stop?.key === 'yard') return 'yard';
  if (stop?.school) return 'school';
  return 'stop';
}

function isoDate(value) {
  const text = String(value || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
}

function isYardLoi(loi) {
  return normalizePlace(loi) === 'transportation';
}

function rangeStartMinutes(value) {
  const match = String(value || '').match(/^(\d{1,2}):(\d{2})-/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

function scheduledMinutes(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const match = String(value || '').match(/(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

function finiteNumber(value) {
  if (value == null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function normalizePlace(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function busKey(value) {
  return String(value ?? '')
    .trim()
    .replace(/^0+(?=\d)/, '');
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const radius = 6371000;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dLon / 2) ** 2;
  return 2 * radius * Math.asin(Math.min(1, Math.sqrt(a)));
}

function attrOf(head, name) {
  const match = String(head).match(new RegExp(`\\b${name}="([^"]*)"`, 'i'));
  return match ? match[1].trim() : '';
}

function textOf(chunk, name) {
  const match = String(chunk).match(new RegExp(`<${name}>([^<]*)</${name}>`, 'i'));
  return match ? match[1].trim() : '';
}

function clockFromPathTime(raw, wantedDate) {
  const text = String(raw || '').trim();
  if (/^\d{9,}$/.test(text)) {
    const epoch = Number(text);
    if (wantedDate && pacificDateOfEpoch(epoch) !== wantedDate) return null;
    const minutes = pacificMinutesOfEpoch(epoch);
    return minutes == null ? null : { minutes };
  }
  const match = text.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})/);
  if (!match) return null;
  if (wantedDate && match[1] !== wantedDate) return null;
  const hour = Number(match[2]);
  const minute = Number(match[3]);
  if (hour > 23 || minute > 59) return null;
  return { minutes: hour * 60 + minute };
}

function pacificDateOfEpoch(epochSeconds) {
  const epoch = Number(epochSeconds);
  if (!Number.isFinite(epoch)) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(epoch * 1000));
}

function pacificMinutesOfEpoch(epochSeconds) {
  const epoch = Number(epochSeconds);
  if (!Number.isFinite(epoch)) return null;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(epoch * 1000));
  const value = (type) => parts.find((part) => part.type === type)?.value || '';
  const hour = Number(value('hour'));
  const minute = Number(value('minute'));
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null;
  return (hour === 24 ? 0 : hour) * 60 + minute;
}

export function formatHabitClock(minutes) {
  const hour24 = Math.floor(minutes / 60);
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 || 12;
  return `${hour12}:${String(minutes % 60).padStart(2, '0')} ${suffix}`;
}

function prettyDate(iso, withYear = false) {
  const match = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))));
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
