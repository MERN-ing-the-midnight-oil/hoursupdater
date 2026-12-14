import { schoolCodesFromNote } from '../../src/logic/earlyRelease.js';

// A typed name becomes the Routefinder filters. One word searches first and last.
// Two words try both orders, so "Pau Lien" and "Lien Pau" ask for the same student.
export function phoneDigits(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) return digits.slice(1);
  return digits;
}

// Most parent numbers are stored as the area code, a space, then seven digits.
export function phoneStored(value) {
  const digits = phoneDigits(value);
  if (digits.length !== 10) return '';
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

export function samePhone(stored, value) {
  const wanted = phoneDigits(value);
  return wanted.length === 10 && phoneDigits(stored) === wanted;
}

// A street search needs the house number, otherwise the address list is the whole file.
export function addressQuery(value) {
  const text = String(value || '').trim().replace(/\s+/g, ' ');
  if (text.length < 5 || !/\d/.test(text) || !/[a-z]/i.test(text)) return '';
  return text;
}

export function studentQueryWords(text) {
  return String(text || '')
    .replace(/,/g, ' ')
    .split(/\s+/)
    .map((word) => word.trim())
    .filter((word) => word.length >= 2)
    .slice(0, 2);
}

function startsWithWord(value, word) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .startsWith(word.toLowerCase());
}

// True when every typed word is the start of the first name or the last name.
export function studentMatchesQuery(student, words) {
  const list = studentQueryWords(words.join ? words.join(' ') : words);
  if (!list.length) return false;
  const first = student?.first;
  const last = student?.last;
  if (list.length === 1) return startsWithWord(first, list[0]) || startsWithWord(last, list[0]);
  const [a, b] = list;
  return (startsWithWord(first, a) && startsWithWord(last, b)) || (startsWithWord(first, b) && startsWithWord(last, a));
}

const CONTACT_ROLES = {
  2: 'Guardian',
  3: 'Mother',
  4: 'Father',
  5: 'Step mother',
  6: 'Step father',
  11: 'Emergency',
};

// Routefinder leaves many parent links unlabeled. Named family roles win when they exist.
export function contactRole(typeId) {
  if (typeId == null || typeId === '') return 'Parent';
  return CONTACT_ROLES[Number(typeId)] || 'Contact';
}

// Student-name hits stay first. A parent search adds the children who were not already listed.
export function mergeStudentMatches(nameMatches, contactMatches, limit = 8) {
  const byId = new Map();
  const order = [];
  for (const match of [...(nameMatches || []), ...(contactMatches || [])]) {
    const id = Number(match?.id);
    if (!id) continue;
    const existing = byId.get(id);
    if (!existing) {
      byId.set(id, { ...match });
      order.push(id);
      continue;
    }
    if (!existing.contact && match.contact) {
      existing.contact = match.contact;
      existing.contactRole = match.contactRole;
      existing.contactId = match.contactId;
      existing.phone = match.phone;
    }
  }
  return order.slice(0, limit).map((id) => byId.get(id));
}

export function rankStudentMatches(students, query) {
  const words = studentQueryWords(query);
  return (students || [])
    .filter((student) => student?.id && student?.name && studentMatchesQuery(student, words))
    .sort(
      (a, b) =>
        String(a.last || a.name).localeCompare(String(b.last || b.name)) ||
        String(a.first || '').localeCompare(String(b.first || '')) ||
        String(a.name).localeCompare(String(b.name))
    );
}

function clockFromTripTime(value) {
  const match = String(value || '').match(/(\d{1,2}):(\d{2})/);
  if (!match) return '';
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return '';
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

// "S-04" and "S 04" are the same route. "61" stays a regular route.
export function routeIdentity(route) {
  const text = String(route || '').trim();
  const sped = text.match(/^s\s*-?\s*0*(\d+)\b/i);
  if (sped) return `s${Number(sped[1])}`;
  const plain = text.match(/^0*(\d+)$/);
  if (plain) return `r${Number(plain[1])}`;
  return text.toLowerCase();
}

function chosenTripPieces(list) {
  const regular = list.filter((piece) => !piece.early);
  const pool = regular.length ? regular : list;
  const enabled = pool.filter((piece) => !piece.disabled);
  return (enabled.length ? enabled : pool).slice().sort((a, b) => a.clockIn.localeCompare(b.clockIn));
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function weekdayName(date) {
  const match = String(date || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  return WEEKDAYS[new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).getDay()] || '';
}

// null means the trip did not say which days it runs, so it counts every day.
export function tripWeekdays(trip) {
  const named = WEEKDAYS.filter((day) => typeof trip?.[day] === 'boolean');
  if (!named.length) return null;
  return named.filter((day) => trip[day] === true);
}

function runsOnWeekday(piece, weekday) {
  if (!weekday || piece.days == null) return true;
  return piece.days.includes(weekday);
}

// An enabled trip wins. When this route and portion has none, the disabled
// trips are the only ones, so they count. A disabled trip with no days is
// an older copy and is included in that same fallback.
function chosenPieces(pool) {
  const enabled = pool.filter((piece) => !piece.disabled);
  if (enabled.length) return enabled;
  return pool.slice();
}

// Planned trip times for one route and part of the day.
function middayRoute(trip, spedByVehicle) {
  const route = routeFromTripName(trip?.name);
  if (!/^(?:th\s+)?md\s+/i.test(String(trip?.name || '')) || !trip?.vehicleId) return route;
  return spedByVehicle.get(`${trip.vehicleId}|${Number(route)}`) || route;
}

export function tripPieces(trips) {
  const spedByVehicle = new Map();
  for (const trip of trips || []) {
    const route = routeFromTripName(trip?.name);
    if (!/^S /.test(route) || !trip?.vehicleId) continue;
    spedByVehicle.set(`${trip.vehicleId}|${Number(route.replace(/\D/g, ''))}`, route);
  }
  const pieces = [];
  for (const trip of trips || []) {
    const route = middayRoute(trip, spedByVehicle);
    const portion = portionOfTrip(trip);
    const clockIn = clockFromTripTime(trip?.start);
    const clockOut = clockFromTripTime(trip?.end || trip?.finish);
    if (!route || !portion || !clockIn || !clockOut || clockOut <= clockIn) continue;
    pieces.push({
      route,
      portion,
      name: String(trip?.name || ''),
      clockIn,
      clockOut,
      bus: String(trip?.bus || '').trim(),
      early: /early release/i.test(trip?.name || ''),
      disabled: Boolean(trip?.disabled),
      days: tripWeekdays(trip),
      stops: schoolStopsOnTrip(trip),
      ...(Array.isArray(trip?.places) ? { places: trip.places } : {}),
    });
  }
  return pieces;
}

function schoolStopsOnTrip(trip) {
  const stops = [];
  for (const stop of trip?.stops || []) {
    const school = String(stop?.school || '').trim().toUpperCase();
    const depart = clockFromTripTime(stop?.depart || stop?.time);
    if (!school || !depart || stops.some((item) => item.school === school && item.depart === depart)) continue;
    stops.push({ school, depart });
  }
  return stops;
}

// Departure from each school on the trips that actually run.
// A stop time on the trip wins. Otherwise one school named on its own trip
// leaves at that trip's end, when the run is more than one trip.
export function schoolDepartures(trips, options = {}) {
  const selected = options.date ? operatingTripPieces(trips, options) : null;
  const groups = new Map();
  for (const piece of selected || tripPieces(trips)) {
    const key = `${routeIdentity(piece.route)}|${piece.portion}`;
    const list = groups.get(key) || [];
    list.push(piece);
    groups.set(key, list);
  }
  const departures = new Map();
  for (const [key, list] of groups) {
    const pieces = selected ? list : chosenTripPieces(list);
    const stops = [];
    for (const piece of pieces) stops.push(...piece.stops);
    if (!stops.length && pieces.length > 1) {
      for (const piece of pieces) {
        const codes = schoolCodesFromNote(piece.name);
        if (codes.length === 1) stops.push({ school: codes[0], depart: piece.clockOut });
      }
    }
    if (stops.length) departures.set(key, stops);
  }
  return departures;
}

// Replace an AM, midday, or PM window with the Routefinder trips inside it.
// The board keeps the driver and the school note. A bus on the trip is the
// vehicle Wayfinder assigned, and it replaces whatever bus the run had.
// School departures stay on every piece so the next school is still visible
// during an earlier one.
export function expandRunsWithTrips(runs, trips, options = {}) {
  const selected = options.date ? operatingTripPieces(trips, options) : null;
  const groups = new Map();
  for (const piece of selected || tripPieces(trips)) {
    const key = `${routeIdentity(piece.route)}|${piece.portion}`;
    const list = groups.get(key) || [];
    list.push(piece);
    groups.set(key, list);
  }
  const departures = schoolDepartures(trips, options);
  const catalog = selected
    ? new Set(tripPieces(trips).map((piece) => `${routeIdentity(piece.route)}|${piece.portion}`))
    : null;
  if (!selected && !groups.size && !departures.size) return [...(runs || [])];
  const next = [];
  for (const run of runs || []) {
    const portion = String(run?.run || '').toUpperCase();
    const key = `${routeIdentity(run?.route)}|${portion}`;
    const pieces = selected ? groups.get(key) || [] : chosenTripPieces(groups.get(key) || []);
    const stops = departures.get(key);
    if (!pieces.length) {
      if (catalog?.has(key)) continue;
      next.push(stops ? { ...run, stops } : run);
      continue;
    }
    for (const piece of pieces) {
      const bus = String(piece.bus || '').trim();
      next.push({
        ...run,
        clockIn: piece.clockIn,
        clockOut: piece.clockOut,
        ...(bus ? { bus } : {}),
        ...(stops ? { stops } : {}),
      });
    }
  }
  return next;
}

// "S 04 AM Columbia" is route S 04. "61 AM WHATCOM" is route 61.
export function routeFromTripName(name) {
  const text = String(name || '').trim();
  const sped = text.match(/^s\s*-?\s*0*(\d+)\b/i);
  if (sped) return `S ${sped[1].padStart(2, '0')}`;
  const midday = text.match(/^(?:th\s+)?md\s+0*(\d+)\b/i);
  if (midday) return String(Number(midday[1]));
  const route = text.match(/^(\d+)\b/);
  if (route) return String(Number(route[1]));
  return '';
}

function namedMidday(name) {
  const text = String(name || '');
  if (/(?:^|[^A-Za-z])MD(?:[^A-Za-z]|$)/.test(text)) return true;
  return /(?:^|[^A-Za-z])mid-?day(?:[^A-Za-z]|$)/i.test(text);
}

// The planned bus for each route and part of the day. Trip names name the
// route. VehicleId on the trip is already the bus number. Several trips in
// one part of the day share that bus. When they do not, the earliest trip
// is the one that has to power on at clock-in.
export function assignedBusesFromTrips(trips, options = {}) {
  const pieces = options.date ? operatingTripPieces(trips, options) : tripPieces(trips);
  const grouped = new Map();
  for (const piece of pieces) {
    const bus = String(piece?.bus || '').trim();
    if (!piece?.route || !piece?.portion || !bus) continue;
    const key = `${routeIdentity(piece.route)}|${piece.portion}`;
    const list = grouped.get(key) || [];
    list.push(piece);
    grouped.set(key, list);
  }
  const rows = [];
  for (const list of grouped.values()) {
    const sorted = list.slice().sort((a, b) => a.clockIn.localeCompare(b.clockIn));
    const buses = [...new Set(sorted.map((piece) => piece.bus))];
    rows.push({ route: sorted[0].route, portion: sorted[0].portion, bus: buses.length === 1 ? buses[0] : sorted[0].bus });
  }
  return rows;
}

// Route runs take the Wayfinder bus. A run with no route keeps the bus it
// was given. Before Wayfinder has answered, a route run waits and does not
// keep a bus from anywhere else.
export function runsWithAssignedBuses(runs, assignments, { known = true } = {}) {
  const byKey = new Map();
  for (const row of assignments || []) {
    const portion = String(row?.portion || row?.run || '').toUpperCase();
    const route = routeIdentity(row?.route);
    if (!route || !portion) continue;
    byKey.set(`${route}|${portion}`, String(row?.bus || '').trim());
  }
  return (runs || []).map((run) => {
    const route = String(run?.route || '').trim();
    if (!route) return run;
    if (!known) return { ...run, bus: '', vehiclePending: true };
    const portion = String(run?.run || '').toUpperCase();
    const bus = byKey.get(`${routeIdentity(route)}|${portion}`);
    if (!bus) return { ...run, bus: '', vehiclePending: false };
    return { ...run, bus, vehiclePending: false };
  });
}

export function portionOfTrip(trip) {
  const name = String(trip?.name || '');
  if (namedMidday(name)) return 'MID';
  if (trip?.session === 0 || /to school/i.test(trip?.type || '')) return 'AM';
  if (trip?.session === 1 || /from school/i.test(trip?.type || '')) return 'PM';
  if (trip?.session === 2) {
    const clock = clockFromTripTime(trip?.start);
    const hour = Number(String(clock).slice(0, 2));
    if (clock && hour >= 13) return 'PM';
    return 'MID';
  }
  if (/\bam\b/i.test(name)) return 'AM';
  if (/\bpm\b/i.test(name)) return 'PM';
  return '';
}

// Trips that go out on this date. A weekday flag leaves the others off.
// On an early release day the afternoon is the early-release copy, including
// a Wednesday or Friday early release whose copy is marked Thursday.
function tripPools(trips, { date, earlyRelease = false } = {}) {
  const weekday = weekdayName(date);
  const groups = new Map();
  for (const piece of tripPieces(trips)) {
    const key = `${routeIdentity(piece.route)}|${piece.portion}`;
    const list = groups.get(key) || [];
    list.push(piece);
    groups.set(key, list);
  }
  const pools = [];
  for (const list of groups.values()) {
    const today = weekday ? list.filter((piece) => runsOnWeekday(piece, weekday)) : list.slice();
    let pool = today;
    if (earlyRelease && list.some((piece) => piece.portion === 'PM')) {
      const earlyToday = today.filter((piece) => piece.early);
      const earlyAny = list.filter((piece) => piece.early);
      if (earlyToday.length) pool = earlyToday;
      else if (earlyAny.length) pool = earlyAny;
      else pool = today.filter((piece) => !piece.early);
    } else {
      const regular = today.filter((piece) => !piece.early);
      if (regular.length) pool = regular;
    }
    pools.push(pool);
  }
  return pools;
}

function byClockIn(a, b) {
  return a.clockIn.localeCompare(b.clockIn);
}

export function operatingTripPieces(trips, options = {}) {
  const chosen = [];
  for (const pool of tripPools(trips, options)) chosen.push(...chosenPieces(pool).sort(byClockIn));
  return chosen;
}

// Disabled trips an enabled trip left out. A disabled trip that is the only
// trip for its route and portion stays in the operating list.
export function disabledTripPieces(trips, options = {}) {
  const chosen = [];
  for (const pool of tripPools(trips, options)) {
    const operating = new Set(chosenPieces(pool));
    chosen.push(...pool.filter((piece) => piece.disabled && !operating.has(piece)).sort(byClockIn));
  }
  return chosen;
}

// One route for AM, midday, and PM. A regular trip wins over its early-release copy.
export function portionsFromTrips(trips) {
  const grouped = { AM: [], MID: [], PM: [] };
  for (const trip of trips || []) {
    const portion = portionOfTrip(trip);
    const route = routeFromTripName(trip?.name);
    if (!portion || !route) continue;
    grouped[portion].push(trip);
  }
  const pick = (list) => {
    const regular = list.filter((trip) => !/early release/i.test(trip?.name || ''));
    const pool = (regular.length ? regular : list).slice().sort((a, b) => {
      if (Boolean(a.disabled) !== Boolean(b.disabled)) return a.disabled ? 1 : -1;
      return String(a.start || '').localeCompare(String(b.start || ''));
    });
    return routeFromTripName(pool[0]?.name);
  };
  return {
    AM: grouped.AM.length ? pick(grouped.AM) : '',
    MID: grouped.MID.length ? pick(grouped.MID) : '',
    PM: grouped.PM.length ? pick(grouped.PM) : '',
  };
}
