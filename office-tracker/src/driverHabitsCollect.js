import { assetPathXml, currentBusLocations, currentBusZones } from './zonarBoard.js';
import { tripsForHabits } from './routefinderBoard.js';
import { focusSchoolDays, habitCalendar, habitReport, nextMissingHabitDate, placesFromRawStops, pathPointsFromXml, scoreHabitDay } from './driverHabits.js';

function busKey(value) {
  return String(value ?? '')
    .trim()
    .replace(/^0+(?=\d)/, '');
}

function offsetMinutes(iso) {
  const probe = new Date(`${iso}T20:00:00Z`);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    timeZoneName: 'shortOffset',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(probe);
  const value = (type) => parts.find((part) => part.type === type)?.value || '';
  const offset = value('timeZoneName').match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  if (!offset) return -8 * 60;
  return (offset[1] === '-' ? -1 : 1) * (Number(offset[2]) * 60 + Number(offset[3] || 0));
}

export function pacificEpoch(iso, minutes) {
  const match = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return 0;
  return Math.floor(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 0, minutes, 0) / 1000) - offsetMinutes(iso) * 60;
}

function tripsForDay(rawTrips) {
  return (rawTrips || []).map((trip) => ({
    ...trip,
    places: placesFromRawStops(trip.places || trip.tripStops || trip.stops),
  }));
}

async function mapPool(items, limit, worker) {
  const queue = [...items];
  const runners = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length) await worker(queue.shift());
  });
  await Promise.all(runners);
}

export async function loadHabitInputs(date, dependencies = {}) {
  const readTrips = dependencies.tripsForHabits || tripsForHabits;
  const readZones = dependencies.currentBusZones || currentBusZones;
  const readPath = dependencies.assetPathXml || assetPathXml;
  const rawTrips = await readTrips();
  const zones = await readZones();
  const start = pacificEpoch(date, 4 * 60);
  const end = pacificEpoch(date, 19 * 60 + 30);
  const pathsByBus = {};
  let loaded = 0;
  let failed = 0;
  await mapPool(zones || [], 8, async (zone) => {
    const fleet = busKey(zone?.fleet);
    if (!fleet || !zone?.id) return;
    try {
      const xml = await readPath(zone.id, null, start, end);
      pathsByBus[fleet] = pathPointsFromXml(xml, date);
      loaded += 1;
    } catch {
      failed += 1;
    }
  });
  if (!loaded && failed) throw new Error('Zonar did not return a path for that day.');
  return { trips: tripsForDay(rawTrips), pathsByBus };
}

let rememberedYard = null;

async function readYardCenter(dependencies) {
  const read = dependencies.currentBusLocations || currentBusLocations;
  try {
    const locations = await read();
    const yard = (locations || []).filter(
      (bus) =>
        String(bus?.zone || '').trim().toLowerCase() === 'transportation' &&
        Number.isFinite(bus?.lat) &&
        Number.isFinite(bus?.lon)
    );
    if (!yard.length) return rememberedYard;
    rememberedYard = {
      lat: yard.reduce((sum, bus) => sum + bus.lat, 0) / yard.length,
      lon: yard.reduce((sum, bus) => sum + bus.lon, 0) / yard.length,
    };
    return rememberedYard;
  } catch {
    return rememberedYard;
  }
}

export async function collectHabitDate(store, date, dependencies = {}) {
  const calendar = dependencies.calendar || habitCalendar(date);
  if (!calendar.schoolDays.includes(date) || date > calendar.today) {
    throw new Error('That is not a school day to read yet.');
  }
  const inputs = await loadHabitInputs(date, dependencies);
  const scored = scoreHabitDay({
    date,
    trips: inputs.trips,
    pathsByBus: inputs.pathsByBus,
    earlyRelease: calendar.earlyRelease(date),
    yardSince: dependencies.yardSince || {},
    yardCenter: await readYardCenter(dependencies),
    routes: dependencies.routes || [],
  });
  await store.saveDay(date, scored);
  return scored;
}

export async function driverHabitsSnapshot(store, today, yardSince = {}, profiles = []) {
  const saved = await store.read();
  const calendar = habitCalendar(today);
  return habitReport({
    schoolYear: calendar.schoolYear,
    firstDay: calendar.first,
    lastDay: calendar.last,
    schoolDays: calendar.schoolDays,
    today: calendar.today,
    periodDays: saved.periodDays,
    mail: saved.mail,
    yardSince,
    profiles,
    savedDays: saved.days,
  });
}

export function habitProgress(report) {
  return {
    pending: report?.progress?.remaining || 0,
    collected: report?.progress?.collected || 0,
    schoolDaysSoFar: report?.progress?.elapsed || 0,
  };
}

export async function collectNextHabitDay(store, { today, force = false, yardSince = {}, profiles = [], dependencies = {} } = {}) {
  const calendar = habitCalendar(today);
  const saved = await store.read();
  const focusDays = focusSchoolDays(calendar.schoolDays, calendar.today);
  let date = '';
  if (force) {
    date = focusDays.includes(calendar.today) ? calendar.today : '';
  } else {
    date = nextMissingHabitDate(focusDays, saved.days, calendar.today);
  }
  if (date) await collectHabitDate(store, date, { ...dependencies, calendar, yardSince, routes: profiles });
  const report = await driverHabitsSnapshot(store, calendar.today, yardSince, profiles);
  return { date, report, ...habitProgress(report) };
}
