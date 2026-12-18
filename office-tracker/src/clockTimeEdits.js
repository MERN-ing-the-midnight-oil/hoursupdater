import { NOTE_MAX } from '../../src/logic/clockKiosk.js';
import { sameDriver } from './assignments.js';
import { officeEditor, officeEditNote } from './officePunches.js';

const RUNS = [
  ['AM', 'AM'],
  ['MIDDAY', 'Midday'],
  ['PM', 'PM'],
];

const CHANGE_LABELS = new Set(['Route number', 'Driver', 'Started on', 'AM', 'Midday', 'PM']);
const NAME_MAX = 80;
const VALUE_MAX = 80;

// The starting schedule as saved: route, driver, start date, and each run's range.
export function clockScheduleSnapshot(input = {}) {
  const source = input.runs && typeof input.runs === 'object' ? input.runs : {};
  const runs = {};
  for (const [id] of RUNS) {
    const value = String(source[id] ?? '').trim();
    if (value) runs[id] = value;
  }
  return {
    name: String(input.name ?? '').trim(),
    driver: String(input.driver ?? '').trim(),
    startDate: String(input.startDate ?? '').trim(),
    runs,
  };
}

// Lines that differ between the schedule on file and the form the office saved.
export function clockScheduleChanges(before, after) {
  const left = clockScheduleSnapshot(before);
  const right = clockScheduleSnapshot(after);
  const changes = [];
  if (left.name !== right.name) {
    changes.push({ label: 'Route number', before: left.name, after: right.name });
  }
  if (left.driver !== right.driver && !sameDriver(left.driver, right.driver)) {
    changes.push({ label: 'Driver', before: left.driver, after: right.driver });
  }
  if (left.startDate !== right.startDate) {
    changes.push({ label: 'Started on', before: left.startDate, after: right.startDate });
  }
  for (const [id, label] of RUNS) {
    const earlier = left.runs[id] || '';
    const later = right.runs[id] || '';
    if (earlier !== later) changes.push({ label, before: earlier, after: later });
  }
  return changes;
}

function normalizeChange(item) {
  if (!item || typeof item !== 'object') return null;
  const label = String(item.label || '').trim();
  if (!CHANGE_LABELS.has(label)) return null;
  const before = String(item.before ?? '').trim().slice(0, VALUE_MAX);
  const after = String(item.after ?? '').trim().slice(0, VALUE_MAX);
  if (before === after) return null;
  return { label, before, after };
}

export function normalizeClockTimeEdits(raw) {
  if (!Array.isArray(raw)) return [];
  const edits = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || item.action !== 'change') continue;
    const note = String(item.note || '').trim();
    const by = String(item.by || '').trim();
    const at = String(item.at || '').trim();
    if (!note || note.length > NOTE_MAX || !by || by.length > NAME_MAX) continue;
    const when = new Date(at);
    if (Number.isNaN(when.getTime())) continue;
    const changes = (Array.isArray(item.changes) ? item.changes : [])
      .map(normalizeChange)
      .filter(Boolean);
    if (!changes.length) continue;
    const id = String(item.by_user_id || '').trim();
    edits.push({
      action: 'change',
      note,
      by,
      by_user_id: id || null,
      at: when.toISOString(),
      changes,
    });
  }
  return edits;
}

// Append one edit. A blank note, a missing name, or an empty diff does not record.
export function recordClockTimeEdit(edits, input = {}) {
  const changes = (Array.isArray(input.changes) ? input.changes : [])
    .map(normalizeChange)
    .filter(Boolean);
  if (!changes.length) return normalizeClockTimeEdits(edits);
  const when = input.at ? new Date(input.at) : new Date();
  if (Number.isNaN(when.getTime())) throw new Error('That time is not valid.');
  const entry = {
    action: 'change',
    note: officeEditNote(input.note),
    ...officeEditor(input.account, input.typedName),
    at: when.toISOString(),
    changes,
  };
  return [...normalizeClockTimeEdits(edits), entry];
}
