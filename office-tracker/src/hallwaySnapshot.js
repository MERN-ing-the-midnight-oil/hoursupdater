// A hallway snapshot is the board Dispatch Dash publishes for Teamster Tools.
// The phone draws it. Alerts are new card items on one route, plus new announcements.

import {
  absenceKind,
  absencePortions,
  absentRouteNumber,
  absenceMarkup,
  announcementsForBoard,
  isSpedRoute,
  noteWhenParts,
  outOfServiceRouteAlerts,
} from './theBoard.js';
import { absenceAlertText, riderInitials } from './routeTextAlerts.js';

export const HALLWAY_READ_PASSWORD = '6111';
export const HALLWAY_STALE_MS = 3 * 60 * 1000;
export const HALLWAY_ALERT_DELAY_MS = 5 * 60 * 1000;
export const HALLWAY_API_ORIGIN = 'https://teamster-time-changes.pages.dev';
const BRAND = 'MeepleUp, LLC';
const STRENGTHS = new Set(['quiet', 'normal', 'insistent']);
const URGENCY = { quiet: 'low', normal: 'normal', insistent: 'high' };

function clean(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

export function hallwayPasswordOk(pass) {
  return clean(pass) === HALLWAY_READ_PASSWORD;
}

export function hallwayPublishAllowed(given, expected) {
  const header = String(given ?? '');
  const secret = String(expected ?? '');
  if (!header || !secret || header.length !== secret.length) return false;
  let mismatch = 0;
  for (let index = 0; index < header.length; index += 1) {
    mismatch |= header.charCodeAt(index) ^ secret.charCodeAt(index);
  }
  return mismatch === 0;
}

// "17" and "S-01" stay distinct. The badge number is what the driver picks.
export function hallwayRouteKey(route) {
  const number = absentRouteNumber(route).toLowerCase();
  if (!number) return '';
  return isSpedRoute(route) ? `s-${number}` : number;
}

export function hallwayRouteLabel(route) {
  const number = absentRouteNumber(route);
  if (!number) return '';
  return isSpedRoute(route) ? `S-${number}` : number;
}

export function buildHallwaySnapshot(input, now = new Date()) {
  const date = clean(input?.date).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('The hallway snapshot needs a day.');
  const stamp = clean(input?.publishedAt);
  const publishedAt = Number.isFinite(Date.parse(stamp))
    ? new Date(stamp).toISOString()
    : now instanceof Date
      ? now.toISOString()
      : new Date().toISOString();
  return {
    date,
    publishedAt,
    absences: Array.isArray(input?.absences) ? input.absences : [],
    outOfService: Array.isArray(input?.outOfService) ? input.outOfService : [],
    assignments: Array.isArray(input?.assignments) ? input.assignments : [],
    announcements: Array.isArray(input?.announcements) ? input.announcements : [],
    announcementTypes: Array.isArray(input?.announcementTypes) ? input.announcementTypes : [],
    sparePools: input?.sparePools && typeof input.sparePools === 'object' ? input.sparePools : null,
    routes: (Array.isArray(input?.routes) ? input.routes : []).map((route) => clean(route)).filter(Boolean),
  };
}

export function hallwayStrength(value) {
  const strength = clean(value).toLowerCase();
  return STRENGTHS.has(strength) ? strength : 'normal';
}

function studentPortions(when) {
  const parts = absencePortions(when);
  return parts.length ? parts : absencePortions('BOTH');
}

function busToken(value) {
  return clean(value).toLowerCase().replace(/^0+(?=\d)/, '');
}

// One row per thing a route card can gain: an absent student, a note, or a spare bus.
export function hallwayCardItems(snapshot) {
  const items = [];
  for (const row of snapshot?.absences || []) {
    const route = clean(row?.route);
    const routeKey = hallwayRouteKey(route);
    const name = clean(row?.name);
    if (!routeKey || !name) continue;
    if (absenceKind(row?.kind) === 'note') {
      const portions = noteWhenParts(row?.when);
      items.push({
        kind: 'note',
        key: `note|${routeKey}|${clean(row?.id) || name.toLowerCase()}`,
        routeKey,
        routeLabel: hallwayRouteLabel(route),
        portions,
        name,
      });
      continue;
    }
    for (const portion of studentPortions(row?.when)) {
      items.push({
        kind: 'absence',
        key: `absence|${routeKey}|${portion}|${name.toLowerCase()}`,
        routeKey,
        routeLabel: hallwayRouteLabel(route),
        portion,
        name,
      });
    }
  }
  const alerts = outOfServiceRouteAlerts(snapshot?.outOfService, snapshot?.assignments, snapshot?.date);
  for (const alert of alerts) {
    const routeKey = hallwayRouteKey(alert.route);
    if (!routeKey) continue;
    const bySpare = new Map();
    for (const part of alert.portions || []) {
      const number = clean(part?.spare);
      const token = busToken(number);
      if (!token || !part?.id) continue;
      const found = bySpare.get(token) || { bus: number, portions: [] };
      if (!found.portions.includes(part.id)) found.portions.push(part.id);
      bySpare.set(token, found);
    }
    for (const [token, spare] of bySpare) {
      items.push({
        kind: 'spare',
        key: `spare|${routeKey}|${token}`,
        routeKey,
        routeLabel: hallwayRouteLabel(alert.route),
        portions: spare.portions,
        bus: spare.bus,
        usual: alert.bus,
      });
    }
  }
  return items;
}

// Announcements are not tied to a route. Every phone with alerts on hears about a new one.
export function hallwayAnnouncementItems(snapshot) {
  return announcementsForBoard(snapshot?.announcements, snapshot?.announcementTypes).map((item) => ({
    kind: 'announcement',
    key: `announcement|${item.id}`,
    text: item.text,
    typeName: item.typeName || '',
  }));
}

export function hallwayAlertItems(snapshot) {
  return [...hallwayCardItems(snapshot), ...hallwayAnnouncementItems(snapshot)];
}

// A renamed student or a rewritten note keeps the same count, so it is an edit.
// A longer list is an addition. Removals never alert.
function addedAfterEdits(previous, next) {
  const routes = new Set([...previous, ...next].map((item) => item.routeKey));
  const added = [];
  for (const routeKey of routes) {
    const before = previous.filter((item) => item.routeKey === routeKey);
    const after = next.filter((item) => item.routeKey === routeKey);
    const left = new Map();
    for (const item of before) left.set(item.key, (left.get(item.key) || 0) + 1);
    const fresh = [];
    for (const item of after) {
      const count = left.get(item.key) || 0;
      if (count > 0) left.set(item.key, count - 1);
      else fresh.push(item);
    }
    let removed = 0;
    for (const count of left.values()) removed += count;
    const extra = fresh.length - removed;
    if (extra > 0) added.push(...fresh.slice(fresh.length - extra));
  }
  return added;
}

export function hallwayAdditions(previous, next, route) {
  const watch = hallwayRouteKey(route);
  if (!watch || !previous) return [];
  const before = hallwayCardItems(previous);
  const after = hallwayCardItems(next);
  const absences = addedAfterEdits(
    before.filter((item) => item.kind === 'absence'),
    after.filter((item) => item.kind === 'absence')
  );
  const notes = addedAfterEdits(
    before.filter((item) => item.kind === 'note'),
    after.filter((item) => item.kind === 'note')
  );
  const seenSpare = new Set(before.filter((item) => item.kind === 'spare').map((item) => item.key));
  const spares = after.filter((item) => item.kind === 'spare' && !seenSpare.has(item.key));
  return [...absences, ...notes, ...spares].filter((item) => item.routeKey === watch);
}

function portionList(portions) {
  return (portions || [])
    .filter((part) => part && part !== 'OTHER')
    .map((part) => (part === 'MID' ? 'MID' : part))
    .join(', ');
}

export function hallwayAlertLine(item) {
  if (item?.kind === 'absence') {
    if (!riderInitials(item.name)) return '';
    const full = absenceAlertText({ route: item.routeLabel, portion: item.portion, rider: item.name });
    return full.startsWith(`${BRAND}: `) ? full.slice(BRAND.length + 2) : full;
  }
  if (item?.kind === 'note') {
    const when = portionList(item.portions);
    return when ? `RT ${item.routeLabel} ${when} NEW NOTE` : `RT ${item.routeLabel} NEW NOTE`;
  }
  if (item?.kind === 'spare') {
    const when = portionList(item.portions);
    const bus = clean(item.bus);
    if (!bus) return '';
    return when ? `RT ${item.routeLabel} ${when} SPARE ${bus}` : `RT ${item.routeLabel} SPARE ${bus}`;
  }
  if (item?.kind === 'announcement') {
    const text = clean(item.text);
    if (!text) return '';
    const clip = text.length > 120 ? `${text.slice(0, 117)}...` : text;
    return item.typeName ? `${item.typeName}: ${clip}` : `Announcement: ${clip}`;
  }
  return '';
}

export function hallwayAlertCopy(items) {
  const lines = (items || []).map(hallwayAlertLine).filter(Boolean);
  if (!lines.length) return null;
  return { title: BRAND, body: lines.join('\n') };
}

export function hallwayNotices(previous, next, subscriptions) {
  if (!previous) return [];
  const items = [];
  const seen = new Set();
  for (const subscription of subscriptions || []) {
    for (const item of hallwayAdditions(previous, next, subscription?.route)) {
      if (seen.has(item.key)) continue;
      seen.add(item.key);
      items.push(item);
    }
  }
  return hallwayNoticesForItems(items, subscriptions);
}

function noticeFor(subscription, items) {
  const route = hallwayRouteKey(subscription?.route);
  if (!route || !subscription?.endpoint) return null;
  const mine = (items || []).filter((item) => item.kind === 'announcement' || item.routeKey === route);
  const copy = hallwayAlertCopy(mine);
  if (!copy) return null;
  const strength = hallwayStrength(subscription.strength);
  return { subscription, title: copy.title, body: copy.body, strength, urgency: URGENCY[strength] };
}

// One notice per phone: that phone's route, plus any announcement that is due.
export function hallwayNoticesForItems(items, subscriptions) {
  const notices = [];
  const seen = new Set();
  for (const subscription of subscriptions || []) {
    if (!subscription?.endpoint || seen.has(subscription.endpoint)) continue;
    const notice = noticeFor(subscription, items);
    if (!notice) continue;
    seen.add(subscription.endpoint);
    notices.push(notice);
  }
  return notices;
}

// A wording fix keeps the earlier clock. A removal drops the item. A real addition starts at `now`.
function reconcileKind(previousRecords, currentItems, now, pairEdits) {
  const previousByKey = new Map(previousRecords.map((record) => [record.item.key, record]));
  const currentKeys = new Set(currentItems.map((item) => item.key));
  const kept = [];
  const fresh = [];
  for (const item of currentItems) {
    const prior = previousByKey.get(item.key);
    if (prior) kept.push({ item, seenAt: prior.seenAt, alerted: prior.alerted });
    else fresh.push(item);
  }
  const gone = previousRecords.filter((record) => !currentKeys.has(record.item.key));
  if (!pairEdits) {
    return [...kept, ...fresh.map((item) => ({ item, seenAt: now, alerted: false }))];
  }
  const routes = new Set([
    ...fresh.map((item) => item.routeKey),
    ...gone.map((record) => record.item.routeKey),
  ]);
  const continued = [];
  const added = [];
  for (const routeKey of routes) {
    const routeFresh = fresh.filter((item) => item.routeKey === routeKey);
    const routeGone = gone.filter((record) => record.item.routeKey === routeKey);
    const extra = routeFresh.length - routeGone.length;
    const continuedCount = extra > 0 ? routeFresh.length - extra : routeFresh.length;
    for (let index = 0; index < continuedCount; index += 1) {
      const prior = routeGone[index];
      continued.push({
        item: routeFresh[index],
        seenAt: prior?.seenAt ?? now,
        alerted: Boolean(prior?.alerted),
      });
    }
    const start = extra > 0 ? routeFresh.length - extra : routeFresh.length;
    for (let index = start; index < routeFresh.length; index += 1) {
      added.push({ item: routeFresh[index], seenAt: now, alerted: false });
    }
  }
  return [...kept, ...continued, ...added];
}

function reconcileWatch(previousRecords, currentItems, now) {
  const groups = [
    ['absence', true],
    ['note', true],
    ['spare', false],
    ['announcement', false],
  ];
  const next = [];
  for (const [kind, pairEdits] of groups) {
    next.push(
      ...reconcileKind(
        previousRecords.filter((record) => record.item?.kind === kind),
        currentItems.filter((item) => item.kind === kind),
        now,
        pairEdits
      )
    );
  }
  return next;
}

// The first board is a baseline. Later items wait five minutes, and a correction during that wait never alerts.
export function advanceHallwayWatch(watch, snapshot, now) {
  const clock = Number(now);
  const current = hallwayAlertItems(snapshot);
  if (!watch) {
    return {
      watch: { records: current.map((item) => ({ item, seenAt: clock, alerted: true })) },
      due: [],
    };
  }
  const pending = reconcileWatch(watch.records || [], current, clock);
  const due = [];
  const records = pending.map((record) => {
    if (record.alerted || clock - record.seenAt < HALLWAY_ALERT_DELAY_MS) return record;
    due.push(record.item);
    return { ...record, alerted: true };
  });
  return { watch: { records }, due };
}

export function hallwayRouteChoices(snapshot, extraRoutes = []) {
  const seen = new Map();
  const add = (route) => {
    const key = hallwayRouteKey(route);
    const label = hallwayRouteLabel(route);
    if (!key || !label || seen.has(key)) return;
    seen.set(key, label);
  };
  for (const route of snapshot?.routes || []) add(route);
  for (const route of extraRoutes || []) add(route);
  for (const row of snapshot?.assignments || []) add(row?.route);
  for (const row of snapshot?.absences || []) add(row?.route);
  for (const row of snapshot?.outOfService || []) add(row?.route);
  for (const item of hallwayCardItems(snapshot)) add(item.routeLabel);
  return [...seen.entries()]
    .map(([key, label]) => ({ key, label }))
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' }));
}

export function hallwayFreshness(publishedAt, now = Date.now()) {
  const stamp = Date.parse(publishedAt || '');
  if (!Number.isFinite(stamp)) {
    return { stale: true, label: 'Dispatch Dash has not published the board.' };
  }
  const clock = new Date(stamp).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (Number(now) - stamp > HALLWAY_STALE_MS) {
    return { stale: true, label: `Last published ${clock}. Dispatch Dash is not updating the board.` };
  }
  return { stale: false, label: `Dispatch Dash published this at ${clock}.` };
}

export function normalizeHallwaySubscription(body, now = new Date()) {
  const endpoint = clean(body?.endpoint);
  const p256dh = clean(body?.keys?.p256dh);
  const auth = clean(body?.keys?.auth);
  const route = hallwayRouteKey(body?.route);
  if (!endpoint.startsWith('https://')) throw new Error('That alert signup is missing a push address.');
  if (!p256dh || !auth) throw new Error('That alert signup is missing its keys.');
  if (!route) throw new Error('Choose a route.');
  return {
    endpoint,
    keys: { p256dh, auth },
    route,
    strength: hallwayStrength(body?.strength),
    updatedAt: now instanceof Date ? now.toISOString() : new Date().toISOString(),
  };
}

const PHONE_DISPLAY = { columns: 1, scan: false, maxRow: 120, minRow: 72, gap: 10, badge: 80, text: 100 };

// The same driver cards as the hallway screen, stacked for a phone, with no signup code.
export function phoneHallwayMarkup(snapshot) {
  const board = snapshot || {};
  return absenceMarkup(board.absences, {
    date: board.date || '',
    driverView: true,
    controls: false,
    outOfService: board.outOfService,
    assignments: board.assignments,
    display: PHONE_DISPLAY,
    sparePools: board.sparePools,
    announcements: board.announcements,
    announcementTypes: board.announcementTypes,
    scanUrl: '',
  });
}

export function hallwayApiOrigin(location) {
  const host = String(location?.hostname || '');
  if (host === 'localhost' || host === '127.0.0.1') {
    const protocol = location?.protocol || 'http:';
    return `${protocol}//${host}:3847`;
  }
  return HALLWAY_API_ORIGIN;
}
