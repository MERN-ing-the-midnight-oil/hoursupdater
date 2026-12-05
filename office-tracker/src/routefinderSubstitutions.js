import { portionOfTrip } from './routefinderStudents.js';

const PORTIONS = ['AM', 'MID', 'PM'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const OPEN_ENDED = '9999-12-31';

export function pacificDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function routeFinderBusNumber(value) {
  const text = String(value || '')
    .trim()
    .replace(/^bus\s+/i, '')
    .trim();
  if (/^\d+$/.test(text)) return String(Number(text));
  return text;
}

function busKey(value) {
  return routeFinderBusNumber(value).toLowerCase();
}

function integerId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : 0;
}

function field(item, name) {
  if (!item || typeof item !== 'object') return undefined;
  if (item[name] != null && item[name] !== '') return item[name];
  const camel = name.charAt(0).toLowerCase() + name.slice(1);
  if (item[camel] != null && item[camel] !== '') return item[camel];
  return item[name];
}

export function isoDate(value) {
  const text = String(value || '').trim();
  const iso = text.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const us = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!us) return '';
  return `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}`;
}

export function clockTime(value) {
  const text = String(value || '').trim();
  const matched = text.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!matched) return '';
  const hour = Number(matched[1]);
  const minute = Number(matched[2]);
  const second = Number(matched[3] || 0);
  if (hour > 23 || minute > 59 || second > 59) return '';
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
}

function addDays(iso, count) {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + count));
  return date.toISOString().slice(0, 10);
}

function weekdayName(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

function emptyFlags() {
  return Object.fromEntries(WEEKDAYS.map((name) => [name, false]));
}

function flagsFrom(value) {
  if (!value || typeof value !== 'object') return null;
  const flags = emptyFlags();
  let seen = false;
  for (const name of WEEKDAYS) {
    const raw = value[name] ?? value[name.toLowerCase()];
    if (raw == null) continue;
    seen = true;
    flags[name] = !(raw === false || raw === 0 || raw === 'false' || raw === 'False');
  }
  if (!seen || WEEKDAYS.every((name) => !flags[name])) {
    return Object.fromEntries(WEEKDAYS.map((name) => [name, true]));
  }
  return flags;
}

function weekdaysBetween(start, end) {
  const flags = emptyFlags();
  if (!start) return Object.fromEntries(WEEKDAYS.map((name) => [name, true]));
  if (end >= OPEN_ENDED) return Object.fromEntries(WEEKDAYS.map((name) => [name, true]));
  let cursor = start;
  let guard = 0;
  while (cursor <= end && guard < 7) {
    flags[weekdayName(cursor)] = true;
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return flags;
}

function sameFlags(left, right) {
  return WEEKDAYS.every((name) => Boolean(left?.[name]) === Boolean(right?.[name]));
}

function portionForTrip(trip) {
  const named = portionOfTrip({
    name: trip?.name,
    session: trip?.session,
    type: trip?.type,
    start: trip?.startTime,
  });
  if (named) return named;
  const time = clockTime(trip?.startTime);
  if (!time) return '';
  const hour = Number(time.slice(0, 2));
  if (hour < 11) return 'AM';
  if (hour < 14) return 'MID';
  return 'PM';
}

export function normalizeVehicle(item) {
  const id = integerId(field(item, 'Id'));
  const bus = routeFinderBusNumber(field(item, 'BusNum') || field(item, 'VehicleName') || '');
  if (!id || !bus) return null;
  const inactive = field(item, 'Inactive');
  return {
    id,
    bus,
    inactive: inactive === true || inactive === 'true' || inactive === 1,
  };
}

export function normalizeTrip(item) {
  const id = integerId(field(item, 'Id'));
  if (!id) return null;
  const disabled = field(item, 'Disabled');
  return {
    id,
    name: String(field(item, 'Name') || '').trim(),
    session: field(item, 'Session'),
    type: String(field(item, 'TripTypeName') || field(item, 'Type') || '').trim(),
    startTime: clockTime(field(item, 'StartTime')),
    endTime: clockTime(field(item, 'FinishTime') || field(item, 'EndTime')),
    vehicleId: integerId(field(item, 'VehicleId') || field(item, 'VehicleID')),
    driverId: integerId(field(item, 'DriverId') || field(item, 'DriverID')),
    aideId: integerId(field(item, 'AideId') || field(item, 'AideID')),
    disabled: disabled === true || disabled === 'true' || disabled === 1,
  };
}

export function normalizeResource(item) {
  const tripId = integerId(field(item, 'TripId'));
  if (!tripId) return null;
  const level = field(item, 'IsTripLevel');
  const nested = field(item, 'Vehicle');
  const vehicleId = integerId(field(item, 'VehicleId') || field(item, 'VehicleID') || (nested && field(nested, 'Id')));
  const vehicleName = routeFinderBusNumber(
    (nested && (field(nested, 'BusNum') || field(nested, 'VehicleName'))) || field(item, 'VehicleName') || ''
  );
  return {
    id: integerId(field(item, 'Id')),
    tripId,
    vehicleId,
    vehicleName,
    driverId: integerId(field(item, 'DriverId') || field(item, 'DriverID')),
    aideId: integerId(field(item, 'AideId') || field(item, 'AideID')),
    start: isoDate(field(item, 'StartDate')),
    end: isoDate(field(item, 'EndDate')),
    weekdays: flagsFrom(item),
    isTripLevel: level === true || level === 'true' || level === 'True' || level === 1,
  };
}

function indexVehicles(vehicles) {
  const ranked = [...(vehicles || [])].sort((a, b) => Number(a.inactive) - Number(b.inactive));
  const busToId = new Map();
  const idToBus = new Map();
  for (const vehicle of ranked) {
    const key = busKey(vehicle?.bus);
    if (!key || !vehicle?.id) continue;
    if (!busToId.has(key)) busToId.set(key, vehicle.id);
    idToBus.set(vehicle.id, vehicle.bus);
  }
  return { busToId, idToBus };
}

function periodsForRow(row, today) {
  const listed = Array.isArray(row?.periods) ? row.periods : [];
  const periods = [];
  for (const period of listed) {
    const start = isoDate(period?.start);
    if (!start) continue;
    const end = String(period?.end || '').toLowerCase() === 'indefinitely' ? OPEN_ENDED : isoDate(period?.end);
    if (!end || end < start) continue;
    periods.push({ start, end });
  }
  if (periods.length) return periods;
  if (row?.covers === 'today') return [{ start: today, end: today }];
  if (row?.covers === 'indefinitely') return [{ start: today, end: OPEN_ENDED }];
  const days = Number(row?.covers);
  if (Number.isInteger(days) && days >= 1) return [{ start: today, end: addDays(today, days - 1) }];
  return [{ start: today, end: OPEN_ENDED }];
}

function defaultSpare(row, portion) {
  if (row?.spares && typeof row.spares === 'object') return String(row.spares[portion] || '').trim();
  const limited = String(row?.run || '').toUpperCase();
  if (limited && limited !== portion) return '';
  return String(row?.spareBus || '').trim();
}

function spareOn(row, portion, date) {
  const day = date && row?.days && typeof row.days === 'object' ? row.days[date] : null;
  if (day && typeof day === 'object' && Object.prototype.hasOwnProperty.call(day, portion)) {
    return String(day[portion] || '').trim();
  }
  return defaultSpare(row, portion);
}

function flagsForRange(row, portion, start, end) {
  const stored = flagsFrom(row?.weekdaysByPortion?.[portion]);
  if (stored) return stored;
  return weekdaysBetween(start, end);
}

function overridesIn(row, portion, period, today) {
  const days = row?.days && typeof row.days === 'object' ? row.days : null;
  if (!days) return [];
  const horizon = period.end >= OPEN_ENDED ? addDays(period.start > today ? period.start : today, 120) : period.end;
  const usual = defaultSpare(row, portion);
  return Object.keys(days)
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= period.start && date <= horizon)
    .filter((date) => String(days[date]?.[portion] || '').trim() !== usual)
    .sort();
}

// One record per stretch of dates that share a spare. A spare that is the usual
// bus, or a blank spare, is a stretch Routefinder should not keep.
function rangesFromRow(row, today) {
  const ranges = [];
  for (const portion of PORTIONS) {
    const points = [];
    for (const period of periodsForRow(row, today)) {
      const overrides = overridesIn(row, portion, period, today);
      if (!overrides.length) {
        points.push({ spare: defaultSpare(row, portion), start: period.start, end: period.end, whole: true });
        continue;
      }
      const horizon = period.end >= OPEN_ENDED ? addDays(period.start > today ? period.start : today, 120) : period.end;
      let cursor = period.start;
      let guard = 0;
      while (cursor <= horizon && guard < 400) {
        points.push({ date: cursor, spare: spareOn(row, portion, cursor) });
        cursor = addDays(cursor, 1);
        guard += 1;
      }
      if (period.end >= OPEN_ENDED) {
        points.push({ spare: defaultSpare(row, portion), start: cursor, end: OPEN_ENDED, whole: true });
      }
    }
    let current = null;
    const push = (range) => {
      if (!range) return;
      ranges.push({
        portion,
        spare: range.spare,
        start: range.start,
        end: range.end,
        weekdays: flagsForRange(row, portion, range.start, range.end),
      });
    };
    for (const point of points) {
      if (point.whole) {
        push(current);
        current = null;
        push(point);
        continue;
      }
      if (current && current.spare === point.spare && addDays(current.end, 1) === point.date) {
        current.end = point.date;
        continue;
      }
      push(current);
      current = { spare: point.spare, start: point.date, end: point.date };
    }
    push(current);
  }
  return ranges;
}

function sameResource(desired, resource) {
  return (
    desired.tripId === resource.tripId &&
    desired.vehicleId === resource.vehicleId &&
    desired.start === resource.start &&
    desired.end === resource.end &&
    sameFlags(desired.weekdays, resource.weekdays)
  );
}

function tripsByBus(trips, idToBus) {
  const grouped = new Map();
  for (const trip of trips || []) {
    const bus = idToBus.get(trip.vehicleId);
    const key = busKey(bus);
    if (!key) continue;
    const list = grouped.get(key) || [];
    list.push(trip);
    grouped.set(key, list);
  }
  return grouped;
}

function hasReplacement(row) {
  return rangesFromRow(row, '1970-01-01').some((range) => range.spare && busKey(range.spare) !== busKey(row?.usualBus));
}

// The board row becomes one substitution per trip. A matching Routefinder
// record stays. A different vehicle on a bus this board owns is removed.
export function planSubstitutionSync({ rows, previousBuses, trips, resources, vehicles, today }) {
  const { busToId, idToBus } = indexVehicles(vehicles);
  const tripById = new Map((trips || []).map((trip) => [trip.id, trip]));
  const byBus = tripsByBus(trips, idToBus);
  const buses = new Set();
  for (const bus of previousBuses || []) {
    const key = busKey(bus);
    if (key) buses.add(key);
  }
  for (const row of rows || []) {
    const key = busKey(row?.usualBus);
    if (key) buses.add(key);
  }

  const desired = [];
  const missing = [];
  const unmatched = [];
  const unmatchedKeys = new Set();
  const missingSeen = new Set();
  const noteMissing = (text, bus) => {
    if (text && !missingSeen.has(text)) {
      missingSeen.add(text);
      missing.push(text);
    }
    const key = busKey(bus);
    if (!key || unmatchedKeys.has(key)) return;
    unmatchedKeys.add(key);
    unmatched.push(routeFinderBusNumber(bus));
  };

  for (const row of rows || []) {
    const key = busKey(row?.usualBus);
    if (!key) continue;
    const usualId = busToId.get(key);
    const replacement = hasReplacement(row);
    if (!usualId) {
      if (replacement) noteMissing(`Bus ${routeFinderBusNumber(row.usualBus)} is not a Routefinder vehicle.`, row.usualBus);
      continue;
    }
    const busTrips = byBus.get(key) || [];
    if (!busTrips.length) {
      if (replacement) noteMissing(`Bus ${routeFinderBusNumber(row.usualBus)} has no trip in Routefinder.`, row.usualBus);
      continue;
    }
    for (const range of rangesFromRow(row, today)) {
      if (!range.spare || busKey(range.spare) === key) continue;
      const spareId = busToId.get(busKey(range.spare));
      if (!spareId) {
        noteMissing(`Bus ${routeFinderBusNumber(range.spare)} is not a Routefinder vehicle.`, row.usualBus);
        continue;
      }
      const portionTrips = busTrips.filter((trip) => portionForTrip(trip) === range.portion && trip.startTime && trip.endTime);
      if (!portionTrips.length) {
        noteMissing(`Bus ${routeFinderBusNumber(row.usualBus)} has no ${range.portion} trip in Routefinder.`, row.usualBus);
        continue;
      }
      for (const trip of portionTrips) {
        desired.push({
          tripId: trip.id,
          vehicleId: spareId,
          driverId: trip.driverId || 0,
          aideId: trip.aideId || 0,
          defaultVehicleId: trip.vehicleId,
          start: range.start,
          end: range.end,
          startTime: trip.startTime,
          endTime: trip.endTime,
          weekdays: range.weekdays,
          matched: false,
        });
      }
    }
  }

  const managed = new Set();
  for (const key of buses) {
    for (const trip of byBus.get(key) || []) managed.add(trip.id);
  }

  const removeIds = [];
  for (const resource of resources || []) {
    if (!resource?.id || resource.isTripLevel) continue;
    const trip = tripById.get(resource.tripId);
    if (!trip || !managed.has(trip.id)) continue;
    if (!resource.vehicleId || resource.vehicleId === trip.vehicleId) continue;
    const match = desired.find((item) => !item.matched && sameResource(item, resource));
    if (match) {
      match.matched = true;
      continue;
    }
    removeIds.push(resource.id);
  }

  return {
    create: desired.filter((item) => !item.matched),
    removeIds,
    missing,
    unmatched,
  };
}

// ShouldNotUpdateTrip keeps the planned bus. The substitution is the temporary one.
export function substitutionBody(entry, dbid) {
  const flags = flagsFrom(entry?.weekdays) || weekdaysBetween(entry?.start, entry?.end);
  return {
    TripId: entry.tripId,
    VehicleId: entry.vehicleId,
    DriverId: entry.driverId || 0,
    AideId: entry.aideId || 0,
    originalVehicleId: entry.defaultVehicleId,
    originalDriverId: entry.driverId || 0,
    originalAideId: entry.aideId || 0,
    StartDate: `${entry.start}T00:00:00`,
    EndDate: `${entry.end}T00:00:00`,
    StartTime: entry.startTime,
    EndTime: entry.endTime,
    ...flags,
    DBID: Number(dbid) || dbid,
    ShouldNotUpdateTrip: true,
    IsTripLevel: false,
    IsTimeNotSet: true,
  };
}

function pushRange(grouped, item) {
  const key = `${item.portion}|${item.spare}|${item.start}|${item.end}|${JSON.stringify(item.weekdays)}`;
  if (!grouped.has(key)) grouped.set(key, { ...item, routes: [] });
  if (item.route) grouped.get(key).routes.push(item.route);
}

function rowFromUniform(usualBus, portionRanges) {
  const present = portionRanges.filter((range) => range);
  if (!present.length) return null;
  const start = present[0].start;
  const end = present[0].end;
  if (!present.every((range) => range.start === start && range.end === end)) return null;
  const spares = { AM: usualBus, MID: usualBus, PM: usualBus };
  const weekdaysByPortion = {};
  const routes = [];
  for (const range of present) {
    spares[range.portion] = range.spare;
    weekdaysByPortion[range.portion] = range.weekdays;
    routes.push(...(range.routes || []));
  }
  const route = [...new Set(routes)].length === 1 ? routes[0] : '';
  return {
    usualBus,
    route,
    spares,
    periods: [{ start, end: end >= OPEN_ENDED ? 'indefinitely' : end }],
    weekdaysByPortion,
  };
}

function expandRange(range, today) {
  const end = range.end >= OPEN_ENDED ? addDays(today, 120) : range.end;
  const dates = [];
  let cursor = range.start;
  let guard = 0;
  while (cursor <= end && guard < 400) {
    if (range.weekdays?.[weekdayName(cursor)] !== false) dates.push(cursor);
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return dates;
}

function rowFromDates(usualBus, ranges, today) {
  const byPortion = { AM: new Map(), MID: new Map(), PM: new Map() };
  let first = '';
  let last = '';
  let open = false;
  const routes = [];
  for (const range of ranges) {
    routes.push(...(range.routes || []));
    if (range.end >= OPEN_ENDED) open = true;
    for (const date of expandRange(range, today)) {
      byPortion[range.portion].set(date, range.spare);
      if (!first || date < first) first = date;
      if (!last || date > last) last = date;
    }
  }
  if (!first) return null;
  const defaults = { AM: usualBus, MID: usualBus, PM: usualBus };
  for (const portion of PORTIONS) {
    const values = [...byPortion[portion].values()];
    if (values.length) defaults[portion] = values[values.length - 1];
  }
  const days = {};
  const horizon = open ? addDays(today, 120) : last;
  let cursor = first;
  while (cursor <= horizon && cursor <= last) {
    const map = {};
    let differs = false;
    for (const portion of PORTIONS) {
      const spare = byPortion[portion].get(cursor) || defaults[portion];
      map[portion] = spare;
      if (spare !== defaults[portion]) differs = true;
    }
    if (differs) days[cursor] = map;
    cursor = addDays(cursor, 1);
  }
  const route = [...new Set(routes.filter(Boolean))];
  return {
    usualBus,
    route: route.length === 1 ? route[0] : '',
    spares: defaults,
    periods: [{ start: first, end: open ? 'indefinitely' : last }],
    ...(Object.keys(days).length ? { days } : {}),
  };
}

export function rowsFromSubstitutions({ trips, resources, vehicles, today }) {
  const { idToBus } = indexVehicles(vehicles);
  const tripById = new Map((trips || []).map((trip) => [trip.id, trip]));
  const byBus = new Map();
  const ranked = [...(resources || [])].sort((a, b) => String(a.start).localeCompare(String(b.start)) || a.id - b.id);
  for (const resource of ranked) {
    if (!resource || resource.isTripLevel) continue;
    if (!resource.start || !resource.end || resource.end < today) continue;
    const trip = tripById.get(resource.tripId);
    if (!trip) continue;
    const usual = idToBus.get(trip.vehicleId);
    const spare = idToBus.get(resource.vehicleId) || resource.vehicleName;
    if (!usual || !spare || busKey(usual) === busKey(spare)) continue;
    const portion = portionForTrip(trip);
    if (!portion) continue;
    const key = busKey(usual);
    const group = byBus.get(key) || { usualBus: usual, items: [] };
    group.items.push({
      portion,
      spare,
      start: resource.start,
      end: resource.end,
      weekdays: resource.weekdays,
    });
    byBus.set(key, group);
  }

  const rows = [];
  for (const group of byBus.values()) {
    const collapsed = new Map();
    for (const item of group.items) pushRange(collapsed, item);
    const ranges = [...collapsed.values()];
    const perPortion = PORTIONS.map((portion) => ranges.filter((range) => range.portion === portion));
    const anchor = perPortion.find((list) => list.length)?.[0];
    const uniform =
      anchor &&
      perPortion.every(
        (list) => list.length === 0 || (list.length === 1 && list[0].start === anchor.start && list[0].end === anchor.end)
      );
    const row = uniform
      ? rowFromUniform(group.usualBus, perPortion.map((list) => list[0] || null))
      : rowFromDates(group.usualBus, ranges, today);
    if (row) rows.push({ ...row, route: '' });
  }
  return rows.sort((a, b) => a.usualBus.localeCompare(b.usualBus, undefined, { numeric: true }));
}
