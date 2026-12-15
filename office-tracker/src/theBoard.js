import { lastSchoolForSegment, schoolDestinationLabel, schoolsForSegment } from '../../src/logic/earlyRelease.js';
import { parseClockTime } from '../../src/logic/timeUtils.js';
import { operatingTripPieces, routeIdentity } from './routefinderStudents.js';

// A run is one route piece the yard is watching:
// { route, bus, run, clockIn, clockOut, poweredOnAt, note }
// Times are "H:MM" or minutes since midnight. poweredOnAt is empty until
// Zonar reports a Power On. note is the Time Changes school list for the route.

export function minutesNow(date = new Date()) {
  return date.getHours() * 60 + date.getMinutes();
}

// Out of Service asks Routefinder every ten minutes, and every minute during
// the ten minutes before a route segment's clock-in.
export const SUBSTITUTION_SYNC_QUIET_MS = 10 * 60 * 1000;
export const SUBSTITUTION_SYNC_LEAD_MS = 60 * 1000;
export const SUBSTITUTION_SYNC_LEAD_MINUTES = 10;

export function routeSegmentStartMinutes(runs) {
  const seen = new Set();
  const starts = [];
  for (const run of runs || []) {
    if (!clean(run?.route)) continue;
    const start = minutesOf(run?.clockIn);
    if (start == null || seen.has(start)) continue;
    seen.add(start);
    starts.push(start);
  }
  return starts;
}

export function substitutionSyncDue({
  now = new Date(),
  lastCheckAt = null,
  starts = [],
  quietMs = SUBSTITUTION_SYNC_QUIET_MS,
  leadMs = SUBSTITUTION_SYNC_LEAD_MS,
  leadMinutes = SUBSTITUTION_SYNC_LEAD_MINUTES,
} = {}) {
  const nowMs = now instanceof Date ? now.getTime() : NaN;
  if (!Number.isFinite(nowMs)) return false;
  const lastMs = lastCheckAt instanceof Date ? lastCheckAt.getTime() : NaN;
  if (!Number.isFinite(lastMs)) return true;
  const elapsed = nowMs - lastMs;
  if (elapsed < leadMs) return false;
  const nowMinute = minutesNow(now);
  const inLead = (starts || []).some((start) => {
    const delta = start - nowMinute;
    return delta > 0 && delta <= leadMinutes;
  });
  return inLead || elapsed >= quietMs;
}

export function boardDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatBoardClock(minutes) {
  const hour24 = Math.floor(minutes / 60);
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 || 12;
  return `${hour12}:${String(minutes % 60).padStart(2, '0')} ${suffix}`;
}

function minutesOf(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const text = String(value ?? '').trim();
  if (!text) return null;
  try {
    return parseClockTime(text);
  } catch {
    return null;
  }
}

export function clockInputValue(value) {
  const minutes = minutesOf(value);
  if (minutes == null) return '';
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function clean(value) {
  return String(value ?? '').trim();
}

export function normalizeStudentName(name) {
  return clean(name).replace(/\s+/g, ' ');
}

function escapeHtml(value) {
  return clean(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// The noise choices. Frequency is how many seconds pass between each play.
export const ALARM_SOUNDS = Object.freeze([
  Object.freeze({ id: 'beep', label: 'Beep' }),
  Object.freeze({ id: 'double', label: 'Double beep' }),
  Object.freeze({ id: 'chime', label: 'Chime' }),
  Object.freeze({ id: 'buzz', label: 'Buzz' }),
  Object.freeze({ id: 'siren', label: 'Siren' }),
]);

export const DEFAULT_NOISE_EVERY = 2;
export const DEFAULT_NOISE_SOUND = 'beep';

const ALARM_SOUND_IDS = new Set(ALARM_SOUNDS.map((sound) => sound.id));

export function normalizeNoiseEvery(value, fallback = DEFAULT_NOISE_EVERY) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(30, Math.max(1, Math.round(number)));
}

export function normalizeNoiseSound(value, fallback = DEFAULT_NOISE_SOUND) {
  const id = String(value ?? '').trim().toLowerCase();
  return ALARM_SOUND_IDS.has(id) ? id : fallback;
}

// Older saves stored how far a flash reached. Anything but "off" still flashed.
// A checkbox saved as false kept the route buttons flashing. A newer save stores
// a real on/off switch beside noise and popup.
function savedFlashOn(saved, fallback = true) {
  const value = saved?.flash;
  if (value == null) return fallback;
  if (value === 'off') return false;
  if (value === true || value === 'screen' || value === 'buttons' || value === 'pills') return true;
  if (value === false) {
    const legacy = saved?.noise == null && saved?.popup == null && saved?.noiseEvery == null && saved?.noiseSound == null;
    return legacy ? true : false;
  }
  return fallback;
}

function savedNoiseOn(saved, fallback = true) {
  if (saved?.noise != null) return Boolean(saved.noise);
  if (saved?.sound != null) return Boolean(saved.sound);
  return fallback;
}

function savedPopupOn(saved, fallback = true) {
  if (saved?.popup == null) return fallback;
  return Boolean(saved.popup);
}

function alarmChoices(saved, defaults) {
  return {
    flash: savedFlashOn(saved, defaults.flash),
    noise: savedNoiseOn(saved, defaults.noise),
    popup: savedPopupOn(saved, defaults.popup),
    noiseEvery: normalizeNoiseEvery(saved?.noiseEvery, defaults.noiseEvery),
    noiseSound: normalizeNoiseSound(saved?.noiseSound, defaults.noiseSound),
  };
}

// Dark Bus Alert waits this long after clock-in before a missing Power On pops up.
// Flashing, noise, and the pop up notice are each their own switch.
export const DEFAULT_DARK_BUS_ALERT = Object.freeze({
  graceMinutes: 5,
  flash: true,
  noise: true,
  popup: true,
  noiseEvery: DEFAULT_NOISE_EVERY,
  noiseSound: DEFAULT_NOISE_SOUND,
  cover: true,
  // A regular day follows the clock from AM to MID, then MID to PM.
  midAt: '09:30',
  pmAt: '13:00',
  // An early release day stays on AM until the first afternoon run.
  // A blank midday time follows the midday trips that run that day.
  earlyMidAt: '',
  earlyPmAt: '11:00',
  // A short list of Power On times paired with that run's clock-in.
  activityLog: false,
});

// Student Check waits this long after the bus is back in the yard.
// The clock starts once the bus has left the yard, visited a school, and returned.
export const DEFAULT_STUDENT_CHECK_ALERT = Object.freeze({
  graceMinutes: 10,
  flash: true,
  noise: true,
  popup: true,
  noiseEvery: DEFAULT_NOISE_EVERY,
  noiseSound: 'chime',
  cover: true,
});

// Makeup time ends this many minutes before clock-out, so the bus can be
// back in the yard for the post-trip inspection.
export const DEFAULT_AVAILABLE_DRIVERS = Object.freeze({
  postTripMinutes: 5,
});

function clockText(minutes) {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function savedClock(value, fallback) {
  const minutes = minutesOf(value);
  if (minutes == null) return fallback;
  return clockText(minutes);
}

function optionalClock(value) {
  if (value == null || String(value).trim() === '') return '';
  const minutes = minutesOf(value);
  if (minutes == null) return '';
  return clockText(minutes);
}

export function normalizeDarkBusAlert(saved) {
  const grace = Number(saved?.graceMinutes);
  const graceMinutes = Number.isFinite(grace)
    ? Math.min(60, Math.max(0, Math.round(grace)))
    : DEFAULT_DARK_BUS_ALERT.graceMinutes;
  return {
    graceMinutes,
    ...alarmChoices(saved, DEFAULT_DARK_BUS_ALERT),
    cover: saved?.cover == null ? DEFAULT_DARK_BUS_ALERT.cover : Boolean(saved.cover),
    midAt: savedClock(saved?.midAt, DEFAULT_DARK_BUS_ALERT.midAt),
    pmAt: savedClock(saved?.pmAt, DEFAULT_DARK_BUS_ALERT.pmAt),
    earlyMidAt: optionalClock(saved?.earlyMidAt),
    earlyPmAt: savedClock(saved?.earlyPmAt, DEFAULT_DARK_BUS_ALERT.earlyPmAt),
    activityLog: saved?.activityLog == null ? DEFAULT_DARK_BUS_ALERT.activityLog : Boolean(saved.activityLog),
  };
}

export function normalizeStudentCheckAlert(saved) {
  const grace = Number(saved?.graceMinutes);
  const graceMinutes = Number.isFinite(grace)
    ? Math.min(60, Math.max(0, Math.round(grace)))
    : DEFAULT_STUDENT_CHECK_ALERT.graceMinutes;
  return {
    graceMinutes,
    ...alarmChoices(saved, DEFAULT_STUDENT_CHECK_ALERT),
    cover: saved?.cover == null ? DEFAULT_STUDENT_CHECK_ALERT.cover : Boolean(saved.cover),
  };
}

export function normalizeAvailableDrivers(saved) {
  const minutes = Number(saved?.postTripMinutes);
  const postTripMinutes = Number.isFinite(minutes)
    ? Math.min(60, Math.max(0, Math.round(minutes)))
    : DEFAULT_AVAILABLE_DRIVERS.postTripMinutes;
  return { postTripMinutes };
}

const DARK_BUS_RUNS = ['AM', 'MID', 'PM'];

// On an early release day the screen stays on AM until the afternoon,
// unless a midday trip runs and opens the MID tab first.
export const DEFAULT_EARLY_RELEASE_PM = DEFAULT_DARK_BUS_ALERT.earlyPmAt;

// The screen follows the runs that are actually out. A saved midday time
// still opens the tab, and it cannot open later than a real midday run.
export function earlyReleaseScreenFromRuns(settings, runs) {
  const base = { ...settings, earlyRelease: true };
  const earliest = (portion) => {
    let best = null;
    for (const run of runs || []) {
      if (clean(run?.run).toUpperCase() !== portion) continue;
      const minutes = minutesOf(run?.clockIn);
      if (minutes == null) continue;
      if (best == null || minutes < best) best = minutes;
    }
    return best;
  };
  const midAt = earliest('MID');
  const pmAt = earliest('PM');
  const savedMid = minutesOf(settings?.earlyMidAt);
  const midChoices = [savedMid, midAt].filter((value) => value != null);
  const pmMinutes = pmAt ?? minutesOf(settings?.earlyPmAt) ?? minutesOf(DEFAULT_EARLY_RELEASE_PM);
  if (midChoices.length) {
    const chosen = Math.min(...midChoices);
    if (chosen < pmMinutes) base.earlyMidAt = clockInputValue(chosen);
  }
  if (pmAt != null) base.earlyPmAt = clockInputValue(pmAt);
  return base;
}

function earlyReleaseScreenTimes(settings) {
  const pmAt = minutesOf(settings?.earlyPmAt) ?? minutesOf(DEFAULT_EARLY_RELEASE_PM);
  const midAt = minutesOf(settings?.earlyMidAt);
  return { midAt: midAt != null && midAt < pmAt ? midAt : null, pmAt };
}

// Which tab the Dark Bus screen shows when nobody has picked one by hand.
export function darkBusScreen(nowMinutes, settings) {
  if (settings?.earlyRelease) {
    const { midAt, pmAt } = earlyReleaseScreenTimes(settings);
    if (nowMinutes >= pmAt) return 'PM';
    if (midAt != null && nowMinutes >= midAt) return 'MID';
    return 'AM';
  }
  const mid = minutesOf(settings?.midAt);
  const pm = minutesOf(settings?.pmAt);
  const midAt = mid == null ? minutesOf(DEFAULT_DARK_BUS_ALERT.midAt) : mid;
  const pmAt = pm == null ? minutesOf(DEFAULT_DARK_BUS_ALERT.pmAt) : pm;
  if (nowMinutes >= pmAt) return 'PM';
  if (nowMinutes >= midAt) return 'MID';
  return 'AM';
}

export function darkBusSwitchNote(tab, scheduled, settings) {
  const shown = clean(tab).toUpperCase() || scheduled;
  if (settings?.earlyRelease) {
    const { midAt, pmAt } = earlyReleaseScreenTimes(settings);
    const pm = formatBoardClock(pmAt);
    if (midAt == null) {
      if (shown !== scheduled) {
        return `Showing ${shown}. Early release day. The clock takes over again at the next switch. PM starts at ${pm}. Midday routes are not watched.`;
      }
      return `Early release day. AM until ${pm}, then PM. Midday routes are not watched.`;
    }
    const mid = formatBoardClock(midAt);
    if (shown !== scheduled) {
      return `Showing ${shown}. Early release day. The clock takes over again at the next switch. MID starts at ${mid}. PM starts at ${pm}.`;
    }
    return `Early release day. AM until ${mid}. MID until ${pm}.`;
  }
  const mid = formatBoardClock(minutesOf(settings?.midAt) ?? minutesOf(DEFAULT_DARK_BUS_ALERT.midAt));
  const pm = formatBoardClock(minutesOf(settings?.pmAt) ?? minutesOf(DEFAULT_DARK_BUS_ALERT.pmAt));
  if (shown !== scheduled) {
    return `Showing ${shown}. The clock takes over again at the next switch. MID starts at ${mid}. PM starts at ${pm}.`;
  }
  return `AM until ${mid}. MID until ${pm}.`;
}

const STUDENT_CHECK_RUNS = ['AM', 'MID', 'PM'];

// The open Student Check screen follows the same clock as Dark Bus: AM, then MID, then PM.
export function studentCheckScreen(nowMinutes, settings) {
  return darkBusScreen(nowMinutes, settings);
}

export function studentCheckSwitchNote(tab, scheduled, settings) {
  return darkBusSwitchNote(tab, scheduled, settings);
}

// A standalone Student Check or Child Check. A Post Trip counts only when its
// detail includes the Student Check zone, which arrives as studentZone.
export function isStudentCheckConfig(label) {
  const text = clean(label).toLowerCase();
  return /student\s*check/.test(text) || /child\s*check/.test(text);
}

export function countsAsStudentCheck(inspection) {
  if (Number.isInteger(Number(inspection?.studentZone?.endAt))) return true;
  return Boolean(inspection?.verified) && isStudentCheckConfig(inspection?.label || inspection?.config);
}

// A posted clock-in is the pre-trip time. It belongs on the first afternoon
// trip when that trip leaves soon after, not on a later trip the same day.
const EARLY_CLOCK_LEAD = 90;

function postedAheadOf(poster, tripStart) {
  const posted = minutesOf(poster);
  const trip = minutesOf(tripStart);
  if (posted == null || trip == null) return '';
  if (posted > trip || trip - posted > EARLY_CLOCK_LEAD) return '';
  return clockInputValue(posted);
}

// Afternoon alerts on an early release day use that route's posted clock-in
// for the first afternoon trip. Morning clocks stay. Midday stays when that
// trip runs today, at the time Routefinder gives it.
export function earlyReleaseWatch(runs, clocksByRoute, options = {}) {
  const clocks = new Map();
  const source = clocksByRoute instanceof Map ? clocksByRoute.entries() : Object.entries(clocksByRoute || {});
  for (const [key, value] of source) clocks.set(clean(key).toLowerCase(), value);
  const list = runs || [];
  const haveTrips = Array.isArray(options.trips) && options.trips.length > 0;
  if (!haveTrips) {
    const next = [];
    for (const run of list) {
      const piece = clean(run?.run).toUpperCase();
      if (piece === 'MID') continue;
      if (piece !== 'PM') {
        next.push(run);
        continue;
      }
      const clockIn = clockInputValue(clocks.get(clean(run?.route).toLowerCase()));
      next.push(clockIn ? { ...run, clockIn } : run);
    }
    return { runs: next };
  }
  const byKey = new Map();
  for (const piece of operatingTripPieces(options.trips, { date: options.date, earlyRelease: true })) {
    const key = `${routeIdentity(piece.route)}|${piece.portion}`;
    const group = byKey.get(key) || [];
    group.push(piece);
    byKey.set(key, group);
  }
  const next = [];
  const seen = new Set();
  for (const run of list) {
    const portion = clean(run?.run).toUpperCase();
    if (portion !== 'MID' && portion !== 'PM') {
      next.push(run);
      continue;
    }
    const key = `${routeIdentity(run?.route)}|${portion}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const operating = byKey.get(key) || [];
    if (portion === 'MID') {
      for (const piece of operating) {
        next.push({ ...run, run: 'MID', clockIn: piece.clockIn, clockOut: piece.clockOut || run.clockOut });
      }
      continue;
    }
    if (!operating.length) {
      const clockIn = clockInputValue(clocks.get(clean(run?.route).toLowerCase()));
      next.push(clockIn ? { ...run, clockIn } : run);
      continue;
    }
    const poster = clocks.get(clean(run?.route).toLowerCase());
    operating.forEach((piece, index) => {
      const posted = index === 0 ? postedAheadOf(poster, piece.clockIn) : '';
      next.push({
        ...run,
        run: 'PM',
        clockIn: posted || piece.clockIn,
        clockOut: piece.clockOut || run.clockOut,
      });
    });
  }
  for (const [key, operating] of byKey) {
    if (!key.endsWith('|MID') || seen.has(key)) continue;
    const id = key.slice(0, -'|MID'.length);
    const carrier = list.find((run) => routeIdentity(run?.route) === id);
    if (!carrier) continue;
    for (const piece of operating) {
      next.push({ ...carrier, run: 'MID', clockIn: piece.clockIn, clockOut: piece.clockOut || carrier.clockOut });
    }
  }
  return { runs: next };
}

// A pill stays off the page until that route's start time.
// yellow: the start time has passed, the wait has not, and no Power On yet. Grey.
// pending: Power On has not been checked yet, so the pill stays quiet.
// dark: the wait is over, the run is still out, and this run has no Power On.
// missed: the run is over and no Power On was counted. Solid red, and the alarm stays quiet.
// on: a Power On was counted for this run. It stays green for the rest of the day.
export function darkBusPillTone(run, nowMinutes, graceMinutes = 0) {
  const clockIn = minutesOf(run?.clockIn);
  if (clockIn == null) return 'quiet';
  if (nowMinutes < clockIn) return 'waiting';
  if (minutesOf(run?.poweredOnAt) != null) return 'on';
  if (run?.powerPending) return 'pending';
  const grace = Number.isFinite(Number(graceMinutes)) ? Number(graceMinutes) : 0;
  const due = clockIn + grace;
  if (nowMinutes < due) return 'yellow';
  const clockOut = minutesOf(run?.clockOut);
  const ends = clockOut != null ? clockOut : due + OPEN_RUN_MINUTES;
  if (nowMinutes >= ends) return 'missed';
  return 'dark';
}

export function darkBusPills(runs, nowMinutes, graceMinutes = 0, acknowledged = []) {
  const quiet = new Set(Array.from(acknowledged || [], (key) => String(key || '')));
  return (runs || [])
    .map((run) => {
      const clockIn = minutesOf(run?.clockIn);
      const piece = clean(run?.run).toUpperCase();
      const pill = {
        route: clean(run?.route),
        bus: clean(run?.bus),
        run: piece,
        driver: clean(run?.driver),
        photo: clean(run?.photo),
        clockIn,
        poweredOnAt: minutesOf(run?.poweredOnAt),
        lastPowerOnAt: minutesOf(run?.lastPowerOnAt),
        tone: darkBusPillTone(run, nowMinutes, graceMinutes),
      };
      // Dismiss stops the flash. The badge stays red until Power On.
      if (pill.tone === 'dark' && quiet.has(darkBusKey(pill))) pill.tone = 'held';
      return pill;
    })
    .filter(
      (pill) =>
        DARK_BUS_RUNS.includes(pill.run) &&
        pill.clockIn != null &&
        nowMinutes >= pill.clockIn &&
        (pill.route || pill.bus)
    );
}

export function darkBusGroups(pills, run) {
  const want = clean(run).toUpperCase();
  const groups = new Map();
  for (const pill of pills || []) {
    if (pill.run !== want) continue;
    const list = groups.get(pill.clockIn) || [];
    list.push(pill);
    groups.set(pill.clockIn, list);
  }
  return [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([clockIn, items]) => ({
      clockIn,
      label: formatBoardClock(clockIn),
      pills: items.sort(
        (a, b) => compareRoutes(a.route, b.route) || a.bus.localeCompare(b.bus, undefined, { numeric: true })
      ),
    }));
}

export function darkBusHasFlash(runs, nowMinutes, graceMinutes = 0, acknowledged = []) {
  return darkBusPills(runs, nowMinutes, graceMinutes, acknowledged).some((pill) => pill.tone === 'dark');
}

export function darkBusKey(alert) {
  return [alert?.bus, alert?.route, alert?.run, alert?.clockIn].map((part) => clean(part).toLowerCase()).join('|');
}

// Spoken when a route starts flashing. Names the clock-in and the wait that opened the alarm.
export function darkBusAlarmStatement(alert, graceMinutes = 0) {
  const who = darkBusAlertLabel(alert) || 'A route';
  const clockIn = minutesOf(alert?.clockIn);
  const clock = clockIn == null ? '' : formatBoardClock(clockIn);
  const grace = Number.isFinite(Number(graceMinutes)) ? Math.max(0, Math.round(Number(graceMinutes))) : 0;
  const wait = grace === 1 ? '1 minute' : `${grace} minutes`;
  return `${who}, ${clock ? `clock-in ${clock}` : 'no clock-in'}, wait ${wait}.`;
}

// Route, driver, and the bus Dark Bus is watching for Power On.
export function darkBusAlertLabel(alert) {
  const route = clean(alert?.route);
  const bus = clean(alert?.bus);
  const driver = clean(alert?.driver);
  const who = driver && !/^(no driver|open)$/i.test(driver) ? driver : '';
  return [route ? `Route ${route}` : '', who, bus ? `Bus ${bus}` : ''].filter(Boolean).join(', ');
}

function bubbleRoutes(pills, keyOf) {
  const seen = new Set();
  const routes = [];
  for (const pill of pills || []) {
    if (pill?.tone !== 'dark') continue;
    const key = keyOf(pill);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    routes.push({
      key,
      route: clean(pill.route),
      bus: clean(pill.bus),
      driver: clean(pill.driver),
      run: clean(pill.run).toUpperCase(),
    });
  }
  return routes;
}

function bubbleSentence(item, ending, empty) {
  const route = clean(item?.route);
  const bus = clean(item?.bus);
  const driver = clean(item?.driver);
  const who = driver && !/^(no driver|open)$/i.test(driver) ? driver : '';
  const run = clean(item?.run).toUpperCase();
  const piece = route && run ? ` ${run}` : '';
  const head = [route ? `Route ${route}${piece}` : '', who].filter(Boolean).join(', ');
  if (head && bus) return `${head}, bus ${bus}, ${ending}`;
  if (head) return `${head} ${ending}`;
  if (bus) return `Bus ${bus} ${ending}`;
  return empty;
}

// Routes whose alarm is on. Teamster Tracker reads this list for the pop up notice.
export function darkBusBubbleRoutes(pills) {
  return bubbleRoutes(pills, darkBusKey);
}

export function darkBusBubbleLines(routes) {
  return (routes || []).map((item) => bubbleSentence(item, 'has a dark bus.', 'A route has a dark bus.'));
}

export function studentCheckBubbleRoutes(pills) {
  return bubbleRoutes(pills, studentCheckKey);
}

export function studentCheckBubbleLines(routes) {
  return (routes || []).map((item) => bubbleSentence(item, 'needs a Student Check.', 'A route needs a Student Check.'));
}

// Two lines for a route with no Power On for this run: minutes since clock-in, and that status.
// Grey, still inside the wait, says "Not yet powered on". After the wait, the words are
// "Never powered on". A later key-off does not turn a counted Power On red again.
export function darkBusPillFacts(pill, nowMinutes) {
  const clockIn = minutesOf(pill?.clockIn);
  const elapsed = clockIn == null || !Number.isInteger(nowMinutes) ? null : Math.max(0, nowMinutes - clockIn);
  const since =
    elapsed == null ? 'No clock-in' : elapsed === 1 ? '1 minute since clock-in' : `${elapsed} minutes since clock-in`;
  const powered = minutesOf(pill?.poweredOnAt);
  const never = pill?.tone === 'dark' || pill?.tone === 'held' || pill?.tone === 'missed';
  const missing = never ? 'Never powered on' : 'Not yet powered on';
  const power = powered == null ? missing : `Powered on at ${formatBoardClock(powered)}`;
  return [since, power];
}

// A bus is dark when its clock-in (plus any grace) has passed, the run is
// still out, and Zonar still has no Power On. Any Power On for this run
// closes the alert, including one that arrives after the deadline. Once
// clock-out passes, the run is over. A run with no clock-out stays dark for
// three hours after the deadline, so a morning miss does not stay up through
// the afternoon.
const OPEN_RUN_MINUTES = 180;

export function darkBuses(runs, nowMinutes, graceMinutes = 0, skipped = []) {
  const grace = Number.isFinite(graceMinutes) ? graceMinutes : 0;
  const quiet = new Set((skipped || []).map((item) => routeKey(item?.route)).filter(Boolean));
  const alerts = [];
  for (const run of runs || []) {
    if (run?.powerPending) continue;
    if (quiet.has(routeKey(run?.route))) continue;
    const clockIn = minutesOf(run?.clockIn);
    if (clockIn == null) continue;
    const due = clockIn + grace;
    if (nowMinutes < due) continue;
    const clockOut = minutesOf(run?.clockOut);
    const ends = clockOut != null ? clockOut : due + OPEN_RUN_MINUTES;
    if (nowMinutes >= ends) continue;
    if (minutesOf(run?.poweredOnAt) != null) continue;
    alerts.push({
      id: clean(run.id),
      bus: clean(run.bus),
      route: clean(run.route),
      run: clean(run.run),
      clockIn,
      due,
      poweredOnAt: null,
      source: clean(run.source),
    });
  }
  return alerts.sort((a, b) => a.clockIn - b.clockIn || a.route.localeCompare(b.route, undefined, { numeric: true }));
}

// Runs that already started. Their alerts are dismissed so a reload does not
// sound again before the next Zonar check.
export function startupDismissals(runs, nowMinutes, graceMinutes = 0, skipped = []) {
  const keys = [];
  for (const run of runs || []) {
    if (minutesOf(run?.poweredOnAt) == null) continue;
    const [alert] = darkBuses([{ ...run, poweredOnAt: '' }], nowMinutes, graceMinutes, skipped);
    if (alert) keys.push(darkBusKey(alert));
  }
  return keys;
}

// Group Zonar power events by bus number. Each event is { at, on, off }.
export function indexPowerEvents(events) {
  const byBus = new Map();
  for (const event of events || []) {
    const key = busKey(event?.bus ?? event?.fleet);
    if (!key || !Number.isInteger(event?.at)) continue;
    if (!byBus.has(key)) byBus.set(key, []);
    byBus.get(key).push({ at: event.at, on: Boolean(event.on), off: Boolean(event.off) });
  }
  for (const list of byBus.values()) list.sort((a, b) => a.at - b.at);
  return byBus;
}

// The last minute a Power On still belongs to this run. Clock-out does not
// end it. The next clock-in on this bus does: that key turn belongs to the
// later run. No later clock-in means any Power On still today counts.
function powerOnLatest(run, siblings) {
  const clockIn = minutesOf(run?.clockIn);
  if (clockIn == null) return null;
  const later = (siblings || [])
    .map((item) => minutesOf(item?.clockIn))
    .filter((at) => at != null && at > clockIn)
    .sort((a, b) => a - b)[0];
  if (later == null) return null;
  return Math.max(clockIn, later - 1);
}

// The Power On for this clock-in, once that clock-in has arrived. A bus that
// is already on at clock-in keeps the time the key was turned. One Power On
// after clock-in is enough for this AM, midday, or PM run, even if the bus
// is turned off again and even if that Power On is after clock-out. Before
// clock-in, nothing is assigned.
export function powerOnForRun(events, clockIn, nowMinutes, latest) {
  if (clockIn == null || !Number.isInteger(nowMinutes) || nowMinutes < clockIn) return null;
  const end = Number.isInteger(latest) ? Math.max(clockIn, latest) : null;
  const ordered = [...(events || [])]
    .filter((event) => Number.isInteger(event?.at))
    .sort((a, b) => a.at - b.at);
  let onAtClockIn = null;
  let after = null;
  for (const event of ordered) {
    if (event.at <= clockIn) {
      if (event.on) onAtClockIn = event.at;
      if (event.off) onAtClockIn = null;
      continue;
    }
    if (event.at > nowMinutes) break;
    if (end != null && event.at > end) break;
    if (event.on && after == null) after = event.at;
  }
  if (onAtClockIn != null) return onAtClockIn;
  return after;
}

export function applyPowerOns(runs, eventsByBus, nowMinutes) {
  if (!eventsByBus || !Number.isInteger(nowMinutes)) return runs || [];
  const byBus = new Map();
  for (const run of runs || []) {
    const key = busKey(run?.bus);
    if (!key) continue;
    const list = byBus.get(key) || [];
    list.push(run);
    byBus.set(key, list);
  }
  return (runs || []).map((run) => {
    const clockIn = minutesOf(run?.clockIn);
    if (clockIn == null) return run;
    const siblings = byBus.get(busKey(run?.bus)) || [];
    const events = eventsByBus.get(busKey(run?.bus)) || [];
    const at = powerOnForRun(events, clockIn, nowMinutes, powerOnLatest(run, siblings));
    let lastPowerOnAt = null;
    for (const event of events) {
      if (event?.on && Number.isInteger(event.at)) lastPowerOnAt = event.at;
    }
    return {
      ...run,
      poweredOnAt: at == null ? '' : at,
      lastPowerOnAt: lastPowerOnAt == null ? '' : lastPowerOnAt,
    };
  });
}

// How many school days of real Power On times a dark bus pill shows.
export const POWER_ON_HISTORY_DAYS = 7;

// The Power On that belongs to this clock-in on each school day.
// A key that was already on at clock-in counts, including one turned earlier than the official start.
// The next clock-in on the same bus ends the window, the same way today's Power On is chosen.
export function powerOnHistoryRows({ dates = [], days = [], clockIn, siblings = [] } = {}) {
  const start = minutesOf(clockIn);
  if (start == null) return [];
  const latest = powerOnLatest({ clockIn: start }, siblings);
  const byDate = new Map((days || []).map((day) => [String(day?.date || '').slice(0, 10), day]));
  return dates.map((date) => {
    const iso = String(date || '').slice(0, 10);
    const day = byDate.get(iso);
    if (!day || day.error) return { date: iso, at: null, missing: true };
    return { date: iso, at: powerOnForRun(day.events || [], start, 24 * 60, latest), missing: false };
  });
}

// The middle observed Power On. An even count keeps the earlier of the two middle times,
// so the typical time is one that really happened.
export function typicalPowerOn(rows) {
  const times = (rows || [])
    .map((row) => row?.at)
    .filter((at) => Number.isInteger(at))
    .sort((a, b) => a - b);
  if (!times.length) return null;
  const mid = Math.floor(times.length / 2);
  return times.length % 2 ? times[mid] : times[mid - 1];
}

function powerOnGap(at, clockIn) {
  const delta = at - clockIn;
  if (delta === 0) return 'at the clock-in';
  const minutes = Math.abs(delta);
  const unit = minutes === 1 ? 'minute' : 'minutes';
  return delta < 0 ? `${minutes} ${unit} before the clock-in` : `${minutes} ${unit} after the clock-in`;
}

function historyDateLabel(iso) {
  const match = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))));
}

function historySummary(rows, clockIn) {
  const official = formatBoardClock(clockIn);
  if (!rows.length || rows.every((row) => row.missing)) return 'Power On times are not available right now.';
  const answered = rows.filter((row) => !row.missing);
  const known = answered.filter((row) => Number.isInteger(row.at));
  const typical = typicalPowerOn(rows);
  if (typical == null) return `No Power On in this run on these school days. Official clock-in is ${official}.`;
  const before = known.filter((row) => row.at < clockIn).length;
  const after = known.filter((row) => row.at > clockIn).length;
  const lead = `Typical Power On is ${formatBoardClock(typical)}, ${powerOnGap(typical, clockIn)}. Official clock-in is ${official}.`;
  const count = answered.length;
  const dayWord = count === 1 ? 'school day' : 'school days';
  if (before > after && before > 0) return `${lead} Power On was before the clock-in on ${before} of ${count} ${dayWord}.`;
  if (after > before && after > 0) return `${lead} Power On was after the clock-in on ${after} of ${count} ${dayWord}.`;
  return lead;
}

function historyRowMarkup(row, clockIn) {
  const label = escapeHtml(historyDateLabel(row.date));
  if (row.missing) return `<li><span>${label}</span><span class="board-history-when">Zonar did not answer</span></li>`;
  if (!Number.isInteger(row.at)) return `<li><span>${label}</span><span class="board-history-when">No Power On</span></li>`;
  return `<li><span>${label}</span><span class="board-history-when">${escapeHtml(formatBoardClock(row.at))}</span><span>${escapeHtml(powerOnGap(row.at, clockIn))}</span></li>`;
}

export function powerOnHistoryMarkup({ clockIn, rows = [], example = false } = {}) {
  const start = minutesOf(clockIn);
  if (start == null) return '<p>That route has no clock-in.</p>';
  const note = example ? '<p class="board-history-example">Example times.</p>' : '';
  const items = (rows || []).map((row) => historyRowMarkup(row, start)).join('');
  return `<p class="board-history-summary">${escapeHtml(historySummary(rows, start))}</p>${note}<ol class="board-history-days">${items}</ol>`;
}

// Sample mode has no Zonar history. These shifts are earlier than the official clock-in, with one day dark.
const EXAMPLE_POWER_SHIFTS = [-28, -22, -31, null, -18, -25, -20];

export function examplePowerOnHistory(dates, clockIn) {
  const start = minutesOf(clockIn);
  return (dates || []).map((date, index) => {
    const shift = EXAMPLE_POWER_SHIFTS[index % EXAMPLE_POWER_SHIFTS.length];
    const at = shift == null || start == null ? null : start + shift;
    return { date: String(date || '').slice(0, 10), at: at != null && at >= 0 ? at : null, missing: false };
  });
}

// Spare buses are not the bus on the run. Their Power On is looked up by bus and run.
export function sparePowerLive(runs, outOfService, eventsByBus, nowMinutes, date = '') {
  const live = {};
  if (!eventsByBus || !Number.isInteger(nowMinutes)) return live;
  for (const item of outOfService || []) {
    const covered = (runs || []).filter((run) => coversRun(item, run));
    for (const run of covered) {
      const spare = spareForPortion(item, run?.run, date);
      if (!spare) continue;
      const clockIn = minutesOf(run?.clockIn);
      if (clockIn == null) continue;
      const at = powerOnForRun(
        eventsByBus.get(busKey(spare)) || [],
        clockIn,
        nowMinutes,
        powerOnLatest(run, covered)
      );
      live[`${spare.toLowerCase()}|${clean(run?.run).toLowerCase()}`] = { poweredOnAt: at == null ? '' : at };
    }
  }
  return live;
}

// Buses whose run has started and has not ended. Those are the ones that can be dark.
export function busesInService(runs, nowMinutes) {
  const buses = new Set();
  for (const run of runs || []) {
    const clockIn = minutesOf(run?.clockIn);
    if (clockIn == null || nowMinutes < clockIn) continue;
    const clockOut = minutesOf(run?.clockOut);
    const ends = clockOut != null ? clockOut : clockIn + OPEN_RUN_MINUTES;
    if (nowMinutes >= ends) continue;
    const bus = busKey(run?.bus);
    if (bus) buses.add(bus);
  }
  return [...buses];
}

// Every bus whose clock-in has arrived today, including runs that already ended.
// A late check still needs those Power On times so a counted start stays green.
export function busesStarted(runs, nowMinutes) {
  const buses = new Set();
  for (const run of runs || []) {
    const clockIn = minutesOf(run?.clockIn);
    if (clockIn == null || nowMinutes < clockIn) continue;
    const bus = busKey(run?.bus);
    if (bus) buses.add(bus);
  }
  return [...buses];
}

// A bus is asked for Power On only while a started run still has none recorded.
// The spare is asked instead of the usual bus. A later run asks again at its clock-in.
export function busesAwaitingPower(runs, outOfService, remembered, nowMinutes, date = '') {
  const covered = withRememberedPowerOns(watchOutOfService(runs, outOfService, {}, date), remembered, date);
  const buses = new Set();
  for (const run of covered) {
    const clockIn = minutesOf(run?.clockIn);
    if (clockIn == null || !Number.isInteger(nowMinutes) || nowMinutes < clockIn) continue;
    if (minutesOf(run?.poweredOnAt) != null) continue;
    const bus = busKey(run?.bus);
    if (bus) buses.add(bus);
  }
  return [...buses];
}

function powerOnMemoryKey(run) {
  const clockIn = minutesOf(run?.clockIn);
  if (clockIn == null) return '';
  return darkBusKey({ bus: run?.bus, route: run?.route, run: run?.run, clockIn });
}

// A Power On counted today stays on that run until the date changes.
export function rememberPowerOns(saved, runs, date) {
  const stored = saved && saved.date === date && saved.ons && typeof saved.ons === 'object' ? saved.ons : {};
  const ons = { ...stored };
  for (const run of runs || []) {
    const at = minutesOf(run?.poweredOnAt);
    const key = powerOnMemoryKey(run);
    if (at == null || !key) continue;
    ons[key] = at;
  }
  return { date, ons };
}

export function withRememberedPowerOns(runs, saved, date) {
  const ons = saved && saved.date === date && saved.ons && typeof saved.ons === 'object' ? saved.ons : {};
  return (runs || []).map((run) => {
    if (minutesOf(run?.poweredOnAt) != null) return run;
    const at = Number(ons[powerOnMemoryKey(run)]);
    if (!Number.isInteger(at)) return run;
    return { ...run, poweredOnAt: at };
  });
}

// The first time an alert is shown today. A new day starts over. An alert that
// is already up when recording begins is stamped at its due time.
export function rememberAlertTimes(saved, alerts, nowMinutes, date) {
  const stored = saved && saved.date === date && saved.times && typeof saved.times === 'object' ? saved.times : null;
  const times = {};
  for (const alert of alerts || []) {
    const key = darkBusKey(alert);
    if (!key) continue;
    const existing = stored ? Number(stored[key]) : NaN;
    if (Number.isInteger(existing)) times[key] = existing;
    else if (!stored && alert.due != null) times[key] = alert.due;
    else times[key] = nowMinutes;
  }
  return { date, times };
}

export function withAlertedAt(alerts, saved) {
  const times = saved?.times || {};
  return (alerts || []).map((alert) => {
    const at = Number(times[darkBusKey(alert)]);
    return Number.isInteger(at) ? { ...alert, alertedAt: at } : alert;
  });
}

function darkLogLine(run, verdict, detail, extra = {}) {
  return {
    bus: clean(extra.bus ?? run?.bus),
    route: clean(run?.route),
    run: clean(run?.run),
    clockIn: extra.clockIn ?? null,
    verdict,
    detail,
  };
}

// One line per watched run: why it is dark, or why it is not.
// outOfService can swap the watched bus to a spare or drop the usual bus.
export function darkBusLog(runs, outOfService, live, nowMinutes, graceMinutes = 0, acknowledged = [], skipped = [], date = '') {
  const grace = Number.isFinite(graceMinutes) ? graceMinutes : 0;
  const acked = new Set(acknowledged || []);
  const list = Array.isArray(outOfService) ? outOfService : [];
  const outBuses = new Set(list.map((item) => busKey(item?.usualBus)).filter(Boolean));
  const skipByRoute = new Map(
    (skipped || []).flatMap((item) => {
      const key = routeKey(item?.route);
      const reason = clean(item?.reason);
      return key && reason ? [[key, reason]] : [];
    })
  );
  const timedRoutes = new Set(
    (runs || []).filter((run) => clean(run?.run) && minutesOf(run?.clockIn) != null).map((run) => routeKey(run.route))
  );
  const lines = [];
  for (const run of runs || []) {
    if (!clean(run?.run) && timedRoutes.has(routeKey(run?.route))) continue;
    const cover = list.find((item) => coversRun(item, run));
    let watched = run;
    let prefix = '';
    if (cover) {
      const spare = spareForPortion(cover, run.run, date);
      if (!spare) {
        lines.push(darkLogLine(run, 'Not watched', 'Out of service with no spare bus.'));
        continue;
      }
      if (busKey(run.bus) !== busKey(spare)) {
        const status = statusForBus(live, spare, run.run);
        watched = { ...run, bus: spare, poweredOnAt: status.poweredOnAt || '' };
        prefix = `Usual bus ${clean(run.bus)} is out. Watching spare ${spare}. `;
      }
    } else if (outBuses.has(busKey(run.bus))) {
      lines.push(darkLogLine(run, 'Not watched', 'This bus is out of service, and this run is not the one the spare covers.'));
      continue;
    }

    const rawClock = clean(watched.clockIn);
    const clockIn = minutesOf(watched.clockIn);
    if (clockIn == null) {
      const reason = skipByRoute.get(routeKey(watched.route));
      if (reason) {
        lines.push(darkLogLine(watched, 'Not watched', `${prefix}${reason}`, { clockIn: null }));
        continue;
      }
      const why = rawClock
        ? `Saved start "${rawClock}" is not a clock time, so this run cannot alert.`
        : 'No start time is saved, so this run cannot alert.';
      lines.push(darkLogLine(watched, 'No clock-in', `${prefix}${why}`, { clockIn: null }));
      continue;
    }
    const due = clockIn + grace;
    const dueLabel = formatBoardClock(due);
    const poweredOn = minutesOf(watched.poweredOnAt);
    if (nowMinutes < due) {
      lines.push(darkLogLine(watched, 'Waiting', `${prefix}Due at ${dueLabel}.`, { clockIn }));
      continue;
    }
    const clockOut = minutesOf(watched.clockOut);
    const ends = clockOut != null ? clockOut : due + OPEN_RUN_MINUTES;
    if (nowMinutes >= ends) {
      lines.push(darkLogLine(watched, 'Run over', `${prefix}The run ended at ${formatBoardClock(ends)}.`, { clockIn }));
      continue;
    }
    if (poweredOn != null) {
      const when =
        poweredOn <= due
          ? `Power On ${formatBoardClock(poweredOn)} was by the ${dueLabel} deadline.`
          : `Power On ${formatBoardClock(poweredOn)} was after the ${dueLabel} deadline, so the alert closed.`;
      lines.push(darkLogLine(watched, 'Powered on', `${prefix}${when}`, { clockIn }));
      continue;
    }
    const late = 'No Power On.';
    const key = darkBusKey({ bus: watched.bus, route: watched.route, run: watched.run, clockIn });
    if (acked.has(key)) {
      lines.push(darkLogLine(watched, 'Dismissed', `${prefix}Due at ${dueLabel}. ${late} Dismissed, so the popup stays closed.`, { clockIn }));
      continue;
    }
    lines.push(darkLogLine(watched, 'Dark', `${prefix}Due at ${dueLabel}. ${late}`, { clockIn }));
  }
  return lines.sort((a, b) => {
    if (a.clockIn == null && b.clockIn == null) return 0;
    if (a.clockIn == null) return 1;
    if (b.clockIn == null) return -1;
    return a.clockIn - b.clockIn || String(a.bus).localeCompare(String(b.bus), undefined, { numeric: true });
  });
}

export function darkBusLogMarkup(lines, { nowMinutes, graceMinutes = 0 } = {}) {
  const wait = graceMinutes === 1 ? '1 minute' : `${graceMinutes} minutes`;
  const now = Number.isFinite(nowMinutes) ? formatBoardClock(nowMinutes) : '';
  const head = `Now ${now}. Wait ${wait} after clock-in.`;
  if (!lines?.length) return `<p class="board-dark-log-now">${head}</p><p class="board-empty">No runs are being watched.</p>`;
  const rows = lines
    .map((line) => {
      const who = [
        line.bus ? `Bus ${escapeHtml(line.bus)}` : '',
        line.route ? `Route ${escapeHtml(line.route)}` : 'Usual start',
        runLabel(line.run),
        line.clockIn == null ? 'No clock-in' : `Clock-in ${formatBoardClock(line.clockIn)}`,
      ]
        .filter(Boolean)
        .join(' · ');
      const tone = String(line.verdict || '').toLowerCase().replace(/\s+/g, '-');
      return `<li class="board-dark-log-row is-${tone}"><span>${who}</span><span>${escapeHtml(line.verdict)}. ${escapeHtml(line.detail)}</span></li>`;
    })
    .join('');
  return `<p class="board-dark-log-now">${head}</p><ol class="board-dark-log">${rows}</ol>`;
}

// The transportation yard, as Zonar names that zone.
export function isYardZone(zone) {
  return clean(zone).toLowerCase() === 'transportation';
}

// Destination schools, as Zonar starts those zone names.
// "Bellingham High (South)" and "Squalicum (Lower)" count.
// A street, the propane tank, and the warehouse do not.
const DESTINATION_SCHOOLS = [
  'alderwood',
  'bellingham high',
  'birchwood',
  'carl cozier',
  'columbia',
  'community transitions',
  'cordata',
  'fairhaven',
  'geneva',
  'happy valley',
  'kulshan',
  'lowell',
  'northern heights',
  'parkview',
  'roosevelt',
  'sehome',
  'shuksan',
  'silver beach',
  'squalicum',
  'sunnyland',
  'wade king',
  'whatcom',
];

// Abbreviations written in Time Changes route notes, such as "LOW, SHS/BHS".
const SCHOOL_STOPS = new Set([
  'aw',
  'bhs',
  'bw',
  'cc',
  'col',
  'cor',
  'ct',
  'elc',
  'fms',
  'gen',
  'hv',
  'kms',
  'low',
  'nh',
  'pv',
  'roo',
  'rv',
  'shs',
  'sl',
  'sms',
  'sqhs',
  'swhs',
  'wdc',
  'wk',
  'wms',
]);

export function routeGoesToSchools(note) {
  const tokens = clean(note)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  return tokens.some((token) => SCHOOL_STOPS.has(token));
}

// Utility drivers are not school runs. A route with no driver is watched only
// when the note lists school stops the way the other routes do.
export function darkBusSkip(profile) {
  const name = clean(profile?.name);
  const note = clean(profile?.note);
  if (/^utility\b/i.test(name) || /utility day/i.test(note)) {
    return 'Utility driver. Dark Bus does not watch this route.';
  }
  if (routeGoesToSchools(note)) return '';
  if (/driver trainer/i.test(note)) return 'Driver trainer with no school stops. Dark Bus does not watch this route.';
  if (/no driver assigned/i.test(note)) return 'No driver is assigned and no school stops are listed. Dark Bus does not watch this route.';
  return '';
}

function zoneSchoolName(zone) {
  const name = clean(zone)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!name || isYardZone(zone)) return '';
  const schools = [...DESTINATION_SCHOOLS].sort((a, b) => b.length - a.length);
  return schools.find((school) => name === school || name.startsWith(`${school} `)) || '';
}

export function isSchoolZone(zone) {
  return Boolean(zoneSchoolName(zone));
}

// "Lowell", "Bellingham High (South)", and "Squalicum (Lower)" name the school.
// The yard, a street, and a blank reading do not.
export function schoolFromZone(zone) {
  const school = zoneSchoolName(zone);
  if (!school) return '';
  return school.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

// The Zonar name for a route-note school code. An unknown code has no zone.
function schoolZoneLabel(code) {
  const key = clean(code).toUpperCase();
  if (!key) return '';
  const label = schoolDestinationLabel(key);
  if (!label || label.toUpperCase() === key) return '';
  return label;
}

// True when this zone is the last school on the run's own segment.
export function isLastSchoolZone(zone, run) {
  const label = schoolZoneLabel(lastSchoolForSegment(run?.note, run?.run));
  if (!label) return false;
  const name = clean(zone)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const school = label.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return name === school || name.startsWith(`${school} `);
}

function busKey(value) {
  return clean(value).toLowerCase().replace(/^0+(?=\d)/, '');
}

function zonesByBus(zones) {
  const zoneByBus = new Map();
  for (const zone of zones || []) {
    const key = busKey(zone?.fleet);
    if (key) zoneByBus.set(key, zone?.zone || '');
  }
  return zoneByBus;
}

function runIsDuring(run, nowMinutes) {
  const clockIn = minutesOf(run?.clockIn);
  const clockOut = minutesOf(run?.clockOut);
  return clockIn != null && clockOut != null && nowMinutes >= clockIn && nowMinutes < clockOut;
}

// One run's trip away from the yard. A morning departure does not count for the afternoon.
export function yardDepartureKey(run) {
  return [clean(run?.route), clean(run?.run), busKey(run?.bus)].join('|').toLowerCase();
}

// Runs seen at the last school on that segment. The note lists the schools in
// order, and the last one is the mark. A street, the propane tank, and the
// warehouse do not count, and neither does an earlier school on the same run.
export function noteSchoolVisits(runs, nowMinutes, zones = [], already = []) {
  const zoneByBus = zonesByBus(zones);
  const seen = new Set((already || []).map((key) => String(key || '').toLowerCase()).filter(Boolean));
  for (const run of runs || []) {
    if (!clean(run?.route) || !runIsDuring(run, nowMinutes)) continue;
    const zone = zoneByBus.get(busKey(run?.bus));
    if (!isLastSchoolZone(zone, run)) continue;
    seen.add(yardDepartureKey(run));
  }
  return [...seen].sort();
}

// The first minute a run is back in Transportation after its last school.
// That minute is what "more than X minutes before clock-out" is measured from.
export function noteYardReturns(runs, nowMinutes, zones = [], schoolKeys = [], already = []) {
  const zoneByBus = zonesByBus(zones);
  const schools = new Set((schoolKeys || []).map((key) => String(key || '').toLowerCase()).filter(Boolean));
  const seen = new Map();
  for (const item of already || []) {
    const key = String(item?.key || '').toLowerCase();
    const at = Number(item?.at);
    if (!key || !Number.isFinite(at)) continue;
    seen.set(key, at);
  }
  for (const run of runs || []) {
    if (!clean(run?.route) || !runIsDuring(run, nowMinutes)) continue;
    const key = yardDepartureKey(run);
    if (seen.has(key)) continue;
    if (!schools.has(key)) continue;
    const zone = zoneByBus.get(busKey(run?.bus));
    if (!(Boolean(run?.inYard) || isYardZone(zone))) continue;
    seen.set(key, nowMinutes);
  }
  return [...seen.entries()]
    .map(([key, at]) => ({ key, at }))
    .sort((a, b) => a.key.localeCompare(b.key) || a.at - b.at);
}

function studentRunPiece(run) {
  const piece = clean(run?.run).toUpperCase();
  return STUDENT_CHECK_RUNS.includes(piece) ? piece : '';
}

// AM, Mid Day, and PM buses seen at any school. The last school is not required.
// A street, the propane tank, and the warehouse do not count. A school means the bus has left the yard.
export function studentCheckSchoolVisits(runs, nowMinutes, zones = [], already = []) {
  const zoneByBus = zonesByBus(zones);
  const seen = new Set((already || []).map((key) => String(key || '').toLowerCase()).filter(Boolean));
  for (const run of runs || []) {
    if (!studentRunPiece(run) || !busKey(run?.bus) || !runIsDuring(run, nowMinutes)) continue;
    const zone = zoneByBus.get(busKey(run?.bus));
    if (!isSchoolZone(zone)) continue;
    seen.add(yardDepartureKey(run));
  }
  return [...seen].sort();
}

// The bus has left Transportation. A named zone outside the yard counts, including a school.
// A blank Zonar answer does not: most buses have no zone name between stops.
export function studentCheckDepartures(runs, nowMinutes, zones = [], already = []) {
  const zoneByBus = zonesByBus(zones);
  const seen = new Set((already || []).map((key) => String(key || '').toLowerCase()).filter(Boolean));
  for (const run of runs || []) {
    if (!studentRunPiece(run) || !busKey(run?.bus) || !runIsDuring(run, nowMinutes)) continue;
    const zone = zoneByBus.get(busKey(run?.bus));
    if (!clean(zone) || isYardZone(zone)) continue;
    seen.add(yardDepartureKey(run));
  }
  return [...seen].sort();
}

// The minute a visited run is back in Transportation, after that reading has held.
// One poll is not a return: a bad reading would mark the whole fleet back at
// that same minute and the time would stick after the buses left. A named stop
// outside the yard clears it. The check is still owed after clock-out.
const STUDENT_RETURN_HOLD_MINUTES = 3;
const STUDENT_RETURN_GAP_MINUTES = 10;

export function studentCheckYardReturns(runs, nowMinutes, zones = [], schoolKeys = [], already = []) {
  const zoneByBus = zonesByBus(zones);
  const schools = new Set((schoolKeys || []).map((key) => String(key || '').toLowerCase()).filter(Boolean));
  const seen = new Map();
  for (const item of already || []) {
    const key = String(item?.key || '').toLowerCase();
    const at = Number(item?.at);
    if (!key || !Number.isFinite(at)) continue;
    seen.set(key, { at, firm: item?.firm === true });
  }
  for (const run of runs || []) {
    const clockIn = minutesOf(run?.clockIn);
    if (!studentRunPiece(run) || !busKey(run?.bus) || clockIn == null || nowMinutes < clockIn) continue;
    const key = yardDepartureKey(run);
    if (!schools.has(key)) continue;
    const zone = zoneByBus.get(busKey(run?.bus));
    if (clean(zone) && !isYardZone(zone)) {
      seen.delete(key);
      continue;
    }
    if (!(Boolean(run?.inYard) || isYardZone(zone))) continue;
    const prev = seen.get(key);
    if (!prev) {
      seen.set(key, { at: nowMinutes, firm: false });
      continue;
    }
    if (prev.firm) continue;
    const waited = nowMinutes - prev.at;
    if (waited > STUDENT_RETURN_GAP_MINUTES) {
      seen.set(key, { at: nowMinutes, firm: false });
      continue;
    }
    if (waited >= STUDENT_RETURN_HOLD_MINUTES) seen.set(key, { at: prev.at, firm: true });
  }
  return [...seen.entries()]
    .map(([key, item]) => ({ key, at: item.at, firm: item.firm }))
    .sort((a, b) => a.key.localeCompare(b.key) || a.at - b.at);
}

// The earliest completed Student Check that belongs to each run.
// A check belongs to the latest AM, Mid Day, or PM clock-in at or before its end time,
// so a morning check does not clear the afternoon and one check does not clear both.
export function studentChecksByRun(runs, inspections) {
  const byKey = new Map();
  for (const inspection of inspections || []) {
    if (!countsAsStudentCheck(inspection)) continue;
    const endAt = Number(inspection.studentZone?.endAt ?? inspection.endAt);
    if (!Number.isInteger(endAt)) continue;
    const bus = busKey(inspection.fleet ?? inspection.bus);
    if (!bus) continue;
    let chosen = null;
    let chosenIn = null;
    for (const run of runs || []) {
      if (busKey(run?.bus) !== bus || !studentRunPiece(run)) continue;
      const clockIn = minutesOf(run?.clockIn);
      if (clockIn == null || clockIn > endAt) continue;
      if (chosenIn == null || clockIn >= chosenIn) {
        chosen = run;
        chosenIn = clockIn;
      }
    }
    if (!chosen) continue;
    const key = yardDepartureKey(chosen);
    const prev = byKey.get(key);
    if (!prev || endAt < prev.endAt) byKey.set(key, { endAt });
  }
  return byKey;
}

export function studentCheckKey(alert) {
  return [alert?.bus, alert?.route, alert?.run, alert?.clockIn].map((part) => clean(part).toLowerCase()).join('|');
}

function studentCheckContext(context = {}) {
  const visits = new Set((context.visits || []).map((key) => String(key || '').toLowerCase()).filter(Boolean));
  const departures = new Set((context.departures || []).map((key) => String(key || '').toLowerCase()).filter(Boolean));
  const returns = new Map();
  for (const item of context.returns || []) {
    const key = String(item?.key || '').toLowerCase();
    const at = Number(item?.at);
    // A yard reading is only a return after it has held. A saved minute from
    // one poll does not count, which drops a fleet-wide false stamp.
    if (key && Number.isFinite(at) && item?.firm === true) returns.set(key, at);
  }
  const checks = context.checks instanceof Map ? context.checks : new Map();
  const done = new Set((context.done || []).map((key) => String(key || '')).filter(Boolean));
  return { visits, departures, returns, checks, done, inspectionsKnown: context.inspectionsKnown !== false };
}

// A bus alerts after it leaves the yard, visits a school, comes back, and
// waits out the grace with no completed Student Check. A school visit is proof
// the bus left. A check uploaded late still closes the alert. An unfinished
// inspection does not.
export function studentCheckAlerts(runs, nowMinutes, graceMinutes = 0, context = {}) {
  const grace = Number.isFinite(Number(graceMinutes)) ? Number(graceMinutes) : 0;
  const { visits, departures, returns, checks, done, inspectionsKnown } = studentCheckContext(context);
  if (!inspectionsKnown) return [];
  const alerts = [];
  for (const run of runs || []) {
    const piece = studentRunPiece(run);
    const clockIn = minutesOf(run?.clockIn);
    if (!piece || clockIn == null || !busKey(run?.bus)) continue;
    const key = yardDepartureKey(run);
    if (!(departures.has(key) || visits.has(key)) || !visits.has(key) || !returns.has(key)) continue;
    const returnedAt = returns.get(key);
    const due = returnedAt + grace;
    if (nowMinutes < due || checks.has(key)) continue;
    const alert = {
      bus: clean(run.bus),
      route: clean(run.route),
      run: piece,
      driver: clean(run.driver),
      clockIn,
      returnedAt,
      due,
    };
    if (done.has(studentCheckKey(alert))) continue;
    alerts.push(alert);
  }
  return alerts.sort((a, b) => a.returnedAt - b.returnedAt || compareRoutes(a.route, b.route));
}

export function studentCheckPills(runs, nowMinutes, graceMinutes = 0, context = {}) {
  const grace = Number.isFinite(Number(graceMinutes)) ? Number(graceMinutes) : 0;
  const { visits, departures, returns, checks, done, inspectionsKnown } = studentCheckContext(context);
  const quiet = new Set((context.acknowledged || []).map((key) => String(key || '')));
  return (runs || [])
    .map((run) => {
      const clockIn = minutesOf(run?.clockIn);
      const piece = studentRunPiece(run);
      const key = yardDepartureKey(run);
      const visited = visits.has(key);
      const left = departures.has(key) || visited;
      const returnedAt = returns.has(key) ? returns.get(key) : null;
      const check = checks.get(key);
      const due = returnedAt == null ? null : returnedAt + grace;
      let tone = 'neutral';
      if (check) tone = 'on';
      else if (busKey(run?.bus) && returnedAt != null && (nowMinutes < due || !inspectionsKnown)) tone = 'yellow';
      else if (busKey(run?.bus) && returnedAt != null && inspectionsKnown && nowMinutes >= due) tone = 'dark';
      const pill = {
        route: clean(run?.route),
        bus: clean(run?.bus),
        run: piece,
        driver: clean(run?.driver),
        photo: clean(run?.photo),
        clockIn,
        visited,
        left,
        returnedAt,
        due,
        checkedAt: check?.endAt ?? null,
        waitingOnZonar: Boolean(!check && returnedAt != null && !inspectionsKnown),
        tone,
      };
      if (pill.tone === 'dark' && quiet.has(studentCheckKey(pill))) pill.tone = 'held';
      if ((pill.tone === 'dark' || pill.tone === 'held') && done.has(studentCheckKey(pill))) {
        pill.tone = 'on';
        pill.markedDone = true;
      }
      return pill;
    })
    .filter((pill) => pill.run && pill.clockIn != null && nowMinutes >= pill.clockIn && (pill.route || pill.bus));
}

export function studentCheckPillFacts(pill, nowMinutes) {
  if (pill?.markedDone) return ['Student Check done'];
  if (pill?.checkedAt != null) return [`Student Check at ${formatBoardClock(pill.checkedAt)}`];
  if (!clean(pill?.bus)) return ['No bus number'];
  if (pill?.returnedAt == null) {
    if (!pill?.left && !pill?.visited) return ['Has not left the yard'];
    if (!pill?.visited) return ['Left the yard', 'No school visit yet'];
    return ['Visited a school', 'Not back at the yard'];
  }
  const back = `Back at ${formatBoardClock(pill.returnedAt)}`;
  if (pill.waitingOnZonar) return [back, 'Waiting for Zonar'];
  if (pill.tone === 'yellow' || pill.tone === 'on') {
    const left = Number.isInteger(nowMinutes) && pill.due != null ? Math.max(0, pill.due - nowMinutes) : null;
    const remain = left == null ? 'Waiting on the Student Check' : left === 1 ? '1 minute left' : `${left} minutes left`;
    return [back, remain];
  }
  return [back, 'No Student Check'];
}

function timedTrips(runs) {
  return (runs || [])
    .filter((run) => {
      const start = minutesOf(run?.clockIn);
      const end = minutesOf(run?.clockOut);
      return start != null && end != null && end > start;
    })
    .sort((a, b) => minutesOf(a.clockIn) - minutesOf(b.clockIn) || minutesOf(a.clockOut) - minutesOf(b.clockOut));
}

// "1 hr 5 min" is the makeup still left. A whole hour stays "1 hr".
function formatAvailableDuration(minutes) {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  const hourLabel = hours === 1 ? '1 hr' : `${hours} hr`;
  const minuteLabel = mins === 1 ? '1 min' : `${mins} min`;
  if (hours && mins) return `${hourLabel} ${minuteLabel}`;
  if (hours) return hourLabel;
  return minuteLabel;
}

// A zone name sometimes arrives with an HTML entity already in it.
function plainZone(value) {
  return clean(value)
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

// The next commitment is a later route's begin time, or this piece's clock-out.
// A clock-out that needs a post-trip names both times: the inspection, then the punch.
// A morning label on an afternoon begin is left off, so 2:00 PM is not called AM.
function availableCommitment(kind, at, run, clockOut) {
  if (at == null) return '';
  const clock = formatBoardClock(at);
  if (kind !== 'begin') {
    if (clockOut != null && clockOut !== at) {
      return `${clock} post-trip and ${formatBoardClock(clockOut)} clock-out`;
    }
    return `Clock-out ${clock}`;
  }
  const piece = clean(run).toUpperCase();
  const name = piece === 'MID' ? 'Midday' : piece === 'AM' || piece === 'PM' ? piece : '';
  const contradicts = (name === 'AM' && at >= 12 * 60) || (name === 'PM' && at < 12 * 60);
  if (!name || contradicts) return `Begin ${clock}`;
  return `${name} begin ${clock}`;
}

function departureMinutes(run, nowMinutes) {
  const bySchool = new Map();
  for (const stop of run?.stops || []) {
    const school = clean(stop?.school).toUpperCase();
    const at = minutesOf(stop?.depart);
    if (!school || at == null) continue;
    const prev = bySchool.get(school);
    if (prev == null) bySchool.set(school, at);
    else if (at >= nowMinutes && (prev < nowMinutes || at < prev)) bySchool.set(school, at);
    else if (prev < nowMinutes && at > prev) bySchool.set(school, at);
  }
  return bySchool;
}

function schoolIndexForZone(zone, codes) {
  const name = clean(zone)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!name || isYardZone(zone)) return -1;
  let found = -1;
  for (let index = 0; index < codes.length; index += 1) {
    const label = schoolZoneLabel(codes[index]);
    if (!label) continue;
    const school = label.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (name === school || name.startsWith(`${school} `)) found = index;
  }
  return found;
}

// The school this driver still has to leave, and the minute the bus departs it.
// At an earlier school, that is the next code on this run.
// At the last school, that school remains until its departure, or while the bus is still there.
export function nextSchoolStop(run, zone, nowMinutes) {
  const codes = schoolsForSegment(run?.note, run?.run);
  if (!codes.length) return null;
  const departures = departureMinutes(run, nowMinutes);
  const at = schoolIndexForZone(zone, codes);
  if (at < 0) {
    for (const school of codes) {
      const depart = departures.get(school);
      if (depart != null && nowMinutes < depart) return { school, depart };
    }
    return null;
  }
  if (at < codes.length - 1) {
    const school = codes[at + 1];
    return { school, depart: departures.get(school) ?? null };
  }
  const depart = departures.get(codes[at]) ?? null;
  if (depart != null && nowMinutes >= depart) return null;
  return { school: codes[at], depart };
}

function samePortion(a, b) {
  const piece = clean(a?.run).toUpperCase();
  return Boolean(piece) && piece === clean(b?.run).toUpperCase();
}

function inspectionMinutes(value) {
  const minutes = Number(value);
  if (!Number.isFinite(minutes)) return 0;
  return Math.min(60, Math.max(0, Math.round(minutes)));
}

// Drivers with make up time before clock-out.
// During a route, that time starts once the last school is done. The bus can
// be used there and does not have to reach the yard first.
// When the next commitment is clock-out, the free time ends at the post-trip
// and the commitment names that time beside the real clock-out.
// Another piece of this same run that begins sooner ends it then, and the
// inspection does not move that begin time.
// A clocked-out run is not available. The gap until a later morning, midday,
// or afternoon begin does not count.
// A route that has not started yet is not listed. The most time is first.
export function availableDrivers(runs, nowMinutes, zones = [], schoolKeys = [], postTripMinutes) {
  const zoneByBus = zonesByBus(zones);
  const schools = new Set((schoolKeys || []).map((key) => String(key || '').toLowerCase()));
  const byRoute = new Map();
  for (const run of runs || []) {
    const route = clean(run?.route);
    if (!route) continue;
    const key = route.toLowerCase();
    const list = byRoute.get(key) || [];
    list.push(run);
    byRoute.set(key, list);
  }
  const rows = [];
  for (const list of byRoute.values()) {
    const trips = timedTrips(list);
    if (!trips.length) continue;
    const active = [...trips].reverse().find((trip) => runIsDuring(trip, nowMinutes));
    const upcoming = trips.find((trip) => {
      const begin = minutesOf(trip.clockIn);
      return begin != null && begin > nowMinutes;
    });
    const finished = [...trips].reverse().find((trip) => {
      const end = minutesOf(trip.clockOut);
      return end != null && end <= nowMinutes;
    });
    let source = null;
    let located = null;
    let until = null;
    let kind = '';
    let commitmentRun = null;
    let clockOutAt = null;
    if (active) {
      const clockOut = minutesOf(active.clockOut);
      const zone = zoneByBus.get(busKey(active?.bus));
      const atLastSchool = isLastSchoolZone(zone, active) || schools.has(yardDepartureKey(active));
      if (!atLastSchool || clockOut == null) continue;
      const nextPiece = upcoming && samePortion(active, upcoming) ? upcoming : null;
      const nextBegin = nextPiece ? minutesOf(nextPiece.clockIn) : null;
      if (nextBegin != null && nextBegin < clockOut) {
        until = nextBegin;
        kind = 'begin';
        commitmentRun = nextPiece;
      } else {
        until = clockOut;
        kind = 'clock-out';
      }
      source = active;
      located = active;
    } else if (finished && upcoming && samePortion(finished, upcoming)) {
      until = minutesOf(upcoming.clockIn);
      kind = 'begin';
      commitmentRun = upcoming;
      source = finished;
      located = finished;
    }
    if (kind === 'clock-out' && until != null) {
      clockOutAt = until;
      until -= inspectionMinutes(postTripMinutes);
    }
    if (!source || until == null || until <= nowMinutes) continue;
    const minutes = until - nowMinutes;
    const zone = zoneByBus.get(busKey(located?.bus)) || '';
    rows.push({
      route: clean(source.route),
      driver: clean(source.driver) || 'OPEN',
      bus: clean(located?.bus),
      location: plainZone(zone),
      minutes,
      timeAvailable: formatAvailableDuration(minutes),
      commitment: availableCommitment(kind, until, commitmentRun?.run, clockOutAt),
      until,
    });
  }
  return rows.sort((a, b) => b.minutes - a.minutes || compareRoutes(a.route, b.route));
}

export function lookupStudents(roster, query) {
  const needle = normalizeStudentName(query).toLowerCase();
  if (!needle) return [];
  return (roster || [])
    .filter((student) => normalizeStudentName(student?.name).toLowerCase().includes(needle))
    .map((student) => ({
      name: normalizeStudentName(student.name),
      route: clean(student.route),
    }))
    .filter((student) => student.name && student.route)
    .sort((a, b) => a.name.localeCompare(b.name) || a.route.localeCompare(b.route, undefined, { numeric: true }));
}

export function rememberStudent(roster, student) {
  const name = normalizeStudentName(student?.name);
  const route = clean(student?.route);
  if (!name || !route) {
    throw new Error('A student needs a name and a route.');
  }
  const key = `${name.toLowerCase()}|${route.toLowerCase()}`;
  const next = (roster || []).filter((item) => {
    const itemKey = `${normalizeStudentName(item?.name).toLowerCase()}|${clean(item?.route).toLowerCase()}`;
    return itemKey !== key;
  });
  next.push({ name, route });
  next.sort((a, b) => a.name.localeCompare(b.name) || a.route.localeCompare(b.route, undefined, { numeric: true }));
  return next;
}

export function rememberedNames(roster) {
  const names = new Set();
  for (const student of roster || []) {
    const name = normalizeStudentName(student?.name);
    if (name) names.add(name);
  }
  return [...names].sort((a, b) => a.localeCompare(b));
}

const ABSENCE_PERIODS = ['AM', 'MID', 'PM'];

// AM, mid day, and PM. "Both" is the morning and the afternoon, not mid day.
export function absencePortions(value) {
  const found = [];
  const take = (token) => {
    if (token === 'am' || token === 'morning') found.push('AM');
    else if (token === 'pm' || token === 'afternoon') found.push('PM');
    else if (token === 'mid' || token === 'midday') found.push('MID');
    else if (token === 'both') found.push('AM', 'PM');
    else if (token === 'all') found.push('AM', 'MID', 'PM');
  };
  if (Array.isArray(value)) {
    for (const item of value) {
      for (const part of absencePortions(item)) {
        if (!found.includes(part)) found.push(part);
      }
    }
  } else {
    const text = clean(value).toLowerCase();
    if (text) {
      for (const token of text.split(/[^a-z]+/)) take(token);
    }
  }
  return ABSENCE_PERIODS.filter((part) => found.includes(part));
}

export function absenceWhenValue(value) {
  const parts = absencePortions(value);
  if (parts.length === 2 && parts[0] === 'AM' && parts[1] === 'PM') return 'BOTH';
  return parts.join(',');
}

export function normalizeAbsenceWhen(value) {
  return absenceWhenValue(value);
}

const NOTE_WHEN = ['AM', 'MID', 'PM', 'OTHER'];

// A route note can name AM, PM, mid day, or Other. Other is not a route segment.
export function noteWhenParts(value) {
  const found = [];
  const take = (token) => {
    if (token === 'am' || token === 'morning') found.push('AM');
    else if (token === 'pm' || token === 'afternoon') found.push('PM');
    else if (token === 'mid' || token === 'midday') found.push('MID');
    else if (token === 'both') found.push('AM', 'PM');
    else if (token === 'all') found.push('AM', 'MID', 'PM');
    else if (token === 'other') found.push('OTHER');
  };
  if (Array.isArray(value)) {
    for (const item of value) {
      for (const part of noteWhenParts(item)) {
        if (!found.includes(part)) found.push(part);
      }
    }
  } else {
    const text = clean(value).toLowerCase();
    if (text) {
      for (const token of text.split(/[^a-z]+/)) take(token);
    }
  }
  return NOTE_WHEN.filter((part) => found.includes(part));
}

export function noteWhenValue(value) {
  const parts = noteWhenParts(value);
  if (parts.length === 2 && parts[0] === 'AM' && parts[1] === 'PM') return 'BOTH';
  return parts.join(',');
}

function portionLabel(portion) {
  return portion === 'MID' ? 'mid day' : portion;
}

export function absenceDay(value) {
  const text = clean(value);
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return '';
  return text;
}

export function toggleAbsenceDay(days, day) {
  const valid = absenceDay(day);
  const next = [...new Set((days || []).map(absenceDay).filter(Boolean))];
  if (!valid) return next.sort();
  const index = next.indexOf(valid);
  if (index >= 0) next.splice(index, 1);
  else next.push(valid);
  return next.sort();
}

export function absenceDayLabel(count) {
  const total = Number(count) || 0;
  return total === 1 ? '1 day' : `${total} days`;
}

export function calendarCells(year, month, selected) {
  const picked = new Set((selected || []).map(absenceDay).filter(Boolean));
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  const cells = [];
  for (let index = 0; index < 42; index += 1) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    const iso = boardDate(date);
    cells.push({
      date: iso,
      day: date.getDate(),
      inMonth: date.getMonth() === month,
      selected: picked.has(iso),
    });
  }
  return cells;
}

function absenceDayPlan(dates, when, days) {
  const plan = Array.isArray(days)
    ? days
        .map((item) => ({ date: absenceDay(item?.date), when: item?.when ?? when }))
        .filter((item) => item.date)
    : [...new Set((dates || []).map(absenceDay).filter(Boolean))].map((date) => ({ date, when }));
  plan.sort((a, b) => a.date.localeCompare(b.date));
  return plan;
}

export function absenceKind(value) {
  return clean(value).toLowerCase() === 'note' ? 'note' : 'student';
}

function sameAbsencePerson(item, name, route, kind) {
  return (
    normalizeStudentName(item?.name).toLowerCase() === normalizeStudentName(name).toLowerCase() &&
    routeKey(item?.route) === routeKey(route) &&
    absenceKind(item?.kind) === absenceKind(kind)
  );
}

export function postAbsenceDays(absences, { name, route, dates, when, days, kind, addedAt, now, portionNotes }) {
  const plan = absenceDayPlan(dates, when, days);
  if (!plan.length) throw new Error('Choose at least one day.');
  return plan.reduce(
    (list, item) => postAbsence(list, { name, route, date: item.date, when: item.when, kind, addedAt, now, portionNotes }),
    absences || []
  );
}

export function absenceSchedule(absences, { name, route, kind }) {
  const student = normalizeStudentName(name).toLowerCase();
  const key = routeKey(route);
  if (!student || !key) return [];
  return (absences || [])
    .filter((item) => sameAbsencePerson(item, name, route, kind))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.when).localeCompare(String(b.when)));
}

// Every day this name is posted, on every route. A note stays separate from a student.
export function absenceSchedules(absences, { name, kind }) {
  const student = normalizeStudentName(name).toLowerCase();
  if (!student) return [];
  const entry = absenceKind(kind);
  return (absences || [])
    .filter((item) => normalizeStudentName(item?.name).toLowerCase() === student && absenceKind(item?.kind) === entry)
    .sort(
      (a, b) =>
        String(a.date).localeCompare(String(b.date)) || routeKey(a.route).localeCompare(routeKey(b.route), undefined, { numeric: true })
    );
}

// The checked days become this name's schedule on the route. An empty list takes every day off.
export function replaceAbsenceSchedule(absences, { name, route, dates, when, days, previousName, previousRoute, kind, previousKind }) {
  const oldName = normalizeStudentName(previousName || name).toLowerCase();
  const oldRoute = routeKey(previousRoute || route);
  const oldKind = absenceKind(previousKind ?? kind);
  if (!oldName || !oldRoute) {
    throw new Error(oldKind === 'note' ? 'Write a note for a route.' : 'Choose a student on a route.');
  }
  const kept = (absences || []).filter((item) => !sameAbsencePerson(item, previousName || name, previousRoute || route, oldKind));
  const plan = absenceDayPlan(dates, when, days);
  if (!plan.length) return kept;
  return postAbsenceDays(kept, { name, route, days: plan, kind: kind ?? previousKind });
}

// A call this close to clock-in, or after the driver has started, needs a radio.
export const RADIO_LEAD_MINUTES = 5;

function isoStamp(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  const parsed = Date.parse(value || '');
  if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  return '';
}

function shiftClockMap(clocks) {
  const out = { AM: null, MID: null, PM: null };
  if (Array.isArray(clocks)) {
    for (const run of clocks) {
      const part = absencePortions(run?.run)[0];
      if (part) out[part] = run?.clockIn ?? run?.clock_in;
    }
    return out;
  }
  if (clocks && typeof clocks === 'object') {
    for (const part of ABSENCE_PERIODS) out[part] = clocks[part];
  }
  return out;
}

// Late when the absence was posted on that day, at or after five minutes before
// a shift it covers. A call from an earlier day is in time. No clock means it
// cannot be called late.
export function absenceNeedsRadio(item, clocks, { leadMinutes = RADIO_LEAD_MINUTES } = {}) {
  if (absenceKind(item?.kind) === 'note') return false;
  const stamp = Date.parse(item?.addedAt || '');
  if (!Number.isFinite(stamp)) return false;
  const added = new Date(stamp);
  const day = boardDate(added);
  const on = absenceDay(item?.date);
  if (!on || day < on) return false;
  const addedMinute = day > on ? 24 * 60 : added.getHours() * 60 + added.getMinutes();
  const lead = Number.isFinite(Number(leadMinutes)) ? Number(leadMinutes) : RADIO_LEAD_MINUTES;
  const starts = absencePortions(item?.when)
    .map((part) => minutesOf(shiftClockMap(clocks)[part]))
    .filter((start) => start != null);
  return starts.some((start) => addedMinute >= start - lead);
}

export function setAbsenceNotice(absences, id, kind, checked, at = new Date()) {
  const field = kind === 'radio' ? 'radioAt' : 'toldAt';
  const stamp = isoStamp(at) || new Date().toISOString();
  return (absences || []).map((item) => {
    if (item?.id !== id || absenceKind(item?.kind) === 'note') return item;
    const next = { ...item };
    if (checked) next[field] = stamp;
    else delete next[field];
    return next;
  });
}

// Editing a student keeps the minute they were first posted, and the checks.
export function carryAbsenceNotices(previous, next) {
  const prior = new Map();
  for (const item of previous || []) {
    if (!item?.id || absenceKind(item?.kind) === 'note') continue;
    prior.set(item.id, item);
  }
  return (next || []).map((item) => {
    const old = prior.get(item?.id);
    if (!old || absenceKind(item?.kind) === 'note') return item;
    const carried = { ...item };
    if (old.addedAt) carried.addedAt = old.addedAt;
    else delete carried.addedAt;
    if (old.toldAt) carried.toldAt = old.toldAt;
    else delete carried.toldAt;
    if (old.radioAt) carried.radioAt = old.radioAt;
    else delete carried.radioAt;
    if (old.routeSchool) carried.routeSchool = old.routeSchool;
    else delete carried.routeSchool;
    if (old.routeArrived) carried.routeArrived = true;
    else delete carried.routeArrived;
    delete carried.routeLeftAt;
    if (old.contactedAt) carried.contactedAt = old.contactedAt;
    else delete carried.contactedAt;
    if (absenceAttempts(old)) carried.attempts = absenceAttempts(old);
    else delete carried.attempts;
    if (Array.isArray(old.stopsMet) && old.stopsMet.length) carried.stopsMet = [...old.stopsMet];
    else delete carried.stopsMet;
    return carried;
  });
}

// One minute before a scheduled stop, and three minutes after it.
export const STOP_WATCH_LEAD_MINUTES = 1;
export const STOP_CATCH_AFTER_MINUTES = 3;

// The driver already has the name, or the office reached them.
// Posted at least five minutes before every route on the absence, the check
// is on by itself. A later post waits for the office to check the box.
// AM, midday, and PM are one absence: one late portion keeps the box open.
export function driverContacted(item, clocks) {
  if (absenceKind(item?.kind) === 'note') return false;
  if (item?.contactedAt || item?.radioAt || item?.toldAt) return true;
  return !absenceNeedsRadio(item, clocks);
}

export function setDriverContacted(absences, id, checked, at = new Date()) {
  const stamp = isoStamp(at) || new Date().toISOString();
  return (absences || []).map((item) => {
    if (item?.id !== id || absenceKind(item?.kind) === 'note') return item;
    const next = { ...item };
    if (checked) next.contactedAt = stamp;
    else {
      delete next.contactedAt;
      delete next.radioAt;
      delete next.toldAt;
    }
    return next;
  });
}

export function absenceAttempts(item) {
  const count = Math.floor(Number(item?.attempts) || 0);
  return count > 0 ? count : 0;
}

export function setAbsenceAttempts(absences, id, attempts) {
  const count = Math.max(0, Math.floor(Number(attempts) || 0));
  return (absences || []).map((item) => {
    if (item?.id !== id || absenceKind(item?.kind) === 'note') return item;
    const next = { ...item };
    if (count) next.attempts = count;
    else delete next.attempts;
    return next;
  });
}

export function markAbsenceStop(absences, id, portion) {
  const part = absencePortions(portion)[0];
  if (!part) return absences || [];
  let changed = false;
  const next = (absences || []).map((item) => {
    if (item?.id !== id || absenceKind(item?.kind) === 'note') return item;
    const met = (Array.isArray(item.stopsMet) ? item.stopsMet : [])
      .map((value) => absencePortions(value)[0])
      .filter(Boolean);
    if (met.includes(part)) return item;
    changed = true;
    return { ...item, stopsMet: [...met, part] };
  });
  return changed ? next : absences || [];
}

function stopMinutes(stop) {
  return minutesOf(stop?.minutes ?? stop?.time ?? stop?.depart);
}

function metPortions(item) {
  return new Set(
    (Array.isArray(item?.stopsMet) ? item.stopsMet : []).map((value) => absencePortions(value)[0]).filter(Boolean)
  );
}

// The next time on this absence.
// A morning school stop can be caught: the bus stopped there means the pickups
// are over, and that student drops out of the call list. An afternoon or midday
// school time is the bus about to leave school, so it orders the list and opens
// a close watch, and the run stays a priority until its clock-out.
// The row waits for the last school on the segment before this student's.
// It moves up when that bus arrives there. A call at the school door is the point.
function namedSchool(code) {
  const key = clean(code).toUpperCase();
  if (!key) return '';
  const label = schoolDestinationLabel(key);
  if (!label || label.toUpperCase() === key) return '';
  return label;
}

export function previousSegmentSchool(note, portion) {
  const part = absencePortions(portion)[0];
  const earlier = part === 'PM' ? ['MID', 'AM'] : part === 'MID' ? ['AM'] : [];
  for (const piece of earlier) {
    const schools = schoolsForSegment(note, piece).map(namedSchool).filter(Boolean);
    if (!schools.length) continue;
    return { portion: piece, school: schools[schools.length - 1], schools };
  }
  return null;
}

export function absenceStopState(item, { nowMinutes = null, clocks, stops = [], clockOuts = {}, zones = {}, note = '' } = {}) {
  const empty = {
    settled: true,
    portion: '',
    minutes: null,
    until: null,
    sort: null,
    watch: false,
    mark: false,
    scheduled: false,
    waiting: false,
    callAfter: '',
    previousSchool: '',
    previousPortion: '',
  };
  if (absenceKind(item?.kind) === 'note') return empty;
  const met = metPortions(item);
  const wanted = routeKey(item?.route);
  const now = Number.isFinite(Number(nowMinutes)) ? Number(nowMinutes) : null;
  const open = [];
  for (const portion of absencePortions(item?.when)) {
    if (met.has(portion)) continue;
    const times = [
      ...new Set(
        (stops || [])
          .filter((stop) => (!stop?.route || routeKey(stop.route) === wanted) && absencePortions(stop?.portion)[0] === portion)
          .map(stopMinutes)
          .filter((time) => time != null)
      ),
    ].sort((a, b) => a - b);
    const end = minutesOf(clockOuts?.[portion]);
    const start = minutesOf(shiftClockMap(clocks)[portion]);
    let chosen = null;
    let catchStop = false;
    if (times.length && portion === 'AM') {
      const last = times[times.length - 1];
      chosen = times.find((time) => now == null || now < time + (time === last ? STOP_CATCH_AFTER_MINUTES : 1)) ?? null;
      catchStop = chosen != null && chosen === last;
    } else if (times.length) {
      chosen = times.find((time) => now == null || now < time + 1) ?? null;
    }
    if (chosen != null) {
      open.push({ portion, minutes: chosen, scheduled: true, catch: catchStop });
      continue;
    }
    if (start == null && end == null) continue;
    if (now != null && end != null && now >= end) continue;
    if (now != null && end == null && start != null && now >= start + 120) continue;
    if (now != null && start != null && now >= start) {
      open.push({ portion, minutes: now, scheduled: false, catch: false });
      continue;
    }
    if (start != null) open.push({ portion, minutes: start, scheduled: false, catch: false });
  }
  if (!open.length) return empty;
  open.sort((a, b) => a.minutes - b.minutes || a.portion.localeCompare(b.portion));
  const next = open[0];
  const until = now == null ? null : next.minutes - now;
  const sort = until == null ? next.minutes : next.scheduled ? until : Math.max(until, 0);
  const window =
    next.scheduled && until != null && until <= STOP_WATCH_LEAD_MINUTES && until >= -STOP_CATCH_AFTER_MINUTES;
  const previous = previousSegmentSchool(note, next.portion);
  const target = previous?.school || '';
  const here = schoolFromZone(zones?.[previous?.portion] || '');
  const atLast = Boolean(target) && here.toLowerCase() === target.toLowerCase();
  const atEarlier = Boolean(here) && (previous?.schools || []).some((school) => school.toLowerCase() === here.toLowerCase() && school.toLowerCase() !== target.toLowerCase());
  const remembered = Boolean(item?.routeArrived) && clean(item?.routeSchool).toLowerCase() === target.toLowerCase();
  const end = previous ? minutesOf(clockOuts?.[previous.portion]) : null;
  const segmentOver = end != null && now != null && now >= end && !atEarlier;
  const waiting = Boolean(target) && !atLast && !remembered && !segmentOver;
  return {
    settled: false,
    portion: next.portion,
    minutes: next.scheduled ? next.minutes : null,
    until: sort,
    sort,
    watch: Boolean(window),
    mark: Boolean(next.catch && until != null && until <= 0 && until >= -STOP_CATCH_AFTER_MINUTES),
    scheduled: next.scheduled,
    waiting,
    callAfter: waiting ? target : '',
    previousSchool: target,
    previousPortion: previous?.portion || '',
  };
}

// Remember the bus reaching the last school of the segment before this student.
// Leaving that school does not put the row back down.
export function trackAbsenceRoute(item, { zone, previousSchool } = {}) {
  if (!item || absenceKind(item?.kind) === 'note') return item;
  const target = clean(previousSchool);
  if (!target) {
    if (!item.routeSchool && !item.routeArrived && item.routeLeftAt == null) return item;
    const next = { ...item };
    delete next.routeSchool;
    delete next.routeArrived;
    delete next.routeLeftAt;
    return next;
  }
  const here = schoolFromZone(zone);
  const arrived = Boolean(item.routeArrived) || here.toLowerCase() === target.toLowerCase();
  if (item.routeSchool === target && Boolean(item.routeArrived) === arrived && item.routeLeftAt == null) return item;
  const next = { ...item, routeSchool: target };
  delete next.routeLeftAt;
  if (arrived) next.routeArrived = true;
  else delete next.routeArrived;
  return next;
}

export function rankAbsenceRows(absences, contextFor) {
  return (absences || [])
    .filter((item) => absenceKind(item?.kind) !== 'note')
    .map((item) => {
      const context = typeof contextFor === 'function' ? contextFor(item) || {} : {};
      return { item, state: absenceStopState(item, context) };
    })
    .sort((a, b) => {
      if (a.state.settled !== b.state.settled) return a.state.settled ? 1 : -1;
      if (a.state.waiting !== b.state.waiting) return a.state.waiting ? 1 : -1;
      const aKey = a.state.sort == null ? Number.POSITIVE_INFINITY : a.state.sort;
      const bKey = b.state.sort == null ? Number.POSITIVE_INFINITY : b.state.sort;
      if (aKey !== bKey) return aKey - bKey;
      return String(a.item?.name || '').localeCompare(String(b.item?.name || '')) || compareRoutes(a.item?.route, b.item?.route);
    });
}

export function busIsStopped(speed) {
  const value = Number(speed);
  return Number.isFinite(value) && value <= 1;
}

export function shouldMarkAbsenceStop(state, speed) {
  return Boolean(state?.mark && busIsStopped(speed));
}

function portionNoteRecord(source, when) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return null;
  const kept = {};
  for (const part of absencePortions(when)) {
    const text = clean(source[part]);
    if (text) kept[part] = text;
  }
  return Object.keys(kept).length ? kept : null;
}

export function postAbsence(absences, { name, route, date, when, kind, until, addedAt, now = new Date(), portionNotes }) {
  const student = normalizeStudentName(name);
  const routeName = clean(route);
  const day = clean(date);
  const entry = absenceKind(kind);
  const stays = entry === 'note' && until === 'indefinitely';
  const portion =
    entry === 'note'
      ? noteWhenValue(when)
      : when == null || (typeof when !== 'object' && clean(when) === '')
        ? 'BOTH'
        : normalizeAbsenceWhen(when);
  if (!student || !routeName || !day) {
    throw new Error(entry === 'note' ? 'Write a note for a route.' : 'Choose a student on a route.');
  }
  if (!portion) throw new Error(entry === 'note' ? 'Choose AM, PM, mid day, or other.' : 'Choose AM, mid day, or PM.');
  const id = stays
    ? `indefinitely|note|${student.toLowerCase()}|${routeName.toLowerCase()}`
    : entry === 'note'
      ? `${day}|note|${student.toLowerCase()}|${routeName.toLowerCase()}`
      : `${day}|${student.toLowerCase()}|${routeName.toLowerCase()}`;
  const list = Array.isArray(absences) ? absences : [];
  const existing = list.find((item) => item.id === id);
  const next = list.filter((item) => item.id !== id);
  const record = { id, name: existing?.name || student, route: routeName, date: day, when: portion };
  if (entry === 'note') record.kind = 'note';
  if (stays) record.until = 'indefinitely';
  const stamp = existing?.addedAt || isoStamp(addedAt) || (existing ? '' : isoStamp(now));
  if (stamp) record.addedAt = stamp;
  if (entry !== 'note') {
    if (existing?.toldAt) record.toldAt = existing.toldAt;
    if (existing?.radioAt) record.radioAt = existing.radioAt;
    if (existing?.routeSchool) record.routeSchool = existing.routeSchool;
    if (existing?.routeArrived) record.routeArrived = true;
    if (existing?.contactedAt) record.contactedAt = existing.contactedAt;
    if (absenceAttempts(existing)) record.attempts = absenceAttempts(existing);
    if (Array.isArray(existing?.stopsMet) && existing.stopsMet.length) record.stopsMet = [...existing.stopsMet];
    const written = portionNotes !== undefined
      ? portionNoteRecord(portionNotes, portion)
      : portionNoteRecord(existing?.portionNotes, portion);
    if (written) record.portionNotes = written;
  }
  next.push(record);
  return next;
}

// A route note for today, for chosen calendar days, or every day from a start date on.
export function postRouteNote(absences, { name, route, when, span = 'today', dates = [], start = '' } = {}) {
  const mode = span === 'indefinitely' || span === 'calendar' ? span : 'today';
  if (mode === 'indefinitely') {
    return postAbsence(absences, { name, route, date: start, when, kind: 'note', until: 'indefinitely' });
  }
  return postAbsenceDays(absences, {
    name,
    route,
    dates: mode === 'today' ? [start] : dates,
    when,
    kind: 'note',
  });
}

// The same note on every chosen route. Each route keeps its own copy.
export function postRouteNotes(absences, fields = {}) {
  const names = [
    ...new Set((Array.isArray(fields.routes) ? fields.routes : [fields.route]).map((route) => clean(route)).filter(Boolean)),
  ];
  if (!names.length) throw new Error('Choose a route.');
  return names.reduce((list, route) => postRouteNote(list, { ...fields, route }), absences || []);
}

const ADMIN_NOTE_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const ADMIN_NOTE_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ADMIN_NOTE_PORTIONS = ['AM', 'MID', 'PM'];

function adminNotePortion(value) {
  const text = clean(value).toUpperCase();
  if (text === 'AM' || text === 'PM') return text;
  if (text === 'MID' || text === 'MIDDAY' || text === 'MID DAY') return 'MID';
  return '';
}

function adminNoteRoutes(routes) {
  const seen = new Set();
  const next = [];
  for (const row of Array.isArray(routes) ? routes : []) {
    const portion = adminNotePortion(row?.portion);
    const route = clean(row?.route);
    const bus = clean(row?.bus);
    if (!portion || seen.has(portion) || (!route && !bus)) continue;
    seen.add(portion);
    next.push({ portion, route, bus });
  }
  return ADMIN_NOTE_PORTIONS.filter((portion) => seen.has(portion)).map((portion) =>
    next.find((row) => row.portion === portion)
  );
}

function adminNoteDays(days) {
  return [...new Set((Array.isArray(days) ? days : []).map(absenceDay).filter(Boolean))].sort();
}

function adminNoteBody(value) {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .trim();
}

// Notes the office leaves for herself. They are not route notes and they do not go on the hallway.
export function normalizeAdminAbsenceNotes(notes) {
  if (!Array.isArray(notes)) return [];
  const next = [];
  const seen = new Set();
  for (const row of notes) {
    const name = normalizeStudentName(row?.name);
    const note = adminNoteBody(row?.note);
    const addedAt = isoStamp(row?.addedAt);
    const id = clean(row?.id);
    if (!name || !note || !addedAt || !id || seen.has(id)) continue;
    seen.add(id);
    next.push({
      id,
      name,
      note,
      routes: adminNoteRoutes(row?.routes),
      days: adminNoteDays(row?.days),
      studentId: Number(row?.studentId) > 0 ? Number(row.studentId) : 0,
      addedAt,
    });
  }
  next.sort((a, b) => Date.parse(b.addedAt) - Date.parse(a.addedAt) || a.name.localeCompare(b.name));
  return next;
}

export function recordAdminAbsenceNote(notes, { name, note, routes, days, studentId, now = new Date(), id } = {}) {
  const body = adminNoteBody(note);
  if (!body) return normalizeAdminAbsenceNotes(notes);
  const student = normalizeStudentName(name);
  if (!student) throw new Error('Choose a student before saving a note.');
  const stamp = isoStamp(now) || new Date().toISOString();
  const slug = student.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'student';
  const entry = {
    id: clean(id) || `admin-${stamp.replace(/[^0-9]/g, '')}-${slug}-${Math.random().toString(36).slice(2, 8)}`,
    name: student,
    note: body,
    routes,
    days,
    studentId,
    addedAt: stamp,
  };
  return normalizeAdminAbsenceNotes([entry, ...(Array.isArray(notes) ? notes : [])]);
}

export function removeAdminAbsenceNote(notes, id) {
  const key = clean(id);
  return normalizeAdminAbsenceNotes(notes).filter((item) => item.id !== key);
}

function adminNoteClock(addedAt) {
  const stamp = Date.parse(addedAt);
  if (!Number.isFinite(stamp)) return '';
  const added = new Date(stamp);
  return formatBoardClock(added.getHours() * 60 + added.getMinutes());
}

function adminNoteDayKey(addedAt) {
  const stamp = Date.parse(addedAt);
  if (!Number.isFinite(stamp)) return '';
  return boardDate(new Date(stamp));
}

function adminNoteHeading(day) {
  const [year, month, date] = day.split('-').map(Number);
  const written = new Date(year, month - 1, date);
  return `${ADMIN_NOTE_WEEKDAYS[written.getDay()]}, ${ADMIN_NOTE_MONTHS[month - 1]} ${date}, ${year}`;
}

function adminNoteDateText(day) {
  const [year, month, date] = day.split('-').map(Number);
  return `${ADMIN_NOTE_MONTHS[month - 1]} ${date}, ${year}`;
}

function adminNoteRouteText(routes) {
  return (routes || [])
    .map((row) => {
      const label = row.portion === 'MID' ? 'Midday' : row.portion;
      if (row.route && row.bus) return `${label} route ${row.route} (bus ${row.bus})`;
      if (row.route) return `${label} route ${row.route}`;
      return `${label} bus ${row.bus}`;
    })
    .join(' · ');
}

function adminNoteDaysText(days) {
  const labels = (days || []).map(adminNoteDateText);
  if (!labels.length) return '';
  if (labels.length === 1) return `Absent ${labels[0]}`;
  return `Absent ${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`;
}

// Newest day first, and newest note first inside that day. A search matches the student or the note.
export function adminAbsenceNotesMarkup(notes, { query = '' } = {}) {
  const needle = clean(query).toLowerCase();
  const rows = normalizeAdminAbsenceNotes(notes).filter((item) => {
    if (!needle) return true;
    return `${item.name} ${item.note}`.toLowerCase().includes(needle);
  });
  if (!rows.length) {
    return `<p class="board-empty">${needle ? 'No notes match that search.' : 'No admin notes yet.'}</p>`;
  }
  const groups = [];
  for (const item of rows) {
    const day = adminNoteDayKey(item.addedAt) || 'undated';
    const last = groups.at(-1);
    if (!last || last.day !== day) groups.push({ day, notes: [item] });
    else last.notes.push(item);
  }
  return groups
    .map((group) => {
      const heading = group.day === 'undated' ? 'Undated' : adminNoteHeading(group.day);
      const cards = group.notes
        .map((item) => {
          const where = adminNoteRouteText(item.routes);
          const when = adminNoteDaysText(item.days);
          return `<li class="board-admin-note-card"><div class="board-admin-note-top"><strong>${escapeHtml(item.name)}</strong><time>${escapeHtml(adminNoteClock(item.addedAt))}</time><button type="button" data-admin-note-delete="${escapeHtml(item.id)}">Remove</button></div>${where ? `<p class="board-admin-note-where">${escapeHtml(where)}</p>` : ''}${when ? `<p class="board-admin-note-days">${escapeHtml(when)}</p>` : ''}<p class="board-admin-note-body">${escapeHtml(item.note)}</p></li>`;
        })
        .join('');
      return `<section class="board-admin-day"><h3>${escapeHtml(heading)}</h3><ol class="board-admin-note-list">${cards}</ol></section>`;
    })
    .join('');
}

// A filled hallway for a browser that has not saved any route notes yet.
// Drivers are the people posted on these routes. The spare stays an example
// and is not a Routefinder substitution.
export function hallwayExamples(date) {
  const day = absenceDay(date) || boardDate();
  // Eighteen routes puts a full hallway window into two columns with shorter rows.
  const students = [
    ['Owen Price', '1', 'AM'],
    ['Lila Nguyen', '2', 'PM'],
    ['Samir Patel', '3', 'AM'],
    ['Elena Brooks', '4', 'AM'],
    ['Nora Blake', '5', 'PM'],
    ['Theo Ward', '6', 'AM'],
    ['Priya Shah', '7', 'PM'],
    ['Caleb Ortiz', '8', 'AM'],
    ['June Park', '9', 'PM'],
    ['Maya Chen', '10', 'ALL'],
    ['Jonah Hale', '12', 'PM'],
    ['Miles Grant', '13', 'AM'],
    ['Aisha Rahman', '14', 'PM'],
    ['Ben Cho', '16', 'AM'],
    ['Clara Voss', '17', 'PM'],
    ['Diego Alvarez', '18', 'AM'],
  ];
  let absences = [];
  for (const [name, route, when] of students) {
    absences = postAbsence(absences, { name, route, date: day, when });
  }
  absences = postRouteNote(absences, {
    name: 'Gate code is on the clipboard.',
    route: '11',
    when: 'AM',
    span: 'today',
    start: day,
  });
  const outOfService = addOutOfService([], {
    route: '15',
    usualBus: '47',
    spareBus: '38',
  });
  return { absences, outOfService };
}

// A full Dispatch Dash filled with made-up people. Nothing in this picture is a
// Routefinder account, a substitution, or a student on the real routes.
export function sampleBoardPreview(date = new Date()) {
  const now = minutesNow(date);
  const day = boardDate(date);
  const picture = hallwayExamples(day);
  let absences = postRouteNote(picture.absences, {
    name: 'Meet the substitute at the south doors.',
    route: '6',
    when: 'PM',
    span: 'today',
    start: day,
  });
  absences = postRouteNote(absences, {
    name: 'Wheelchair lift is slow. Allow extra time.',
    route: '9',
    when: 'AM',
    span: 'indefinitely',
    start: day,
  });
  const dayOn = (offset) => {
    const [year, month, date] = day.split('-').map(Number);
    return boardDate(new Date(year, month - 1, date + offset));
  };
  const period = (from, to = from) => [{ start: dayOn(from), end: dayOn(to) }];
  const example = (list, entry) => addOutOfService(list, { ...entry, note: `Example: ${entry.note}` });
  // A week of outs around today: earlier days, this morning, later today, and the days ahead.
  let outOfService = example([], {
    usualBus: '3',
    spareBus: '26',
    periods: period(-3, 3),
    note: 'out all week',
  });
  outOfService = example(outOfService, {
    route: '2',
    usualBus: '2',
    spareBus: '27',
    periods: period(-3),
    note: 'earlier this week',
  });
  outOfService = example(outOfService, {
    usualBus: '7',
    spareBus: '35',
    run: 'PM',
    periods: period(-2),
    note: 'afternoon two days ago',
  });
  outOfService = example(outOfService, {
    route: '9',
    usualBus: '9',
    spares: { AM: '34', MID: '28', PM: '30' },
    periods: period(-2),
    note: 'a different spare each part of the day',
  });
  outOfService = example(outOfService, {
    route: '5',
    usualBus: '5',
    spareBus: '37',
    periods: period(-1),
    note: 'flat tire yesterday',
  });
  outOfService = example(outOfService, {
    route: '4',
    usualBus: '8',
    spareBus: '39',
    run: 'AM',
    periods: period(-1),
    note: 'yesterday morning',
  });
  outOfService = example(outOfService, {
    route: '3',
    usualBus: '12',
    spareBus: '29',
    periods: period(-1, 1),
    note: 'brake light is out',
  });
  outOfService = example(outOfService, {
    route: '15',
    usualBus: '47',
    spareBus: '38',
    periods: period(0),
    note: 'in the shop today',
  });
  outOfService = example(outOfService, {
    route: '1',
    usualBus: '41',
    spareBus: '36',
    run: 'AM',
    periods: period(0),
    note: 'morning only',
  });
  outOfService = example(outOfService, {
    usualBus: '25',
    spareBus: '33',
    run: 'MID',
    periods: period(0),
    note: 'midday only',
  });
  outOfService = example(outOfService, {
    usualBus: '22',
    spareBus: '40',
    run: 'PM',
    periods: period(0),
    note: 'afternoon only',
  });
  outOfService = example(outOfService, {
    route: '16',
    usualBus: '60',
    spares: { AM: '31', MID: '60', PM: '32' },
    periods: period(0),
    note: 'morning and afternoon use different spares',
  });
  outOfService = example(outOfService, {
    usualBus: '19',
    spares: { AM: '', MID: '', PM: '' },
    periods: period(0),
    note: 'no spare assigned',
  });
  outOfService = example(outOfService, {
    route: '14',
    usualBus: '14',
    spareBus: '42',
    periods: period(1),
    note: 'goes out tomorrow',
  });
  outOfService = example(outOfService, {
    route: '17',
    usualBus: '17',
    spareBus: '44',
    run: 'AM',
    periods: period(1),
    note: 'tomorrow morning',
  });
  outOfService = example(outOfService, {
    route: '18',
    usualBus: '18',
    spareBus: '46',
    run: 'MID',
    periods: period(2),
    note: 'midday in two days',
  });
  outOfService = example(outOfService, {
    usualBus: '21',
    spareBus: '48',
    run: 'PM',
    periods: period(2),
    note: 'afternoon in two days',
  });
  outOfService = example(outOfService, {
    route: '6',
    usualBus: '6',
    spareBus: '50',
    periods: period(3),
    note: 'later this week',
  });
  const run = (route, bus, driver, piece, clockIn, clockOut, extra = {}) => ({
    route,
    bus,
    driver,
    run: piece,
    clockIn,
    clockOut,
    note: extra.note || 'LOW, SHS/BHS, LOW',
    poweredOnAt: extra.poweredOnAt ?? '',
    stops: extra.stops || [],
  });
  const amStop = [{ school: 'LOW', depart: '7:40' }];
  const pmStop = [{ school: 'BHS', depart: '15:05' }];
  const roster = [
    ['1', '41', 'Morgan Ellis', 'AM'],
    ['2', '42', 'Riley Chen', 'PM'],
    ['4', '44', 'Parker Diaz', 'AM'],
    ['5', '45', 'Nora Blake', 'PM'],
    ['6', '46', 'Theo Ward', 'AM'],
    ['7', '48', 'Priya Shah', 'PM'],
    ['8', '49', 'Casey Nguyen', 'AM'],
    ['9', '50', 'June Park', 'PM'],
    ['10', '51', 'Maya Chen', 'AM'],
    ['11', '52', 'Jonah Hale', 'AM'],
    ['13', '53', 'Miles Grant', 'AM'],
    ['14', '54', 'Aisha Rahman', 'PM'],
    ['16', '60', 'Ben Cho', 'AM'],
    ['17', '61', 'Clara Voss', 'PM'],
    ['18', '62', 'Diego Alvarez', 'AM'],
  ];
  const runs = roster.map(([route, bus, driver, piece]) =>
    run(
      route,
      bus,
      driver,
      piece,
      piece === 'AM' ? 6 * 60 + 20 : 14 * 60 + 10,
      piece === 'AM' ? 8 * 60 + 50 : 16 * 60 + 20,
      {
        poweredOnAt: piece === 'AM' && route !== '4' ? 6 * 60 + 24 : '',
        stops: piece === 'AM' ? amStop : pmStop,
      }
    )
  );
  runs.push(
    run('4', '44', 'Noah Ellis', 'PM', 14 * 60 + 10, 16 * 60 + 20, {
      stops: pmStop,
    })
  );
  runs.push(
    run('3', '12', 'Samir Patel', 'AM', 6 * 60 + 25, 8 * 60 + 55, {
      poweredOnAt: 6 * 60 + 28,
      stops: amStop,
    })
  );
  runs.push(
    run('15', '47', 'Hannah Brooks', 'AM', 6 * 60 + 30, 9 * 60, {
      stops: amStop,
    })
  );
  runs.push(
    run('21', '55', 'Avery Cole', 'MID', now - 40, now + 70, {
      note: 'MD SHS',
    })
  );
  runs.push(
    run('22', '56', 'Robin Hale', 'MID', now - 35, now + 80, {
      note: 'MD SHS',
      poweredOnAt: now - 30,
    })
  );
  runs.push(
    run('23', '57', 'Jules Park', 'MID', now - 2, now + 90, {
      note: 'MD KMS',
    })
  );
  runs.push(
    run('24', '58', 'Quinn Brooks', 'MID', now - 55, now + 40, {
      note: 'MD BHS',
      poweredOnAt: now - 50,
    })
  );
  const announcementTypes = defaultAnnouncementTypes();
  const typeId = (name) => announcementTypes.find((item) => item.name === name)?.id || '';
  const postedAt = (seconds) => new Date(date.getTime() + seconds * 1000);
  let announcements = postAnnouncement(
    [],
    { text: 'Accident on I-5 North.', typeId: typeId('Traffic') },
    postedAt(0)
  );
  announcements = postAnnouncement(
    announcements,
    { text: 'The gate code has changed to 7111.', typeId: typeId('Yard') },
    postedAt(1)
  );
  announcements = postAnnouncement(
    announcements,
    { text: 'Clock in 10 minutes early for icy windows.', typeId: typeId('Weather') },
    postedAt(2)
  );
  const visit = (route, piece, bus) => yardDepartureKey({ route, run: piece, bus });
  const owed = visit('21', 'MID', '55');
  const checked = visit('24', 'MID', '58');
  return {
    absences,
    runs,
    outOfService,
    announcements,
    announcementTypes,
    darkAlert: {
      graceMinutes: 5,
      flash: true,
      noise: false,
      popup: true,
      noiseEvery: DEFAULT_NOISE_EVERY,
      noiseSound: DEFAULT_NOISE_SOUND,
      cover: true,
      midAt: '09:30',
      pmAt: '13:00',
      earlyMidAt: '',
      earlyPmAt: '11:00',
      activityLog: false,
    },
    studentAlert: {
      graceMinutes: 10,
      flash: true,
      noise: false,
      popup: true,
      noiseEvery: DEFAULT_NOISE_EVERY,
      noiseSound: 'chime',
      cover: true,
    },
    schoolVisitKeys: [owed, checked],
    studentVisitKeys: [owed, checked],
    studentDepartureKeys: [owed, checked],
    studentReturns: [
      { key: owed, at: now - 30, firm: true },
      { key: checked, at: now - 20, firm: true },
    ],
    zones: [
      { fleet: '55', zone: 'Transportation', speed: 0 },
      { fleet: '56', zone: 'Sehome', speed: 8 },
      { fleet: '57', zone: 'Transportation', speed: 0 },
      { fleet: '58', zone: 'Transportation', speed: 0 },
      { fleet: '29', zone: 'Transportation', speed: 0 },
      { fleet: '38', zone: 'Lowell', speed: 22 },
    ],
    inspections: [{ fleet: '58', verified: true, label: 'Student Check', studentZone: { endAt: now - 8 } }],
  };
}

// A short radio queue for the sample board. The label is the last school on the
// segment before the student's. A bus at that school is already a call.
export function radioQueueSandbox(date = new Date()) {
  const now = minutesNow(date);
  const day = boardDate(date);
  const at = (offset) => Math.min(23 * 60 + 59, Math.max(0, now + offset));
  const people = [
    {
      name: 'Imani Brooks',
      route: '31',
      when: 'MID',
      driver: 'Ada Lovelace',
      bus: '71',
      speed: 0,
      zone: 'Lowell',
      note: 'AW, LOW/MD KMS/BHS',
      pieces: [
        { run: 'AM', clockIn: -80, clockOut: -5, stop: -40 },
        { run: 'MID', clockIn: -12, clockOut: 48, stop: 4 },
      ],
    },
    {
      name: 'Nora Diaz',
      route: '33',
      when: 'PM',
      driver: 'Katherine Johnson',
      bus: '73',
      speed: 22,
      zone: 'Alabama St',
      note: 'SL, SHS/BHS',
      pieces: [
        { run: 'AM', clockIn: -120, clockOut: -30, stop: -70 },
        { run: 'PM', clockIn: -8, clockOut: 55, stop: 16 },
      ],
    },
    {
      name: 'Leo Park',
      route: '32',
      when: 'MID',
      driver: 'Grace Hopper',
      bus: '72',
      speed: 0,
      zone: 'Alderwood',
      note: 'AW, LOW/BHS',
      pieces: [
        { run: 'AM', clockIn: -40, clockOut: 25, stop: -10 },
        { run: 'MID', clockIn: 20, clockOut: 70, stop: 40 },
      ],
    },
    {
      name: 'Samir Cole',
      route: '34',
      when: 'PM',
      driver: 'Alan Turing',
      bus: '74',
      speed: 0,
      zone: 'Transportation',
      note: 'GEN, KMS/BHS',
      pieces: [
        { run: 'AM', clockIn: -20, clockOut: 15, stop: 5 },
        { run: 'PM', clockIn: 40, clockOut: 100, stop: 55 },
      ],
    },
    {
      name: 'June Alvarez',
      route: '35',
      when: 'PM',
      driver: 'Margaret Hamilton',
      bus: '75',
      speed: 0,
      zone: 'Sunnyland',
      note: 'SL, SHS/BHS',
      pieces: [
        { run: 'AM', clockIn: -15, clockOut: 30, stop: 10 },
        { run: 'PM', clockIn: 70, clockOut: 140, stop: 90 },
      ],
    },
    {
      name: 'Owen Price',
      route: '36',
      when: 'AM',
      driver: 'Edsger Dijkstra',
      bus: '76',
      speed: 0,
      zone: 'Transportation',
      note: 'AW, LOW/BHS',
      pieces: [{ run: 'AM', clockIn: -100, clockOut: -25, stop: -80 }],
    },
  ];
  let absences = [];
  const runs = [];
  const zones = [];
  for (const person of people) {
    absences = postAbsence(absences, {
      name: person.name,
      route: person.route,
      date: day,
      when: person.when,
      now: date,
    });
    for (const piece of person.pieces) {
      runs.push({
        route: person.route,
        bus: person.bus,
        driver: person.driver,
        run: piece.run,
        clockIn: at(piece.clockIn),
        clockOut: at(piece.clockOut),
        note: person.note || '',
        poweredOnAt: '',
        stops: [{ school: 'LOW', depart: at(piece.stop) }],
      });
    }
    zones.push({ fleet: person.bus, zone: person.zone || '', speed: person.speed });
  }
  return { absences, runs, zones };
}

export function removeAbsence(absences, id) {
  return (absences || []).filter((item) => item.id !== id);
}

// Take a name off one part of the day. The other parts of that absence stay up.
export function removeAbsencePortion(absences, { name, route, portion, kind }) {
  const student = normalizeStudentName(name).toLowerCase();
  const key = routeKey(route);
  const note = absenceKind(kind) === 'note';
  const side = (note ? noteWhenParts(portion) : absencePortions(portion))[0];
  if (!student || !key || !side) return absences || [];
  return (absences || []).flatMap((item) => {
    const same = sameAbsencePerson(item, name, route, kind);
    if (!same) return [item];
    const noted = absenceKind(item?.kind) === 'note';
    const held = noted ? noteWhenParts(item?.when) : absencePortions(item?.when);
    const left = (held.length ? held : noted ? [] : ['AM', 'PM']).filter((part) => part !== side);
    if (!left.length) return [];
    return [{ ...item, when: noted ? noteWhenValue(left) : absenceWhenValue(left) }];
  });
}

function noteCoversDate(item, date) {
  if (item?.until !== 'indefinitely' || absenceKind(item?.kind) !== 'note') return item?.date === date;
  const start = absenceDay(item?.date);
  return Boolean(start) && start <= date;
}

export function absencesForDate(absences, date) {
  return (absences || [])
    .filter((item) => noteCoversDate(item, date))
    .sort((a, b) => a.name.localeCompare(b.name) || a.route.localeCompare(b.route, undefined, { numeric: true }));
}

function routeLabel(route) {
  return clean(route).replace(/\s+/g, ' ');
}

function routeKey(route) {
  return routeLabel(route).toLowerCase();
}

function compareRoutes(a, b) {
  return routeLabel(a).localeCompare(routeLabel(b), undefined, { numeric: true, sensitivity: 'base' });
}

// SPED route numbers begin with "S-". The yard also files them as "S 01" and "S1".
// A school code that merely starts with S, such as SHS, is not a route number.
export function isSpedRoute(route) {
  return /^s(?:-|\s+\d|\d)/i.test(routeLabel(route));
}

function routeNameOf(route) {
  if (typeof route === 'string') return routeLabel(route);
  return routeLabel(route?.name ?? route?.route);
}

function routeOrdinal(route) {
  const match = routeLabel(route).match(/(\d+)\s*$/);
  if (!match) return null;
  const number = Number(match[1]);
  return Number.isFinite(number) ? number : null;
}

function compareAbsentRoutes(a, b) {
  const aNumber = routeOrdinal(a);
  const bNumber = routeOrdinal(b);
  if (aNumber != null && bNumber != null && aNumber !== bNumber) return aNumber - bNumber;
  if (aNumber != null && bNumber == null) return -1;
  if (aNumber == null && bNumber != null) return 1;
  return compareRoutes(a, b);
}

// The board shows the route's numerals. "S 01" and "S-01" both read as 01.
export function absentRouteNumber(route) {
  const label = routeLabel(route);
  const sped = label.match(/^s(?:-|\s+)?(\d+)$/i);
  if (sped) return sped[1];
  return label;
}

// Twenty-four light colors, one per route number. Neighbors down a column and across
// the two columns sit in different families, and a route keeps its color forever.
const ABSENT_ROUTE_PAINT = [
  ['#d7f5df', '#5eae78'],
  ['#d7e4fb', '#5e86c4'],
  ['#fbf3d4', '#c2ae5a'],
  ['#f8d7ea', '#c45e96'],
  ['#d7f6f2', '#4eaea0'],
  ['#fde2d4', '#d4845e'],
  ['#e4dcfb', '#8a74c4'],
  ['#f7f0c8', '#c2ae4e'],
  ['#f8d7d7', '#c45e5e'],
  ['#e5f6d4', '#78b44e'],
  ['#dce7f8', '#6e8ec4'],
  ['#fbe8d4', '#c49a5e'],
  ['#eadcf8', '#a06ec4'],
  ['#d4f3e4', '#4eae78'],
  ['#f8e0d4', '#c4845e'],
  ['#d7eef8', '#5e9ec4'],
  ['#f8f0d4', '#c4b45e'],
  ['#f3d7e8', '#c45e8a'],
  ['#d7f5ea', '#4eae96'],
  ['#e8dcf8', '#946ec4'],
  ['#f8e8d4', '#c4a46e'],
  ['#d7f8e0', '#5ec47a'],
  ['#f8dce4', '#c46e88'],
  ['#dceaf8', '#5e96c4'],
];

function absentRoutePaintIndex(route) {
  const ordinal = routeOrdinal(route);
  if (ordinal != null) return (ordinal - 1) % ABSENT_ROUTE_PAINT.length;
  let seed = 0;
  for (const char of routeLabel(route).toLowerCase()) seed = (seed * 33 + char.charCodeAt(0)) % ABSENT_ROUTE_PAINT.length;
  return seed;
}

export function absentRouteColor(route) {
  return ABSENT_ROUTE_PAINT[absentRoutePaintIndex(route)][0];
}

export function absentRouteBorder(route) {
  return ABSENT_ROUTE_PAINT[absentRoutePaintIndex(route)][1];
}

function sameNumber(left, right) {
  const a = clean(left).replace(/^0+/, '') || '0';
  const b = clean(right).replace(/^0+/, '') || '0';
  return a.toLowerCase() === b.toLowerCase();
}

export function matchBoardRoute(routes, typed) {
  const text = routeLabel(typed);
  if (!text) return '';
  const names = (routes || []).map(routeNameOf).filter(Boolean);
  const exact = names.find((name) => name.toLowerCase() === text.toLowerCase());
  if (exact) return exact;
  const ordinal = routeOrdinal(text.replace(/^s(?:-|\s+)?/i, '')) ?? routeOrdinal(text);
  if (ordinal == null) return '';
  const hits = names.filter((name) => routeOrdinal(name) === ordinal);
  const sped = hits.filter((name) => isSpedRoute(name));
  if (sped.length === 1) return sped[0];
  if (hits.length === 1) return hits[0];
  return '';
}

function postsForBus(routes, buses, typed, portions) {
  const hits = (buses || []).filter((row) => sameNumber(row?.bus, typed) && clean(row?.route));
  if (!hits.length) throw new Error('That bus is not on a route.');
  const wants = absencePortions(portions);
  const unique = (rows) => [
    ...new Set(rows.map((row) => matchBoardRoute(routes, row.route) || routeLabel(row.route))),
  ];
  const named = (row) => (row ? matchBoardRoute(routes, row.route) || routeLabel(row.route) : '');
  const byRoute = new Map();
  const add = (route, portion) => {
    const key = routeKey(route);
    if (!key) return;
    let post = byRoute.get(key);
    if (!post) {
      post = { route, portions: [] };
      byRoute.set(key, post);
    }
    if (!post.portions.includes(portion)) post.portions.push(portion);
  };
  const morningAndAfternoon = wants.length === 2 && wants[0] === 'AM' && wants[1] === 'PM';
  if (morningAndAfternoon) {
    const names = unique(hits);
    if (names.length === 1) return [{ route: names[0], when: 'BOTH' }];
    const am = hits.find((row) => clean(row.run).toUpperCase() === 'AM');
    const pm = hits.find((row) => clean(row.run).toUpperCase() === 'PM');
    if (am) add(named(am), 'AM');
    if (pm) add(named(pm), 'PM');
    if (!byRoute.size) throw new Error('That bus is on more than one route. Type the route number.');
    return [...byRoute.values()].map((post) => ({ route: post.route, when: absenceWhenValue(post.portions) }));
  }
  for (const portion of wants) {
    const runHits = hits.filter((row) => {
      const run = clean(row.run).toUpperCase();
      return run === portion || !run;
    });
    const names = unique(runHits);
    if (names.length === 1) add(names[0], portion);
    else if (!names.length) throw new Error(`That bus is not on a ${portionLabel(portion)} route.`);
    else throw new Error(`That bus is not on one ${portionLabel(portion)} route. Type the route number.`);
  }
  return [...byRoute.values()].map((post) => ({ route: post.route, when: absenceWhenValue(post.portions) }));
}

function busNumberKey(bus) {
  return clean(bus).replace(/^0+/, '') || '0';
}

// A typed "5" can mean the catalog route "S 05". A stored regular "1" is not "S 01".
function sameAbsenceRoute(routes, typed, stored) {
  const typedLabel = routeLabel(typed);
  const storedLabel = routeLabel(stored);
  if (!typedLabel || !storedLabel) return false;
  if (routeKey(typedLabel) === routeKey(storedLabel)) return true;
  const typedOrdinal = routeOrdinal(typedLabel);
  const storedOrdinal = routeOrdinal(storedLabel);
  if (
    isSpedRoute(typedLabel) === isSpedRoute(storedLabel) &&
    typedOrdinal != null &&
    typedOrdinal === storedOrdinal
  ) {
    return true;
  }
  const canonical = matchBoardRoute(routes, typedLabel);
  const storedCanonical = matchBoardRoute(routes, storedLabel);
  if (!canonical || !storedCanonical || routeKey(canonical) !== routeKey(storedCanonical)) return false;
  return routeKey(storedLabel) === routeKey(canonical);
}

// The bus that runs this route, when every run uses that same bus.
export function pairedAbsenceBus(routes, buses, route) {
  if (!routeLabel(route)) return '';
  const found = [];
  const seen = new Set();
  for (const row of buses || []) {
    const bus = clean(row?.bus);
    if (!bus || !sameAbsenceRoute(routes, route, row?.route)) continue;
    const key = busNumberKey(bus);
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(bus);
  }
  return found.length === 1 ? found[0] : '';
}

// The route written on this bus, when that bus is posted on one route.
export function pairedAbsenceRoute(routes, buses, bus) {
  const typed = clean(bus);
  if (!typed) return '';
  const names = [];
  for (const row of buses || []) {
    if (!sameNumber(row?.bus, typed)) continue;
    const route = routeLabel(row?.route);
    if (!route || names.some((name) => routeKey(name) === routeKey(route))) continue;
    names.push(route);
  }
  return names.length === 1 ? names[0] : '';
}

// Route and bus are separate. A route number posts on that route.
// A bus number is translated to the route that bus is running.
export function resolveAbsenceRoute(routes, buses, input, when) {
  const portions = absencePortions(when);
  if (!portions.length) throw new Error('Choose AM, mid day, or PM.');
  const source = input && typeof input === 'object' ? input : {};
  const routeTyped = routeLabel(source.route);
  const busTyped = clean(source.bus);
  if (!routeTyped && !busTyped) throw new Error('Type a route number or a bus number.');
  const storedRoute = (buses || [])
    .map((row) => routeLabel(row?.route))
    .find((stored) => stored && routeKey(stored) === routeKey(routeTyped));
  const fromRoute = routeTyped ? storedRoute || matchBoardRoute(routes, routeTyped) : '';
  if (routeTyped && !fromRoute) throw new Error('That route is not on the board.');
  if (!busTyped) return [{ route: fromRoute, when: absenceWhenValue(portions) }];
  const busOnRoute = (buses || []).some((row) => {
    if (!sameNumber(row?.bus, busTyped) || routeKey(row?.route) !== routeKey(fromRoute)) return false;
    const run = clean(row?.run).toUpperCase();
    return !run || portions.includes(run);
  });
  if (routeTyped && busOnRoute) return [{ route: fromRoute, when: absenceWhenValue(portions) }];
  const fromBus = postsForBus(routes, buses, busTyped, portions);
  if (!routeTyped) return fromBus;
  const agrees = fromBus.some((post) => routeKey(post.route) === routeKey(fromRoute));
  if (!agrees) throw new Error('That bus is not on that route.');
  return [{ route: fromRoute, when: absenceWhenValue(portions) }];
}

// Each part of the day carries its own bus or route. Parts that land on one route are combined.
export function absencePortionPosts(routes, buses, rows, when) {
  const wanted = absencePortions(when);
  if (!wanted.length) throw new Error('Choose AM, mid day, or PM.');
  const byPortion = new Map();
  for (const row of rows || []) {
    const portion = absencePortions(row?.portion)[0];
    if (portion) byPortion.set(portion, row);
  }
  const grouped = new Map();
  for (const portion of wanted) {
    const row = byPortion.get(portion);
    const route = routeLabel(row?.route);
    const bus = clean(row?.bus);
    if (!route && !bus) throw new Error(`Choose a bus or route for ${portionLabel(portion)}.`);
    const posts = resolveAbsenceRoute(routes, buses, { route, bus }, portion);
    for (const post of posts) {
      const parts = grouped.get(post.route) || [];
      for (const part of absencePortions(post.when)) {
        if (!parts.includes(part)) parts.push(part);
      }
      grouped.set(post.route, parts);
    }
  }
  return [...grouped.entries()].map(([route, parts]) => ({ route, when: absenceWhenValue(parts) }));
}

function storedAbsenceWhen(item) {
  if (absenceKind(item?.kind) === 'note') {
    const noted = noteWhenValue(item?.when);
    if (noted) return noted;
  }
  return normalizeAbsenceWhen(item?.when) || 'BOTH';
}

// A route appears when it has an absent student or another note. The list is numerical.
export function absentRouteGroups(absences) {
  const byRoute = new Map();
  for (const item of absences || []) {
    const route = routeNameOf(item?.route);
    const name = normalizeStudentName(item?.name);
    if (!route || !name) continue;
    const key = routeKey(route);
    let group = byRoute.get(key);
    if (!group) {
      group = { route, sped: isSpedRoute(route), students: [] };
      byRoute.set(key, group);
    }
    const when = storedAbsenceWhen(item);
    const portionNotes = portionNoteRecord(item?.portionNotes, when);
    group.students.push({
      id: item.id,
      name,
      route: group.route,
      when,
      kind: absenceKind(item?.kind),
      until: item?.until === 'indefinitely' ? 'indefinitely' : '',
      ...(portionNotes ? { portionNotes } : {}),
    });
  }

  for (const group of byRoute.values()) {
    group.students.sort((a, b) => {
      const notes = (a.kind === 'note' ? 1 : 0) - (b.kind === 'note' ? 1 : 0);
      if (notes) return notes;
      return a.name.localeCompare(b.name);
    });
  }
  return [...byRoute.values()].sort((a, b) => compareAbsentRoutes(a.route, b.route));
}

function sameBoardRoute(left, right) {
  if (routeKey(left) === routeKey(right)) return true;
  if (!routeLabel(left) || !routeLabel(right)) return false;
  return absentRouteNumber(left) === absentRouteNumber(right) && isSpedRoute(left) === isSpedRoute(right);
}

// An out-of-service bus joins the route pill that is already up. A route with
// no absent student still gets a pill so the driver sees the bus is out.
function groupsWithOutOfService(groups, alerts) {
  const next = (groups || []).map((group) => ({ ...group, alerts: [] }));
  for (const alert of alerts || []) {
    const route = routeNameOf(alert?.route);
    const bus = clean(alert?.bus);
    if (!route || !bus) continue;
    let group = next.find((item) => sameBoardRoute(item.route, route));
    if (!group) {
      group = { route, sped: isSpedRoute(route), students: [], alerts: [] };
      next.push(group);
    }
    const note = clean(alert?.note);
    const portions = Array.isArray(alert?.portions) ? alert.portions : [];
    const existing = group.alerts.find((item) => busKey(item.bus) === busKey(bus));
    if (existing) {
      if (!existing.note && note) existing.note = note;
      const seen = new Set((existing.portions || []).map((part) => part.id));
      existing.portions = existing.portions || [];
      for (const part of portions) {
        if (!part?.id || seen.has(part.id)) continue;
        existing.portions.push(part);
        seen.add(part.id);
      }
      continue;
    }
    group.alerts.push({ bus, note, portions });
  }
  for (const group of next) {
    group.alerts.sort((a, b) => clean(a.bus).localeCompare(clean(b.bus), undefined, { numeric: true }));
  }
  return next.sort((a, b) => compareAbsentRoutes(a.route, b.route));
}

// Routes with a note or an out-of-service bus read left to right, then down.
// A positive columnCount is the hallway layout. The office board stays at two columns.
export function absentColumns(absences, routes, alerts = [], columnCount = 0) {
  const groups = groupsWithOutOfService(absentRouteGroups(absences, routes), alerts);
  if (!groups.length) return { columns: [], lines: 0 };
  const chosen =
    Number.isInteger(columnCount) && columnCount > 0
      ? Math.min(groups.length, columnCount)
      : groups.length === 1
        ? 1
        : 2;
  const columns = Array.from({ length: chosen }, (_, index) => ({
    routes: groups.filter((_, routeIndex) => routeIndex % chosen === index),
  }));
  const lines = Math.max(...columns.map((column) => column.routes.length));
  return { columns, lines };
}

// The office board is equal square tiles on a grid. A tile can be dragged to
// another cell. The others shift into the open cells, so two tiles never overlap.
export const OFFICE_PANE_IDS = ['absent', 'notes', 'announcements', 'available'];
export const OFFICE_TILE_IDS = [
  'hallway',
  'absent',
  'oos',
  'announcements',
  'notes',
  'dark',
  'student',
  'available',
];

const OFFICE_PANE_MIN = { w: 240, h: 160 };

export function officePaneFocus(search) {
  const value = new URLSearchParams(String(search || '').replace(/^\?/, '')).get('pane') || '';
  return OFFICE_PANE_IDS.includes(value) ? value : '';
}

function tileLines(values) {
  const items = [];
  const seen = new Set();
  for (const value of values || []) {
    const text = clean(value).replace(/\s+/g, ' ');
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    items.push(text);
  }
  return items;
}

function driverTileName(row) {
  const name = clean(row?.driver);
  if (name && name.toUpperCase() !== 'OPEN') return name;
  const route = clean(row?.route);
  return route ? `Open · ${route}` : 'Open';
}

// Buses whose out-of-service tag is in effect on this date. One number per bus.
export function outOfServiceBusesOn(rows, date) {
  const seen = new Set();
  const buses = [];
  for (const row of rows || []) {
    if (!outOfServiceActiveOn(row, date)) continue;
    const bus = clean(row?.usualBus);
    const key = bus.toLowerCase();
    if (!bus || seen.has(key)) continue;
    seen.add(key);
    buses.push(bus);
  }
  return buses;
}

// The short list each Dispatch Dash square can show before the app is opened.
export function dispatchTileCopy({
  students = [],
  notes = [],
  announcements = [],
  drivers = [],
  buses = [],
  darkRoutes = [],
  darkChecking = false,
  studentRoutes = [],
} = {}) {
  const studentRows = (students || []).filter((row) => clean(row?.name) || clean(row?.route));
  const noteRows = [...(notes || [])].sort((a, b) => String(b?.addedAt || '').localeCompare(String(a?.addedAt || '')));
  const posts = [...(announcements || [])].sort((a, b) => String(b?.addedAt || '').localeCompare(String(a?.addedAt || '')));
  return {
    absent: {
      lines: tileLines(studentRows.map((row) => clean(row.name) || clean(row.route))),
      empty: 'No one is out',
    },
    notes: {
      lines: tileLines(noteRows.map((row) => row?.name)),
      empty: 'No route notes',
    },
    announcements: {
      lines: tileLines(posts.map((row) => row?.text)),
      empty: 'Nothing posted',
    },
    available: {
      lines: tileLines((drivers || []).map(driverTileName)),
      empty: 'No one is free',
    },
    oos: {
      lines: tileLines(buses),
      empty: 'Every bus is in',
    },
    dark: {
      lines: tileLines(darkRoutes),
      // A route still waiting on Zonar is "Checking Power On", not powered on.
      empty: darkChecking ? 'Checking Power On' : 'All powered on',
    },
    student: {
      lines: tileLines(studentRoutes),
      empty: 'None waiting',
    },
  };
}

// The column count is whichever grid gives every tile the largest square that still fits.
export function officeTileGrid(width, height, count = OFFICE_TILE_IDS.length, gap = 12) {
  const canvasW = Math.max(0, Number(width) || 0);
  const canvasH = Math.max(0, Number(height) || 0);
  const tiles = Math.max(1, Math.floor(Number(count) || 1));
  let best = { size: 0, cols: 1 };
  for (let cols = 1; cols <= tiles; cols += 1) {
    const rows = Math.ceil(tiles / cols);
    const size = Math.floor(
      Math.min((canvasW - gap * (cols + 1)) / cols, (canvasH - gap * (rows + 1)) / rows)
    );
    if (size > best.size) best = { size: Math.max(0, size), cols };
  }
  return best;
}

export function normalizeOfficeTileOrder(order) {
  const seen = new Set();
  const ids = [];
  for (const id of order || []) {
    if (!OFFICE_TILE_IDS.includes(id) || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  for (const id of OFFICE_TILE_IDS) {
    if (!seen.has(id)) ids.push(id);
  }
  return ids;
}

export function layoutOfficeTiles(order, width, height, gap = 12) {
  const ids = normalizeOfficeTileOrder(order);
  const { size, cols } = officeTileGrid(width, height, ids.length, gap);
  const out = {};
  ids.forEach((id, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    out[id] = {
      x: gap + col * (size + gap),
      y: gap + row * (size + gap),
      w: size,
      h: size,
    };
  });
  return out;
}

export function defaultOfficePanes(width, height, gap = 12) {
  return layoutOfficeTiles(OFFICE_TILE_IDS, width, height, gap);
}

// The cell under a point. The line between cells runs through the middle of the gutter.
export function officeTileIndexAt(x, y, width, height, count = OFFICE_TILE_IDS.length, gap = 12) {
  const tiles = Math.max(1, Math.floor(Number(count) || 1));
  const { size, cols } = officeTileGrid(width, height, tiles, gap);
  const pitch = size + gap;
  if (!(pitch > 0)) return 0;
  const rows = Math.ceil(tiles / cols);
  const px = Number(x);
  const py = Number(y);
  const safeX = Number.isFinite(px) ? px : 0;
  const safeY = Number.isFinite(py) ? py : 0;
  const col = Math.min(cols - 1, Math.max(0, Math.floor((safeX - gap / 2) / pitch)));
  const row = Math.min(rows - 1, Math.max(0, Math.floor((safeY - gap / 2) / pitch)));
  return Math.min(tiles - 1, row * cols + col);
}

// Pull one tile out and set it down at a cell. The tiles between those cells shift over.
export function moveOfficeTile(order, id, toIndex) {
  const ids = normalizeOfficeTileOrder(order);
  const from = ids.indexOf(id);
  if (from < 0) return ids;
  const raw = Math.round(Number(toIndex));
  const to = Math.max(0, Math.min(ids.length - 1, Number.isFinite(raw) ? raw : from));
  if (from === to) return ids;
  const next = ids.slice();
  next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}

// A saved free-form layout becomes a reading order, then the grid packs it without overlaps.
export function officeTileOrderFromFractions(fractions) {
  const placed = [];
  for (const id of OFFICE_TILE_IDS) {
    const part = fractions?.[id];
    const x = Number(part?.x);
    const y = Number(part?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    placed.push({ id, x, y });
  }
  placed.sort((a, b) => a.y - b.y || a.x - b.x || OFFICE_TILE_IDS.indexOf(a.id) - OFFICE_TILE_IDS.indexOf(b.id));
  return normalizeOfficeTileOrder(placed.map((item) => item.id));
}

// A tile stays square. Only its top-left corner moves, and it stays on the board.
export function placeOfficeTile(pane, width, height, size) {
  const canvasW = Math.max(0, Number(width) || 0);
  const canvasH = Math.max(0, Number(height) || 0);
  const wanted = Math.max(0, Number(size) || 0);
  const side = Math.floor(Math.min(wanted, canvasW || wanted, canvasH || wanted));
  const x = Math.min(Math.max(0, canvasW - side), Math.max(0, Number(pane?.x) || 0));
  const y = Math.min(Math.max(0, canvasH - side), Math.max(0, Number(pane?.y) || 0));
  return { x, y, w: side, h: side };
}

export function clampOfficePane(pane, width, height, min = OFFICE_PANE_MIN) {
  const canvasW = Math.max(0, Number(width) || 0);
  const canvasH = Math.max(0, Number(height) || 0);
  const minW = Math.min(min.w, canvasW || min.w);
  const minH = Math.min(min.h, canvasH || min.h);
  const w = Math.min(canvasW || minW, Math.max(minW, Number(pane?.w) || minW));
  const h = Math.min(canvasH || minH, Math.max(minH, Number(pane?.h) || minH));
  const x = Math.min(Math.max(0, canvasW - w), Math.max(0, Number(pane?.x) || 0));
  const y = Math.min(Math.max(0, canvasH - h), Math.max(0, Number(pane?.y) || 0));
  return { x, y, w, h };
}

// Keep the top-left corner put. Growth stops at the edge of the board.
export function resizeOfficePane(pane, nextW, nextH, width, height, min = OFFICE_PANE_MIN) {
  const canvasW = Math.max(0, Number(width) || 0);
  const canvasH = Math.max(0, Number(height) || 0);
  const minW = Math.min(min.w, Math.max(0, canvasW - (Number(pane?.x) || 0)) || min.w);
  const minH = Math.min(min.h, Math.max(0, canvasH - (Number(pane?.y) || 0)) || min.h);
  const maxW = Math.max(minW, canvasW - (Number(pane?.x) || 0));
  const maxH = Math.max(minH, canvasH - (Number(pane?.y) || 0));
  return {
    x: Number(pane?.x) || 0,
    y: Number(pane?.y) || 0,
    w: Math.min(maxW, Math.max(minW, Number(nextW) || minW)),
    h: Math.min(maxH, Math.max(minH, Number(nextH) || minH)),
  };
}

// Move one or more edges. n, s, e, w, and the four corners. The opposite corner stays put.
export function resizeOfficePaneBy(pane, edge, dx, dy, width, height, min = OFFICE_PANE_MIN) {
  const canvasW = Math.max(0, Number(width) || 0);
  const canvasH = Math.max(0, Number(height) || 0);
  let x = Number(pane?.x) || 0;
  let y = Number(pane?.y) || 0;
  let w = Number(pane?.w) || 0;
  let h = Number(pane?.h) || 0;
  const sides = String(edge || '');
  if (sides.includes('e')) {
    const minW = Math.min(min.w, Math.max(1, canvasW - x));
    w = Math.min(Math.max(minW, canvasW - x), Math.max(minW, w + dx));
  }
  if (sides.includes('s')) {
    const minH = Math.min(min.h, Math.max(1, canvasH - y));
    h = Math.min(Math.max(minH, canvasH - y), Math.max(minH, h + dy));
  }
  if (sides.includes('w')) {
    const right = x + w;
    const minW = Math.min(min.w, Math.max(1, right));
    const nextX = Math.min(Math.max(0, right - minW), Math.max(0, x + dx));
    x = nextX;
    w = right - nextX;
  }
  if (sides.includes('n')) {
    const bottom = y + h;
    const minH = Math.min(min.h, Math.max(1, bottom));
    const nextY = Math.min(Math.max(0, bottom - minH), Math.max(0, y + dy));
    y = nextY;
    h = bottom - nextY;
  }
  return { x, y, w, h };
}

export function moveOfficePane(pane, x, y, width, height) {
  return placeOfficeTile({ x, y }, width, height, Number(pane?.w) || Number(pane?.h) || 0);
}

export function officePaneFractions(panes, width, height) {
  const canvasW = Number(width) || 1;
  const canvasH = Number(height) || 1;
  const out = {};
  for (const id of OFFICE_TILE_IDS) {
    const pane = panes?.[id];
    if (!pane) continue;
    out[id] = { x: pane.x / canvasW, y: pane.y / canvasH };
  }
  return out;
}

export function officePanesFromFractions(fractions, width, height, gap = 12) {
  const canvasW = Number(width) || 0;
  const canvasH = Number(height) || 0;
  const fallback = defaultOfficePanes(canvasW, canvasH, gap);
  const size = fallback.absent?.w || 0;
  const out = {};
  for (const id of OFFICE_TILE_IDS) {
    const part = fractions?.[id];
    const x = Number(part?.x);
    const y = Number(part?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      out[id] = fallback[id];
      continue;
    }
    out[id] = placeOfficeTile({ x: x * canvasW, y: y * canvasH }, canvasW, canvasH, size);
  }
  return out;
}

function clampDisplayNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}

function displayFlag(value, fallback) {
  if (value === true || value === 'true' || value === 1 || value === '1') return true;
  if (value === false || value === 'false' || value === 0 || value === '0') return false;
  return fallback;
}

const SCAN_SIZE_MIN = 80;
const SCAN_SIZE_MAX = 280;
const SCAN_SIZE_DEFAULT = 160;
const SCAN_ROW_PAD = 28;

// The hallway screen. Three columns, and rows stay at the full height
// until shortening them is what keeps every route on the glass.
// A crowded route keeps that type size and takes the row below it.
// The scan line is optional. It is not part of keeping the routes on the glass.
export function hallwayDisplaySettings(value) {
  const source = value && typeof value === 'object' ? value : {};
  const columns = clampDisplayNumber(source.columns, 1, 6, 3);
  const maxRow = clampDisplayNumber(source.maxRow, 48, 280, 77);
  const minRow = Math.min(maxRow, clampDisplayNumber(source.minRow, 28, 280, 38));
  const gap = clampDisplayNumber(source.gap, 0, 40, 8);
  const badge = clampDisplayNumber(source.badge, 50, 100, 90);
  const text = clampDisplayNumber(source.text, 60, 160, 100);
  const scan = displayFlag(source.scan, false);
  const scanSize = clampDisplayNumber(source.scanSize, SCAN_SIZE_MIN, SCAN_SIZE_MAX, SCAN_SIZE_DEFAULT);
  return { columns, maxRow, minRow, gap, badge, text, scan, scanSize };
}

// How many rows of `rowHeight` fit in `height`, with a gap between each row.
function rowsThatFit(height, rowHeight, gap) {
  const h = Number(height);
  const row = Number(rowHeight);
  const g = Math.max(0, Number(gap) || 0);
  if (!(h > 0) || !(row > 0)) return 0;
  return Math.floor((h + g) / (row + g));
}

function rowHeightFor(rows, height, gap, tall, short) {
  const count = Math.max(1, Math.floor(Number(rows) || 1));
  const h = Number(height);
  const g = Math.max(0, Number(gap) || 0);
  if (!(h > 0)) return tall;
  const fit = (h - g * Math.max(0, count - 1)) / count;
  return Math.floor(Math.max(1, fit >= short ? Math.min(tall, fit) : fit));
}

// Fill column 1 from the top at the maximum height, then column 2, then the
// rest. Cells get shorter only after every column is full and that is what
// keeps the last route on the glass. They go under the minimum only then.
// Without a measured height, the routes spread across the chosen columns.
export function driverNoteLayout({
  count,
  height,
  gap = 8,
  columns = 3,
  maxRow = 77,
  minRow = 38,
} = {}) {
  const notes = Math.max(0, Math.floor(Number(count) || 0));
  const tall = Math.max(32, Number(maxRow) || 77);
  const short = Math.min(tall, Math.max(1, Number(minRow) || 38));
  const limit = Math.max(1, Math.floor(Number(columns) || 3));
  if (!notes) return { columns: 1, rows: 0, rowHeight: tall };
  const g = Math.max(0, Number(gap) || 0);
  const h = Number(height);
  if (!(h > 0)) {
    const chosen = Math.max(1, Math.min(notes, limit));
    return { columns: chosen, rows: Math.ceil(notes / chosen), rowHeight: tall };
  }
  const fullRows = rowsThatFit(h, tall, g);
  if (fullRows >= 1 && notes <= fullRows * limit) {
    const rows = notes <= fullRows ? notes : fullRows;
    return { columns: limit, rows, rowHeight: tall };
  }
  const rows = Math.ceil(notes / limit);
  return { columns: limit, rows, rowHeight: rowHeightFor(rows, h, g, tall, short) };
}

const ANNOUNCEMENT_PAPER = '#fff4d6';
const ANNOUNCEMENT_EDGE = '#8a6a2f';
const HALLWAY_ANNOUNCEMENT_COLUMN = 1;

function parseAnnouncementColor(value) {
  const text = clean(value).toLowerCase();
  const short = text.match(/^#([0-9a-f]{3})$/);
  if (short) {
    const [red, green, blue] = short[1];
    return `#${red}${red}${green}${green}${blue}${blue}`;
  }
  if (/^#[0-9a-f]{6}$/.test(text)) return text;
  return '';
}

// Dark paper gets light type. Light paper keeps the board's ink.
export function announcementInk(background) {
  const hex = parseAnnouncementColor(background) || ANNOUNCEMENT_PAPER;
  const red = Number.parseInt(hex.slice(1, 3), 16);
  const green = Number.parseInt(hex.slice(3, 5), 16);
  const blue = Number.parseInt(hex.slice(5, 7), 16);
  const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
  return luminance > 0.62 ? '#1c1814' : '#fffaf2';
}

function announcementTypeId(name) {
  const slug = clean(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `type|${slug || 'type'}`;
}

export function defaultAnnouncementTypes() {
  const starters = [
    { name: 'Weather', background: '#d4e8f7', border: '#1e4d7b' },
    { name: 'Yard', background: '#f4e4c4', border: '#8a5a12' },
    { name: 'Traffic', background: '#f8d5c4', border: '#9a3412' },
  ];
  return starters.reduce((types, item) => saveAnnouncementType(types, item), []);
}

export function announcementTypes(value) {
  const rows = Array.isArray(value) ? value : [];
  const seen = new Set();
  const out = [];
  for (const row of rows) {
    const name = clean(row?.name).replace(/\s+/g, ' ');
    const id = clean(row?.id);
    if (!name || !id || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      name,
      background: parseAnnouncementColor(row?.background) || ANNOUNCEMENT_PAPER,
      border: parseAnnouncementColor(row?.border) || ANNOUNCEMENT_EDGE,
    });
  }
  out.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  return out;
}

export function saveAnnouncementType(types, { id, name, background, border } = {}) {
  const label = clean(name).replace(/\s+/g, ' ');
  if (!label) throw new Error('Name the announcement type.');
  const backgroundColor = parseAnnouncementColor(background);
  const borderColor = parseAnnouncementColor(border);
  if (!backgroundColor) throw new Error('Choose a background color.');
  if (!borderColor) throw new Error('Choose a border color.');
  const list = announcementTypes(types);
  const typeId = clean(id);
  const duplicate = list.find((item) => item.id !== typeId && item.name.toLowerCase() === label.toLowerCase());
  if (duplicate) throw new Error('That announcement type already exists.');
  const next = {
    id: typeId || announcementTypeId(label),
    name: label,
    background: backgroundColor,
    border: borderColor,
  };
  if (!typeId && list.some((item) => item.id === next.id)) next.id = `${next.id}|${list.length + 1}`;
  return announcementTypes([...list.filter((item) => item.id !== next.id), next]);
}

export function removeAnnouncementType(types, id) {
  const typeId = clean(id);
  return announcementTypes(types).filter((item) => item.id !== typeId);
}

const ANNOUNCEMENT_TEXT_SIZE = { min: 60, max: 240, fallback: 100 };

const ANNOUNCEMENT_FONTS = {
  board: '',
  sans: '"Avenir Next", "Segoe UI", system-ui, sans-serif',
  serif: 'Georgia, "Iowan Old Style", Palatino, "Times New Roman", serif',
  typewriter: '"American Typewriter", "Courier New", Courier, monospace',
  marker: '"Permanent Marker", "Marker Felt", "Comic Sans MS", cursive',
  alarm: '"Board Alarm", ui-monospace, monospace',
};

export function announcementLook(value = {}) {
  const source = value && typeof value === 'object' ? value : {};
  const rawSize = source.size;
  const size = rawSize === '' || rawSize == null
    ? ANNOUNCEMENT_TEXT_SIZE.fallback
    : clampDisplayNumber(rawSize, ANNOUNCEMENT_TEXT_SIZE.min, ANNOUNCEMENT_TEXT_SIZE.max, ANNOUNCEMENT_TEXT_SIZE.fallback);
  const font = Object.hasOwn(ANNOUNCEMENT_FONTS, clean(source.font)) ? clean(source.font) : 'board';
  return {
    size,
    color: parseAnnouncementColor(source.color) || '',
    font,
    fontFamily: ANNOUNCEMENT_FONTS[font],
    bold: source.bold === true || source.bold === 'true',
    italic: source.italic === true || source.italic === 'true',
  };
}

export function announcementTextClass(value) {
  const look = announcementLook(value);
  const classes = [];
  if (look.font !== 'board') classes.push(`is-font-${look.font}`);
  if (look.bold) classes.push('is-bold');
  if (look.italic) classes.push('is-italic');
  return classes.join(' ');
}

function announcementTextStyle(value) {
  const look = announcementLook(value);
  const parts = [];
  if (look.size !== 100) parts.push(`font-size:${look.size}%`);
  if (look.color) parts.push(`color:${look.color}`);
  return parts.join(';');
}

export function postAnnouncement(list, { id, text, typeId, size, color, font, bold, italic } = {}, now = new Date()) {
  const body = clean(text).replace(/\s+/g, ' ');
  if (!body) throw new Error('Write the announcement.');
  const rows = (Array.isArray(list) ? list : []).filter((item) => item && typeof item === 'object');
  const keptId = clean(id);
  const existing = keptId ? rows.find((item) => item.id === keptId) : null;
  const look = announcementLook({
    size: size ?? existing?.size,
    color: color ?? existing?.color,
    font: font ?? existing?.font,
    bold: bold ?? existing?.bold,
    italic: italic ?? existing?.italic,
  });
  const record = {
    id: existing?.id || keptId || `announcement|${isoStamp(now) || Date.now()}|${Math.random().toString(36).slice(2, 8)}`,
    text: body,
    typeId: clean(typeId),
    addedAt: existing?.addedAt || isoStamp(now),
    size: look.size,
    color: look.color,
    font: look.font,
    bold: look.bold,
    italic: look.italic,
  };
  return [...rows.filter((item) => item.id !== record.id), record];
}

export function removeAnnouncement(list, id) {
  const announcementId = clean(id);
  return (Array.isArray(list) ? list : []).filter((item) => item?.id !== announcementId);
}

// Newest announcement first. A missing type keeps the post and uses the plain colors.
export function announcementsForBoard(rows, types) {
  const known = new Map(announcementTypes(types).map((item) => [item.id, item]));
  return (Array.isArray(rows) ? rows : [])
    .map((row) => {
      const text = clean(row?.text).replace(/\s+/g, ' ');
      const id = clean(row?.id);
      if (!text || !id) return null;
      const type = known.get(clean(row?.typeId)) || null;
      const look = announcementLook(row);
      return {
        id,
        text,
        typeId: type?.id || '',
        typeName: type?.name || '',
        background: type?.background || ANNOUNCEMENT_PAPER,
        border: type?.border || ANNOUNCEMENT_EDGE,
        addedAt: isoStamp(row?.addedAt),
        size: look.size,
        color: look.color,
        font: look.font,
        bold: look.bold,
        italic: look.italic,
      };
    })
    .filter(Boolean)
    .sort((a, b) => (Date.parse(b.addedAt) || 0) - (Date.parse(a.addedAt) || 0) || a.text.localeCompare(b.text));
}

// Announcements stack at the top of the first column, one row each.
// Route lines use every column, starting under those posts, and the rows
// shrink the same way they do when the glass is crowded.
function rowsForAnnouncements(routeCount, noteCount, columnCount) {
  const columns = Math.max(1, columnCount);
  const notes = Math.max(0, noteCount);
  const routes = Math.max(0, routeCount);
  if (!notes) return routes ? Math.ceil(routes / columns) : 0;
  return Math.max(notes, Math.ceil((routes + notes) / columns));
}

export function hallwayLineLayout({
  routes = 0,
  announcements = 0,
  height,
  gap = 8,
  columns = 3,
  maxRow = 77,
  minRow = 38,
} = {}) {
  const routeCount = Math.max(0, Math.floor(Number(routes) || 0));
  const notes = Math.max(0, Math.floor(Number(announcements) || 0));
  const configured = Math.max(1, Math.floor(Number(columns) || 3));
  if (!notes) {
    const laid = driverNoteLayout({ count: routeCount, height, gap, columns: configured, maxRow, minRow });
    return { ...laid, announcementColumn: 0, routeColumns: [], routeRows: laid.rows };
  }
  const routeColumns = Array.from({ length: configured }, (_, index) => index + 1);
  const tall = Math.max(32, Number(maxRow) || 77);
  const short = Math.min(tall, Math.max(1, Number(minRow) || 38));
  const h = Number(height);
  const g = Math.max(0, Number(gap) || 0);
  const needed = Math.max(1, rowsForAnnouncements(routeCount, notes, configured));
  const laid = {
    columns: configured,
    rows: needed,
    announcementColumn: HALLWAY_ANNOUNCEMENT_COLUMN,
    routeColumns,
    routeRows: needed,
  };
  if (!(h > 0)) return { ...laid, rowHeight: tall };
  const fullRows = rowsThatFit(h, tall, g);
  if (fullRows >= needed) return { ...laid, rowHeight: tall };
  return { ...laid, rowHeight: rowHeightFor(needed, h, g, tall, short) };
}

// The first announcements, from the top of column 1. The scan row is skipped.
// Each post keeps a single row so the routes can continue underneath.
export function announcementBlocks(count, { scanRow = 0, parts = 1, rows = 0 } = {}) {
  const notes = Math.max(0, Math.floor(Number(count) || 0));
  const scan = Math.max(0, Math.floor(Number(scanRow) || 0));
  const unit = Math.max(1, Math.floor(Number(parts) || 1));
  const limit = Math.max(0, Math.floor(Number(rows) || 0));
  const blocks = [];
  let row = 1;
  while (blocks.length < notes && row < 10000) {
    if (scan && row === scan) {
      row += 1;
      continue;
    }
    const end = row + unit - 1;
    if (limit && end > limit) break;
    blocks.push({ column: HALLWAY_ANNOUNCEMENT_COLUMN, start: row, end });
    row = end + 1;
  }
  return blocks;
}

export function announcementSpans({ rows = 0, count = 0, scanRow = 0 } = {}) {
  const total = Math.max(0, Math.floor(Number(rows) || 0));
  if (!total) return [];
  return announcementBlocks(count, { scanRow, rows: total }).map((block) => ({ start: block.start, end: block.end }));
}

// The scan line claims row 3, across every column. Route lines and
// announcements skip that row. It is drawn only when every other row can
// stay at the maximum height. A crowded board leaves it off, then shortens
// rows the same way it would have with no scan line at all.
export function hallwayScanLayout({
  routes = 0,
  announcements = 0,
  height,
  columns,
  maxRow,
  minRow,
  gap,
  scan,
  scanSize,
} = {}) {
  const screen = hallwayDisplaySettings({ columns, maxRow, minRow, gap, scan, scanSize });
  const hidden = { scan: false, scanRow: 0, scanBand: 0, scanSize: screen.scanSize, rowTracks: '' };
  if (!screen.scan) return hidden;
  const routeCount = Math.max(0, Math.floor(Number(routes) || 0));
  const noteCount = Math.max(0, Math.floor(Number(announcements) || 0));
  const band = screen.scanSize + SCAN_ROW_PAD;
  const available = Number(height);
  const counted = noteCount
    ? hallwayLineLayout({
        routes: routeCount,
        announcements: noteCount,
        height: 0,
        gap: screen.gap,
        columns: screen.columns,
        maxRow: screen.maxRow,
        minRow: screen.minRow,
      })
    : driverNoteLayout({
        count: routeCount,
        height: 0,
        gap: screen.gap,
        columns: screen.columns,
        maxRow: screen.maxRow,
        minRow: screen.minRow,
      });
  let contentRows = counted.rows;
  if (available > 0) {
    const pitch = screen.maxRow + screen.gap;
    const scanCap = pitch > 0 ? Math.floor((available - band) / pitch) : 0;
    const routeLimit = Math.max(1, screen.columns);
    const needed = noteCount ? counted.rows : routeCount;
    const fits = scanCap >= 2 && needed <= scanCap * (noteCount ? 1 : routeLimit);
    if (!fits) return hidden;
    contentRows = noteCount
      ? Math.max(2, counted.rows)
      : Math.max(2, routeCount <= scanCap ? routeCount : scanCap);
  }
  const total = contentRows >= 3 ? contentRows + 1 : 3;
  const needed = (total - 1) * screen.maxRow + band + screen.gap * Math.max(0, total - 1);
  if (available > 0 && available < needed) return hidden;
  const columnCount = !noteCount && available > 0 ? screen.columns : counted.columns;
  const routeColumns = noteCount
    ? counted.routeColumns
    : Array.from({ length: columnCount }, (_, index) => index + 1);
  const tracks = Array.from({ length: total }, (_, index) =>
    index === 2 ? `${band}px` : `${screen.maxRow}px`
  ).join(' ');
  return {
    scan: true,
    scanRow: 3,
    scanBand: band,
    scanSize: screen.scanSize,
    rowTracks: tracks,
    columns: columnCount,
    rows: total,
    rowHeight: screen.maxRow,
    routeColumns,
    routeSlotRows: noteCount ? counted.routeRows : counted.rows,
    announcementColumn: noteCount ? counted.announcementColumn : 0,
  };
}

// Place routes down a column, then into the next column. `spans` is how many
// rows each route needs. A route that needs two rows takes the row beneath it
// and never crosses into the next column. If the rows left in the column are
// too few, those rows stay empty and the route starts at the top of the next
// column. `rows`, when set, is the column height on the glass and is not
// grown: a route that still does not fit opens another column. Zero finds the
// shortest height that fits. The scan row is a full-width band no route may
// cover. `skipColumns` stay reserved when a new column opens.
// `blocked` cells are already taken, such as announcements at the top of column 1.
export function hallwayRoutePlacements(spans, { columns = 3, rows = 0, scanRow = 0, skipColumns = [], blocked = [] } = {}) {
  const sizes = (Array.isArray(spans) ? spans : []).map((span) => Math.max(1, Math.floor(Number(span) || 1)));
  const columnList = Array.isArray(columns)
    ? columns.map((column) => Math.max(0, Math.floor(Number(column) || 0))).filter((column) => column > 0)
    : Array.from({ length: Math.max(1, Math.floor(Number(columns) || 3)) }, (_, index) => index + 1);
  const list = columnList.length ? columnList : [1];
  const scan = Math.max(0, Math.floor(Number(scanRow) || 0));
  const skip = new Set(
    (Array.isArray(skipColumns) ? skipColumns : [])
      .map((column) => Math.floor(Number(column) || 0))
      .filter((column) => column > 0)
  );
  const taken = (Array.isArray(blocked) ? blocked : [])
    .map((block) => ({
      column: Math.floor(Number(block?.column) || 0),
      start: Math.floor(Number(block?.start) || 0),
      end: Math.floor(Number(block?.end) || 0),
    }))
    .filter((block) => block.column > 0 && block.start > 0 && block.end >= block.start);
  if (!sizes.length) return { columns: list, rows: 0, placements: [] };

  function coversScan(start, span) {
    return scan > 0 && start <= scan && start + span - 1 >= scan;
  }

  function skipTaken(column, row, span) {
    let cursor = Math.max(1, row);
    for (let guard = 0; guard < taken.length + 4; guard += 1) {
      if (scan && cursor === scan) {
        cursor += 1;
        continue;
      }
      if (coversScan(cursor, span)) {
        cursor = scan + 1;
        continue;
      }
      const hit = taken.find(
        (block) => block.column === column && cursor <= block.end && cursor + span - 1 >= block.start
      );
      if (!hit) return cursor;
      cursor = hit.end + 1;
    }
    return cursor;
  }

  function pack(capacity, columnsInUse) {
    const placements = [];
    let columnIndex = 0;
    let cursor = 1;
    for (const span of sizes) {
      let found = false;
      for (let tryColumn = columnIndex; tryColumn < columnsInUse.length; tryColumn += 1) {
        const column = columnsInUse[tryColumn];
        const row = skipTaken(column, tryColumn === columnIndex ? cursor : 1, span);
        if (row + span - 1 <= capacity) {
          placements.push({ column, row, span });
          columnIndex = tryColumn;
          cursor = row + span;
          found = true;
          break;
        }
      }
      if (!found) return null;
    }
    const used = placements.reduce((max, item) => Math.max(max, item.row + item.span - 1), 0);
    return { placements, rows: used };
  }

  function openColumn(columnsInUse) {
    let column = (columnsInUse[columnsInUse.length - 1] || 0) + 1;
    while (skip.has(column)) column += 1;
    return [...columnsInUse, column];
  }

  const tallest = Math.max(...sizes, scan || 1);
  const asked = Math.max(0, Math.floor(Number(rows) || 0));
  if (asked > 0) {
    let columnsInUse = list.slice();
    for (let extra = 0; extra <= sizes.length; extra += 1) {
      const packed = pack(asked, columnsInUse);
      if (packed) return { columns: columnsInUse, rows: packed.rows, placements: packed.placements };
      columnsInUse = openColumn(columnsInUse);
    }
    return { columns: columnsInUse, rows: asked, placements: [] };
  }
  const ceiling = sizes.reduce((sum, span) => sum + span, 0) + (scan ? 1 : 0);
  for (let capacity = tallest; capacity <= Math.max(ceiling, tallest); capacity += 1) {
    const packed = pack(capacity, list);
    if (packed) return { columns: list, rows: packed.rows, placements: packed.placements };
  }
  return { columns: list, rows: tallest, placements: [] };
}

function runLabel(run) {
  return clean(run);
}

const PORTION_RUNS = ['AM', 'MID', 'PM'];
const PORTION_DAY = { AM: 'morning', MID: 'midday', PM: 'afternoon' };

function joinPhrase(list) {
  if (list.length <= 1) return list[0] || '';
  if (list.length === 2) return `${list[0]} and ${list[1]}`;
  return `${list.slice(0, -1).join(', ')}, and ${list.at(-1)}`;
}

function portionRun(value) {
  const text = clean(value).toLowerCase();
  if (!text) return '';
  if (text.startsWith('am')) return 'AM';
  if (text.startsWith('pm')) return 'PM';
  if (text.startsWith('mid')) return 'MID';
  return '';
}

function hasPortionSpares(row) {
  return Boolean(row?.spares && typeof row.spares === 'object' && !Array.isArray(row.spares));
}

export function portionSpareMap(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    AM: clean(source.AM),
    MID: clean(source.MID),
    PM: clean(source.PM),
  };
}

export function portionSpareDays(value) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [day, map] of Object.entries(value)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    out[day] = portionSpareMap(map);
  }
  return out;
}

function sharedSpare(map) {
  const spares = portionSpareMap(map);
  const same = PORTION_RUNS.every((run) => busKey(spares[run]) === busKey(spares.AM));
  return same ? spares.AM : '';
}

// null means that part of the day is not out. A blank string is out with no spare.
export function spareForPortion(row, run, date = '') {
  const portion = portionRun(run);
  if (!portion || !row) return null;
  if (hasPortionSpares(row)) {
    const days = row.days && typeof row.days === 'object' ? row.days : null;
    const day = date && days?.[date] && typeof days[date] === 'object' ? days[date] : null;
    if (day) return clean(day[portion]);
    return clean(row.spares?.[portion]);
  }
  const limited = portionRun(row.run);
  if (limited && limited !== portion) return null;
  return clean(row.spareBus);
}

// The usual bus in a portion means that part of the day stays in service.
// A blank spare is still out, with nobody covering it.
export function outPortionsForRow(row) {
  if (!row) return [...PORTION_RUNS];
  if (!hasPortionSpares(row)) {
    const run = portionRun(row.run);
    return run ? [run] : [...PORTION_RUNS];
  }
  return PORTION_RUNS.filter((part) => {
    const spare = spareForPortion(row, part, '');
    if (spare === null) return false;
    return busKey(spare) !== busKey(row.usualBus);
  });
}

// Portions left off the list keep the usual bus, which is how a part of the day stays in service.
export function sparesForOutPortions(usualBus, spares, outPortions) {
  const chosen = portionSpareMap(spares);
  const bus = clean(usualBus);
  const out = new Set(PORTION_RUNS.filter((part) => (outPortions || []).includes(part)));
  const next = {};
  for (const part of PORTION_RUNS) next[part] = out.has(part) ? chosen[part] : bus;
  return next;
}

function patternSpare(row, portion) {
  return spareForPortion(row, portion, '');
}

function portionDayLabel(day) {
  const [year, month, date] = String(day || '').split('-').map(Number);
  if (!year || !month || !date) return clean(day);
  return new Date(year, month - 1, date).toLocaleString('en-US', { month: 'short', day: 'numeric' });
}

function outOfServiceId(route, run, usualBus) {
  const piece = clean(run).toLowerCase();
  if (clean(route)) return [clean(route).toLowerCase(), piece].filter(Boolean).join('|');
  return ['bus', clean(usualBus).toLowerCase(), piece].filter(Boolean).join('|');
}

function sortOutOfService(list) {
  return list.sort(
    (a, b) =>
      a.route.localeCompare(b.route, undefined, { numeric: true }) ||
      a.usualBus.localeCompare(b.usualBus, undefined, { numeric: true })
  );
}

function addPortionOutOfService(list, entry) {
  const route = clean(entry?.route);
  const usualBus = clean(entry?.usualBus);
  if (!usualBus) throw new Error('Enter the usual bus.');
  const spares = portionSpareMap(entry?.spares);
  const days = portionSpareDays(entry?.days);
  const note = clean(entry?.note);
  const periods = normalizeOutOfServicePeriods(entry?.periods);
  const covers = spareCovers(entry) || '';
  const id = outOfServiceId(route, '', usualBus);
  const replaceId = clean(entry?.replaceId);
  const next = (list || []).filter((item) => {
    if (item.id === id || (replaceId && item.id === replaceId)) return false;
    if (busKey(item.usualBus) !== busKey(usualBus)) return true;
    if (route && clean(item.route) && clean(item.route).toLowerCase() !== route.toLowerCase()) return true;
    return false;
  });
  next.push({
    id,
    route,
    run: '',
    usualBus,
    spareBus: sharedSpare(spares),
    note,
    covers,
    spares,
    ...(periods.length ? { periods } : {}),
    ...(Object.keys(days).length ? { days } : {}),
    ...(entry?.weekdaysByPortion && typeof entry.weekdaysByPortion === 'object' ? { weekdaysByPortion: entry.weekdaysByPortion } : {}),
  });
  return sortOutOfService(next);
}

export function addOutOfService(list, entry) {
  if (entry?.spares && typeof entry.spares === 'object') return addPortionOutOfService(list, entry);
  const route = clean(entry?.route);
  const usualBus = clean(entry?.usualBus);
  const spareBus = clean(entry?.spareBus);
  const note = clean(entry?.note);
  const run = normalizeRun(entry?.run);
  if (!usualBus || !spareBus) {
    throw new Error('Enter the usual bus and the spare that replaces it.');
  }
  const id = outOfServiceId(route, run, usualBus);
  const periods = normalizeOutOfServicePeriods(entry?.periods);
  const covers = spareCovers(entry) || '';
  const next = (list || []).filter((item) => item.id !== id);
  next.push({
    id,
    route,
    run,
    usualBus,
    spareBus,
    note,
    covers,
    ...(periods.length ? { periods } : {}),
    ...(entry?.weekdaysByPortion && typeof entry.weekdaysByPortion === 'object' ? { weekdaysByPortion: entry.weekdaysByPortion } : {}),
  });
  return sortOutOfService(next);
}

export function removeOutOfService(list, id) {
  return (list || []).filter((item) => item.id !== id);
}

// A portion spare that names a different bus is a Routefinder substitution.
// A blank spare, or the usual bus itself, stays on the board only.
export function outOfServiceHasSpare(row) {
  if (hasPortionSpares(row)) {
    return PORTION_RUNS.some((portion) => {
      const spare = clean(row.spares?.[portion]);
      return spare && busKey(spare) !== busKey(row?.usualBus);
    });
  }
  const spare = clean(row?.spareBus);
  return Boolean(spare && busKey(spare) !== busKey(row?.usualBus));
}

function outOfServiceEntry(row) {
  if (hasPortionSpares(row)) {
    return {
      route: row.route,
      usualBus: row.usualBus,
      spares: row.spares,
      periods: row.periods,
      days: row.days,
      note: row.note,
      weekdaysByPortion: row.weekdaysByPortion,
      replaceId: row.id,
    };
  }
  return {
    route: row.route,
    usualBus: row.usualBus,
    spareBus: row.spareBus,
    run: row.run,
    periods: row.periods,
    note: row.note,
    covers: row.covers,
    weekdaysByPortion: row.weekdaysByPortion,
    replaceId: row.id,
  };
}

// Routefinder rows replace the spare and the dates. A local note stays.
// A local portion left blank stays blank when Routefinder still has the usual bus there.
// dropBuses are buses this board already sent; a missing substitution takes those down.
export function mergeRoutefinderOutOfService(local, remote, { dropBuses = [] } = {}) {
  const locals = Array.isArray(local) ? local : [];
  const incoming = Array.isArray(remote) ? remote : [];
  const drop = new Set(dropBuses.map((bus) => busKey(bus)).filter(Boolean));
  const byBus = new Map();
  for (const row of locals) {
    const key = busKey(row?.usualBus);
    if (key && !byBus.has(key)) byBus.set(key, row);
  }
  const seen = new Set();
  let next = [];
  for (const row of incoming) {
    const key = busKey(row?.usualBus);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const existing = byBus.get(key);
    const spares = portionSpareMap(row.spares);
    if (existing && hasPortionSpares(existing)) {
      const localSpares = portionSpareMap(existing.spares);
      for (const portion of PORTION_RUNS) {
        if (!localSpares[portion] && busKey(spares[portion]) === key) spares[portion] = '';
      }
    }
    next = addOutOfService(next, {
      route: clean(existing?.route) || clean(row.route),
      usualBus: row.usualBus,
      spares,
      periods: row.periods,
      days: row.days,
      note: clean(existing?.note) || clean(row.note),
      weekdaysByPortion: row.weekdaysByPortion,
      replaceId: existing?.id,
    });
  }
  for (const row of locals) {
    const key = busKey(row?.usualBus);
    if (!key || seen.has(key)) continue;
    if (outOfServiceHasSpare(row) && drop.has(key)) continue;
    next = addOutOfService(next, outOfServiceEntry(row));
  }
  return next;
}

function normalizeRun(value) {
  const text = clean(value).toLowerCase();
  if (!text) return '';
  if (text.startsWith('am')) return 'AM';
  if (text.startsWith('pm')) return 'PM';
  if (text.startsWith('mid')) return 'MID';
  throw new Error('The run should be AM, MID, or PM.');
}

function pairingKey(route, bus, run) {
  const piece = clean(run).toLowerCase();
  if (clean(route)) return `route|${clean(route).toLowerCase()}|${piece}`;
  return `bus|${clean(bus).toLowerCase()}|${piece}`;
}

function sortPairings(list) {
  return list.sort((a, b) => {
    const aStart = minutesOf(a.clockIn);
    const bStart = minutesOf(b.clockIn);
    if (aStart == null && bStart == null) return compareRoutes(a.route, b.route);
    if (aStart == null) return 1;
    if (bStart == null) return -1;
    const start = aStart - bStart;
    if (start) return start;
    return a.bus.localeCompare(b.bus, undefined, { numeric: true }) || compareRoutes(a.route, b.route);
  });
}

// A pairing is the bus Dark Bus watches, and the time it usually starts.
// The route is optional until the posted sheet is copied in.
// One route run has one bus. A bus with no route has one start per run.
export function savePairing(list, entry) {
  const bus = clean(entry?.bus);
  const route = clean(entry?.route);
  const run = normalizeRun(entry?.run);
  const clockIn = clockInputValue(entry?.clockIn);
  if (!bus) throw new Error('A bus number is required.');
  if (!clockIn) throw new Error('A start time is required.');
  const clockOutText = clean(entry?.clockOut);
  const clockOut = clockOutText ? clockInputValue(clockOutText) : '';
  if (clockOutText && !clockOut) throw new Error('Clock-out needs a time like 8:45.');
  const id = pairingKey(route, bus, run);
  const previous = clean(entry?.id);
  let next = (list || []).filter((item) => item.id !== id && item.id !== previous);
  if (route) {
    next = next.filter((item) => item.id !== pairingKey('', bus, run));
  }
  next.push({ id, bus, route, run, clockIn, clockOut });
  return sortPairings(next);
}

export function removePairing(list, id) {
  return (list || []).filter((item) => item.id !== id);
}

// A posted route assignment. The clock-in comes from that route's saved schedule.
export function saveRouteBus(list, entry) {
  const route = clean(entry?.route);
  const run = normalizeRun(entry?.run);
  if (!route) throw new Error('Pick a route.');
  if (!run) throw new Error('Pick AM, MID, or PM.');
  return savePairing(list, { ...entry, route, run });
}

// The posted sheet names the bus, but this route has no saved clock yet.
// It stays on the list and does not raise a dark-bus alert.
export function savePostedBus(list, entry) {
  const route = clean(entry?.route);
  const bus = clean(entry?.bus);
  if (!route) throw new Error('Pick a route.');
  if (!bus) throw new Error('A bus number is required.');
  if ((list || []).some((item) => clean(item.route).toLowerCase() === route.toLowerCase())) return list;
  const next = [...(list || []), { id: pairingKey(route, bus, ''), bus, route, run: '', clockIn: '', clockOut: '' }];
  return sortPairings(next);
}

const SHEET_RUNS = ['AM', 'MID', 'PM'];

function pairingForRun(saved, route, run) {
  const key = routeKey(route);
  const piece = clean(run).toUpperCase();
  return (saved || []).find((row) => routeKey(row.route) === key && clean(row.run).toUpperCase() === piece);
}

function postedBusRow(saved, route) {
  const key = routeKey(route);
  return (saved || []).find((row) => routeKey(row.route) === key && !clean(row.run));
}

// Every route the yard posts, with the bus on each run. A run with no bus of
// its own shows the posted bus so the sheet matches the hallway list.
export function routeBusSheet(saved, routeNames = [], wheelchairs = {}) {
  const names = new Map();
  for (const name of routeNames || []) {
    const route = routeLabel(name);
    if (route) names.set(routeKey(route), route);
  }
  for (const row of saved || []) {
    const route = routeLabel(row.route);
    if (route && !names.has(routeKey(route))) names.set(routeKey(route), route);
  }
  return [...names.values()].sort(compareRoutes).map((route) => {
    const posted = clean(postedBusRow(saved, route)?.bus);
    const buses = {};
    const clocks = {};
    for (const run of SHEET_RUNS) {
      const row = pairingForRun(saved, route, run);
      buses[run] = row ? clean(row.bus) : posted;
      clocks[run] = row?.clockIn ? clockInputValue(row.clockIn) : '';
    }
    const needed = routeWheelchairNeed(wheelchairs, route);
    return { route, buses, clocks, wheelchairs: needed || '' };
  });
}

export function routeBusSheetMarkup(rows) {
  if (!rows?.length) return '<p class="board-empty">No routes yet.</p>';
  const body = rows
    .map((row) => {
      const cells = SHEET_RUNS.map((run) => {
        const bus = row.buses?.[run] || '';
        const clock = row.clocks?.[run] || '';
        const [hour, minute] = clock.split(':').map(Number);
        const clockText = Number.isInteger(hour) && Number.isInteger(minute) ? formatBoardClock(hour * 60 + minute) : '—';
        return `<td><input data-route="${escapeHtml(row.route)}" data-run="${run}" data-field="bus" data-original="${escapeHtml(bus)}" value="${escapeHtml(bus)}" inputmode="numeric" autocomplete="off" aria-label="Route ${escapeHtml(row.route)} ${run} bus" /></td><td class="board-route-clock" aria-label="Route ${escapeHtml(row.route)} ${run} clock-in">${escapeHtml(clockText)}</td>`;
      }).join('');
      const chairs = row.wheelchairs ? String(row.wheelchairs) : '';
      const chairCell = `<td><input data-route="${escapeHtml(row.route)}" data-field="wheelchairs" value="${escapeHtml(chairs)}" type="number" min="1" max="20" step="1" inputmode="numeric" aria-label="Route ${escapeHtml(row.route)} wheelchairs" /></td>`;
      return `<tr><th scope="row">${escapeHtml(row.route)}</th>${cells}${chairCell}</tr>`;
    })
    .join('');
  return `<table class="board-route-sheet"><thead><tr><th scope="col">Route</th><th scope="col">AM bus</th><th scope="col">AM clock-in</th><th scope="col">MID bus</th><th scope="col">MID clock-in</th><th scope="col">PM bus</th><th scope="col">PM clock-in</th><th scope="col">Wheelchairs</th></tr></thead><tbody>${body}</tbody></table>`;
}

function clocksForRun(clocksFor, route, run) {
  const clocks = typeof clocksFor === 'function' ? clocksFor(route) : [];
  const choice = (clocks || []).find((item) => clean(item?.run).toUpperCase() === run);
  return {
    clockIn: clockInputValue(choice?.clockIn),
    clockOut: choice?.clockOut ? clockInputValue(choice.clockOut) : '',
  };
}

// assignments are the three run cells for each route the yard changed.
// An empty cell takes that run off the bus. A route that still has only the
// posted bus keeps that one number until a run gets its own clock.
export function assignRouteBuses(list, assignments, clocksFor) {
  let next = Array.isArray(list) ? [...list] : [];
  const skipped = [];
  const groups = new Map();
  for (const assignment of assignments || []) {
    const route = routeLabel(assignment?.route);
    if (!route) continue;
    let run = '';
    try {
      run = normalizeRun(assignment?.run);
    } catch {
      skipped.push(route);
      continue;
    }
    if (!SHEET_RUNS.includes(run)) {
      skipped.push(`${route} ${run || 'run'}`.trim());
      continue;
    }
    const key = routeKey(route);
    if (!groups.has(key)) groups.set(key, { route, runs: [] });
    const runAssignment = { run, bus: clean(assignment?.bus) };
    if (assignment?.clockIn != null) runAssignment.clockIn = assignment.clockIn;
    groups.get(key).runs.push(runAssignment);
  }

  for (const group of groups.values()) {
    const missed = [];
    let wrote = false;
    for (const assignment of group.runs) {
      const existing = pairingForRun(next, group.route, assignment.run);
      if (!assignment.bus) {
        if (existing) next = removePairing(next, existing.id);
        continue;
      }
      const manualClock = assignment.clockIn != null;
      let clockIn = '';
      let clockOut = existing?.clockOut ? clockInputValue(existing.clockOut) : '';
      if (manualClock) {
        if (clean(assignment.clockIn) && !clockInputValue(assignment.clockIn)) {
          missed.push(`${group.route} ${assignment.run}`);
          continue;
        }
        clockIn = clockInputValue(assignment.clockIn);
      } else {
        clockIn = existing?.clockIn ? clockInputValue(existing.clockIn) : '';
        if (!clockIn) {
          const choice = clocksForRun(clocksFor, group.route, assignment.run);
          clockIn = choice.clockIn;
          clockOut = choice.clockOut;
        }
      }
      if (!clockIn) {
        if (existing && manualClock) next = removePairing(next, existing.id);
        else if (!manualClock) missed.push(`${group.route} ${assignment.run}`);
        continue;
      }
      const sameClockOut = (existing?.clockOut ? clockInputValue(existing.clockOut) : '') === clockOut;
      if (
        existing &&
        clean(existing.bus) === assignment.bus &&
        clockInputValue(existing.clockIn) === clockIn &&
        sameClockOut
      ) {
        wrote = true;
        continue;
      }
      next = saveRouteBus(next, {
        id: existing?.id,
        route: group.route,
        run: assignment.run,
        bus: assignment.bus,
        clockIn,
        clockOut,
      });
      wrote = true;
    }
    if (wrote) {
      skipped.push(...missed);
      const posted = postedBusRow(next, group.route);
      const held = group.runs.filter(
        (item) => item.bus && item.clockIn != null && !clockInputValue(item.clockIn) && !pairingForRun(next, group.route, item.run)
      );
      if (posted && !held.length) next = removePairing(next, posted.id);
      else if (posted && held.length && new Set(held.map((item) => item.bus)).size === 1) {
        const bus = held[0].bus;
        if (clean(posted.bus) !== bus) next = next.map((row) => (row.id === posted.id ? { ...row, bus } : row));
      }
      continue;
    }
    const filled = group.runs.filter((item) => item.bus);
    const unique = [...new Set(filled.map((item) => item.bus))];
    const posted = postedBusRow(next, group.route);
    if (unique.length > 1) {
      skipped.push(...missed);
      continue;
    }
    const bus = unique[0] || '';
    if (!bus) {
      if (posted) next = removePairing(next, posted.id);
      continue;
    }
    if (posted) {
      if (clean(posted.bus) !== bus) next = next.map((row) => (row.id === posted.id ? { ...row, bus } : row));
      continue;
    }
    const hasRun = SHEET_RUNS.some((run) => pairingForRun(next, group.route, run));
    if (!hasRun) next = savePostedBus(next, { route: group.route, bus });
  }
  return { list: next, skipped };
}

// A posted bus with no clock-in picks up the school-route clocks. A run that
// already has a clock-in keeps that start. Utility routes and routes with no
// school stops are left alone. Returns the same list when nothing changed.
export function adoptScheduleClocks(list, schedules) {
  let next = Array.isArray(list) ? [...list] : [];
  let changed = false;
  for (const schedule of schedules || []) {
    const route = routeLabel(schedule?.route);
    if (!route || clean(schedule?.skip)) continue;
    for (const choice of schedule?.runs || []) {
      let run = '';
      try {
        run = normalizeRun(choice?.run);
      } catch {
        continue;
      }
      if (!SHEET_RUNS.includes(run)) continue;
      const clockIn = clockInputValue(choice?.clockIn);
      if (!clockIn) continue;
      const existing = pairingForRun(next, route, run);
      if (existing?.clockIn) continue;
      const posted = postedBusRow(next, route);
      const bus = clean(existing?.bus) || clean(posted?.bus);
      if (!bus) continue;
      const clockOut = choice?.clockOut ? clockInputValue(choice.clockOut) : '';
      next = saveRouteBus(next, {
        id: existing?.id,
        route,
        run,
        bus,
        clockIn,
        clockOut,
      });
      changed = true;
    }
  }
  return changed ? next : list;
}

// A PM clock-in saved from an early-release day goes back to the regular
// schedule time. A different saved start is left alone. The alert uses the
// early-release time only while that day is in effect.
export function restoreRegularPmClocks(list, clocksFor, earlyClockFor, legacyClock = '11:55') {
  const rows = Array.isArray(list) ? list : [];
  const lookup = typeof clocksFor === 'function' ? clocksFor : () => [];
  const earlyFor = typeof earlyClockFor === 'function' ? earlyClockFor : () => '';
  const legacy = clockInputValue(legacyClock);
  let changed = false;
  const next = rows.map((row) => {
    let run = '';
    try {
      run = normalizeRun(row?.run);
    } catch {
      return row;
    }
    if (run !== 'PM') return row;
    const route = routeLabel(row?.route);
    if (!route) return row;
    const regular = clocksForRun(lookup, route, 'PM').clockIn;
    const stored = row?.clockIn ? clockInputValue(row.clockIn) : '';
    if (!regular || !stored || stored === regular) return row;
    const early = clockInputValue(earlyFor(route));
    if (stored !== early && stored !== legacy) return row;
    changed = true;
    return { ...row, clockIn: regular };
  });
  return changed ? next : rows;
}

// Clock-out on a route run follows Time Changes. A run that already has a
// clock-in keeps that start. Returns the same list when nothing changed.
export function applyScheduleClocks(list, clocksFor) {
  const rows = Array.isArray(list) ? list : [];
  let changed = false;
  const next = rows.map((row) => {
    const route = routeLabel(row?.route);
    let run = '';
    try {
      run = normalizeRun(row?.run);
    } catch {
      return row;
    }
    if (!route || !SHEET_RUNS.includes(run)) return row;
    const choice = clocksForRun(clocksFor, route, run);
    if (!choice.clockOut) return row;
    const existing = row?.clockOut ? clockInputValue(row.clockOut) : '';
    if (choice.clockOut === existing) return row;
    changed = true;
    return { ...row, clockOut: choice.clockOut };
  });
  return changed ? next : rows;
}

// A bus watched by the time it usually starts. No route number.
export function saveUsualStart(list, entry) {
  if (clean(entry?.route)) {
    throw new Error('A usual start has no route. Put that bus on the route instead.');
  }
  return savePairing(list, { ...entry, route: '' });
}

const SAME_WINDOW_MINUTES = 90;

function sameWatchWindow(routeRun, usualRun) {
  if (clean(routeRun?.bus).toLowerCase() !== clean(usualRun?.bus).toLowerCase()) return false;
  const routeStart = minutesOf(routeRun?.clockIn);
  const usualStart = minutesOf(usualRun?.clockIn);
  if (routeStart == null || usualStart == null) return false;
  const routePiece = clean(routeRun?.run).toLowerCase();
  const usualPiece = clean(usualRun?.run).toLowerCase();
  if (routePiece && usualPiece && routePiece === usualPiece) return true;
  return Math.abs(routeStart - usualStart) <= SAME_WINDOW_MINUTES;
}

// Route assignments and usual starts both feed Dark Bus.
// When both cover the same bus around the same time, the route assignment wins.
export function boardRuns(routeBuses, usualStarts, live = {}) {
  const fromRoutes = pairingsToRuns(routeBuses, live).map((run) => ({ ...run, source: 'route' }));
  const fromUsual = pairingsToRuns(usualStarts, live)
    .map((run) => ({ ...run, source: 'usual' }))
    .filter((start) => !fromRoutes.some((route) => sameWatchWindow(route, start)));
  return [...fromRoutes, ...fromUsual].sort((a, b) => {
    const start = minutesOf(a.clockIn) - minutesOf(b.clockIn);
    if (start) return start;
    return a.bus.localeCompare(b.bus, undefined, { numeric: true });
  });
}

function sameRunPiece(itemRun, runPiece) {
  const piece = clean(itemRun).toLowerCase();
  return !piece || piece === clean(runPiece).toLowerCase();
}

// An out-of-service row covers the route it names. A row with no route covers
// every run of that usual bus, including runs that name a route. A blank run
// covers every run of that route or bus.
function coversRun(item, run) {
  if (!sameRunPiece(item?.run, run?.run)) return false;
  const itemRoute = clean(item?.route).toLowerCase();
  const runRoute = clean(run?.route).toLowerCase();
  if (itemRoute) return itemRoute === runRoute;
  return busKey(item?.usualBus) === busKey(run?.bus);
}

function statusForBus(live, bus, run) {
  const piece = clean(run).toLowerCase();
  const raw = clean(bus).toLowerCase();
  const direct = live?.[`${raw}|${piece}`] || (piece ? null : live?.[raw]);
  if (direct) return direct;
  const want = busKey(bus);
  for (const [name, status] of Object.entries(live || {})) {
    const [busPart, runPart = ''] = name.split('|');
    if (busKey(busPart) !== want) continue;
    if (piece ? runPart.toLowerCase() === piece : !runPart) return status;
  }
  return {};
}

// A bus that is already out of service is not dark. The route is dark only
// when the spare assigned to it missed Power On.
export function watchOutOfService(runs, outOfService, live = {}, date = '') {
  const list = (Array.isArray(outOfService) ? outOfService : []).filter((item) => outOfServiceActiveOn(item, date));
  const outBuses = new Set(list.map((item) => busKey(item?.usualBus)).filter(Boolean));
  return (runs || []).flatMap((run) => {
    const cover = list.find((item) => coversRun(item, run));
    if (cover) {
      const spare = spareForPortion(cover, run.run, date);
      if (!spare) return [];
      if (busKey(run.bus) === busKey(spare)) return [run];
      const status = statusForBus(live, spare, run.run);
      return [
        {
          ...run,
          bus: spare,
          poweredOnAt: status.poweredOnAt || '',
          lastStopVisited: Boolean(status.lastStopVisited),
        },
      ];
    }
    if (outBuses.has(busKey(run.bus))) return [];
    return [run];
  });
}

// Student Check follows the bus that makes the trip. Out of Service does not
// remove the usual bus, and a spare named for that run is watched too.
export function studentCheckRuns(runs, outOfService = [], date = '') {
  const list = (Array.isArray(outOfService) ? outOfService : []).filter((item) => outOfServiceActiveOn(item, date));
  const next = [];
  const seen = new Set();
  const add = (run) => {
    if (!studentRunPiece(run) || !busKey(run?.bus)) return;
    const key = yardDepartureKey(run);
    if (seen.has(key)) return;
    seen.add(key);
    next.push(run);
  };
  for (const run of runs || []) {
    add(run);
    const cover = list.find((item) => coversRun(item, run));
    if (!cover) continue;
    const spare = spareForPortion(cover, run.run, date);
    if (!spare || busKey(spare) === busKey(run.bus)) continue;
    add({ ...run, bus: spare });
  }
  return next;
}

// Clock-ins already saved on a route. MIDDAY is stored as MID on The Board.
export function routeRunChoices(schedule) {
  const choices = [];
  for (const [segment, run] of [
    ['AM', 'AM'],
    ['MIDDAY', 'MID'],
    ['PM', 'PM'],
  ]) {
    const item = schedule?.[segment] || schedule?.[run];
    const clockIn = clockInputValue(item?.clock_in ?? item?.clockIn);
    if (!clockIn) continue;
    choices.push({
      run,
      clockIn,
      clockOut: clockInputValue(item?.clock_out ?? item?.clockOut),
    });
  }
  return choices;
}

function watchRow(routeBuses, usualStarts, alert) {
  const id = clean(alert?.id);
  const routeRow = (routeBuses || []).find((row) => row.id === id);
  if (routeRow) return { source: 'route', row: routeRow };
  const usualRow = (usualStarts || []).find((row) => row.id === id);
  if (usualRow) return { source: 'usual', row: usualRow };
  return null;
}

function outOfServiceForWatch(list, row) {
  const route = clean(row?.route).toLowerCase();
  const run = clean(row?.run).toLowerCase();
  const bus = clean(row?.bus).toLowerCase();
  return (list || []).find((item) => {
    if (route) {
      return clean(item.route).toLowerCase() === route && clean(item.run).toLowerCase() === run;
    }
    if (hasPortionSpares(item)) {
      const buses = PORTION_RUNS.map((part) => clean(item.spares?.[part]).toLowerCase());
      return buses.includes(bus) || clean(item.usualBus).toLowerCase() === bus;
    }
    return clean(item.spareBus).toLowerCase() === bus || clean(item.usualBus).toLowerCase() === bus;
  });
}

const MAX_SPARE_DAYS = 366;

function sameSpareRoute(left, right) {
  const a = clean(left).toLowerCase();
  const b = clean(right).toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  const aNumber = a.match(/^(?:s[\s-]*)?0*(\d+)$/);
  const bNumber = b.match(/^(?:s[\s-]*)?0*(\d+)$/);
  if (!aNumber || !bNumber || aNumber[1] !== bNumber[1]) return false;
  return /^s/.test(a) !== /^s/.test(b);
}

function spareListKind(bus, spedSpares, regSpares) {
  const key = busKey(bus);
  if (!key) return '';
  if ((spedSpares || []).some((row) => busKey(row?.bus ?? row?.route) === key)) return 'sped';
  if ((regSpares || []).some((row) => busKey(row?.bus) === key)) return 'reg';
  return '';
}

// "WC(2)" and "WC (2)" are two wheelchair spots. A listed type with no WC has none.
export function wheelchairCount(kind) {
  const text = clean(kind);
  const match = text.match(/wc\s*\(\s*(\d+)\s*\)/i);
  if (match) return Number(match[1]);
  return text ? 0 : null;
}

function spareKind(bus, spedSpares, regSpares) {
  const key = busKey(bus);
  if (!key) return null;
  const row = [...(spedSpares || []), ...(regSpares || [])].find((item) => busKey(item?.bus ?? item?.route) === key);
  if (!row) return null;
  return clean(row.kind ?? row.spare);
}

const MAX_ROUTE_WHEELCHAIRS = 20;

function wheelchairPhrase(count) {
  return count === 1 ? '1 wheelchair' : `${count} wheelchairs`;
}

function routeNeedsWheelchairs(value) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1) return 0;
  return Math.min(number, MAX_ROUTE_WHEELCHAIRS);
}

export function normalizeRouteWheelchairs(saved) {
  const out = {};
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return out;
  for (const [route, count] of Object.entries(saved)) {
    const label = routeLabel(route);
    const number = Number(count);
    if (!label || !Number.isInteger(number) || number < 1 || number > MAX_ROUTE_WHEELCHAIRS) continue;
    out[routeKey(label)] = number;
  }
  return out;
}

// "S 10" and "10" share a count. An empty result means the route has no count yet.
export function routeWheelchairNeed(saved, route) {
  const map = normalizeRouteWheelchairs(saved);
  const key = routeKey(route);
  if (!key) return null;
  if (Object.prototype.hasOwnProperty.call(map, key)) return map[key];
  for (const [existing, count] of Object.entries(map)) {
    if (sameSpareRoute(existing, route)) return count;
  }
  return null;
}

export function setRouteWheelchairs(saved, route, count) {
  const map = normalizeRouteWheelchairs(saved);
  const key = routeKey(route);
  if (!key) return map;
  for (const existing of Object.keys(map)) {
    if (existing !== key && sameSpareRoute(existing, route)) delete map[existing];
  }
  const needed = routeNeedsWheelchairs(count);
  if (!needed) delete map[key];
  else map[key] = needed;
  return map;
}

function wheelchairWarning(bus, kind, needed, routeName) {
  if (!needed) return '';
  const count = kind == null ? null : wheelchairCount(kind);
  const need = routeName ? `Route ${routeName} needs ${wheelchairPhrase(needed)}.` : `This route needs ${wheelchairPhrase(needed)}.`;
  if (count == null) return `Bus ${bus} has no wheelchair count listed. ${need}`;
  if (count >= needed) return '';
  const has = count === 0 ? 'no wheelchairs' : wheelchairPhrase(count);
  return `Bus ${bus} has ${has}. ${need}`;
}

// Warnings only. A mismatched spare or a bus already on another route can still be saved.
export function spareAssignmentWarnings({ route, spare, assignments, outOfService, sped = false, spedSpares, regSpares, wheelchairsNeeded } = {}) {
  const bus = clean(spare);
  if (!bus) return [];
  const warnings = [];
  const pool = spareListKind(bus, spedSpares, regSpares);
  const routeName = clean(route);
  const routeIsSped = Boolean(sped) || isSpedRoute(routeName);
  if (pool === 'reg' && routeIsSped) {
    warnings.push(`Bus ${bus} is a regular-ed spare. ${routeName ? `Route ${routeName} is a sped route.` : 'This is a sped route.'}`);
  }
  if (pool === 'sped' && routeName && !routeIsSped) {
    warnings.push(`Bus ${bus} is a sped spare. Route ${routeName} is a regular-ed route.`);
  }
  const chairs = wheelchairWarning(bus, spareKind(bus, spedSpares, regSpares), routeNeedsWheelchairs(wheelchairsNeeded), routeName);
  if (chairs) warnings.push(chairs);
  const routes = new Set();
  for (const row of assignments || []) {
    if (busKey(row?.bus) !== busKey(bus)) continue;
    const name = clean(row?.route);
    if (name && !sameSpareRoute(name, routeName)) routes.add(name);
  }
  for (const row of outOfService || []) {
    if (busKey(row?.spareBus) !== busKey(bus)) continue;
    const name = clean(row?.route);
    if (name && !sameSpareRoute(name, routeName)) routes.add(name);
  }
  if (routes.size) {
    const names = [...routes].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    warnings.push(`Bus ${bus} is already assigned to route ${names.join(', ')}.`);
  }
  return warnings;
}

// A spare already covering another out bus for the same part of the day. Saving is still allowed.
export function sparePortionWarnings({ spares, days, outOfService, ignoreId, usualBus } = {}) {
  const pattern = portionSpareMap(spares);
  const overrides = portionSpareDays(days);
  const others = (outOfService || []).filter((row) => {
    if (ignoreId && row.id === ignoreId) return false;
    if (usualBus && busKey(row.usualBus) === busKey(usualBus)) return false;
    return Boolean(clean(row?.usualBus));
  });
  const warnings = [];
  const seen = new Set();
  const push = (text) => {
    if (seen.has(text)) return;
    seen.add(text);
    warnings.push(text);
  };
  const who = (row) => `bus ${clean(row.usualBus)}`;
  for (const portion of PORTION_RUNS) {
    const spare = pattern[portion];
    if (spare) {
      for (const row of others) {
        const theirs = patternSpare(row, portion);
        if (theirs == null || busKey(theirs) !== busKey(spare)) continue;
        push(`Bus ${spare} is already the ${portion} spare for ${who(row)}.`);
      }
      for (const row of others) {
        if (busKey(patternSpare(row, portion)) === busKey(spare)) continue;
        const rowDays = row.days && typeof row.days === 'object' ? row.days : {};
        for (const [day, map] of Object.entries(rowDays)) {
          if (busKey(map?.[portion]) !== busKey(spare)) continue;
          push(`Bus ${spare} is already the ${portion} spare for ${who(row)} on ${portionDayLabel(day)}.`);
        }
      }
    }
    for (const [day, map] of Object.entries(overrides)) {
      const daySpare = clean(map?.[portion]);
      if (!daySpare || busKey(daySpare) === busKey(spare)) continue;
      for (const row of others) {
        const theirs = spareForPortion(row, portion, day);
        if (theirs == null || busKey(theirs) !== busKey(daySpare)) continue;
        push(`Bus ${daySpare} is already the ${portion} spare for ${who(row)} on ${portionDayLabel(day)}.`);
      }
    }
  }
  return warnings;
}

function periodEndValue(period) {
  return period?.end === 'indefinitely' ? '9999-12-31' : clean(period?.end);
}

function periodListsOverlap(left, right) {
  const first = normalizeOutOfServicePeriods(left);
  const second = normalizeOutOfServicePeriods(right);
  if (!first.length || !second.length) return true;
  return first.some((one) => second.some((two) => one.start <= periodEndValue(two) && two.start <= periodEndValue(one)));
}

function dateInPeriodList(date, periods) {
  const list = normalizeOutOfServicePeriods(periods);
  if (!list.length) return true;
  return list.some((period) => date >= period.start && (period.end === 'indefinitely' || date <= period.end));
}

function rowSpareSnapshot(row) {
  if (hasPortionSpares(row)) return portionSpareMap(row.spares);
  const spare = clean(row?.spareBus);
  const run = portionRun(row?.run);
  if (!run) return { AM: spare, MID: spare, PM: spare };
  return {
    AM: run === 'AM' ? spare : '',
    MID: run === 'MID' ? spare : '',
    PM: run === 'PM' ? spare : '',
  };
}

// A spare is busy when another out-of-service bus already has it for that part of
// the day, or the bus already runs a route then. Empty route portions do not count.
export function spareBusyFacts({ bus, portions, periods, outOfService, ignoreId, usualBus, fleet } = {}) {
  const key = busKey(bus);
  const want = ['AM', 'MID', 'PM'].filter((part) =>
    (Array.isArray(portions) ? portions : []).map((item) => clean(item).toUpperCase()).includes(part)
  );
  if (!key || !want.length) return { substitutions: [], routes: [] };
  const formPeriods = normalizeOutOfServicePeriods(periods);
  const substitutions = [];
  for (const row of outOfService || []) {
    if (!row || (ignoreId && row.id === ignoreId)) continue;
    if (usualBus && busKey(row.usualBus) === busKey(usualBus)) continue;
    if (!clean(row.usualBus)) continue;
    if (!periodListsOverlap(formPeriods, row.periods)) continue;
    const days = portionSpareDays(row.days);
    const hits = want.filter((portion) => {
      if (busKey(spareForPortion(row, portion)) === key) return true;
      return Object.entries(days).some(
        ([day, map]) => dateInPeriodList(day, formPeriods) && busKey(map?.[portion]) === key
      );
    });
    if (!hits.length) continue;
    substitutions.push({
      usualBus: clean(row.usualBus),
      route: clean(row.route),
      portions: hits,
      periods: normalizeOutOfServicePeriods(row.periods),
      note: clean(row.note),
      spares: rowSpareSnapshot(row),
      days,
    });
  }
  const routes = [];
  const entry = (fleet || []).find((item) => busKey(item?.bus) === key);
  for (const job of entry?.routes || []) {
    const hits = want.filter((part) => (job?.portions || []).includes(part));
    if (!hits.length) continue;
    routes.push({ route: clean(job.route), portions: hits });
  }
  return { substitutions, routes };
}

function spareRow(row) {
  return {
    bus: clean(row?.bus ?? row?.route).replace(/^0+(?=\d)/, ''),
    kind: clean(row?.kind ?? row?.spare),
  };
}

// A saved list replaces the posted sheet. A missing list keeps the sheet.
export function normalizeSparePools(saved, defaults) {
  const fallback = defaults && typeof defaults === 'object' ? defaults : {};
  const source = saved && typeof saved === 'object' && (Array.isArray(saved.sped) || Array.isArray(saved.reg)) ? saved : fallback;
  const rows = (list, backup) => (Array.isArray(list) ? list : backup || []).map(spareRow);
  return {
    sped: rows(source.sped, fallback.sped),
    reg: rows(source.reg, fallback.reg),
  };
}

export function sparePoolMarkup(choices, pool = 'spare') {
  const rows = (choices || [])
    .map((choice, index) => {
      const bus = clean(choice?.bus);
      const kind = clean(choice?.kind);
      const label = pool === 'reg' ? 'Regular-ed' : 'Sped';
      const tagPlaceholder = pool === 'reg' ? 'HDX 78P' : 'WC(2)';
      return `<div class="board-spare-edit"><input data-spare-field="bus" value="${escapeHtml(bus)}" inputmode="numeric" autocomplete="off" aria-label="${label} spare bus ${index + 1}" /><input data-spare-field="kind" value="${escapeHtml(kind)}" placeholder="${tagPlaceholder}" autocomplete="off" aria-label="${label} spare tag ${index + 1}" /><button type="button" data-spare-remove aria-label="Remove ${label} spare ${escapeHtml(bus) || index + 1}">Remove</button></div>`;
    })
    .join('');
  return `${rows}<button type="button" class="board-spare-add board-make" data-spare-add="${escapeHtml(pool)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>Add bus</button>`;
}

// The add-out-of-service charts. Each row is a spare the green button can select.
export function sparePoolChoiceMarkup(choices, pool = 'spare', selected = '') {
  const want = busKey(selected);
  const rows = (choices || [])
    .map((choice) => {
      const bus = clean(choice?.bus);
      if (!bus) return '';
      const kind = clean(choice?.kind);
      const label = pool === 'reg' ? 'Regular-ed' : 'Sped';
      const picked = want && busKey(bus) === want ? ' is-selected' : '';
      return `<div class="board-spare-choice${picked}"><span class="board-spare-choice-bus">${escapeHtml(bus)}</span><span class="board-spare-choice-kind">${escapeHtml(kind)}</span><button type="button" class="board-spare-use" data-spare-use="${escapeHtml(bus)}" aria-label="Select ${label} spare ${escapeHtml(bus)}">Use</button></div>`;
    })
    .join('');
  return rows || '<p class="board-empty">No spare buses.</p>';
}

const FLEET_PORTION_WORD = { AM: 'morning', MID: 'midday', PM: 'afternoon' };

function fleetPortionWord(portion) {
  return FLEET_PORTION_WORD[portion] || clean(portion).toLowerCase();
}

function fleetArticle(word) {
  return word === 'afternoon' ? 'an' : 'a';
}

// The buses already posted on routes, with the parts of the day each one runs.
// portionsByRoute names the runs a route actually has. A route with none still
// lists its bus, and that bus does not raise a time conflict.
export function mainFleetFromSheet(sheet, portionsByRoute = {}) {
  const grouped = new Map();
  const order = ['AM', 'MID', 'PM'];
  const knownPortions = (route) => {
    const direct = portionsByRoute?.[route];
    if (Array.isArray(direct)) return direct;
    const key = routeKey(route);
    if (Array.isArray(portionsByRoute?.[key])) return portionsByRoute[key];
    for (const [name, list] of Object.entries(portionsByRoute || {})) {
      if (routeKey(name) === key && Array.isArray(list)) return list;
    }
    return null;
  };
  const remember = (bus, route, portion) => {
    const key = busKey(bus);
    const routeName = clean(route);
    if (!key || !routeName) return;
    if (!grouped.has(key)) grouped.set(key, { bus: clean(bus).replace(/^0+(?=\d)/, ''), routes: [] });
    const entry = grouped.get(key);
    let job = entry.routes.find((item) => routeKey(item.route) === routeKey(routeName));
    if (!job) {
      job = { route: routeName, portions: [] };
      entry.routes.push(job);
    }
    if (portion && order.includes(portion) && !job.portions.includes(portion)) job.portions.push(portion);
  };
  for (const row of sheet || []) {
    const route = clean(row?.route);
    if (!route) continue;
    const listed = knownPortions(route);
    const portions = Array.isArray(listed) ? order.filter((part) => listed.map((item) => clean(item).toUpperCase()).includes(part)) : [];
    if (portions.length) {
      for (const portion of portions) remember(row?.buses?.[portion], route, portion);
      continue;
    }
    const bus = order.map((part) => clean(row?.buses?.[part])).find(Boolean);
    remember(bus, route, '');
  }
  return [...grouped.values()]
    .map((entry) => ({
      ...entry,
      routes: entry.routes.map((job) => ({ ...job, portions: order.filter((part) => job.portions.includes(part)) })),
    }))
    .sort((a, b) => a.bus.localeCompare(b.bus, undefined, { numeric: true }));
}

function fleetOverlapSentence(bus, route, portions) {
  const words = ['AM', 'MID', 'PM'].filter((part) => portions.includes(part)).map(fleetPortionWord);
  if (!words.length) return '';
  let when = `${fleetArticle(words[0])} ${words[0]} route`;
  if (words.length === 2) when = `${fleetArticle(words[0])} ${words[0]} route and ${fleetArticle(words[1])} ${words[1]} route`;
  if (words.length > 2) when = `${fleetArticle(words[0])} ${words[0]}, ${words[1]}, and ${words[2]} route`;
  return `Bus ${bus} already has ${when} on route ${route}.`;
}

// A main-fleet bus can still be saved. The warning is the part of the day it already runs.
export function mainFleetWarnings({ bus, portions, fleet } = {}) {
  const key = busKey(bus);
  const want = ['AM', 'MID', 'PM'].filter((part) => (portions || []).map((item) => clean(item).toUpperCase()).includes(part));
  if (!key || !want.length) return [];
  const row = (fleet || []).find((item) => busKey(item?.bus) === key);
  if (!row) return [];
  const warnings = [];
  for (const job of row.routes || []) {
    const overlap = want.filter((part) => (job.portions || []).includes(part));
    const sentence = fleetOverlapSentence(clean(bus).replace(/^0+(?=\d)/, ''), job.route, overlap);
    if (sentence) warnings.push(sentence);
  }
  return warnings;
}

export function mainFleetMarkup(fleet, selected = '') {
  const want = busKey(selected);
  const rows = (fleet || [])
    .map((item) => {
      const bus = clean(item?.bus);
      if (!bus) return '';
      const kind = (item.routes || [])
        .map((job) => {
          const route = clean(job?.route);
          const portions = ['AM', 'MID', 'PM'].filter((part) => (job?.portions || []).includes(part));
          if (!route) return portions.join(', ');
          return portions.length ? `Route ${route} · ${portions.join(', ')}` : `Route ${route}`;
        })
        .filter(Boolean)
        .join(' · ');
      const picked = want && busKey(bus) === want ? ' is-selected' : '';
      return `<div class="board-spare-choice${picked}"><span class="board-spare-choice-bus">${escapeHtml(bus)}</span><span class="board-spare-choice-kind">${escapeHtml(kind)}</span><button type="button" class="board-spare-use" data-spare-use="${escapeHtml(bus)}" aria-label="Select main fleet bus ${escapeHtml(bus)}">Use</button></div>`;
    })
    .join('');
  return rows || '<p class="board-empty">No buses on routes.</p>';
}

function portionAssignPrompt(spares, usual) {
  const map = portionSpareMap(spares);
  const bus = clean(usual) || '__';
  const stays = (run) => Boolean(busKey(usual)) && busKey(map[run]) === busKey(usual);
  const out = PORTION_RUNS.filter((run) => !stays(run));
  if (busKey(usual) && out.length < PORTION_RUNS.length) {
    if (!out.length) return `Bus ${bus} stays in service. Choose morning, midday, or afternoon.`;
    const when = joinPhrase(out.map((run) => PORTION_DAY[run]));
    const named = out.filter((run) => map[run]);
    const empty = out.filter((run) => !map[run]);
    const sameSpare = named.length > 0 && named.every((run) => busKey(map[run]) === busKey(map[named[0]]));
    if (!empty.length && sameSpare) return `Mark bus ${bus} out for ${when} with spare ${map[named[0]]}?`;
    if (!named.length) return `Mark bus ${bus} out for ${when} with no spare?`;
    let line = `Mark bus ${bus} out for ${when} with ${joinPhrase(named.map((run) => `spare ${map[run]} for ${run}`))}?`;
    if (empty.length === 1) line += ` ${empty[0]} has no spare.`;
    else if (empty.length > 1) line += ` ${empty.join(' and ')} have no spare.`;
    return line;
  }
  const filled = PORTION_RUNS.filter((run) => map[run]);
  const empty = PORTION_RUNS.filter((run) => !map[run]);
  const same = PORTION_RUNS.every((run) => busKey(map[run]) === busKey(map.AM));
  if (same) {
    if (!map.AM) return `Mark Bus ${bus} out of service with no spare?`;
    return `Assign Spare Bus ${map.AM} to replace Bus ${bus}?`;
  }
  const named = filled.map((run) => `spare ${map[run]} for ${run}`);
  const list = named.length === 1 ? named[0] : `${named.slice(0, -1).join(', ')} and ${named.at(-1)}`;
  let line = `Assign ${list} to replace bus ${bus}?`;
  if (empty.length === 1) line += ` ${empty[0]} has no spare.`;
  else if (empty.length > 1) line += ` ${empty.join(' and ')} have no spare.`;
  return line;
}

export function spareAssignPrompt(spare, usual) {
  if (spare && typeof spare === 'object') return portionAssignPrompt(spare, usual);
  return `Assign Spare Bus ${clean(spare) || '__'} to replace Bus ${clean(usual) || '__'}?`;
}

// A spare covers today only, a number of days, or it stays until someone takes it down.
export function spareCovers(duration) {
  if (duration === 'indefinitely' || duration?.indefinite === true) return 'indefinitely';
  if (duration === 'today' || duration?.today === true) return 'today';
  const raw = duration && typeof duration === 'object' ? (duration.covers ?? duration.days) : duration;
  if (raw === 'indefinitely') return 'indefinitely';
  if (raw === 'today') return 'today';
  const days = Number(raw);
  if (Number.isInteger(days) && days >= 1 && days <= MAX_SPARE_DAYS) return days;
  return null;
}

// Replace stays hidden until both a spare bus and a duration are chosen.
export function spareReplacementReady(spare, duration) {
  return Boolean(clean(spare)) && spareCovers(duration) != null;
}

// The dark bus leaves the watch. The spare is watched for the same start.
// A second spare keeps the original bus as the one that is out.
export function sendSpare(routeBuses, usualStarts, outOfService, alert, spareBus, duration) {
  const spare = clean(spareBus);
  if (!spare) throw new Error('Name the spare bus.');
  const covers = spareCovers(duration);
  if (covers == null) throw new Error('Choose today only, a number of days, or indefinitely.');
  const found = watchRow(routeBuses, usualStarts, alert);
  if (!found) throw new Error('That dark bus is no longer being watched.');
  const { source, row } = found;
  if (spare.toLowerCase() === clean(row.bus).toLowerCase()) {
    throw new Error('Pick a different bus than the one that is dark.');
  }
  const existing = outOfServiceForWatch(outOfService, row);
  const usualBus = existing?.usualBus || row.bus;
  if (spare.toLowerCase() === clean(usualBus).toLowerCase()) {
    throw new Error('That is the bus that is already out.');
  }
  const nextRoute = source === 'route' ? saveRouteBus(routeBuses, { ...row, bus: spare }) : routeBuses || [];
  const nextUsual = source === 'usual' ? saveUsualStart(usualStarts, { ...row, bus: spare }) : usualStarts || [];
  const nextOut = addOutOfService(outOfService, {
    route: row.route,
    run: row.run,
    usualBus,
    spareBus: spare,
    note: existing?.note || 'Dark bus',
    covers,
  });
  return { routeBuses: nextRoute, usualStarts: nextUsual, outOfService: nextOut };
}

// Live Zonar status is keyed by "bus|run". A morning Power On does not clear
// the afternoon start. A pairing with no run can use a bus-only status.
export function pairingsToRuns(pairings, live = {}) {
  return (pairings || []).map((pairing) => {
    const bus = clean(pairing?.bus).toLowerCase();
    const run = clean(pairing?.run).toLowerCase();
    const status = live[`${bus}|${run}`] || (run ? {} : live[bus]) || {};
    return {
      id: clean(pairing?.id),
      route: clean(pairing?.route),
      bus: clean(pairing?.bus),
      run: clean(pairing?.run),
      clockIn: pairing?.clockIn,
      clockOut: pairing?.clockOut || '',
      poweredOnAt: status.poweredOnAt || '',
      lastStopVisited: Boolean(status.lastStopVisited),
    };
  });
}

function coversLabel(covers) {
  if (covers === 'indefinitely') return 'Indefinitely';
  if (covers === 'today') return 'Today only';
  const days = Number(covers);
  if (Number.isInteger(days) && days >= 1) return days === 1 ? 'For 1 day' : `For ${days} days`;
  return '';
}

export function outOfServiceDateLabel(iso, now = new Date()) {
  const [year, month, date] = String(iso || '').split('-').map(Number);
  if (!year || !month || !date) return '';
  const value = new Date(year, month - 1, date);
  const options = { weekday: 'short', month: 'short', day: 'numeric' };
  if (value.getFullYear() !== now.getFullYear()) options.year = 'numeric';
  return value.toLocaleString('en-US', options);
}

function dayOrdinal(day) {
  const number = Number(day);
  const teen = number % 100;
  if (teen >= 11 && teen <= 13) return `${number}th`;
  if (number % 10 === 1) return `${number}st`;
  if (number % 10 === 2) return `${number}nd`;
  if (number % 10 === 3) return `${number}rd`;
  return `${number}th`;
}

// The period is chosen after this button. A later chart day is the only day the button names.
export function outOfServiceAddLabel(iso, today = boardDate()) {
  const day = String(iso || '');
  if (!day || day === today) return 'Add Out of Service Bus';
  const [year, month, date] = day.split('-').map(Number);
  if (!year || !month || !date) return 'Add Out of Service Bus';
  const value = new Date(year, month - 1, date);
  const weekday = value.toLocaleString('en-US', { weekday: 'long' });
  const monthName = value.toLocaleString('en-US', { month: 'short' });
  return `Add Out of Service Bus on ${weekday}, ${monthName} ${dayOrdinal(date)}`;
}

export function outOfServiceDateChoices(from = new Date(), count = MAX_SPARE_DAYS) {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const total = Number.isInteger(count) && count > 0 ? Math.min(count, MAX_SPARE_DAYS) : MAX_SPARE_DAYS;
  const choices = [];
  for (let index = 0; index < total; index += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const value = boardDate(date);
    choices.push({ value, label: outOfServiceDateLabel(value, start) });
  }
  return choices;
}

export function normalizeOutOfServicePeriods(value) {
  const source = Array.isArray(value) ? value : [];
  const periods = [];
  for (const item of source) {
    const start = clean(item?.start);
    const end = clean(item?.end).toLowerCase() === 'indefinitely' ? 'indefinitely' : clean(item?.end);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) continue;
    if (end !== 'indefinitely' && !/^\d{4}-\d{2}-\d{2}$/.test(end)) continue;
    if (end !== 'indefinitely' && end < start) continue;
    periods.push({ start, end });
  }
  return periods;
}

export function outOfServicePeriodLabel(period) {
  const start = outOfServiceDateLabel(period?.start);
  if (!start) return '';
  if (period?.end === 'indefinitely') return `${start} – Indefinitely`;
  if (period?.start === period?.end) return start;
  const end = outOfServiceDateLabel(period?.end);
  return end ? `${start} – ${end}` : start;
}

// The record button says when this bus is marked out. A start of today, or any
// earlier day, is already due. A later start waits until that morning.
function outOfServiceScopePhrase(portions) {
  if (!Array.isArray(portions)) return '';
  const list = PORTION_RUNS.filter((part) => portions.includes(part));
  if (!list.length || list.length === PORTION_RUNS.length) return '';
  const when = list.map((part) => PORTION_DAY[part]);
  return ` for ${when.length === 1 ? when[0] : `${when[0]} and ${when[1]}`}`;
}

export function outOfServiceRecordLabel(bus, periods, today = boardDate(), portions) {
  const number = clean(bus) || '__';
  const scope = outOfServiceScopePhrase(portions);
  const starts = normalizeOutOfServicePeriods(periods)
    .map((period) => period.start)
    .sort();
  const start = starts[0] || '';
  if (!start || start <= today) return `Mark Bus ${number} as out of service${scope} starting now`;
  const when = outOfServiceDateLabel(start);
  return `Mark Bus ${number} as out of service${scope} starting on ${when || start}`;
}

function outOfServiceCoversLines(row) {
  const periods = normalizeOutOfServicePeriods(row?.periods);
  if (periods.length) return periods.map(outOfServicePeriodLabel).filter(Boolean);
  const cover = coversLabel(row?.covers);
  return cover ? [cover] : [];
}

function outOfServiceActiveOn(row, date) {
  const periods = normalizeOutOfServicePeriods(row?.periods);
  if (!periods.length || !date) return true;
  return periods.some((period) => date >= period.start && (period.end === 'indefinitely' || date <= period.end));
}

function outOfServiceOnRack(row, date) {
  const periods = normalizeOutOfServicePeriods(row?.periods);
  if (!periods.length || !date) return true;
  return periods.some((period) => period.end === 'indefinitely' || period.end >= date);
}

function neededPool(route, spedRoutes) {
  if (!clean(route)) return '';
  if (isSpedRoute(route)) return 'sped';
  const key = routeKey(route);
  const listed = (spedRoutes || []).some((name) => routeKey(name) === key);
  return listed ? 'sped' : 'reg';
}

function poolFit(bus, sped, reg) {
  if (!clean(bus)) return 'none';
  return spareListKind(bus, sped, reg) || 'other';
}

function spareFitsRoute(row, bus, sped, reg, spedRoutes) {
  if (!clean(bus) || busKey(bus) === busKey(row?.usualBus)) return false;
  const fit = poolFit(bus, sped, reg);
  if (fit === 'other') return true;
  const needed = neededPool(row?.route, spedRoutes);
  return !needed || fit === needed;
}

function outOfServiceWho(row, { capital = false } = {}) {
  if (clean(row?.route)) return `${capital ? 'Route' : 'route'} ${clean(row.route)}`;
  return `${capital ? 'Bus' : 'bus'} ${clean(row.usualBus)}`;
}

function copyOutOfServiceRow(row) {
  return {
    ...row,
    ...(hasPortionSpares(row) ? { spares: { ...row.spares } } : {}),
    ...(row?.days && typeof row.days === 'object' ? { days: { ...row.days } } : {}),
    ...(Array.isArray(row?.periods) ? { periods: row.periods.map((period) => ({ ...period })) } : {}),
  };
}

function writePortion(row, portion, spare) {
  const limited = portionRun(row.run);
  if (!hasPortionSpares(row) && limited) {
    row.spareBus = clean(spare);
    return;
  }
  if (!hasPortionSpares(row)) {
    const current = clean(row.spareBus);
    row.spares = { AM: current, MID: current, PM: current };
    row.run = '';
  } else {
    row.spares = portionSpareMap(row.spares);
  }
  row.spares[portion] = clean(spare);
  row.spareBus = sharedSpare(row.spares);
}

function assignPortionSpare(list, id, spareBus, portion) {
  const source = Array.isArray(list) ? list : [];
  const target = source.find((row) => row.id === id);
  if (!target) throw new Error('That bus is no longer out of service.');
  const nextSpare = clean(spareBus);
  if (nextSpare && busKey(nextSpare) === busKey(target.usualBus)) {
    throw new Error('That is the bus that is already out.');
  }
  const current = patternSpare(target, portion);
  if (current == null) return source;
  if (busKey(nextSpare) === busKey(current)) return source;
  const rows = source.map(copyOutOfServiceRow);
  const copy = rows.find((row) => row.id === id);
  writePortion(copy, portion, nextSpare);
  if (nextSpare) {
    const holders = rows.filter((row) => row.id !== id && busKey(patternSpare(row, portion)) === busKey(nextSpare));
    if (holders.length) {
      writePortion(holders[0], portion, current);
      for (const extra of holders.slice(1)) writePortion(extra, portion, '');
    }
  }
  return rows;
}

function clearSpareBus(list, spare) {
  const key = busKey(spare);
  let changed = false;
  const next = (list || []).map((row) => {
    if (hasPortionSpares(row)) {
      const spares = portionSpareMap(row.spares);
      let touched = false;
      for (const portion of PORTION_RUNS) {
        if (busKey(spares[portion]) !== key) continue;
        spares[portion] = '';
        touched = true;
      }
      if (!touched) return row;
      changed = true;
      return { ...row, spares, spareBus: sharedSpare(spares) };
    }
    if (busKey(row.spareBus) !== key) return row;
    changed = true;
    return { ...row, spareBus: '' };
  });
  return changed ? next : list;
}

// A spare moves onto one out-of-service row. If another row already has that
// spare, the two rows trade, so a covered bus is not left without one.
// A portion trades only that part of the day.
export function assignOutOfServiceSpare(list, id, spareBus, portion = '') {
  const run = portionRun(portion);
  if (run) return assignPortionSpare(list, id, spareBus, run);
  const source = Array.isArray(list) ? list : [];
  const target = source.find((row) => row.id === id);
  if (!target) throw new Error('That bus is no longer out of service.');
  const nextSpare = clean(spareBus);
  if (nextSpare && busKey(nextSpare) === busKey(target.usualBus)) {
    throw new Error('That is the bus that is already out.');
  }
  if (busKey(nextSpare) === busKey(target.spareBus) && !hasPortionSpares(target)) return source;
  const rows = source.map(copyOutOfServiceRow);
  const copy = rows.find((row) => row.id === id);
  const holders = nextSpare
    ? rows.filter((row) => row.id !== id && busKey(row.spareBus) === busKey(nextSpare) && !hasPortionSpares(row))
    : [];
  const previous = clean(copy.spareBus);
  copy.spareBus = nextSpare;
  if (hasPortionSpares(copy)) {
    copy.spares = { AM: nextSpare, MID: nextSpare, PM: nextSpare };
  }
  if (holders.length) {
    holders[0].spareBus = previous;
    for (const extra of holders.slice(1)) extra.spareBus = '';
  }
  return rows;
}

// Point a spare at an out-of-service row, or clear it when the row id is blank.
// A portion id looks like "bus|11|AM".
export function placeOutOfServiceSpare(list, spareBus, oosId) {
  const spare = clean(spareBus);
  if (!spare) throw new Error('Name the spare bus.');
  const rows = Array.isArray(list) ? list : [];
  if (!clean(oosId)) return clearSpareBus(rows, spare);
  const split = clean(oosId).match(/^(.*)\|(AM|MID|PM)$/i);
  if (split) return assignOutOfServiceSpare(rows, split[1], spare, split[2]);
  return assignOutOfServiceSpare(rows, oosId, spare);
}

function chairsOk(row, bus, sped, reg, wheelchairs) {
  const needed = routeWheelchairNeed(wheelchairs, row?.route);
  if (!needed) return true;
  const kind = spareKind(bus, sped, reg);
  if (kind == null) return true;
  const count = wheelchairCount(kind);
  return count != null && count >= needed;
}

function assignmentOk(row, bus, ctx) {
  return spareFitsRoute(row, bus, ctx.sped, ctx.reg, ctx.spedRoutes) && chairsOk(row, bus, ctx.sped, ctx.reg, ctx.wheelchairs);
}

function openPoolBus(pool, used, out, row, ctx) {
  const found = (pool || []).find((item) => {
    const key = busKey(item?.bus);
    if (!key || used.has(key) || out.has(key) || key === busKey(row?.usualBus)) return false;
    return chairsOk(row, item.bus, ctx.sped, ctx.reg, ctx.wheelchairs);
  });
  return found ? clean(found.bus) : '';
}

// Keep a spare that already matches. Fill the rest from open spares of the
// right kind, then trade when two routes are each holding the other's spare.
function proposeSpareAssignments(rows, options = {}) {
  const sped = options.sped || [];
  const reg = options.reg || [];
  const spedRoutes = options.spedRoutes || [];
  const wheelchairs = options.wheelchairs || {};
  const ctx = { sped, reg, spedRoutes, wheelchairs };
  const source = Array.isArray(rows) ? rows : [];
  const assignment = new Map(source.map((row) => [row.id, clean(row.spareBus)]));
  const pools = { sped, reg };
  const out = new Set(source.map((row) => busKey(row.usualBus)).filter(Boolean));
  const used = new Set([...assignment.values()].map((bus) => busKey(bus)).filter(Boolean));

  const give = (row, bus) => {
    const previous = assignment.get(row.id);
    if (busKey(previous) && busKey(previous) !== busKey(bus)) used.delete(busKey(previous));
    assignment.set(row.id, clean(bus));
    used.add(busKey(bus));
  };

  const findOpen = (row, ignoreBus = '') => {
    const ignore = busKey(ignoreBus);
    if (ignore) used.delete(ignore);
    const needed = neededPool(row.route, spedRoutes);
    const kinds = needed ? [needed] : ['reg', 'sped'];
    let bus = '';
    for (const kind of kinds) {
      const found = openPoolBus(pools[kind], used, out, row, ctx);
      if (found && busKey(found) !== ignore && assignmentOk(row, found, ctx)) {
        bus = found;
        break;
      }
    }
    if (ignore) used.add(ignore);
    return bus;
  };

  let changed = true;
  while (changed) {
    changed = false;
    for (const row of source) {
      if (assignmentOk(row, assignment.get(row.id), ctx)) continue;
      const bus = findOpen(row);
      if (!bus) continue;
      give(row, bus);
      changed = true;
    }
  }

  let moved = true;
  while (moved) {
    moved = false;
    for (const row of source) {
      if (assignmentOk(row, assignment.get(row.id), ctx)) continue;
      const current = assignment.get(row.id);
      for (const other of source) {
        if (other.id === row.id) continue;
        const theirs = assignment.get(other.id);
        if (!theirs || !assignmentOk(row, theirs, ctx)) continue;
        if (busKey(theirs) === busKey(row.usualBus) || busKey(current) === busKey(other.usualBus)) continue;
        if (current && assignmentOk(other, current, ctx)) {
          assignment.set(row.id, theirs);
          assignment.set(other.id, current);
          moved = true;
          break;
        }
        const open = findOpen(other, theirs);
        if (!open) continue;
        used.delete(busKey(theirs));
        if (current) used.delete(busKey(current));
        assignment.set(other.id, open);
        assignment.set(row.id, theirs);
        used.add(busKey(open));
        used.add(busKey(theirs));
        moved = true;
        break;
      }
      if (moved) break;
    }
  }
  return assignment;
}

function openSpareForPortion(row, portion, used, out, pools, ctx) {
  const needed = neededPool(row.route, ctx.spedRoutes);
  const kinds = needed ? [needed] : ['reg', 'sped'];
  for (const kind of kinds) {
    const found = (pools[kind] || []).find((item) => {
      const key = busKey(item?.bus);
      if (!key || used[portion].has(key) || out.has(key) || key === busKey(row?.usualBus)) return false;
      return assignmentOk(row, item.bus, ctx);
    });
    if (found) return clean(found.bus);
  }
  return '';
}

// Fill portions that have no spare. A portion that already has one stays as it is,
// and a spare used in the morning can still cover a different bus in the afternoon.
function fillEmptyPortions(rows, options = {}) {
  const source = Array.isArray(rows) ? rows : [];
  if (!source.some(hasPortionSpares)) return { rows: source, changed: false };
  const sped = options.sped || [];
  const reg = options.reg || [];
  const ctx = { sped, reg, spedRoutes: options.spedRoutes || [], wheelchairs: options.wheelchairs || {} };
  const pools = { sped, reg };
  const used = { AM: new Set(), MID: new Set(), PM: new Set() };
  const out = new Set(source.map((row) => busKey(row.usualBus)).filter(Boolean));
  for (const row of source) {
    for (const portion of PORTION_RUNS) {
      const key = busKey(patternSpare(row, portion));
      if (key) used[portion].add(key);
    }
  }
  let changed = false;
  const next = source.map((row) => {
    if (!hasPortionSpares(row)) return row;
    const spares = portionSpareMap(row.spares);
    let touched = false;
    for (const portion of PORTION_RUNS) {
      if (clean(spares[portion])) continue;
      const bus = openSpareForPortion(row, portion, used, out, pools, ctx);
      if (!bus) continue;
      spares[portion] = bus;
      used[portion].add(busKey(bus));
      touched = true;
    }
    if (!touched) return row;
    changed = true;
    return { ...row, spares, spareBus: sharedSpare(spares) };
  });
  return { rows: changed ? next : source, changed };
}

// Apply the matching proposal. A row that already has a bus is not left empty.
// Portion rows only gain a spare where that part of the day is blank.
export function applyOutOfServiceSpares(list, options = {}) {
  const source = Array.isArray(list) ? list : [];
  const legacy = source.filter((row) => !hasPortionSpares(row));
  const proposed = proposeSpareAssignments(legacy, options);
  let changed = false;
  const next = source.map((row) => {
    if (hasPortionSpares(row)) return row;
    const spare = proposed.get(row.id);
    if (spare == null || busKey(spare) === busKey(row.spareBus)) return row;
    changed = true;
    return { ...row, spareBus: clean(spare) };
  });
  const filled = fillEmptyPortions(changed ? next : source, options);
  if (!changed && !filled.changed) return source;
  return filled.rows;
}

function countLabel(count, singular, plural) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function assignmentFit(row, sped, reg, spedRoutes, wheelchairs) {
  if (busKey(row?.spareBus) && busKey(row.spareBus) === busKey(row?.usualBus)) {
    return { ok: true, text: 'Still on this bus' };
  }
  const needed = neededPool(row?.route, spedRoutes);
  const fit = poolFit(row?.spareBus, sped, reg);
  if (fit === 'none') {
    if (needed === 'sped') return { ok: false, text: 'Needs a sped spare' };
    if (needed === 'reg') return { ok: false, text: 'Needs a regular-ed spare' };
    return { ok: false, text: 'Needs a spare' };
  }
  if (fit === 'other') return { ok: true, text: 'Covered by a bus that is not on the spare list' };
  if (needed && fit !== needed) {
    return {
      ok: false,
      text: fit === 'sped' ? 'Sped spare on a regular-ed route' : 'Regular-ed spare on a sped route',
    };
  }
  const neededChairs = routeWheelchairNeed(wheelchairs, row?.route);
  if (neededChairs && !chairsOk(row, row.spareBus, sped, reg, wheelchairs)) {
    const warning = wheelchairWarning(row.spareBus, spareKind(row.spareBus, sped, reg), neededChairs, clean(row.route));
    return { ok: false, text: warning || `Needs ${wheelchairPhrase(neededChairs)}.` };
  }
  return { ok: true, text: fit === 'sped' ? 'Sped spare' : 'Regular-ed spare' };
}

function spareOptionLabel(bus, kind, holder) {
  const type = clean(kind) ? ` · ${clean(kind)}` : '';
  if (!holder) return `${clean(bus)}${type}`;
  return `${clean(bus)}${type} · switch with ${outOfServiceWho(holder)}`;
}

function spareUses(bus, rows) {
  const found = [];
  for (const row of rows || []) {
    if (hasPortionSpares(row)) {
      for (const portion of PORTION_RUNS) {
        if (busKey(row.spares?.[portion]) !== busKey(bus)) continue;
        found.push({
          id: `${row.id}|${portion}`,
          who: `${outOfServiceWho(row)} ${portion}`,
          label: `${outOfServiceWho(row, { capital: true })} ${portion}`,
        });
      }
      continue;
    }
    if (busKey(row.spareBus) !== busKey(bus)) continue;
    found.push({ id: row.id, who: outOfServiceWho(row), label: outOfServiceWho(row, { capital: true }) });
  }
  return found;
}

function spareChoiceGroups(rows, target, sped, reg, portion = '') {
  const used = new Map();
  for (const row of rows) {
    const spare = portion ? patternSpare(row, portion) : clean(row.spareBus);
    const key = busKey(spare);
    if (key && row.id !== target.id && !used.has(key)) used.set(key, row);
  }
  const out = new Set(rows.map((row) => busKey(row.usualBus)).filter(Boolean));
  const currentSpare = portion ? patternSpare(target, portion) : clean(target.spareBus);
  const current = busKey(currentSpare);
  const seen = new Set();
  const groups = { sped: [], reg: [], other: [] };
  const push = (group, bus, kind, holder) => {
    const key = busKey(bus);
    if (!key || seen.has(key)) return;
    if (key === busKey(target.usualBus) && key !== current) return;
    if (key !== current && out.has(key)) return;
    seen.add(key);
    groups[group].push({ bus: clean(bus), kind: clean(kind), holder: holder || null });
  };
  for (const row of sped || []) push('sped', row.bus, row.kind, used.get(busKey(row.bus)));
  for (const row of reg || []) push('reg', row.bus, row.kind, used.get(busKey(row.bus)));
  if (current && !seen.has(current)) push('other', currentSpare, '', null);
  return groups;
}

function spareSelectMarkup(rows, target, sped, reg, portion = '') {
  const groups = spareChoiceGroups(rows, target, sped, reg, portion);
  const currentSpare = portion ? patternSpare(target, portion) : clean(target.spareBus);
  const current = busKey(currentSpare);
  const options = (choices) =>
    choices
      .map((choice) => {
        const selected = busKey(choice.bus) === current ? ' selected' : '';
        const holder = choice.holder
          ? portion
            ? { ...choice.holder, portion }
            : choice.holder
          : null;
        const label = holder && portion ? `${spareOptionLabel(choice.bus, choice.kind, holder)} ${portion}` : spareOptionLabel(choice.bus, choice.kind, choice.holder);
        return `<option value="${escapeHtml(choice.bus)}"${selected}>${escapeHtml(label)}</option>`;
      })
      .join('');
  const group = (label, choices) => (choices.length ? `<optgroup label="${escapeHtml(label)}">${options(choices)}</optgroup>` : '');
  const who = outOfServiceWho(target);
  const portionAttr = portion ? ` data-oos-portion="${escapeHtml(portion)}"` : '';
  const heading = portion || 'Spare';
  const named = portion ? `${portion} spare for ${who}` : `Spare for ${who}`;
  return `<label class="board-oos-assign">${escapeHtml(heading)}<select data-oos-assign="${escapeHtml(target.id)}"${portionAttr} aria-label="${escapeHtml(named)}"><option value=""${current ? '' : ' selected'}>No spare</option>${group('Sped spare buses', groups.sped)}${group('Regular-ed spares', groups.reg)}${group('Other bus', groups.other)}</select></label>`;
}

function coveringLabel(spareBus, rows) {
  const uses = spareUses(spareBus, rows);
  if (!uses.length) return 'Open';
  return `Covering ${uses.map((item) => item.who).join(' and ')}`;
}

function sparePlaceMarkup(bus, kind, rows) {
  const uses = spareUses(bus, rows);
  const held = new Set(uses.map((item) => item.id));
  const legacyChoices = (rows || [])
    .filter((row) => !hasPortionSpares(row) && (held.has(row.id) || busKey(row.usualBus) !== busKey(bus)))
    .map((row) => ({ id: row.id, label: outOfServiceWho(row, { capital: true }) }));
  const portionChoices = (rows || [])
    .filter((row) => hasPortionSpares(row) && busKey(row.usualBus) !== busKey(bus))
    .flatMap((row) => PORTION_RUNS.map((portion) => ({ id: `${row.id}|${portion}`, label: `${outOfServiceWho(row, { capital: true })} ${portion}` })));
  const choices = [...legacyChoices, ...portionChoices];
  const selectedId = uses.length === 1 ? uses[0].id : '';
  const options = choices
    .map((choice) => {
      const selected = choice.id === selectedId ? ' selected' : '';
      return `<option value="${escapeHtml(choice.id)}"${selected}>${escapeHtml(choice.label)}</option>`;
    })
    .join('');
  const openSelected = uses.length ? '' : ' selected';
  const several = uses.length > 1 ? '<option value="__several__" selected disabled>Several portions</option>' : '';
  const type = clean(kind) ? ` <span class="board-oos-spare-kind">${escapeHtml(kind)}</span>` : '';
  return `<li class="board-oos-spare-row"><p class="board-oos-spare-name"><strong>${escapeHtml(bus)}</strong>${type}</p><p class="board-oos-spare-use">${escapeHtml(coveringLabel(bus, rows))}</p><select data-spare-place="${escapeHtml(bus)}" aria-label="Assignment for spare ${escapeHtml(bus)}">${several}<option value=""${openSelected}>Open</option>${options}</select></li>`;
}

function rowFit(row, sped, reg, spedRoutes, wheelchairs) {
  if (!hasPortionSpares(row)) return assignmentFit(row, sped, reg, spedRoutes, wheelchairs);
  const parts = PORTION_RUNS.map((portion) => ({
    portion,
    ...assignmentFit({ ...row, spareBus: clean(row.spares?.[portion]) }, sped, reg, spedRoutes, wheelchairs),
  }));
  if (parts.every((part) => part.ok)) {
    const texts = [...new Set(parts.map((part) => part.text))];
    return { ok: true, text: texts.length === 1 ? texts[0] : parts.map((part) => `${part.portion} ${part.text}`).join('. ') };
  }
  return { ok: false, text: parts.filter((part) => !part.ok).map((part) => `${part.portion}: ${part.text}`).join(' ') };
}

function portionFillNotes(rows, sped, reg, spedRoutes, wheelchairs) {
  const filled = fillEmptyPortions(rows, { sped, reg, spedRoutes, wheelchairs });
  const moves = [];
  const shortages = [];
  for (const row of rows || []) {
    if (!hasPortionSpares(row)) continue;
    const after = filled.rows.find((item) => item.id === row.id) || row;
    for (const portion of PORTION_RUNS) {
      const before = clean(row.spares?.[portion]);
      const next = clean(after.spares?.[portion]);
      if (!next || busKey(next) === busKey(before)) continue;
      const kind = spareListKind(next, sped, reg);
      const kindLabel = kind === 'sped' ? 'a sped spare' : kind === 'reg' ? 'a regular-ed spare' : 'a spare';
      const listed = spareKind(next, sped, reg);
      const type = listed ? ` (${listed})` : '';
      moves.push(`${outOfServiceWho(row, { capital: true })} gets bus ${clean(next)} for ${portion}, ${kindLabel}${type}.`);
    }
    const still = PORTION_RUNS.filter((portion) => !clean(after.spares?.[portion]));
    if (still.length) {
      const needed = neededPool(row.route, spedRoutes);
      const kind = needed === 'sped' ? 'sped spare' : needed === 'reg' ? 'regular-ed spare' : 'spare';
      shortages.push(`No open ${kind} is left for ${outOfServiceWho(row)} ${still.join(' and ')}.`);
    }
  }
  return { moves, shortages };
}

function managerSummary(rows, sped, reg, spedRoutes, wheelchairs) {
  const openSped = (sped || []).filter((row) => clean(row.bus) && coveringLabel(row.bus, rows) === 'Open').length;
  const openReg = (reg || []).filter((row) => clean(row.bus) && coveringLabel(row.bus, rows) === 'Open').length;
  const open = `${countLabel(openSped, 'sped spare is', 'sped spares are')} open. ${countLabel(openReg, 'regular-ed spare is', 'regular-ed spares are')} open.`;
  if (!rows.length) return `No buses are out of service. ${open}`;
  const needy = rows.filter((row) => !rowFit(row, sped, reg, spedRoutes, wheelchairs).ok).length;
  const lead = rows.length === 1 ? '1 bus is out of service.' : `${rows.length} buses are out of service.`;
  let fit = 'Each one has an appropriate spare.';
  if (rows.length === 1 && needy === 0) fit = 'It has an appropriate spare.';
  else if (needy === 1) fit = '1 still needs an appropriate spare.';
  else if (needy > 1) fit = `${needy} still need an appropriate spare.`;
  return `${lead} ${fit} ${open}`;
}

function proposalNotes(rows, proposed, sped, reg, spedRoutes, wheelchairs) {
  const moves = [];
  const shortages = [];
  const ctx = { sped, reg, spedRoutes, wheelchairs };
  for (const row of rows) {
    const next = proposed.get(row.id);
    if (busKey(next) !== busKey(row.spareBus) && clean(next)) {
      const kind = spareListKind(next, sped, reg);
      const kindLabel = kind === 'sped' ? 'a sped spare' : kind === 'reg' ? 'a regular-ed spare' : 'a spare';
      const listed = spareKind(next, sped, reg);
      const type = listed ? ` (${listed})` : '';
      moves.push(`${outOfServiceWho(row, { capital: true })} gets bus ${clean(next)}, ${kindLabel}${type}.`);
    }
    if (!assignmentOk(row, next, ctx)) {
      const neededChairs = routeWheelchairNeed(wheelchairs, row.route);
      if (spareFitsRoute(row, next, sped, reg, spedRoutes) && neededChairs) {
        shortages.push(`No open spare with ${wheelchairPhrase(neededChairs)} is left for ${outOfServiceWho(row)}.`);
      } else {
        const needed = neededPool(row.route, spedRoutes);
        const kind = needed === 'sped' ? 'sped spare' : needed === 'reg' ? 'regular-ed spare' : 'spare';
        shortages.push(`No open ${kind} is left for ${outOfServiceWho(row)}.`);
      }
    }
  }
  return { moves, shortages };
}

// The key rack at Transportation. One empty screw sits between 28 and 29.
// 89, 90, A3, and A7 are written on keys, not on hooks, so they are not positions.
const KEY_RACK_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18'],
  ['19', '20', '21', '22', '23', '24', '25', '26', '27', '28', '', '29', '30', '31', '32', '33', '34', '35'],
  ['36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46', '47', '48', '49', '50', '51', '52', '53'],
  ['54', '55', '56', '57', '58', '59', '60', '61', '62', '63', '64', '65', '66', '67', '68', '69', '70', '71'],
  ['72', '73', '74', '75', '76', '77', '78', '79', '80', '81', '82', '83', '84', '85', '86', '87', '88', 'A41'],
];

function keyRackSpareLines(row) {
  if (hasPortionSpares(row)) {
    const map = portionSpareMap(row.spares);
    const same = PORTION_RUNS.every((run) => busKey(map[run]) === busKey(map.AM));
    if (same) {
      if (!map.AM) return ['No spare'];
      if (busKey(map.AM) === busKey(row.usualBus)) return ['No spare marked'];
      return [`Spare ${map.AM}`];
    }
    return PORTION_RUNS.map((run) => {
      if (!map[run]) return `${run} has no spare`;
      if (busKey(map[run]) === busKey(row.usualBus)) return `${run} no spare marked`;
      return `${run} spare ${map[run]}`;
    });
  }
  const spare = clean(row?.spareBus);
  const run = clean(row?.run);
  if (!spare) return ['No spare'];
  return [run ? `${run} spare ${spare}` : `Spare ${spare}`];
}

function keyRackFacts(row, { includeRoute = true } = {}) {
  const lines = [];
  if (includeRoute && clean(row?.route)) lines.push(`Route ${clean(row.route)}`);
  lines.push(...keyRackSpareLines(row));
  lines.push(...outOfServiceCoversLines(row));
  if (hasPortionSpares(row) && Object.keys(portionSpareDays(row.days)).length) lines.push('Some days use a different spare.');
  if (clean(row?.note)) lines.push(clean(row.note));
  return lines;
}

function keyIcon() {
  return '<svg class="board-key-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="7.5" cy="8" r="3.4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10.2 10.2 20 20M15.6 16.2l2.2-2.2M17.8 18.4l2.2-2.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
}

// The spare covering an out-of-service bus during this part of the day.
// A bus that stays on its own hook is not spoken for.
// Bus number to the route posted on it. A run-specific bus wins for that part of the day.
export function routesByBus(assignments, portion = '') {
  const run = portionRun(portion);
  const posted = {};
  const exact = {};
  for (const row of assignments || []) {
    const route = clean(row?.route);
    const bus = busKey(row?.bus);
    if (!route || !bus) continue;
    const rowRun = portionRun(row?.run);
    if (run && rowRun === run) exact[bus] = route;
    else if (!rowRun) posted[bus] = route;
  }
  return { ...posted, ...exact };
}

function routeCoveredBy(row, busRoutes) {
  return clean(row?.route) || clean(busRoutes?.[busKey(row?.usualBus)]);
}

function routesCoveredBySpare(rows, bus, date, portion, busRoutes = {}) {
  const run = portionRun(portion);
  if (!run) return [];
  const key = busKey(bus);
  const routes = [];
  for (const row of rows || []) {
    if (!outOfServiceActiveOn(row, date)) continue;
    const spare = spareForPortion(row, run, date);
    if (!spare || busKey(spare) === busKey(row.usualBus) || busKey(spare) !== key) continue;
    const route = routeCoveredBy(row, busRoutes);
    if (route && !routes.includes(route)) routes.push(route);
  }
  return routes;
}

function spareAssignmentWords(routes) {
  if (!routes.length) return '';
  if (routes.length === 1) return `spare for route ${routes[0]}`;
  return `spare for routes ${routes.join(' and ')}`;
}

function portionsBefore(portion) {
  const index = PORTION_RUNS.indexOf(portionRun(portion));
  return index > 0 ? PORTION_RUNS.slice(0, index) : [];
}

function portionsAfter(portion) {
  const index = PORTION_RUNS.indexOf(portionRun(portion));
  return index >= 0 ? PORTION_RUNS.slice(index + 1) : [];
}

function rowOutDuring(row, portion, date) {
  if (!outOfServiceActiveOn(row, date)) return false;
  const spare = spareForPortion(row, portion, date);
  if (spare === null) return false;
  return busKey(spare) !== busKey(row?.usualBus);
}

function tagWasUpWords(past) {
  if (past.length === 1) return `Tag was up for ${past[0]}`;
  if (past.length > 1) return `Tag was up for ${past.join(' and ')}`;
  return '';
}

function tagGoesUpWords(future) {
  if (future.length === 1) return `Tag goes up for ${future[0]}`;
  if (future.length > 1) return `Tag goes up for ${future.join(' and ')}`;
  return '';
}

function segmentRoutesFor(portion, busRoutes, busRoutesByPortion) {
  const exact = busRoutesByPortion && typeof busRoutesByPortion === 'object' ? busRoutesByPortion[portion] : null;
  return exact || busRoutes || {};
}

function segmentRows(rows, date, portion, busRoutes) {
  return (Array.isArray(rows) ? rows : [])
    .filter((row) => rowOutDuring(row, portion, date))
    .sort((a, b) => {
      const routeA = routeCoveredBy(a, busRoutes);
      const routeB = routeCoveredBy(b, busRoutes);
      if (!routeA !== !routeB) return routeA ? -1 : 1;
      return compareAbsentRoutes(routeA, routeB) || busKey(a.usualBus).localeCompare(busKey(b.usualBus), undefined, { numeric: true });
    });
}

function logicSizeText(kind) {
  return clean(kind)
    .replace(/wc\s*\(\s*\d+\s*\)/gi, '')
    .replace(/^[\s·]+|[\s·]+$/g, '')
    .trim();
}

function logicBayText(kind) {
  if (!/wc\s*\(/i.test(clean(kind))) return '';
  const count = wheelchairCount(kind);
  if (count === 1) return '1 wheelchair bay';
  if (count === 0) return 'No wheelchair bays';
  return `${count} wheelchair bays`;
}

// Size and wheelchair bays come from the spare tag when this bus is listed.
// A route's wheelchair need is used when the bus itself has no bay count.
function logicAttributeLines(bus, route, sped, reg, wheelchairs) {
  const lines = [];
  const routeName = clean(route);
  if (routeName) lines.push(`Route ${routeName}`);
  const kind = spareKind(bus, sped, reg);
  if (kind) {
    const size = logicSizeText(kind);
    const bays = logicBayText(kind);
    if (size) lines.push(size);
    if (bays) lines.push(bays);
  }
  const needed = routeWheelchairNeed(wheelchairs, routeName);
  if (needed && !lines.some((line) => line.includes('wheelchair'))) {
    lines.push(needed === 1 ? 'Needs 1 wheelchair' : `Needs ${needed} wheelchairs`);
  }
  return lines;
}

function logicAssignedSpare(row, portion, date) {
  const spare = spareForPortion(row, portion, date);
  if (spare == null) return '';
  if (!clean(spare) || busKey(spare) === busKey(row?.usualBus)) return '?';
  return clean(spare);
}

function logicColumns(pairs, portion, date) {
  const columns = [];
  const seen = new Set();
  for (const row of pairs) {
    const spare = logicAssignedSpare(row, portion, date);
    const key = busKey(spare);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    columns.push(spare);
  }
  return columns.sort((a, b) => {
    if (a === '?') return 1;
    if (b === '?') return -1;
    return a.localeCompare(b, undefined, { numeric: true });
  });
}

function logicBusBadge(bus) {
  return `<span class="board-spare-badge">${escapeHtml(bus)}</span>`;
}

function logicOutBus(bus) {
  return `<span class="board-oos-mark is-crossed"><span class="board-oos-number">${escapeHtml(bus)}</span><span class="board-oos-x" aria-hidden="true"></span></span>`;
}

function logicAddButton(usual, route, portion) {
  const when = portionRun(portion);
  const label = route
    ? `Add an out of service bus for route ${route}, ${when}`
    : `Add an out of service bus for bus ${usual}, ${when}`;
  return `<button type="button" class="board-logic-plus" data-logic-add data-logic-bus="${escapeHtml(usual)}" data-logic-route="${escapeHtml(route)}" data-logic-portion="${escapeHtml(when)}" aria-label="${escapeHtml(label)}">+</button>`;
}

function logicChartRow(row, portion, date, busRoutes, columns, sped, reg, wheelchairs) {
  const usual = clean(row.usualBus);
  const route = routeCoveredBy(row, busRoutes);
  const assigned = logicAssignedSpare(row, portion, date);
  const lines = logicAttributeLines(usual, route, sped, reg, wheelchairs);
  const attrs = lines.map((line) => `<span class="board-logic-attr">${escapeHtml(line)}</span>`).join('');
  const spoken = [`Bus ${usual} is out`, assigned === '?' ? 'No spare' : '', ...lines].filter(Boolean).join('. ');
  const id = clean(row?.id);
  const face = `${logicOutBus(usual)}${attrs}`;
  const busFace = id
    ? `<button type="button" class="board-logic-bus board-logic-edit" data-oos-edit="${escapeHtml(id)}" aria-label="${escapeHtml(`${spoken}. Click to change the part of the day or put this bus back in service.`)}">${face}</button>`
    : `<span class="board-logic-bus">${face}</span>`;
  const cells = columns
    .map((spare) => {
      const matched = busKey(spare) === busKey(assigned);
      const unknown = spare === '?';
      if (unknown && matched) {
        return `<td class="board-logic-mark" data-logic-spare="?">${logicAddButton(usual, route, portion)}</td>`;
      }
      const label = `Bus ${usual} is assigned to bus ${spare}`;
      const mark = matched
        ? `<span class="board-logic-check" role="img" aria-label="${escapeHtml(label)}">✓</span>`
        : '';
      return `<td class="board-logic-mark${matched ? ' is-match' : ''}" data-logic-spare="${escapeHtml(spare)}"${matched ? '' : ' aria-hidden="true"'}>${mark}</td>`;
    })
    .join('');
  const rowLabel = id ? '' : ` aria-label="${escapeHtml(spoken)}"`;
  return `<tr><th scope="row" data-logic-bus="${escapeHtml(usual)}" data-logic-route="${escapeHtml(route)}"${rowLabel}>${busFace}</th>${cells}</tr>`;
}

function chartWeekDates(iso) {
  const [year, month, date] = String(iso || '').split('-').map(Number);
  const current = year && month && date ? new Date(year, month - 1, date) : new Date();
  const start = new Date(current.getFullYear(), current.getMonth(), current.getDate() - current.getDay());
  return Array.from({ length: 7 }, (_, index) =>
    boardDate(new Date(start.getFullYear(), start.getMonth(), start.getDate() + index))
  );
}

export function shiftBoardDate(iso, days) {
  const [year, month, date] = String(iso || '').split('-').map(Number);
  const count = Number(days) || 0;
  if (!year || !month || !date) return boardDate();
  return boardDate(new Date(year, month - 1, date + count));
}

function logicDateNavMarkup(selected, today) {
  const current = selected || today || boardDate();
  const live = today || boardDate();
  const days = chartWeekDates(current)
    .map((iso) => {
      const [, , date] = iso.split('-');
      const [year, month, day] = iso.split('-').map(Number);
      const weekday = new Date(year, month - 1, day).toLocaleString('en-US', { weekday: 'short' });
      const classes = ['board-logic-date'];
      if (iso === current) classes.push('is-selected');
      if (iso === live) classes.push('is-today');
      const currentAttr = iso === current ? ' aria-current="date"' : '';
      return `<button type="button" class="${classes.join(' ')}" data-logic-date="${iso}" aria-label="${escapeHtml(outOfServiceDateLabel(iso))}"${currentAttr}><span class="board-logic-dow">${escapeHtml(weekday)}</span><span class="board-logic-dom">${Number(date)}</span></button>`;
    })
    .join('');
  const arrow = (step, label) =>
    `<button type="button" class="board-logic-arrow" data-logic-step="${step}" aria-label="${label}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${step < 0 ? 'M15 6 9 12l6 6' : 'M9 6l6 6-6 6'}" /></svg></button>`;
  return `${arrow(-1, 'Back to the previous chart date')}<div class="board-logic-dates" role="group" aria-label="Chart dates">${days}</div>${arrow(1, 'Forward to the next chart date')}`;
}

function logicChart(portion, pairs, date, busRoutes, live, sped, reg, wheelchairs) {
  const now = portion === live ? '<span class="board-logic-now">Now</span>' : '';
  const columns = pairs.length ? logicColumns(pairs, portion, date) : [];
  const scale = ` style="--logic-rows:${pairs.length};--logic-cols:${columns.length}"`;
  const section = `class="board-logic-grid${portion === live ? ' is-now' : ''}"${scale} data-logic-portion="${portion}" aria-label="${portion}"`;
  if (!pairs.length) {
    return `<section ${section}><h3>${portion}${now}</h3><p class="board-empty">None</p></section>`;
  }
  const heads = columns
    .map((spare) => {
      const unknown = spare === '?';
      const label = unknown ? ' aria-label="No spare"' : '';
      const face = unknown ? escapeHtml(spare) : logicBusBadge(spare);
      return `<th scope="col" data-logic-column="${escapeHtml(spare)}"${label}>${face}</th>`;
    })
    .join('');
  const body = pairs.map((row) => logicChartRow(row, portion, date, busRoutes, columns, sped, reg, wheelchairs)).join('');
  return `<section ${section}><h3>${portion}${now}</h3><div class="board-logic-scroll"><table class="board-logic-table"><thead><tr><th scope="col">Out</th>${heads}</tr></thead><tbody>${body}</tbody></table></div></section>`;
}

// One chart for AM, one for MID, and one for PM. Rows are the buses that are
// out. Columns are the buses assigned to them. A check marks that spare.
// A bus with no spare is labeled ?. That column gets a plus for each bus,
// which opens the out-of-service form for that route and part of the day.
export function logicGridMarkup(rows, { date = '', current = '', busRoutes = {}, busRoutesByPortion = {}, sped = [], reg = [], wheelchairs = {} } = {}) {
  const today = date || boardDate();
  const live = portionRun(current);
  return PORTION_RUNS.map((portion) => {
    const routes = segmentRoutesFor(portion, busRoutes, busRoutesByPortion);
    const pairs = segmentRows(rows, today, portion, routes);
    return logicChart(portion, pairs, today, routes, live, sped, reg, wheelchairs);
  }).join('');
}

function futureOutStart(rows, date) {
  let start = '';
  for (const row of rows || []) {
    for (const period of normalizeOutOfServicePeriods(row?.periods)) {
      if (period.start > date && (!start || period.start < start)) start = period.start;
    }
  }
  return start;
}

function rowsForKey(rows, bus) {
  const key = busKey(bus);
  return (Array.isArray(rows) ? rows : []).filter((row) => busKey(row?.usualBus) === key);
}

export function keyRackPanelMarkup(rows, bus, date = '') {
  const today = date || boardDate();
  const matches = rowsForKey(rows, bus).filter((row) => outOfServiceOnRack(row, today));
  if (!matches.length) return '';
  return matches
    .map((row) => {
      const title = clean(row.route) ? `Route ${clean(row.route)}` : `Bus ${clean(row.usualBus)}`;
      const facts = keyRackFacts(row, { includeRoute: false }).map((line) => escapeHtml(line)).join('<br>');
      return `<article class="board-key-card"><h3>${escapeHtml(title)}</h3><p>${facts}</p><div class="board-key-card-actions"><button type="button" data-oos-edit="${escapeHtml(row.id)}">Edit</button><button type="button" class="secondary" data-oos-id="${escapeHtml(row.id)}">Back in service</button></div></article>`;
    })
    .join('');
}

export function keyRackMarkup(rows, date = '', portion = '', busRoutes = {}) {
  const today = date || boardDate();
  const list = Array.isArray(rows) ? rows : [];
  const comingOff = new Set(tagOffBuses(list, { date: today, portion }));
  const cells = KEY_RACK_ROWS.flat()
    .map((bus) => {
      if (!bus) return '<span class="board-key-gap"></span>';
      const run = portionRun(portion);
      const rackRows = rowsForKey(list, bus).filter((row) => outOfServiceOnRack(row, today));
      const active = rowsForKey(list, bus).filter((row) => outOfServiceActiveOn(row, today));
      const marked = run ? active.some((row) => rowOutDuring(row, run, today)) : rackRows.length > 0;
      const past = !marked ? portionsBefore(run).filter((part) => active.some((row) => rowOutDuring(row, part, today))) : [];
      const future = !marked ? portionsAfter(run).filter((part) => active.some((row) => rowOutDuring(row, part, today))) : [];
      const laterToday = future.length > 0;
      const ahead = !marked && !laterToday && !past.length ? futureOutStart(rackRows, today) : '';
      const routes = routesCoveredBySpare(list, bus, today, portion, busRoutes);
      const shown = run
        ? active.filter((row) => (marked
          ? rowOutDuring(row, run, today)
          : (laterToday ? future : past).some((part) => rowOutDuring(row, part, today))))
        : rackRows;
      const lines = shown.flatMap((row) => keyRackFacts(row));
      const upcoming = tagGoesUpWords(future);
      if (upcoming) lines.unshift(upcoming);
      const memory = tagWasUpWords(past);
      if (memory) lines.unshift(memory);
      if (ahead) lines.unshift(`Tag goes up ${outOfServiceDateLabel(ahead)}`);
      const assignment = spareAssignmentWords(routes);
      if (assignment) lines.push(assignment[0].toUpperCase() + assignment.slice(1));
      const dotted = !marked && comingOff.has(String(bus));
      if (dotted) lines.unshift('Take the tag off');
      const lead = marked ? `Bus ${bus}, out of service` : `Bus ${bus}`;
      const spoken = [lead, ...lines].filter(Boolean).join('. ');
      const tip = lines.length ? ` data-oos-tip="${lines.map((line) => escapeHtml(line)).join('&#10;')}"` : '';
      const fob = marked
        ? '<span class="board-key-tag" aria-hidden="true"></span>'
        : dotted
          ? '<span class="board-key-tag is-remembered" aria-hidden="true"></span>'
          : keyIcon();
      const state = `${marked ? ' is-out' : ''}${dotted ? ' is-remembered' : ''}${routes.length ? ' is-assigned' : ''}`;
      return `<button type="button" class="board-key${state}" data-oos-hook="${escapeHtml(bus)}" aria-pressed="${marked ? 'true' : 'false'}" aria-label="${escapeHtml(spoken)}"${tip}><span class="board-key-num">${escapeHtml(bus)}</span><span class="board-key-hook" aria-hidden="true"></span>${fob}</button>`;
    })
    .join('');
  return `<div class="board-key-rack">${cells}</div>`;
}

function tagScreenPortions(screen) {
  if (screen?.earlyRelease) {
    const { midAt } = earlyReleaseScreenTimes(screen);
    return midAt == null ? ['AM', 'PM'] : ['AM', 'MID', 'PM'];
  }
  return ['AM', 'MID', 'PM'];
}

function tagPortionMinutes(portion, screen) {
  const run = portionRun(portion);
  if (run === 'AM') return null;
  if (screen?.earlyRelease) {
    const times = earlyReleaseScreenTimes(screen);
    return run === 'MID' ? times.midAt : times.pmAt;
  }
  if (run === 'MID') return minutesOf(screen?.midAt) ?? minutesOf(DEFAULT_DARK_BUS_ALERT.midAt);
  return minutesOf(screen?.pmAt) ?? minutesOf(DEFAULT_DARK_BUS_ALERT.pmAt);
}

function tagWhenWords(slot, today, screen) {
  const tomorrow = slot.date !== today;
  if (slot.portion === 'AM') return tomorrow ? 'Tomorrow, before AM' : 'AM';
  const clock = formatBoardClock(tagPortionMinutes(slot.portion, screen));
  return tomorrow ? `Tomorrow ${clock}` : clock;
}

function joinBuses(buses) {
  const list = [...buses].sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
  if (list.length <= 1) return list[0] || '';
  if (list.length === 2) return `${list[0]} and ${list[1]}`;
  return `${list.slice(0, -1).join(', ')}, and ${list.at(-1)}`;
}

function hookTagged(rows, bus, date, portion) {
  return rowsForKey(rows, bus).some((row) => rowOutDuring(row, portion, date));
}

function previousTagSlot(date = '', portion = '', screen = null) {
  const today = date || boardDate();
  const portions = tagScreenPortions(screen);
  const current = portionRun(portion);
  let index = portions.indexOf(current);
  if (index < 0) index = 0;
  if (index === 0) return { date: shiftBoardDate(today, -1), portion: portions[portions.length - 1] };
  return { date: today, portion: portions[index - 1] };
}

// Yesterday through the part of the day happening now, in order.
function tagSlotsThrough(date, portion, screen) {
  const today = date || boardDate();
  const portions = tagScreenPortions(screen);
  const current = portionRun(portion);
  let index = portions.indexOf(current);
  if (index < 0) index = 0;
  const yesterday = shiftBoardDate(today, -1);
  const slots = portions.map((part) => ({ date: yesterday, portion: part }));
  for (let cursor = 0; cursor <= index; cursor += 1) slots.push({ date: today, portion: portions[cursor] });
  return slots;
}

// Put a tag on for the part of the day that just started.
// Once a tag comes off, the reminder stays through the end of that school day.
// The next school day it is gone. A spare change while the bus stays out does not move the tag.
export function tagReminders(rows, { date = '', portion = '', screen = null } = {}) {
  const today = date || boardDate();
  const portions = tagScreenPortions(screen);
  const current = portionRun(portion);
  let index = portions.indexOf(current);
  if (index < 0) index = 0;
  const list = Array.isArray(rows) ? rows : [];
  const hooks = KEY_RACK_ROWS.flat().filter(Boolean);
  const slot = { date: today, portion: portions[index] };
  const previous = previousTagSlot(today, slot.portion, screen);
  const slots = tagSlotsThrough(today, slot.portion, screen);
  const groups = new Map();
  const groupFor = (when) => {
    const key = `${when.date}|${when.portion}`;
    if (!groups.has(key)) groups.set(key, { slot: when, up: [], down: [] });
    return groups.get(key);
  };
  for (const bus of hooks) {
    const on = hookTagged(list, bus, slot.date, slot.portion);
    if (on && !hookTagged(list, bus, previous.date, previous.portion)) groupFor(slot).up.push(bus);
    if (on) continue;
    let lastOn = -1;
    for (let cursor = 0; cursor < slots.length - 1; cursor += 1) {
      if (hookTagged(list, bus, slots[cursor].date, slots[cursor].portion)) lastOn = cursor;
    }
    if (lastOn < 0) continue;
    const start = slots[lastOn + 1];
    if (start.date !== today) continue;
    groupFor(start).down.push(bus);
  }
  return [...groups.values()]
    .filter((group) => group.up.length || group.down.length)
    .sort((a, b) => portions.indexOf(a.slot.portion) - portions.indexOf(b.slot.portion))
    .map((group) => ({ when: tagWhenWords(group.slot, today, screen), up: group.up, down: group.down }));
}

export function tagOffBuses(rows, options = {}) {
  return tagReminders(rows, options).flatMap((group) => group.down);
}

export function tagReminderMarkup(rows, options = {}) {
  const groups = tagReminders(rows, options);
  const items = groups
    .map((group) => {
      const events = [];
      if (group.up.length) {
        events.push(`<span class="board-tag-event"><span class="board-key-tag" aria-hidden="true"></span> Put a tag on ${escapeHtml(joinBuses(group.up))}.</span>`);
      }
      if (group.down.length) {
        events.push(`<span class="board-tag-event"><span class="board-key-tag is-remembered" aria-hidden="true"></span> Take the tag off ${escapeHtml(joinBuses(group.down))}.</span>`);
      }
      return `<li><span class="board-tag-when">${escapeHtml(group.when)}</span>${events.join('')}</li>`;
    })
    .join('');
  const body = items ? `<ul>${items}</ul>` : '<p class="board-tag-empty">No tag changes for this part of the day.</p>';
  return `<section class="board-tag-reminders" aria-label="Tag reminders"><h3>Tag reminders</h3>${body}</section>`;
}

export function outOfServiceManagerView(rows, { sped = [], reg = [], spedRoutes = [], wheelchairs = {}, date = '', portion = '', chartDate = '', busRoutes = {}, busRoutesByPortion = {}, screen = null } = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const legacy = list.filter((row) => !hasPortionSpares(row));
  const proposed = proposeSpareAssignments(legacy, { sped, reg, spedRoutes, wheelchairs });
  const notes = proposalNotes(legacy, proposed, sped, reg, spedRoutes, wheelchairs);
  const portionNotes = portionFillNotes(list, sped, reg, spedRoutes, wheelchairs);
  const lines = [...notes.moves, ...portionNotes.moves, ...notes.shortages, ...portionNotes.shortages];
  const button = notes.moves.length
    ? `<button type="button" data-oos-apply>${notes.moves.length > 1 ? 'Switch assignments' : 'Assign'}</button>`
    : '';
  const suggestions = lines.length
    ? `<div class="board-oos-suggestion"><ul>${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>${button}</div>`
    : '';
  const buses = list.length
    ? list
        .map((row) => {
          const fit = rowFit(row, sped, reg, spedRoutes, wheelchairs);
          const note = row.note ? `<p class="board-card-detail">${escapeHtml(row.note)}</p>` : '';
          const title = row.route ? `Route ${escapeHtml(row.route)}` : `Bus ${escapeHtml(row.usualBus)}`;
          const chairs = routeWheelchairNeed(wheelchairs, row.route);
          const customDays = hasPortionSpares(row) ? Object.keys(portionSpareDays(row.days)).length : 0;
          const dayLine = customDays
            ? `<p class="board-card-detail">Some days use a different spare.</p><button type="button" data-oos-edit="${escapeHtml(row.id)}">Edit days</button>`
            : hasPortionSpares(row)
              ? `<button type="button" data-oos-edit="${escapeHtml(row.id)}">Edit days</button>`
              : '';
          const detail = [
            runLabel(row.run),
            `Usual bus ${escapeHtml(row.usualBus)} is out`,
            escapeHtml(outOfServiceCoversLines(row).join(', ')),
            chairs ? `Needs ${escapeHtml(wheelchairPhrase(chairs))}` : '',
          ]
            .filter(Boolean)
            .join(' · ');
          const selects = portionRun(row.run)
            ? spareSelectMarkup(list, row, sped, reg)
            : PORTION_RUNS.map((portion) => spareSelectMarkup(list, row, sped, reg, portion)).join('');
          return `<article class="board-card board-card-oos"><p class="board-card-title">${title}</p><p class="board-card-detail">${detail}</p>${note}${dayLine}${selects}<p class="board-oos-fit ${fit.ok ? 'is-ok' : 'is-bad'}">${escapeHtml(fit.text)}</p><button type="button" class="board-remove" data-oos-id="${escapeHtml(row.id)}">Take down</button></article>`;
        })
        .join('')
    : '<p class="board-empty">No buses are out of service.</p>';
  const known = new Set([...(sped || []), ...(reg || [])].map((row) => busKey(row.bus)));
  const other = [];
  for (const row of list) {
    const buses = hasPortionSpares(row) ? PORTION_RUNS.map((portion) => row.spares?.[portion]) : [row.spareBus];
    for (const spare of buses) {
      const key = busKey(spare);
      if (!key || key === busKey(row.usualBus) || known.has(key) || other.some((item) => busKey(item.bus) === key)) continue;
      other.push({ bus: clean(spare), kind: '' });
    }
  }
  const pool = (title, choices, tone) =>
    `<section class="board-spare-pool is-${tone}"><h3>${title}</h3><ul class="board-oos-spare-list">${(choices || []).filter((row) => clean(row.bus)).map((row) => sparePlaceMarkup(clean(row.bus), row.kind, list)).join('') || '<li class="board-oos-spare-row"><p class="board-oos-spare-use">None listed</p></li>'}</ul></section>`;
  const otherPool = other.length ? pool('Other buses in use', other, 'reg') : '';
  return {
    summary: managerSummary(list, sped, reg, spedRoutes, wheelchairs),
    suggestions,
    rack: keyRackMarkup(list, date, portion, busRoutes),
    reminders: tagReminderMarkup(list, { date, portion, screen }),
    logicNav: logicDateNavMarkup(chartDate || date, date),
    logic: logicGridMarkup(list, {
      date: chartDate || date,
      current: !chartDate || chartDate === (date || boardDate()) ? portion : '',
      busRoutes,
      busRoutesByPortion,
      sped,
      reg,
      wheelchairs,
    }),
    currentPortion: portionRun(portion),
    buses,
    spares: `<div class="board-spare-columns">${pool('Sped spare buses', sped, 'sped')}${pool('Reg ed spares', reg, 'reg')}</div>${otherPool}`,
  };
}

const BOARD_RUNS = ['AM', 'MID', 'PM'];

// A blank run is out for the whole day, so the same spare shows in every column.
function runsForOutOfService(row) {
  const run = clean(row?.run).toUpperCase();
  if (BOARD_RUNS.includes(run)) return [run];
  return BOARD_RUNS;
}

function outOfServicePair(row, run, date) {
  const usual = clean(row?.usualBus);
  if (hasPortionSpares(row)) {
    const spare = spareForPortion(row, run, date);
    return spare ? `${usual}-${spare}` : usual;
  }
  return `${usual}-${clean(row?.spareBus)}`;
}

function outOfServicePairLabel(row, run, date) {
  const bus = clean(row?.usualBus);
  const spare = hasPortionSpares(row) ? spareForPortion(row, run, date) : clean(row?.spareBus);
  return spare ? `Bus ${bus} out, spare ${spare}` : `Bus ${bus} out, no spare`;
}

// The board window is a status list: bus-spare under AM, MID, and PM.
// date picks that day's spare when a row has a calendar override.
export function outOfServiceMarkup(rows, date = '') {
  const list = (Array.isArray(rows) ? rows : []).filter((row) => clean(row?.usualBus) && outOfServiceActiveOn(row, date));
  if (!list.length) {
    return '<p class="board-empty">No buses are out of service.</p>';
  }
  const columns = BOARD_RUNS.map((run) => {
    const seen = new Set();
    const pairs = list
      .filter((row) => runsForOutOfService(row).includes(run))
      .sort((a, b) => clean(a.usualBus).localeCompare(clean(b.usualBus), undefined, { numeric: true }))
      .filter((row) => {
        const spare = hasPortionSpares(row) ? spareForPortion(row, run, date) : clean(row?.spareBus);
        if (spare && busKey(spare) === busKey(row?.usualBus)) return false;
        const pair = outOfServicePair(row, run, date);
        if (seen.has(pair)) return false;
        seen.add(pair);
        return true;
      });
    const items = pairs.length
      ? pairs
          .map(
            (row) =>
              `<li aria-label="${escapeHtml(outOfServicePairLabel(row, run, date))}">${escapeHtml(outOfServicePair(row, run, date))}</li>`
          )
          .join('')
      : '<li class="board-oos-none">—</li>';
    return `<section class="board-oos-run" aria-label="${run}"><h3>${run}</h3><ul>${items}</ul></section>`;
  });
  return `<div class="board-oos-runs">${columns.join('')}</div>`;
}

const PILL_TONE_LABEL = {
  waiting: 'has not started',
  neutral: 'not yet powered on',
  yellow: 'not yet powered on',
  pending: 'checking Power On',
  dark: 'never powered on',
  held: 'dismissed, never powered on',
  missed: 'never powered on',
  on: 'powered on',
  quiet: '',
};

function personIcon() {
  return '<svg class="board-dark-person" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
}

function clockIcon() {
  return '<svg class="board-dark-clock" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v5l3 2"/></svg>';
}

// Red pills are the ones that never powered on: the live alarm, a quieted alarm, and a finished run.
function powerHistoryButton(pill) {
  if (pill.tone !== 'dark' && pill.tone !== 'held' && pill.tone !== 'missed') return '';
  const clock = minutesOf(pill.clockIn);
  if (clock == null || !clean(pill.bus)) return '';
  const who = pill.route ? `Route ${pill.route}` : `Bus ${pill.bus}`;
  const portion = clean(pill.run);
  const label = escapeHtml(`Power On times for ${who}${portion ? ` ${portion}` : ''}`);
  return `<button type="button" class="board-dark-history" data-dark-history data-history-bus="${escapeHtml(pill.bus)}" data-history-route="${escapeHtml(pill.route || '')}" data-history-run="${escapeHtml(pill.run || '')}" data-history-clock="${clock}" aria-label="${label}">${clockIcon()}<span>Times</span></button>`;
}

function pillFactsMarkup(pill, nowMinutes) {
  if (pill.tone === 'on') return '';
  if (pill.tone === 'pending') {
    return `<span class="board-dark-spinner" role="status"><span class="visually-hidden">Checking Power On</span></span><span class="board-dark-facts"><span>Checking Power On</span></span>`;
  }
  const lines = darkBusPillFacts(pill, nowMinutes).map((line) => `<span>${escapeHtml(line)}</span>`).join('');
  return `<span class="board-dark-facts">${lines}</span>`;
}

export function darkBusPageMarkup(runs, { nowMinutes, graceMinutes = 0, tab = 'AM', acknowledged = [] } = {}) {
  const tabName = clean(tab).toUpperCase();
  const groups = darkBusGroups(darkBusPills(runs, nowMinutes, graceMinutes, acknowledged), tabName);
  if (!groups.length) {
    const later = (runs || []).some((run) => {
      const clockIn = minutesOf(run?.clockIn);
      return clean(run?.run).toUpperCase() === tabName && clockIn != null && nowMinutes < clockIn;
    });
    return later
      ? '<p class="board-empty">No clock-ins yet.</p>'
      : '<p class="board-empty">No routes on this run.</p>';
  }
  return groups
    .map((group) => {
      const cards = group.pills
        .map((pill) => {
          const who = pill.driver || 'No driver';
          const face = pill.photo
            ? `<img class="board-dark-photo" src="${escapeHtml(pill.photo)}" alt="" />`
            : personIcon();
          const title = pill.route ? `Route ${escapeHtml(pill.route)}` : `Bus ${escapeHtml(pill.bus)}`;
          const bus = pill.route && pill.bus ? `<span class="board-dark-bus">Bus ${escapeHtml(pill.bus)}</span>` : '';
          const spoken = [darkBusAlertLabel(pill), PILL_TONE_LABEL[pill.tone]].filter(Boolean).join(', ');
          const facts = pillFactsMarkup(pill, nowMinutes);
          const text = `<span class="board-dark-face">${face}</span><span class="board-dark-pill-text"><span class="board-dark-route">${title}</span><span class="board-dark-driver">${escapeHtml(who)}</span>${bus}${facts}</span>`;
          const history = powerHistoryButton(pill);
          // A flashing route owns its alarm. Clicking that pill stops only that route.
          // The clock sits beside it, so opening Power On times does not quiet the alarm.
          if (pill.tone === 'dark') {
            const key = escapeHtml(darkBusKey(pill));
            const label = escapeHtml(`${spoken}. Click to stop this route's alarm`);
            return `<article class="board-dark-pill is-dark"><button type="button" class="board-dark-quiet" data-dark-key="${key}" aria-label="${label}">${text}</button>${history}</article>`;
          }
          return `<article class="board-dark-pill is-${pill.tone}" aria-label="${escapeHtml(spoken)}">${text}${history}</article>`;
        })
        .join('');
      return `<section class="board-dark-group"><h3>${escapeHtml(group.label)}</h3><div class="board-dark-pills">${cards}</div></section>`;
    })
    .join('');
}

const STUDENT_TONE_LABEL = {
  neutral: 'Student Check has not started',
  yellow: 'back at the yard, waiting on the Student Check',
  dark: 'Student Check is late',
  held: 'dismissed, still no Student Check',
  on: 'Student Check done',
};

function studentDoneButton(pill) {
  if (pill.tone !== 'dark' && pill.tone !== 'held') return '';
  const key = escapeHtml(studentCheckKey(pill));
  const who = pill.route ? `Route ${pill.route}` : `Bus ${pill.bus}`;
  const label = escapeHtml(`${who}. Student check done`);
  return `<button type="button" class="board-student-done" data-student-done="${key}" aria-label="${label}"><svg class="board-student-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg><span>Student check done</span></button>`;
}

function studentFactsMarkup(pill, nowMinutes) {
  if (pill.tone === 'on') {
    const line = studentCheckPillFacts(pill, nowMinutes)[0] || '';
    return line ? `<span class="board-dark-facts"><span>${escapeHtml(line)}</span></span>` : '';
  }
  const lines = studentCheckPillFacts(pill, nowMinutes).map((line) => `<span>${escapeHtml(line)}</span>`).join('');
  return `<span class="board-dark-facts">${lines}</span>`;
}

export function studentCheckPageMarkup(runs, { nowMinutes, graceMinutes = 0, tab = 'AM', acknowledged = [], visits = [], departures = [], returns = [], checks = new Map(), inspectionsKnown = true, done = [] } = {}) {
  const tabName = clean(tab).toUpperCase();
  const context = { visits, departures, returns, checks, acknowledged, inspectionsKnown, done };
  const groups = darkBusGroups(studentCheckPills(runs, nowMinutes, graceMinutes, context), tabName);
  if (!groups.length) {
    const later = (runs || []).some((run) => {
      const clockIn = minutesOf(run?.clockIn);
      return clean(run?.run).toUpperCase() === tabName && clockIn != null && nowMinutes < clockIn;
    });
    return later
      ? '<p class="board-empty">No clock-ins yet.</p>'
      : '<p class="board-empty">No routes on this run.</p>';
  }
  return groups
    .map((group) => {
      const cards = group.pills
        .map((pill) => {
          const who = pill.driver || 'No driver';
          const face = pill.photo
            ? `<img class="board-dark-photo" src="${escapeHtml(pill.photo)}" alt="" />`
            : personIcon();
          const title = pill.route ? `Route ${escapeHtml(pill.route)}` : `Bus ${escapeHtml(pill.bus)}`;
          const bus = pill.bus ? `<span class="board-dark-bus">Bus ${escapeHtml(pill.bus)}</span>` : '';
          const spoken = [pill.route ? `Route ${pill.route}` : `Bus ${pill.bus}`, who, STUDENT_TONE_LABEL[pill.tone]]
            .filter(Boolean)
            .join(', ');
          const facts = studentFactsMarkup(pill, nowMinutes);
          const text = `<span class="board-dark-face">${face}</span><span class="board-dark-pill-text"><span class="board-dark-route">${title}</span><span class="board-dark-driver">${escapeHtml(who)}</span>${bus}${facts}</span>`;
          const doneButton = studentDoneButton(pill);
          if (pill.tone === 'dark') {
            const key = escapeHtml(studentCheckKey(pill));
            const label = escapeHtml(`${spoken}. Click to stop this route's alarm`);
            return `<article class="board-dark-pill is-dark"><button type="button" class="board-dark-quiet" data-student-key="${key}" aria-label="${label}">${text}</button>${doneButton}</article>`;
          }
          return `<article class="board-dark-pill is-${pill.tone}" aria-label="${escapeHtml(spoken)}">${text}${doneButton}</article>`;
        })
        .join('');
      return `<section class="board-dark-group"><h3>${escapeHtml(group.label)}</h3><div class="board-dark-pills">${cards}</div></section>`;
    })
    .join('');
}

function activityName(run) {
  const driver = clean(run?.driver);
  if (driver && !/^open$/i.test(driver)) return driver.split(/\s+/)[0];
  if (clean(run?.route)) return `Route ${clean(run.route)}`;
  if (clean(run?.bus)) return `Bus ${clean(run.bus)}`;
  return 'A driver';
}

// One line for each run that has both a clock-in and a Power On.
// Newest Power On first, so the list reads as a running log.
export function powerOnActivity(runs) {
  return (runs || [])
    .flatMap((run) => {
      const clockIn = minutesOf(run?.clockIn);
      const poweredOn = minutesOf(run?.poweredOnAt);
      if (clockIn == null || poweredOn == null) return [];
      const name = activityName(run);
      return [
        {
          at: poweredOn,
          clockIn,
          name,
          text: `${name} powered on at ${formatBoardClock(poweredOn)} for the ${formatBoardClock(clockIn)} clock-in`,
        },
      ];
    })
    .sort((a, b) => b.at - a.at || a.name.localeCompare(b.name));
}

export function powerOnActivityMarkup(runs) {
  const lines = powerOnActivity(runs);
  if (!lines.length) return '<h2>Activity</h2><p class="board-empty">No Power Ons yet.</p>';
  const rows = lines.map((line) => `<li>${escapeHtml(line.text)}</li>`).join('');
  return `<h2>Activity</h2><ol class="board-dark-activity-log">${rows}</ol>`;
}

export function darkBusMarkup(alerts, { editable = false, acknowledged = [] } = {}) {
  const acked = new Set(acknowledged || []);
  const visible = (alerts || []).filter((alert) => !acked.has(darkBusKey(alert)));
  if (!visible.length) {
    return '<p class="board-empty">No dark buses right now.</p>';
  }
  return visible
    .map((alert) => {
      const title = alert.bus ? `Bus ${escapeHtml(alert.bus)}` : `Route ${escapeHtml(alert.route)}`;
      const detail = [
        alert.route ? `Route ${escapeHtml(alert.route)}` : alert.source === 'usual' ? 'Usual start' : '',
        runLabel(alert.run),
        `Clock-in ${formatBoardClock(alert.clockIn)}`,
        alert.due == null ? '' : `Due ${formatBoardClock(alert.due)}`,
        alert.poweredOnAt == null ? '' : `Power On ${formatBoardClock(alert.poweredOnAt)}`,
        alert.alertedAt == null ? '' : `Alerted ${formatBoardClock(alert.alertedAt)}`,
      ]
        .filter(Boolean)
        .join(' · ');
      const key = darkBusKey(alert);
      const dismiss = `<button type="button" class="board-alert-dismiss" data-dark-dismiss="${escapeHtml(key)}">Dismiss</button>`;
      return `<article class="board-card board-card-alert"><div class="board-alert-head"><p class="board-card-title">${title}</p><p class="board-card-detail">${detail}</p>${dismiss}</div></article>`;
    })
    .join('');
}

const ABSENCE_PERIOD_MARK = [
  { id: 'AM', label: 'AM', className: 'board-period-am' },
  { id: 'MID', label: 'Mid day', className: 'board-period-mid' },
  { id: 'PM', label: 'PM', className: 'board-period-pm' },
];

function absentPeriodMarkup(students, period, controls, { hideNoteTag = false, hideNoteStay = false, keepEmpty = false, markAbsent = false, spares = [] } = {}) {
  const rows = students
    .filter((student) => absencePortions(student.when).includes(period.id))
    .map((student) => {
      const actions = controls
        ? `<span class="board-student-actions"><button type="button" class="board-name-edit" data-absence-edit="${escapeHtml(student.id)}">Edit</button><button type="button" class="board-name-delete" data-absence-delete="${escapeHtml(student.id)}" data-absence-portion="${period.id}">Delete</button></span>`
        : '';
      const note = student.kind === 'note';
      const tag = note && !hideNoteTag ? '<span class="board-note-tag">Note</span>' : '';
      const stay = note && !hideNoteStay && student.until === 'indefinitely' ? '<span class="board-note-tag">Every day</span>' : '';
      const missing = !note && markAbsent ? '<span class="board-absent-no">No</span>' : '';
      const written = !note ? clean(student.portionNotes?.[period.id]) : '';
      const routeNote = written ? `<span class="board-student-note">${escapeHtml(written)}</span>` : '';
      const noted = written ? ' has-route-note' : '';
      return `<li class="board-student${note ? ' is-note' : ''}${noted}">${tag}${stay}${missing}<span class="board-student-name">${escapeHtml(student.name)}</span>${routeNote}${actions}</li>`;
    })
    .join('');
  const seenUsual = new Set();
  const badges = (spares || [])
    .map((spare) => {
      const bus = typeof spare === 'string' ? spare : spare?.bus;
      const chairs = typeof spare === 'string' ? 0 : spare?.chairs;
      const usual = typeof spare === 'string' ? '' : clean(spare?.usual);
      if (!clean(bus)) return '';
      const usualKey = busKey(usual);
      const crossed = usual && !seenUsual.has(usualKey) ? crossedBusMarkup(usual) : '';
      if (usualKey) seenUsual.add(usualKey);
      const chairsHtml = spareChairMarkup(chairs);
      const badge = `<span class="board-spare-badge">${escapeHtml(bus)}</span>`;
      const spareMark = chairsHtml ? `<span class="board-spare-pill">${badge}${chairsHtml}</span>` : badge;
      return `${crossed}${spareMark}`;
    })
    .join('');
  if (!rows && !badges && !keepEmpty) return '';
  const heading = markAbsent && period.id === 'MID' ? 'MID' : period.label;
  // An empty part of the day keeps its label and drops the slot for students, notes, and spares.
  if (!rows && !badges) {
    return `<section class="board-period ${period.className} is-empty"><h4 class="board-period-label">${heading}</h4></section>`;
  }
  const studentList = rows ? `<ul class="board-route-students">${rows}</ul>` : '';
  return `<section class="board-period ${period.className}"><h4 class="board-period-label">${heading}</h4>${badges}${studentList}</section>`;
}

// Other is not a segment. The note sits on the route, outside the AM, MID, and PM pills.
function otherNoteList(notes, controls, { hideNoteTag = false, hideNoteStay = false } = {}) {
  const rows = (notes || [])
    .filter((student) => student.kind === 'note' && noteWhenParts(student.when).includes('OTHER'))
    .map((student) => {
      const actions = controls
        ? `<span class="board-student-actions"><button type="button" class="board-name-edit" data-absence-edit="${escapeHtml(student.id)}">Edit</button><button type="button" class="board-name-delete" data-absence-delete="${escapeHtml(student.id)}" data-absence-portion="OTHER">Delete</button></span>`
        : '';
      const tag = hideNoteTag ? '' : '<span class="board-note-tag">Note</span>';
      const stay = !hideNoteStay && student.until === 'indefinitely' ? '<span class="board-note-tag">Every day</span>' : '';
      return `<li class="board-student is-note">${tag}${stay}<span class="board-student-name">${escapeHtml(student.name)}</span>${actions}</li>`;
    })
    .join('');
  if (!rows) return '';
  return `<ul class="board-route-other">${rows}</ul>`;
}

// Hallway lines always show morning and afternoon. Midday appears when the
// route is scheduled for it, or when a note already names that part of the day.
function hallwayPortions(route, people, assignments, runsFor) {
  const clockRuns = (typeof runsFor === 'function' ? runsFor(route) : [])
    .map((run) => portionRun(run?.run || run))
    .filter(Boolean);
  const known = clockRuns.length ? clockRuns : runsOnRoute(assignments, route);
  const postedMid = (people || []).some((item) => absencePortions(item?.when).includes('MID'));
  const showMid = known.includes('MID') || postedMid;
  return ABSENCE_PERIOD_MARK.filter((period) => period.id !== 'MID' || showMid);
}

function outagePortions(row, date) {
  const limited = portionRun(row?.run);
  const names = limited ? [limited] : PORTION_RUNS;
  return names
    .map((id) => ({ id, spare: spareForPortion(row, id, date) }))
    .filter((part) => part.spare != null);
}

function runsOnRoute(assignments, route) {
  const runs = [];
  for (const item of assignments || []) {
    if (!sameBoardRoute(item?.route, route)) continue;
    const run = portionRun(item?.run);
    if (run && !runs.includes(run)) runs.push(run);
  }
  return runs;
}

function routesForOutOfService(row, assignments) {
  const named = routeLabel(row?.route);
  if (named) return [named];
  const bus = busKey(row?.usualBus);
  if (!bus) return [];
  const limited = portionRun(row?.run);
  const names = [];
  for (const item of assignments || []) {
    if (busKey(item?.bus) !== bus) continue;
    const route = routeLabel(item?.route);
    if (!route) continue;
    const itemRun = portionRun(item?.run);
    if (limited && itemRun && itemRun !== limited) continue;
    if (names.some((name) => sameBoardRoute(name, route))) continue;
    names.push(route);
  }
  return names;
}

// One mark per bus on each route it covers. The circle only names the bus.
// The spare and the part of the day stay in the Out of Service column.
export function outOfServiceRouteAlerts(rows, assignments, date) {
  const alerts = [];
  for (const row of rows || []) {
    if (!outOfServiceActiveOn(row, date)) continue;
    const bus = clean(row?.usualBus);
    if (!bus) continue;
    for (const route of routesForOutOfService(row, assignments)) {
      const known = runsOnRoute(assignments, route);
      const portions = outagePortions(row, date)
        .filter((part) => !known.length || known.includes(part.id))
        .filter((part) => !(part.spare && busKey(part.spare) === busKey(bus)))
        .map((part) => ({ id: part.id, spare: clean(part.spare) }));
      if (!portions.length) continue;
      alerts.push({ route, bus, note: clean(row?.note), portions });
    }
  }
  return alerts;
}

// Standard handicap mark. Public-domain figure from the US accessible-parking sign.
const SPARE_CHAIR_ICON =
  '<svg class="board-chair-icon" viewBox="0 0 483.22 551.43" aria-hidden="true"><path fill="currentColor" d="M161.99 98.12c24.96-2.3 44.36-23.81 44.36-48.97C206.35 22.08 184.26 0 157.19 0S108.03 22.08 108.03 49.16c0 8.26 2.3 16.71 6.14 23.81l17.52 246.47 180.4.05 73.99 173.37 97.14-38.1-15.04-35.82-54.37 19.63-71.59-165.28-167.73 1.13-2.3-31.21 121.42.05v-46.18l-126.05-.05L161.99 98.12z"/><path fill="currentColor" d="M343.42 451.59c-30.45 60.19-94.17 99.84-162.15 99.84C81.43 551.43 0 470 0 370.16 0 300.06 42.49 234.92 105.88 206.04l4.1 53.54c-37.5 23.63-60.61 66.26-60.61 110.95 0 72.43 59.07 131.5 131.5 131.5 66.26 0 122.76-50.85 130.47-116.09l32.08 65.65z"/></svg>';

function spareChairMarkup(count) {
  const chairs = Math.max(0, Math.floor(Number(count) || 0));
  if (!chairs) return '';
  const shown = Math.min(chairs, 8);
  const extra = chairs > shown ? `<span class="board-chair-more">+${chairs - shown}</span>` : '';
  const label = chairs === 1 ? '1 wheelchair bay' : `${chairs} wheelchair bays`;
  return `<span class="board-chair-row" aria-label="${escapeHtml(label)}">${SPARE_CHAIR_ICON.repeat(shown)}${extra}</span>`;
}

function hallwaySpares(alerts, periodId, pools) {
  const found = [];
  const seen = new Set();
  for (const alert of alerts || []) {
    for (const part of alert.portions || []) {
      if (part.id !== periodId) continue;
      const spare = clean(part.spare);
      const key = busKey(spare);
      if (!spare || seen.has(key)) continue;
      seen.add(key);
      const kind = spareKind(spare, pools?.sped, pools?.reg);
      const chairs = kind == null ? 0 : wheelchairCount(kind) || 0;
      found.push({ bus: spare, chairs, usual: clean(alert.bus) });
    }
  }
  return found;
}

function crossedBusMarkup(bus) {
  const number = escapeHtml(clean(bus));
  if (!number) return '';
  return `<span class="board-oos-mark is-crossed" role="img" aria-label="${escapeHtml(`Bus ${clean(bus)} is out.`)}"><span class="board-oos-number">${number}</span><span class="board-oos-x" aria-hidden="true"></span></span>`;
}

function outOfServiceAlertMarkup(alerts, { spare = false } = {}) {
  // A spare on the hallway is only the bus marks. A written note is a separate post.
  if (spare) return '';
  const marks = (alerts || [])
    .map((alert) => {
      const bus = escapeHtml(alert.bus);
      const note = clean(alert.note);
      const written = note ? `<span class="board-oos-note">${escapeHtml(note)}</span>` : '';
      const spoken = `Bus ${clean(alert.bus)} is out of service`;
      return `<span class="board-oos-line"><span class="board-oos-mark" role="img" aria-label="${escapeHtml(spoken)}"><s>${bus}</s></span>${written}</span>`;
    })
    .join('');
  if (!marks) return '';
  return `<span class="board-oos-label">Out of service</span><span class="board-oos-marks">${marks}</span>`;
}

function scanRowMarkup(layout, scanUrl) {
  const size = layout.scanSize;
  const url = escapeHtml(scanUrl || '/sms/signup.html');
  return `<aside class="board-scan-row" style="grid-column:1 / -1;grid-row:3;--scan-size:${size}px" aria-label="Scan to get text notifications"><canvas class="board-scan-qr" width="${size}" height="${size}" data-scan-url="${url}" data-scan-size="${size}" aria-hidden="true"></canvas><p class="board-scan-copy"><span class="board-scan-title">Scan to get text notifications</span><span class="board-scan-detail">A text when a rider is absent, or when a spare covers your bus.</span></p></aside>`;
}

function announcementLineMarkup(item, start, end = start) {
  const ink = announcementInk(item.background);
  const row = end > start ? `${start} / ${end + 1}` : String(start);
  const paint = [
    `grid-column:${HALLWAY_ANNOUNCEMENT_COLUMN}`,
    `grid-row:${row}`,
    `background-color:${item.background}`,
    `border-color:${item.border}`,
    `color:${ink}`,
  ].join(';');
  const type = item.typeName ? `<span class="board-announcement-type">${escapeHtml(item.typeName)}</span>` : '';
  const label = item.typeName ? `${item.typeName}: ${item.text}` : item.text;
  const textClass = ['board-announcement-text', announcementTextClass(item)].filter(Boolean).join(' ');
  const textStyle = announcementTextStyle(item);
  const styled = textStyle ? ` style="${textStyle}"` : '';
  return `<article class="board-route board-driver-line board-announcement" style="${paint}" aria-label="${escapeHtml(label)}"><p class="board-announcement-line">${type}<span class="${textClass}"${styled}>${escapeHtml(item.text)}</span></p></article>`;
}

function announcementAddedText(item) {
  const stamp = Date.parse(item?.addedAt || '');
  if (!Number.isFinite(stamp)) return '—';
  const added = new Date(stamp);
  return `${boardDate(added)} ${formatBoardClock(added.getHours() * 60 + added.getMinutes())}`;
}

export function announcementTableMarkup(announcements, types, { controls = true } = {}) {
  const rows = announcementsForBoard(announcements, types);
  if (!rows.length) return '<p class="board-empty">No announcements.</p>';
  const actionHead = controls ? '<th></th>' : '';
  const body = rows
    .map((item) => {
      const id = escapeHtml(item.id);
      const typeCell = item.typeName
        ? `<span class="board-type-swatch" style="background-color:${item.background};border-color:${item.border}"></span> ${escapeHtml(item.typeName)}`
        : '—';
      const actions = controls
        ? `<td><button type="button" data-announcement-edit="${id}">Edit</button> <button type="button" data-announcement-delete="${id}">Delete</button></td>`
        : '';
      return `<tr><td>${escapeHtml(announcementAddedText(item))}</td><td>${typeCell}</td><td>${escapeHtml(item.text)}</td>${actions}</tr>`;
    })
    .join('');
  return `<table class="board-office-table"><thead><tr><th>Added</th><th>Type</th><th>Announcement</th>${actionHead}</tr></thead><tbody>${body}</tbody></table>`;
}

export function announcementTypeMarkup(types) {
  const rows = announcementTypes(types);
  if (!rows.length) return '<p class="board-empty">No announcement types.</p>';
  const body = rows
    .map((item) => {
      const id = escapeHtml(item.id);
      return `<li class="board-type-row"><span class="board-type-swatch" style="background-color:${item.background};border-color:${item.border}"></span><span class="board-type-name">${escapeHtml(item.name)}</span><button type="button" data-announcement-type-edit="${id}">Edit</button><button type="button" data-announcement-type-delete="${id}">Delete</button></li>`;
    })
    .join('');
  return `<ul class="board-type-list">${body}</ul>`;
}

function absentRouteMarkup(group, controls, { driverView = false, only = '', portions = null, runsFor = null, assignments = [], sparePools = null, placement = '' } = {}) {
  const students = only === 'note' ? [] : (group.students || []).filter((student) => student.kind !== 'note');
  const notes = only === 'student' ? [] : (group.students || []).filter((student) => student.kind === 'note');
  const marks = driverView
    ? portions || hallwayPortions(group.route, [...students, ...notes], assignments, runsFor)
    : ABSENCE_PERIOD_MARK;
  const periods = driverView
    ? marks
        .map((period) =>
          absentPeriodMarkup([...students, ...notes], period, controls, {
            keepEmpty: true,
            markAbsent: true,
            hideNoteTag: true,
            hideNoteStay: true,
            spares: hallwaySpares(group.alerts, period.id, sparePools),
          })
        )
        .join('')
    : ABSENCE_PERIOD_MARK.map((period) => absentPeriodMarkup(students, period, controls)).join('');
  const notePeriods = driverView
    ? ''
    : ABSENCE_PERIOD_MARK.map((period) =>
        absentPeriodMarkup(notes, period, controls, { hideNoteTag: only === 'note' })
      ).join('');
  const outside = otherNoteList(notes, controls, {
    hideNoteTag: driverView || only === 'note',
    hideNoteStay: driverView,
  });
  const alerts = only ? '' : outOfServiceAlertMarkup(group.alerts, { spare: driverView });
  if (!periods && !notePeriods && !alerts && !outside) return '';
  const paint = [`background-color:${absentRouteColor(group.route)}`, `border-color:${absentRouteBorder(group.route)}`, placement]
    .filter(Boolean)
    .join(';');
  const flag = alerts ? ' has-oos' : '';
  const studentLabel = driverView || only === 'student' ? '' : '<span class="board-kind-label">Absent</span>';
  const studentBody = periods
    ? driverView
      ? `<div class="board-route-periods">${periods}</div>`
      : `<div class="board-route-kind is-absent">${studentLabel}<div class="board-route-periods">${periods}</div></div>`
    : '';
  const oosBody = alerts ? `<div class="board-route-oos">${alerts}</div>` : '';
  const noteBody = !driverView && (notePeriods || outside) ? `<div class="board-route-notes">${notePeriods}${outside}</div>` : '';
  const beside = driverView ? outside : '';
  const line = driverView ? ' board-driver-line' : '';
  const spoken = driverView
    ? ` aria-label="${escapeHtml(`Route ${absentRouteNumber(group.route)}`)}"`
    : '';
  const number = `<h3 class="${driverView ? 'board-route-badge ' : ''}board-route-name">${escapeHtml(absentRouteNumber(group.route))}</h3>`;
  return `<article class="board-route${line} has-absent${flag}" style="${paint}"${spoken}>${number}<div class="board-route-body">${studentBody}${oosBody}${noteBody}${beside}</div></article>`;
}

export function absenceMarkup(
  absences,
  {
    routes = [],
    controls = false,
    outOfService = [],
    assignments = [],
    date = '',
    driverView = false,
    width = 0,
    height = 0,
    only = '',
    runsFor = null,
    display = null,
    sparePools = null,
    announcements = [],
    announcementTypes: announcementTypeRows = [],
    scanUrl = '',
  } = {}
) {
  const pane = only === 'note' || only === 'student' ? only : '';
  const rows = pane
    ? (absences || []).filter((item) => absenceKind(item?.kind) === (pane === 'note' ? 'note' : 'student'))
    : absences;
  const alerts = pane ? [] : outOfServiceRouteAlerts(outOfService, assignments, date);
  if (driverView) {
    const groups = groupsWithOutOfService(absentRouteGroups(rows, routes), alerts);
    const screen = hallwayDisplaySettings(display);
    const posted = announcementsForBoard(announcements, announcementTypeRows);
    const scanLayout = hallwayScanLayout({
      routes: groups.length,
      announcements: posted.length,
      height,
      columns: screen.columns,
      maxRow: screen.maxRow,
      minRow: screen.minRow,
      gap: screen.gap,
      scan: screen.scan,
      scanSize: screen.scanSize,
    });
    if (!groups.length && !posted.length && !scanLayout.scan) return '<p class="board-empty">No route notes.</p>';
    const layout = scanLayout.scan
      ? scanLayout
      : posted.length
        ? hallwayLineLayout({
            routes: groups.length,
            announcements: posted.length,
            height,
            columns: screen.columns,
            maxRow: screen.maxRow,
            minRow: screen.minRow,
            gap: screen.gap,
          })
        : driverNoteLayout({
            count: groups.length,
            width,
            height,
            columns: screen.columns,
            maxRow: screen.maxRow,
            minRow: screen.minRow,
            gap: screen.gap,
          });
    const routeColumns = layout.routeColumns?.length
      ? layout.routeColumns
      : Array.from({ length: Math.max(1, layout.columns) }, (_, column) => column + 1);
    const scanRow = scanLayout.scan ? layout.scanRow : 0;
    const blocks = announcementBlocks(posted.length, { scanRow, rows: layout.rows });
    const placed = hallwayRoutePlacements(
      groups.map(() => 1),
      { columns: routeColumns, rows: layout.rows, scanRow, blocked: blocks }
    );
    const cards = groups
      .map((group, index) => {
        const spot = placed.placements[index];
        const placement = spot ? `grid-column:${spot.column};grid-row:${spot.row}` : '';
        return absentRouteMarkup(group, controls, {
          driverView: true,
          only: pane,
          assignments,
          runsFor,
          sparePools,
          placement,
        });
      })
      .join('');
    const notices = posted
      .map((item, index) => {
        const span = blocks[index];
        return span ? announcementLineMarkup(item, span.start, span.end) : '';
      })
      .join('');
    const scan = scanLayout.scan ? scanRowMarkup(scanLayout, scanUrl) : '';
    // Cards stay in route-number order. Each column fills from the top, and the next column starts only after that column is full.
    // The scan line, when it fits, is row 3 across the whole board.
    const style = [
      `--board-cols:${layout.columns}`,
      `--board-lines:${layout.rows}`,
      `--board-row:${layout.rowHeight}px`,
      scanLayout.scan ? `--board-rows:${scanLayout.rowTracks}` : '',
      `--board-gap:${screen.gap}px`,
      `--route-badge-pct:${screen.badge}`,
      `--note-size:${screen.text / 100}`,
    ]
      .filter(Boolean)
      .join(';');
    const scanClass = scanLayout.scan ? ' is-scan-line' : '';
    return `<div class="board-absent-columns is-route-order${scanClass}" style="${style}">${cards}${notices}${scan}</div>`;
  }
  const board = absentColumns(rows, routes, alerts, 0);
  if (!board.columns.length) {
    const empty = pane === 'student' ? 'No absent students.' : pane === 'note' ? 'No route-specific notes.' : 'No route notes.';
    return `<p class="board-empty">${empty}</p>`;
  }
  const columns = board.columns
    .map((column) => {
      const cards = column.routes
        .map((group) =>
          absentRouteMarkup(group, controls, {
            driverView,
            only: pane,
          })
        )
        .join('');
      return `<div class="board-absent-col">${cards}</div>`;
    })
    .join('');
  return `<div class="board-absent-columns" style="--board-cols:${board.columns.length};--board-lines:${board.lines}">${columns}</div>`;
}

function portionClockText(when, clocks) {
  const map = shiftClockMap(clocks);
  return absencePortions(when)
    .map((part) => {
      const start = minutesOf(map[part]);
      const label = part === 'MID' ? 'Mid day' : part;
      return start == null ? label : `${label} ${formatBoardClock(start)}`;
    })
    .join(', ');
}

function addedClockText(item) {
  const stamp = Date.parse(item?.addedAt || '');
  if (!Number.isFinite(stamp)) return '';
  const added = new Date(stamp);
  const clock = formatBoardClock(added.getHours() * 60 + added.getMinutes());
  const day = boardDate(added);
  return day && day !== absenceDay(item?.date) ? `${day} ${clock}` : clock;
}

function officeWhenText(when, clocks) {
  const timed = portionClockText(when, clocks);
  return timed || absencePortions(when).map((part) => (part === 'MID' ? 'Mid day' : part)).join(', ');
}

function noteWhenText(when) {
  return noteWhenParts(when)
    .map((part) => (part === 'MID' ? 'Mid day' : part === 'OTHER' ? 'Other' : part))
    .join(', ');
}

function portionStopMinutes(item, portion, stops) {
  const wanted = routeKey(item?.route);
  const times = (stops || [])
    .filter((stop) => (!stop?.route || routeKey(stop.route) === wanted) && absencePortions(stop?.portion)[0] === portion)
    .map(stopMinutes)
    .filter((time) => time != null)
    .sort((a, b) => a - b);
  return times.length ? times[0] : null;
}

// Every portion on the absence, one line each. A student can be out for the
// morning, midday, and the afternoon together. The labels stay plain; the
// stop times sit in their own column.
function officePortionMarkup(item) {
  const parts = absencePortions(item?.when);
  if (!parts.length) return '—';
  const lines = parts.map((part) => {
    const label = part === 'MID' ? 'Midday' : part;
    return `<span class="board-portion">${escapeHtml(label)}</span>`;
  });
  return `<span class="board-portion-list">${lines.join('')}</span>`;
}

function officeStopMarkup(item, stops) {
  const parts = absencePortions(item?.when);
  if (!parts.length) return '—';
  const lines = parts.map((part) => {
    const minutes = portionStopMinutes(item, part, stops);
    const clock = minutes != null ? formatBoardClock(minutes) : '—';
    return `<span class="board-stop-time">${escapeHtml(clock)}</span>`;
  });
  return `<span class="board-portion-list">${lines.join('')}</span>`;
}

function attemptMarkup(item) {
  const id = escapeHtml(item.id);
  const count = absenceAttempts(item);
  const name = clean(item.name);
  const fewer = escapeHtml(`Fewer attempts for ${name}`);
  const more = escapeHtml(`Another attempt for ${name}`);
  const minus = count ? '' : ' disabled';
  return `<td class="board-attempts-cell"><span class="board-attempts"><button type="button" class="board-attempt-step" data-absence-attempts="${id}" data-attempt-step="-1"${minus} aria-label="${fewer}">−</button><span class="board-attempt-count">${count}</span><button type="button" class="board-attempt-step" data-absence-attempts="${id}" data-attempt-step="1" aria-label="${more}">+</button></span></td>`;
}

// Newest post for the day first. A row with no time falls to the bottom.
function newestFirst(a, b) {
  const aTime = Date.parse(a?.addedAt || '') || 0;
  const bTime = Date.parse(b?.addedAt || '') || 0;
  if (aTime !== bTime) return bTime - aTime;
  return compareRoutes(a?.route, b?.route) || String(a?.name || '').localeCompare(String(b?.name || ''));
}

function busIconMarkup(bus) {
  const label = bus ? `Bus ${bus}` : 'Bus';
  return `<span class="board-bus-mark" title="${escapeHtml(label)}" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M6 9.5h15.2A3.3 3.3 0 0 1 24.5 13v7.2H5.5V13A3.5 3.5 0 0 1 9 9.5z" /><path d="M5.5 16.2h19" /><path d="M9.2 9.6 11 6.8h8.2l1.6 2.8" /><circle cx="10.2" cy="22.6" r="1.7" /><circle cx="20.2" cy="22.6" r="1.7" /></svg></span>`;
}

function paddleIconMarkup(bus) {
  const label = bus ? `Bus ${bus} is stopped` : 'Bus is stopped';
  return `<span class="board-paddle" title="${escapeHtml(label)}"><svg viewBox="0 0 36 32" aria-hidden="true"><path d="M2 16.5h7" /><polygon points="14,7 22,7 27,12 27,21 22,26 14,26 9,21 9,12" /><text x="18" y="19.4" font-size="5.4" font-weight="800" text-anchor="middle">STOP</text></svg><span class="board-sr">${escapeHtml(label)}. Try the radio.</span></span>`;
}

function waitRouteMarkup(school) {
  const label = `Call after ${school} Route`;
  return `<span class="board-wait-label">${escapeHtml(label)}</span>`;
}

// The office board is a plain table. Notes stay newest first.
// Absent students are soonest stop first. A stop the bus has already made
// sinks to the bottom. The hallway keeps the colored route lines.
export function officeTableMarkup(absences, { only = 'student', clocksFor, driverFor, controls = false, nowMinutes = null, stopsFor, clockOutsFor, zonesFor, noteFor, busFor, speedFor } = {}) {
  const kind = only === 'note' ? 'note' : 'student';
  const source = (absences || []).filter((item) => absenceKind(item?.kind) === kind);
  if (!source.length) {
    return `<p class="board-empty">${kind === 'note' ? 'No route-specific notes.' : 'No absent students.'}</p>`;
  }
  const head = kind === 'note'
    ? '<th>Added</th><th>Route</th><th>When</th><th>Note</th>'
    : '<th>Student Name</th><th>Route Number</th><th>Stop time</th><th>AM or Midday or PM</th><th>Driver Name</th><th>Driver contacted</th><th>Attempts</th>';
  const actionHead = controls ? '<th></th>' : '';
  const contextFor = (item) => ({
    nowMinutes,
    clocks: typeof clocksFor === 'function' ? clocksFor(item.route) : clocksFor,
    stops: typeof stopsFor === 'function' ? stopsFor(item) : [],
    clockOuts: typeof clockOutsFor === 'function' ? clockOutsFor(item) : {},
    zones: typeof zonesFor === 'function' ? zonesFor(item) : {},
    note: typeof noteFor === 'function' ? noteFor(item) : noteFor || '',
  });
  const ranked = kind === 'note' ? source.sort(newestFirst).map((item) => ({ item, state: null })) : rankAbsenceRows(source, contextFor);
  const body = ranked
    .map(({ item, state }) => {
      const clocks = typeof clocksFor === 'function' ? clocksFor(item.route) : clocksFor;
      const id = escapeHtml(item.id);
      const actions = controls
        ? `<td><button type="button" data-absence-edit="${id}">Edit</button> <button type="button" data-absence-delete="${id}">Delete</button></td>`
        : '';
      if (kind === 'note') {
        const added = addedClockText(item) || '—';
        const when = noteWhenText(item.when) || '—';
        const stay = item.until === 'indefinitely' ? 'Every day' : '';
        const whenCell = [when, stay].filter(Boolean).join(' · ');
        return `<tr><td>${escapeHtml(added)}</td><td>${escapeHtml(routeLabel(item.route))}</td><td>${escapeHtml(whenCell)}</td><td>${escapeHtml(item.name)}</td>${actions}</tr>`;
      }
      const stops = typeof stopsFor === 'function' ? stopsFor(item) : [];
      const stopTime = officeStopMarkup(item, stops);
      const portion = officePortionMarkup(item);
      const driver = typeof driverFor === 'function' ? clean(driverFor(item.route)) : '';
      const contacted = driverContacted(item, clocks);
      const spoken = escapeHtml(`Driver contacted for ${clean(item.name)}, route ${routeLabel(item.route)}`);
      const knows = `<td class="board-knows-cell"><label class="board-knows"><input class="board-knows-check" type="checkbox" data-absence-contacted="${id}"${contacted ? ' checked' : ''}${contacted && !item.contactedAt && !item.radioAt && !item.toldAt ? ' disabled' : ''} aria-label="${spoken}" /></label></td>`;
      const bus = typeof busFor === 'function' ? clean(busFor(item, state)) : '';
      const speed = typeof speedFor === 'function' ? speedFor(item, state) : null;
      const waiting = Boolean(state?.waiting) && !state?.settled && Boolean(state?.callAfter);
      const stopped = !state?.settled && !waiting && !contacted && busIsStopped(speed);
      const waitLabel = waiting ? waitRouteMarkup(state.callAfter) : '';
      const name = `<td class="board-student-cell"><span class="board-student-line"><span class="board-student-marks">${busIconMarkup(bus)}${stopped ? paddleIconMarkup(bus) : ''}</span><span class="board-call-stack"><span class="board-call-name">${escapeHtml(item.name)}</span>${waitLabel}</span></span></td>`;
      const rowClass = [state?.settled ? 'is-settled' : '', waiting ? 'is-waiting' : '', stopped ? 'is-stopped' : ''].filter(Boolean).join(' ');
      return `<tr${rowClass ? ` class="${rowClass}"` : ''}>${name}<td>${escapeHtml(routeLabel(item.route))}</td><td class="board-stop-cell">${stopTime}</td><td class="board-portion-cell">${portion}</td><td>${escapeHtml(driver || '—')}</td>${knows}${attemptMarkup(item)}${actions}</tr>`;
    })
    .join('');
  return `<table class="board-office-table"><thead><tr>${head}${actionHead}</tr></thead><tbody>${body}</tbody></table>`;
}

export function absentStudentManagerMarkup(absences, options = {}) {
  return officeTableMarkup(absences, { ...options, only: 'student' });
}

export function availableMarkup(drivers) {
  if (!drivers.length) {
    return '<p class="board-empty">No drivers are available.</p>';
  }
  const cell = (value) => escapeHtml(clean(value) || '—');
  const rows = drivers
    .map(
      (driver) =>
        `<tr><td>${cell(driver.route)}</td><td>${cell(driver.driver)}</td><td>${cell(driver.location)}</td><td>${cell(driver.timeAvailable)}</td><td>${cell(driver.commitment)}</td></tr>`
    )
    .join('');
  return `<div class="board-available"><table class="board-available-table"><thead><tr><th>Route number</th><th>Usual driver name</th><th>Current location</th><th>Time available</th><th>Next commitment</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
