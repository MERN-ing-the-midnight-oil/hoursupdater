const OMI_URL = 'https://omi.zonarsystems.net/interface.php';
const powerCache = new Map();
const powerHistoryCache = new Map();
const inspectionCache = { at: 0, rows: null };
const postTripZoneCache = new Map();
const FLEET_POSITION_MS = 30_000;
const INSPECTION_LIST_MS = 5 * 60_000;
const fleetPositionCache = new Map();

export function clearZonarBoardCache() {
  powerCache.clear();
  powerHistoryCache.clear();
  inspectionCache.at = 0;
  inspectionCache.rows = null;
  postTripZoneCache.clear();
  fleetPositionCache.clear();
}

function zonarAuth(auth) {
  return {
    customer: auth?.customer || process.env.ZONAR_CUSTOMER || '',
    username: auth?.username || process.env.ZONAR_USERNAME || '',
    password: auth?.password || process.env.ZONAR_PASSWORD || '',
  };
}

function fleetKey(value) {
  return String(value ?? '').trim().replace(/^0+(?=\d)/, '');
}

async function zonarXml(auth, params) {
  const response = await fetch(`${OMI_URL}?${new URLSearchParams({ ...zonarAuth(auth), ...params })}`, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    },
  });
  const xml = await response.text();
  if (!response.ok || /<code>\d+<\/code>/.test(xml)) {
    const code = (xml.match(/<code>([^<]*)<\/code>/) || [])[1] || '';
    const message = (xml.match(/<message>([^<]*)<\/message>/) || [])[1] || '';
    throw new Error(`Zonar ${response.status} ${code} ${message}`.trim());
  }
  return xml;
}

// Midnight-to-4:00 AM Pacific, as a unix second. Zonar stores the day's Power On events after that.
export function pacificMorningEpoch(now = new Date(), hour = 4) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZoneName: 'shortOffset',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const value = (type) => parts.find((part) => part.type === type)?.value || '';
  const offset = value('timeZoneName').match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  const minutes = offset
    ? (offset[1] === '-' ? -1 : 1) * (Number(offset[2]) * 60 + Number(offset[3] || 0))
    : -8 * 60;
  return Math.floor(Date.UTC(Number(value('year')), Number(value('month')) - 1, Number(value('day')), hour, 0, 0) / 1000) - minutes * 60;
}

function xmlAttr(tag, name) {
  return (String(tag).match(new RegExp(`\\b${name}="([^"]*)"`)) || [])[1] || '';
}

// Minutes since midnight in Pacific time. Inspection clocks arrive as unix seconds.
export function pacificMinutesOf(epochSeconds) {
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

// Completed and unfinished inspections. verified is true when every zone was marked.
// endAt is minutes since midnight, Pacific.
export function inspectionsFromXml(xml) {
  const rows = [];
  for (const match of String(xml || '').matchAll(/<insp\b([^>]*?)(?:\/>|>([^<]*))/g)) {
    const tag = match[1];
    const fleet = xmlAttr(tag, 'fleet').trim();
    const endAt = pacificMinutesOf(xmlAttr(tag, 'endtime') || xmlAttr(tag, 'timestamp'));
    if (!fleet || endAt == null) continue;
    const verifiedAttr = xmlAttr(tag, 'verified');
    const stat = xmlAttr(tag, 'stat').trim().toUpperCase();
    const verified = verifiedAttr === '1' || (verifiedAttr !== '0' && (stat === 'G' || stat === 'Y'));
    rows.push({
      id: (xmlAttr(tag, 'id') || match[2] || '').trim(),
      fleet,
      label: (xmlAttr(tag, 'cfglabel') || xmlAttr(tag, 'config')).trim(),
      config: xmlAttr(tag, 'config').trim(),
      endAt,
      verified,
      stat,
    });
  }
  return rows;
}

export function isPostTripLabel(label) {
  return /post[\s-]*trip/i.test(String(label || ''));
}

// The Student Check zone inside a post-trip, with the minute that zone was checked.
// A finished BUS POST-TRIP names it "INSIDE BUS/STUDENT CHECK". An unfinished report lists no zones.
export function studentCheckZoneFromXml(xml) {
  let found = null;
  for (const match of String(xml || '').matchAll(/<zone\b([^>]*)\/?>/g)) {
    const name = xmlAttr(match[1], 'name').trim();
    if (!/student\s*check/i.test(name)) continue;
    const endAt = pacificMinutesOf(xmlAttr(match[1], 'timestamp'));
    if (endAt == null) continue;
    if (!found || endAt < found.endAt) found = { name, endAt };
  }
  return found;
}

export function applyStudentZones(rows, zonesById = new Map()) {
  return (rows || []).map((row) => {
    const { id, ...rest } = row || {};
    if (!isPostTripLabel(rest.label) && !isPostTripLabel(rest.config)) return rest;
    const zone = zonesById.get(String(id || '')) || null;
    return zone ? { ...rest, studentZone: zone } : rest;
  });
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

function pacificOffsetMinutes(iso) {
  const match = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return -8 * 60;
  const probe = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 20, 0, 0));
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

// Midnight plus `minutes` on a Pacific civil date, as a unix second.
export function pacificDayEpoch(iso, minutes) {
  const match = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match || !Number.isInteger(minutes)) return 0;
  return Math.floor(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 0, minutes, 0) / 1000) - pacificOffsetMinutes(iso) * 60;
}

function clockFromPowerTime(raw) {
  const text = String(raw || '').trim();
  if (/^\d{9,}$/.test(text)) {
    const epoch = Number(text);
    const at = pacificMinutesOf(epoch);
    if (at == null) return null;
    return { date: pacificDateOfEpoch(epoch), at };
  }
  const dated = text.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})/);
  if (dated) {
    const hour = Number(dated[2]);
    const minute = Number(dated[3]);
    if (hour > 23 || minute > 59) return null;
    return { date: dated[1], at: hour * 60 + minute };
  }
  const clock = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!clock) return null;
  const hour = Number(clock[1]);
  const minute = Number(clock[2]);
  if (hour > 23 || minute > 59) return null;
  return { date: '', at: hour * 60 + minute };
}

// Reason 12 is Power On and reason 7 is Power Off.
// A date is kept when Zonar sends one. A bare clock belongs to the day that was asked for.
export function powerEventsFromXml(xml) {
  const events = [];
  for (const chunk of String(xml || '').split(/<event\b/i).slice(1)) {
    const splitAt = chunk.indexOf('>');
    const head = splitAt >= 0 ? chunk.slice(0, splitAt) : chunk;
    const clock = clockFromPowerTime((head.match(/\btime="([^"]*)"/i) || [])[1] || '');
    if (!clock) continue;
    const reasons = ((head.match(/\breasons="([^"]*)"/i) || [])[1] || '').split(',');
    const on = reasons.includes('12');
    const off = reasons.includes('7');
    if (!on && !off) continue;
    const event = { at: clock.at, on, off };
    if (clock.date) event.date = clock.date;
    events.push(event);
  }
  return events;
}

function eventsOnDate(events, date) {
  return (events || [])
    .filter((event) => !event?.date || event.date === date)
    .filter((event) => Number.isInteger(event?.at))
    .map((event) => ({ at: event.at, on: Boolean(event.on), off: Boolean(event.off) }));
}

function fleetPositionKey(auth) {
  const creds = zonarAuth(auth);
  return `${creds.customer}\n${creds.username}`;
}

async function fetchBusZones(auth) {
  const xml = await zonarXml(auth, {
    format: 'xml',
    version: '2',
    action: 'showposition',
    operation: 'current',
    logvers: '2',
    include_loi: '1',
  });
  const buses = [];
  for (const chunk of xml.split(/<asset\b/).slice(1)) {
    const fleet = (chunk.match(/\bfleet="([^"]*)"/) || [])[1] || '';
    const id = (chunk.match(/\bid="([^"]*)"/) || [])[1] || '';
    const zone = (chunk.match(/<loi>([^<]*)<\/loi>/) || [])[1] || '';
    const speed = Number((chunk.match(/<speed>([^<]*)<\/speed>/i) || [])[1]);
    if (!fleet.trim()) continue;
    const bus = { id: id.trim(), fleet: fleet.trim(), zone: zone.trim() };
    if (Number.isFinite(speed)) bus.speed = speed;
    buses.push(bus);
  }
  return buses;
}

// Current zone name for each bus. Coordinates stay on Zonar.
// Yard status and every Power On batch share one download for half a minute.
export async function currentBusZones(auth, options = {}) {
  const maxAge = Number.isFinite(Number(options?.maxAge)) ? Number(options.maxAge) : FLEET_POSITION_MS;
  const key = fleetPositionKey(auth);
  const hit = fleetPositionCache.get(key);
  if (hit?.buses && Date.now() - hit.at < maxAge) return hit.buses;
  if (hit?.pending) return hit.pending;
  const pending = fetchBusZones(auth).then(
    (buses) => {
      fleetPositionCache.set(key, { at: Date.now(), buses, pending: null });
      return buses;
    },
    (error) => {
      if (fleetPositionCache.get(key)?.pending === pending) fleetPositionCache.delete(key);
      throw error;
    }
  );
  fleetPositionCache.set(key, { at: hit?.at || 0, buses: hit?.buses || null, pending });
  return pending;
}

// Current zone plus the coordinates used to recognize the yard.
// The habit report never sends these coordinates to the browser.
export async function currentBusLocations(auth) {
  const xml = await zonarXml(auth, {
    format: 'xml',
    version: '2',
    action: 'showposition',
    operation: 'current',
    logvers: '2',
    include_loi: '1',
  });
  const buses = [];
  for (const chunk of xml.split(/<asset\b/).slice(1)) {
    const fleet = (chunk.match(/\bfleet="([^"]*)"/) || [])[1] || '';
    const id = (chunk.match(/\bid="([^"]*)"/) || [])[1] || '';
    const zone = (chunk.match(/<loi>([^<]*)<\/loi>/) || [])[1] || '';
    const lat = Number((chunk.match(/<lat>([^<]*)<\/lat>/) || [])[1]);
    const lon = Number((chunk.match(/<long>([^<]*)<\/long>/) || [])[1]);
    if (!fleet.trim() || !id.trim()) continue;
    buses.push({
      id: id.trim(),
      fleet: fleet.trim(),
      zone: zone.trim(),
      lat: Number.isFinite(lat) ? lat : null,
      lon: Number.isFinite(lon) ? lon : null,
    });
  }
  return buses;
}

export async function assetPathXml(assetId, auth, start, end) {
  return zonarXml(auth, {
    format: 'xml',
    version: '2',
    action: 'showposition',
    operation: 'path',
    logvers: '3',
    reqtype: 'dbid',
    target: String(assetId),
    starttime: String(start),
    endtime: String(end),
    include_loi: '1',
  });
}

async function assetPowerEvents(assetId, auth, start, end) {
  const xml = await zonarXml(auth, {
    format: 'xml',
    version: '2',
    action: 'showposition',
    operation: 'path',
    logvers: '3',
    reqtype: 'dbid',
    target: String(assetId),
    starttime: String(start),
    endtime: String(end),
    poweron: '1',
    poweroff: '1',
  });
  return powerEventsFromXml(xml);
}

// Power On and Power Off today for the named buses. A bus we already asked about
// stays cached for a minute. Reason 12 is Power On and reason 7 is Power Off.
export async function powerEventsForBuses(fleets, auth) {
  const wanted = new Set((fleets || []).map(fleetKey).filter(Boolean));
  if (!wanted.size) return [];
  const zones = await currentBusZones(auth);
  const start = pacificMorningEpoch();
  const end = Math.floor(Date.now() / 1000);
  const events = [];
  const pending = [];
  for (const zone of zones) {
    if (!wanted.has(fleetKey(zone.fleet)) || !zone.id) continue;
    const hit = powerCache.get(zone.id);
    if (hit && Date.now() - hit.at < 60_000) {
      for (const event of hit.events) events.push({ ...event, bus: zone.fleet });
      continue;
    }
    pending.push(zone);
  }
  await Promise.all(
    pending.map(async (zone) => {
      try {
        const rows = await assetPowerEvents(zone.id, auth, start, end);
        powerCache.set(zone.id, { at: Date.now(), events: rows });
        for (const event of rows) events.push({ ...event, bus: zone.fleet });
      } catch {
        // This bus is asked again on the next check. The others still count.
      }
    })
  );
  return events;
}

function pacificToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

// Power On and Power Off for one bus on the named school days.
// Each day is asked from 4:00 AM through 8:00 PM Pacific, the same morning start as today's check.
// A finished day stays cached for six hours. Today is asked again after a minute.
export async function powerHistoryForBus(fleet, dates, auth) {
  const name = fleetKey(fleet);
  const wanted = [...new Set((dates || []).map((date) => String(date || '').slice(0, 10)).filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)))].slice(0, 10);
  if (!name || !wanted.length) return { bus: name, days: [] };
  const zones = await currentBusZones(auth);
  const zone = (zones || []).find((item) => fleetKey(item?.fleet) === name && item?.id);
  const today = pacificToday();
  const now = Math.floor(Date.now() / 1000);
  if (!zone) {
    return { bus: name, missingBus: true, days: wanted.map((date) => ({ date, events: [], error: true })) };
  }
  const days = wanted.map((date) => ({ date, events: [], error: false }));
  await mapPool(days, 4, async (day) => {
    const key = `${zone.id}|${day.date}`;
    const maxAge = day.date === today ? 60_000 : 6 * 60 * 60_000;
    const hit = powerHistoryCache.get(key);
    if (hit && Date.now() - hit.at < maxAge) {
      day.events = hit.events;
      return;
    }
    const start = pacificDayEpoch(day.date, 4 * 60);
    let end = pacificDayEpoch(day.date, 20 * 60);
    if (day.date === today) end = Math.min(end, now);
    if (!start || end <= start) return;
    try {
      const rows = eventsOnDate(await assetPowerEvents(zone.id, auth, start, end), day.date);
      powerHistoryCache.set(key, { at: Date.now(), events: rows });
      day.events = rows;
    } catch {
      day.error = true;
    }
  });
  return { bus: zone.fleet, days };
}

async function mapPool(items, limit, worker) {
  const queue = [...items];
  const runners = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length) await worker(queue.shift());
  });
  await Promise.all(runners);
}

// A completed post-trip keeps its Student Check zone. An unfinished one is asked again next time.
async function studentZonesForPostTrips(rows, auth) {
  const zonesById = new Map();
  const pending = [];
  for (const row of rows || []) {
    if (!row?.id || (!isPostTripLabel(row.label) && !isPostTripLabel(row.config))) continue;
    const cached = postTripZoneCache.get(row.id);
    const fresh = cached && (cached.zone ? Date.now() - cached.at < 6 * 60 * 60_000 : Date.now() - cached.at < 60_000);
    if (fresh) {
      if (cached.zone) zonesById.set(row.id, cached.zone);
      continue;
    }
    pending.push(row);
  }
  await mapPool(pending, 6, async (row) => {
    try {
      const xml = await zonarXml(auth, {
        format: 'xml',
        action: 'showopen',
        operation: 'showinsp',
        target: row.id,
        logvers: '2',
      });
      const zone = studentCheckZoneFromXml(xml);
      postTripZoneCache.set(row.id, { at: Date.now(), zone });
      if (zone) zonesById.set(row.id, zone);
    } catch {
      // This post-trip stays uncounted until the next check.
    }
  });
  return zonesById;
}

// Today's inspections for the whole fleet. One list, cached for five minutes.
// A finished Student Check does not change, so the list is not reread every minute.
// start is 4:00 AM Pacific, the same morning boundary Power On uses.
// A post-trip gains studentZone when its detail includes the Student Check zone.
export async function inspectionsToday(auth) {
  if (inspectionCache.rows && Date.now() - inspectionCache.at < INSPECTION_LIST_MS) return inspectionCache.rows;
  const xml = await zonarXml(auth, {
    format: 'xml',
    action: 'showopen',
    operation: 'insp',
    status: 'all',
    start: String(pacificMorningEpoch()),
    tstype: 'insp',
    logvers: '2',
  });
  const rows = inspectionsFromXml(xml);
  const zonesById = await studentZonesForPostTrips(rows, auth);
  const ready = applyStudentZones(rows, zonesById);
  inspectionCache.at = Date.now();
  inspectionCache.rows = ready;
  return ready;
}
