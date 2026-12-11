import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { clampMailInclude, clampPeriodDays, DEFAULT_PERIOD_DAYS, defaultMailInclude } from './driverHabits.js';

const NOTES = new Set(['', 'no-stops', 'no-gps', 'no-trips']);
const STATUSES = new Set(['on-time', 'late', 'early', 'missed', 'unchecked']);

function fileFor(dir) {
  return path.join(dir, 'driver-habits.json');
}

function emptyStore() {
  return { periodDays: DEFAULT_PERIOD_DAYS, mail: defaultMailInclude(), days: {} };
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

function sanitizeDay(day) {
  return {
    note: NOTES.has(day?.note) ? day.note : '',
    routes: (day?.routes || []).map((route) => ({
      route: String(route?.route || ''),
      portion: String(route?.portion || ''),
      bus: String(route?.bus || ''),
      watched: Boolean(route?.watched),
      followed: Boolean(route?.followed),
      outOfOrder: Boolean(route?.outOfOrder),
      reason: String(route?.reason || ''),
      ...(route?.disabled ? { disabled: true } : {}),
      stops: (route?.stops || []).map((stop) => ({
        key: String(stop?.key || ''),
        label: String(stop?.label || ''),
        school: String(stop?.school || ''),
        kind: stopKind(stop),
        since: isoDate(stop?.since),
        scheduled: Number(stop?.scheduled) || 0,
        status: STATUSES.has(stop?.status) ? stop.status : 'unchecked',
        minutesLate: Number.isFinite(stop?.minutesLate) ? stop.minutesLate : null,
      })),
    })),
  };
}

async function readStore(dir) {
  try {
    const parsed = JSON.parse(await readFile(fileFor(dir), 'utf8'));
    const days = {};
    for (const [date, day] of Object.entries(parsed?.days || {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      days[date] = sanitizeDay(day);
    }
    return { periodDays: clampPeriodDays(parsed?.periodDays), mail: clampMailInclude(parsed?.mail), days };
  } catch (error) {
    if (error?.code === 'ENOENT') return emptyStore();
    throw error;
  }
}

async function writeStore(dir, data) {
  await mkdir(dir, { recursive: true });
  const clean = {
    periodDays: clampPeriodDays(data?.periodDays),
    mail: clampMailInclude(data?.mail),
    days: data?.days || {},
  };
  await writeFile(fileFor(dir), `${JSON.stringify(clean)}\n`);
}

export function fileHabitStore(dir) {
  return {
    async read() {
      return readStore(dir);
    },
    async savePeriodDays(periodDays) {
      const saved = await this.saveSettings({ periodDays });
      return saved.periodDays;
    },
    async saveSettings({ periodDays, mail } = {}) {
      const current = await readStore(dir);
      if (periodDays != null && periodDays !== '') current.periodDays = clampPeriodDays(periodDays);
      if (mail && typeof mail === 'object') current.mail = clampMailInclude({ ...current.mail, ...mail });
      await writeStore(dir, current);
      return { periodDays: current.periodDays, mail: current.mail };
    },
    async saveDay(date, day) {
      const iso = String(date || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new Error('That school day is not a date.');
      const current = await readStore(dir);
      current.days[iso] = sanitizeDay(day);
      await writeStore(dir, current);
      return current.days[iso];
    },
  };
}
