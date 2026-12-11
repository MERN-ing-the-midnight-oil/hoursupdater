// Bellingham schools only. Aliases are the other codes a route note uses for the same school.
// Blaine, Irene Reither, Sedro-Woolley, and the other out-of-district schools stay off this list.
export const BELLINGHAM_SCHOOLS = [
  { code: 'AW', name: 'Alderwood', level: 'elementary' },
  { code: 'BW', name: 'Birchwood', level: 'elementary' },
  { code: 'CC', name: 'Carl Cozier', level: 'elementary' },
  { code: 'COL', name: 'Columbia', level: 'elementary' },
  { code: 'COR', name: 'Cordata', level: 'elementary', aliases: ['CORD'] },
  { code: 'GEN', name: 'Geneva', level: 'elementary', aliases: ['GN'] },
  { code: 'HV', name: 'Happy Valley', level: 'elementary' },
  { code: 'LOW', name: 'Lowell', level: 'elementary' },
  { code: 'NH', name: 'Northern Heights', level: 'elementary' },
  { code: 'PV', name: 'Parkview', level: 'elementary' },
  { code: 'ROO', name: 'Roosevelt', level: 'elementary', aliases: ['ROOS'] },
  { code: 'SB', name: 'Silver Beach', level: 'elementary' },
  { code: 'SL', name: 'Sunnyland', level: 'elementary', aliases: ['SUN'] },
  { code: 'WK', name: 'Wade King', level: 'elementary' },
  { code: 'FMS', name: 'Fairhaven', level: 'middle' },
  { code: 'KMS', name: 'Kulshan', level: 'middle' },
  { code: 'SMS', name: 'Shuksan', level: 'middle' },
  { code: 'WMS', name: 'Whatcom', level: 'middle' },
  { code: 'BHS', name: 'Bellingham High', level: 'high' },
  { code: 'OPT', name: 'Options', level: 'high' },
  { code: 'SHS', name: 'Sehome', level: 'high' },
  { code: 'SQHS', name: 'Squalicum', level: 'high' },
];

const BELLINGHAM_BY_CODE = new Map();
for (const school of BELLINGHAM_SCHOOLS) {
  BELLINGHAM_BY_CODE.set(school.code, school);
  for (const alias of school.aliases || []) BELLINGHAM_BY_CODE.set(alias, school);
}

export function bellinghamSchool(code) {
  return BELLINGHAM_BY_CODE.get(String(code || '').trim().toUpperCase()) || null;
}

// Bellingham Bell Times. AM is the start. PM is the dismissal.
// Early dismissal changes the afternoon Bell only.
export const SCHOOL_BELLS = {
  elementary: { start: 8 * 60, end: 14 * 60 + 30, earlyEnd: 12 * 60 + 20 },
  middle: { start: 9 * 60 + 15, end: 15 * 60 + 45, earlyEnd: 14 * 60 },
  high: { start: 8 * 60 + 30, end: 15 * 60 + 15, earlyEnd: 13 * 60 + 15 },
};

// How far the cutoff may sit from a Bell. Negative is before the Bell.
export const SENSITIVITY_LIMIT = 10;

export function bellCatalog() {
  return {
    elementary: { am: SCHOOL_BELLS.elementary.start, pm: SCHOOL_BELLS.elementary.end, earlyPm: SCHOOL_BELLS.elementary.earlyEnd },
    middle: { am: SCHOOL_BELLS.middle.start, pm: SCHOOL_BELLS.middle.end, earlyPm: SCHOOL_BELLS.middle.earlyEnd },
    high: { am: SCHOOL_BELLS.high.start, pm: SCHOOL_BELLS.high.end, earlyPm: SCHOOL_BELLS.high.earlyEnd },
  };
}

export function bellMinutes(level, side, earlyRelease) {
  const bell = SCHOOL_BELLS[level];
  if (!bell) return null;
  if (side === 'am') return bell.start;
  if (side === 'pm') return earlyRelease ? bell.earlyEnd : bell.end;
  return null;
}

// A route is late when it arrives at the cutoff or later.
// The cutoff is the Bell plus the sensitivity. Negative sensitivity is before the Bell.
export function arrivalIsLate(minutesAfterBell, sensitivityMinutes) {
  return Number.isFinite(minutesAfterBell) && Number.isFinite(sensitivityMinutes) && minutesAfterBell >= sensitivityMinutes;
}

// Timed school arrivals for one saved day. minutesAfterBell is negative when the bus arrived before the Bell.
export function lateRouteTally(day, { earlyRelease = false } = {}) {
  const schools = new Map(
    BELLINGHAM_SCHOOLS.map((school) => [school.code, { code: school.code, name: school.name, level: school.level, am: [], pm: [] }])
  );
  for (const route of day?.routes || []) {
    if (!route?.watched) continue;
    const side = route.portion === 'AM' ? 'am' : route.portion === 'PM' ? 'pm' : '';
    if (!side) continue;
    const seen = new Set();
    for (const stop of route.stops || []) {
      const code = String(stop?.school || '').trim().toUpperCase();
      const school = bellinghamSchool(code);
      if (!school || stop?.kind === 'yard' || (stop?.kind && stop.kind !== 'school')) continue;
      if (seen.has(school.code)) continue;
      const minutesAfterBell = minutesAfter(stop, school.level, side, earlyRelease);
      if (minutesAfterBell == null) continue;
      seen.add(school.code);
      schools.get(school.code)[side].push({
        route: String(route.route || ''),
        minutesAfterBell,
        bus: String(route.bus || '').trim(),
        portion: route.portion,
        scheduled: stop.scheduled,
        arrived: stop.scheduled + stop.minutesLate,
        schools: runSchools(route),
      });
    }
  }
  return [...schools.values()].map((row) => ({
    ...row,
    am: sortArrivals(row.am),
    pm: sortArrivals(row.pm),
  }));
}

// The day's stops are downloaded once, after the routes are back. 5:00 p.m. Pacific
// is after the last dismissal, so the file is waiting the next school morning.
export const LATE_DOWNLOAD_MINUTES = 17 * 60;

export function pacificMinutes(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const pick = (type) => Number(parts.find((part) => part.type === type)?.value);
  const hour = pick('hour');
  const minute = pick('minute');
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return 0;
  return (hour % 24) * 60 + minute;
}

export function isLateEvening(now = new Date()) {
  return pacificMinutes(now) >= LATE_DOWNLOAD_MINUTES;
}

// Today is downloaded only in the evening, and only when that evening pass has not been saved.
export function shouldDownloadLateStops({ schoolDay, evening, downloadedOn, today }) {
  return Boolean(schoolDay && evening && downloadedOn !== String(today || ''));
}

export function lateRoutesReport({ savedDays, schoolDays, today, earlyRelease }) {
  const saved = savedDays && typeof savedDays === 'object' ? savedDays : {};
  const current = String(today || '');
  const days = (Array.isArray(schoolDays) ? schoolDays : []).filter((day) => day <= current && saved[day]);
  return {
    today: current,
    bells: bellCatalog(),
    days: days
      .slice()
      .reverse()
      .map((date) => {
        const early = typeof earlyRelease === 'function' ? Boolean(earlyRelease(date)) : false;
        return {
          date,
          earlyRelease: early,
          // Today's stops can be viewed the evening they are saved. They join the
          // alert the next school morning, when this date is no longer today.
          forAlert: date < current,
          note: String(saved[date]?.note || ''),
          schools: lateRouteTally(saved[date], { earlyRelease: early }),
        };
      }),
  };
}

// Consistently late uses completed school days only. Today stays out until tomorrow morning.
export function consistentLateMatches(days, { minutes = 10, times = 3, limit = 5 } = {}) {
  const alertDays = (Array.isArray(days) ? days : []).filter((day) => day?.forAlert !== false).slice(0, limit);
  const groups = new Map();
  for (const day of alertDays) {
    for (const school of day.schools || []) {
      for (const side of ['am', 'pm']) {
        for (const item of school[side] || []) {
          if (!Number.isFinite(item.arrived) || !Number.isFinite(item.scheduled)) continue;
          const minutesLate = item.arrived - item.scheduled;
          if (minutesLate < minutes) continue;
          const key = `${item.route}|${school.code}|${side}`;
          const list = groups.get(key) || [];
          list.push({
            date: day.date,
            route: item.route,
            school: school.code,
            side,
            bus: item.bus || '',
            arrived: item.arrived,
            scheduled: item.scheduled,
            minutesLate,
          });
          groups.set(key, list);
        }
      }
    }
  }
  const names = new Map((alertDays[0]?.schools || []).map((school) => [school.code, school.name]));
  const schoolName = (code) => names.get(code) || code;
  return [...groups.entries()]
    .filter(([, arrivals]) => arrivals.length >= times)
    .map(([, arrivals]) => ({
      route: arrivals[0].route,
      school: arrivals[0].school,
      side: arrivals[0].side,
      arrivals,
    }))
    .sort(
      (a, b) =>
        compareRouteNames(a.route, b.route) ||
        schoolName(a.school).localeCompare(schoolName(b.school)) ||
        a.side.localeCompare(b.side)
    );
}

function runSchools(route) {
  const names = [];
  const seen = new Set();
  for (const stop of route?.stops || []) {
    if (stop?.kind === 'yard' || !stop?.school) continue;
    const school = bellinghamSchool(stop.school);
    const name = school?.name || String(stop.label || stop.school).trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
}

function minutesAfter(stop, level, side, earlyRelease) {
  const due = bellMinutes(level, side, earlyRelease);
  if (due == null || !Number.isFinite(stop?.scheduled) || !Number.isFinite(stop?.minutesLate)) return null;
  return stop.scheduled + stop.minutesLate - due;
}

function sortArrivals(arrivals) {
  return [...arrivals].sort((a, b) => compareRouteNames(a.route, b.route));
}

function compareRouteNames(a, b) {
  const aSped = /^s/i.test(a) ? 1 : 0;
  const bSped = /^s/i.test(b) ? 1 : 0;
  const aNumber = Number(String(a).replace(/\D/g, '')) || 0;
  const bNumber = Number(String(b).replace(/\D/g, '')) || 0;
  return aSped - bSped || aNumber - bNumber || String(a).localeCompare(String(b));
}
