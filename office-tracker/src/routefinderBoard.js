import {
  addressQuery,
  contactRole,
  mergeStudentMatches,
  phoneDigits,
  phoneStored,
  portionsFromTrips,
  rankStudentMatches,
  samePhone,
  studentQueryWords,
} from './routefinderStudents.js';
import {
  absenceRequirementBody,
  absenceRequirementPlans,
  ABSENCE_NO_TRANSPORTATION_ID,
  requirementIdsOf,
  tripIdsForAbsencePlan,
} from './routefinderAbsences.js';
import {
  normalizeResource,
  normalizeTrip,
  normalizeVehicle,
  pacificDate,
  planSubstitutionSync,
  rowsFromSubstitutions,
  substitutionBody,
} from './routefinderSubstitutions.js';
import { WAYFINDER_SIGN_IN } from './routefinderLoginStatus.js';
import { getAppDataDir } from '../../src/config.js';
import { habitTripsFromCache, readHabitTripCache, writeHabitTripCache } from './wayfinderTripCache.js';

// Wayfinder's own sign-in sends confirmLogged=true first. false is the
// "log out the other browser" answer, and it signs this person out of
// Transfinder and Wayfinder. Leave that session alone.
export const ROUTEFINDER_ALREADY_OPEN =
  'This account is already in use in Transfinder and Wayfinder. Dispatch Dash left that sign-in as it is.';

export function routefinderAuthQuery(user) {
  return new URLSearchParams({
    vendor: 'Transfinder',
    prefix: 'rfweb',
    userName: user,
    confirmLogged: 'true',
  });
}

export function routefinderAuthFailure(status, body) {
  if (status === 412 && body?.TransfinderMessage === 'Logined') return new Error(ROUTEFINDER_ALREADY_OPEN);
  return null;
}

// The office server supplies the saved sign-in. The live site passes credentials
// in and never reads a file, so this stays empty until the office server sets it.
let readLogin = () => null;

export function useRoutefinderLogin(read) {
  readLogin = typeof read === 'function' ? read : () => null;
}

const HOLD_MS = 90_000;
const SEARCH_BYTES = 1_500_000;
const TRIP_BYTES = 2_000_000;
const TRIP_CACHE_MS = 10 * 60 * 1000;
const STUDENT_RECORD = 9;
const SKIP_CONTACT_TYPES = new Set([9, 10]);

let session = null;
let tripCache = { at: 0, trips: null };
let habitTripCache = { day: '', trips: null };
let habitTripsNeedFetch = false;

function settings(auth = {}) {
  const typed = String(auth.user || '').trim() && String(auth.password || '');
  const source = typed ? auth : readLogin() || {};
  return {
    client: String(source.client || auth.client || 'bellinghamschools').trim(),
    user: String(source.user || '').trim(),
    password: String(source.password || ''),
    dbid: String(source.dbid || auth.dbid || '71').trim(),
  };
}

function apiBase(client) {
  return `https://${client}.transfinder.com/routefinderapi/v2/${client}`;
}

function hold(next) {
  if (session?.timer) clearTimeout(session.timer);
  session = next;
  session.timer = setTimeout(() => {
    endSession().catch(() => {});
  }, HOLD_MS);
  if (typeof session.timer.unref === 'function') session.timer.unref();
}

export function clearTripCache() {
  tripCache = { at: 0, trips: null };
  habitTripCache = { day: '', trips: null };
  habitTripsNeedFetch = true;
}

export async function checkLogin(auth) {
  try {
    await tokenFor(auth);
  } catch (error) {
    const message = String(error?.message || '');
    if (/401|403|unauthorized|invalid|access denied/i.test(message)) {
      throw new Error('That Routefinder sign-in was not accepted.');
    }
    throw error;
  }
  await endSession();
}

export async function endSession() {
  const current = session;
  session = null;
  if (!current?.token) return;
  if (current.timer) clearTimeout(current.timer);
  await fetch(`${apiBase(current.client)}/sessionitems/${encodeURIComponent(current.user)}`, {
    method: 'DELETE',
    headers: { Token: current.token, Accept: 'application/json' },
  }).catch(() => {});
}

async function readBody(response, maxBytes) {
  if (!response.body) return response.text();
  const reader = response.body.getReader();
  const parts = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new Error('That search is too broad. Type more of the name.');
    }
    parts.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

async function routeFinder(path, { token, client }, { method = 'GET', body, maxBytes = SEARCH_BYTES } = {}) {
  const response = await fetch(`${apiBase(client)}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(token ? { Token: token } : {}),
      ...(body != null ? { 'Content-Type': 'application/json' } : {}),
    },
    body,
  });
  const text = await readBody(response, maxBytes);
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!response.ok) {
    const blocked = routefinderAuthFailure(response.status, json);
    if (blocked) throw blocked;
    const detail = typeof json === 'string' ? json : json?.message || json?.Message || '';
    throw new Error(detail || `Routefinder ${response.status}`);
  }
  return json;
}

export async function tokenFor(auth) {
  const config = settings(auth);
  if (!config.user || !config.password) throw new Error(WAYFINDER_SIGN_IN);
  if (session?.token && session.user === config.user && session.client === config.client) {
    hold(session);
    return session;
  }
  await endSession();
  const params = routefinderAuthQuery(config.user);
  const json = await routeFinder(`/authinfos?${params}`, config, {
    method: 'POST',
    body: JSON.stringify(config.password),
    maxBytes: 20_000,
  });
  const token = json?.Items?.[0];
  if (typeof token !== 'string' || !token) throw new Error('The Routefinder login is in use. Try again in a minute.');
  hold({ token, user: config.user, client: config.client, dbid: config.dbid, timer: null });
  return session;
}

function briefStudent(item) {
  const name = String(item?.Name || '').trim().replace(/\s+/g, ' ');
  const id = Number(item?.Id);
  if (!name || !Number.isInteger(id) || item?.InActive === true) return null;
  return {
    id,
    name,
    first: String(item?.FirstName || '').trim(),
    last: String(item?.LastName || '').trim(),
    school: String(item?.SchoolCode || '').trim(),
  };
}

async function studentsWhere(auth, field, word) {
  const params = new URLSearchParams({ DBID: auth.dbid, [field]: word });
  const json = await routeFinder(`/students?${params}`, auth);
  return (json?.Items || []).map(briefStudent).filter(Boolean);
}

function listedPeople(items) {
  const byId = new Map();
  for (const person of items) {
    if (person?.id && !byId.has(person.id)) byId.set(person.id, person);
  }
  return [...byId.values()];
}

async function studentNameMatches(auth, query, words) {
  const lists = await Promise.all(
    words.flatMap((word) => [studentsWhere(auth, 'LastName', word), studentsWhere(auth, 'FirstName', word)])
  );
  return rankStudentMatches(listedPeople(lists.flat()), query)
    .slice(0, 8)
    .map(({ id, name, school }) => ({ id, name, school }));
}

function briefContact(item) {
  const name = String(item?.Name || '').trim().replace(/\s+/g, ' ');
  const id = Number(item?.Id);
  if (!name || !Number.isInteger(id)) return null;
  return {
    id,
    name,
    first: String(item?.FirstName || '').trim(),
    last: String(item?.LastName || '').trim(),
    phone: String(item?.Phone || '').trim(),
  };
}

function publicMatch(student, contact, role) {
  return {
    id: student.id,
    name: student.name,
    school: student.school,
    ...(contact
      ? {
          contact: contact.name,
          contactRole: role,
          contactId: contact.id,
          phone: contact.phone || '',
        }
      : {}),
  };
}

async function contactsWhere(auth, field, word) {
  const params = new URLSearchParams({ DBID: auth.dbid, [field]: word });
  const json = await routeFinder(`/contacts?${params}`, auth, { maxBytes: 500_000 });
  return (json?.Items || []).slice(0, 40).map(briefContact).filter(Boolean);
}

async function studentLinks(auth, contactId) {
  const params = new URLSearchParams({ DBID: auth.dbid, ContactID: String(contactId) });
  const json = await routeFinder(`/recordcontacts?${params}`, auth, { maxBytes: 100_000 });
  const links = [];
  for (const row of json?.Items || []) {
    const recordId = Number(row?.RecordID);
    const typeId = row?.ContactTypeID == null || row.ContactTypeID === '' ? null : Number(row.ContactTypeID);
    if (Number(row?.DataTypeID) !== STUDENT_RECORD || !Number.isInteger(recordId)) continue;
    if (typeId != null && SKIP_CONTACT_TYPES.has(typeId)) continue;
    if (!links.some((link) => link.recordId === recordId)) links.push({ recordId, typeId });
  }
  return links.slice(0, 6);
}

async function studentById(auth, id) {
  const params = new URLSearchParams({ DBID: auth.dbid, Id: String(id) });
  const json = await routeFinder(`/students?${params}`, auth, { maxBytes: 20_000 });
  const item = (json?.Items || []).find((row) => Number(row?.Id) === id) || null;
  return briefStudent(item);
}

async function contactNameMatches(auth, query, words) {
  const lists = await Promise.all(
    words.flatMap((word) => [contactsWhere(auth, 'LastName', word), contactsWhere(auth, 'FirstName', word)])
  );
  const contacts = rankStudentMatches(listedPeople(lists.flat()), query).slice(0, 6);
  const groups = await Promise.all(
    contacts.map(async (contact) => {
      const links = await studentLinks(auth, contact.id);
      const students = await Promise.all(links.map((link) => studentById(auth, link.recordId)));
      return students.filter(Boolean).map((student) =>
        publicMatch(student, contact, contactRole(links.find((link) => link.recordId === student.id)?.typeId))
      );
    })
  );
  return groups.flat().slice(0, 12);
}

async function studentsFromContacts(auth, contacts) {
  const groups = await Promise.all(
    contacts.map(async (contact) => {
      const links = await studentLinks(auth, contact.id);
      const students = await Promise.all(links.map((link) => studentById(auth, link.recordId)));
      return students.filter(Boolean).map((student) =>
        publicMatch(student, contact, contactRole(links.find((link) => link.recordId === student.id)?.typeId))
      );
    })
  );
  const seen = new Set();
  const matches = [];
  for (const match of groups.flat()) {
    if (seen.has(match.id)) continue;
    seen.add(match.id);
    matches.push(match);
    if (matches.length >= 12) break;
  }
  return matches;
}

export async function searchStudents(query, auth) {
  const words = studentQueryWords(query);
  if (!words.length) return [];
  const current = await tokenFor(auth);
  return studentNameMatches(current, query, words);
}

export async function searchByParent(query, auth) {
  const words = studentQueryWords(query);
  if (!words.length) return [];
  const current = await tokenFor(auth);
  return contactNameMatches(current, query, words);
}

export async function searchByPhone(phone, auth) {
  const digits = phoneDigits(phone);
  if (digits.length !== 10) return [];
  const current = await tokenFor(auth);
  const forms = [...new Set([phoneStored(digits), digits])];
  const lists = await Promise.all(forms.map((value) => contactsWhere(current, 'Phone', value)));
  const contacts = [];
  const seen = new Set();
  for (const contact of lists.flat()) {
    if (!contact || seen.has(contact.id) || !samePhone(contact.phone, digits)) continue;
    seen.add(contact.id);
    contacts.push(contact);
  }
  return studentsFromContacts(current, contacts.slice(0, 8));
}

async function studentsAtAddress(auth, field, text) {
  const params = new URLSearchParams({ DBID: auth.dbid, [field]: text });
  const json = await routeFinder(`/students?${params}`, auth, { maxBytes: 400_000 });
  const query = text.toLowerCase();
  return (json?.Items || [])
    .filter((item) =>
      [item?.GeoStreet, item?.MailStreet1, item?.SystemStreet].some((value) =>
        String(value || '').toLowerCase().startsWith(query)
      )
    )
    .map(briefStudent)
    .filter(Boolean);
}

export async function searchByAddress(address, auth) {
  const text = addressQuery(address);
  if (!text) return [];
  const current = await tokenFor(auth);
  const lists = await Promise.all(
    ['GeoStreet', 'MailStreet1', 'SystemStreet'].map((field) => studentsAtAddress(current, field, text))
  );
  return listedPeople(lists.flat())
    .slice(0, 8)
    .map(({ id, name, school }) => ({ id, name, school }));
}

async function contactById(auth, id) {
  const params = new URLSearchParams({ DBID: auth.dbid, Id: String(id) });
  const json = await routeFinder(`/contacts?${params}`, auth, { maxBytes: 20_000 });
  const item = (json?.Items || []).find((row) => Number(row?.Id) === Number(id)) || null;
  return item ? { raw: item, brief: briefContact(item) } : null;
}

export async function parentForStudent(studentId, auth) {
  const id = Number(studentId);
  if (!Number.isInteger(id) || id <= 0) return null;
  const current = await tokenFor(auth);
  const params = new URLSearchParams({ DBID: current.dbid, RecordID: String(id) });
  const json = await routeFinder(`/recordcontacts?${params}`, current, { maxBytes: 100_000 });
  const links = (json?.Items || [])
    .filter((row) => Number(row?.DataTypeID) === STUDENT_RECORD)
    .filter((row) => {
      const typeId = row?.ContactTypeID == null || row.ContactTypeID === '' ? null : Number(row.ContactTypeID);
      return typeId == null || !SKIP_CONTACT_TYPES.has(typeId);
    })
    .sort((a, b) => Number(Boolean(b?.IsPrimary)) - Number(Boolean(a?.IsPrimary)));
  for (const link of links.slice(0, 4)) {
    const found = await contactById(current, link.ContactID);
    if (!found?.brief) continue;
    return {
      id: found.brief.id,
      name: found.brief.name,
      phone: found.brief.phone,
      contactRole: contactRole(link.ContactTypeID == null || link.ContactTypeID === '' ? null : Number(link.ContactTypeID)),
    };
  }
  return null;
}

export async function updateContactPhone(contactId, phone, auth) {
  const id = Number(contactId);
  const stored = phoneStored(phone);
  if (!Number.isInteger(id) || id <= 0 || !stored) throw new Error('Enter a 10-digit parent phone number.');
  const current = await tokenFor(auth);
  const links = await studentLinks(current, id);
  if (!links.length) throw new Error('That phone is not on a student.');
  const found = await contactById(current, id);
  if (!found?.raw) throw new Error('That phone is not on a student.');
  found.raw.Phone = stored;
  await routeFinder(`/contacts/${id}?DBID=${encodeURIComponent(current.dbid)}`, current, {
    method: 'PUT',
    body: JSON.stringify(found.raw),
    maxBytes: 20_000,
  });
  return stored;
}

function briefStop(item) {
  const school = String(item?.SchoolCode || '').trim().toUpperCase();
  const depart = String(item?.StopTime || '').trim();
  if (!school || !depart) return null;
  return { school, depart };
}

const TRIP_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function briefTrip(item) {
  const name = String(item?.Name || '').trim();
  const start = String(item?.StartTime || '').trim();
  const end = String(item?.FinishTime || '').trim();
  if (!name || !start || !end) return null;
  const stops = (item?.TripStops || []).map(briefStop).filter(Boolean);
  const days = TRIP_DAYS.filter((day) => typeof item?.[day] === 'boolean');
  return {
    name,
    session: item?.Session,
    type: item?.TripTypeName || '',
    start,
    end,
    disabled: Boolean(item?.Disabled),
    vehicleId: Number(item?.VehicleId) || 0,
    ...(days.length ? Object.fromEntries(TRIP_DAYS.map((day) => [day, item[day] === true])) : {}),
    ...(stops.length ? { stops } : {}),
  };
}

function busByVehicleId(vehicles) {
  const busById = new Map();
  const ranked = [...(vehicles || [])].sort((a, b) => Number(a.inactive) - Number(b.inactive));
  for (const vehicle of ranked) {
    if (!vehicle?.id || !vehicle?.bus || busById.has(vehicle.id)) continue;
    busById.set(vehicle.id, vehicle.bus);
  }
  return busById;
}

export async function boardTrips(auth) {
  if (tripCache.trips && Date.now() - tripCache.at < TRIP_CACHE_MS) return tripCache.trips;
  const current = await tokenFor(auth);
  const vehiclesQuery = new URLSearchParams({ '@fields': 'Id,BusNum,Inactive' });
  const [json, vehicleJson] = await Promise.all([
    routeFinder(`/trips?DBID=${encodeURIComponent(current.dbid)}&$expand=`, current, {
      maxBytes: TRIP_BYTES,
    }),
    routeFinder(`/${encodeURIComponent(current.dbid)}/vehicles?${vehiclesQuery}`, current, {
      maxBytes: CATALOG_BYTES,
    }).catch(() => null),
  ]);
  const buses = busByVehicleId((vehicleJson?.Items || []).map(normalizeVehicle).filter(Boolean));
  const trips = (json?.Items || [])
    .map((item) => {
      const trip = briefTrip(item);
      if (!trip) return null;
      const bus = buses.get(trip.vehicleId) || '';
      return bus ? { ...trip, bus } : trip;
    })
    .filter(Boolean);
  tripCache = { at: Date.now(), trips };
  return trips;
}

const HABIT_TRIP_BYTES = 20_000_000;
const TRIP_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function slimHabitStop(stop) {
  if (!stop || typeof stop !== 'object') return null;
  return {
    sequence: stop.Sequence ?? stop.SequenceNumber ?? stop.sequence,
    label: stop.StopName ?? stop.Name ?? stop.Street ?? stop.Comment ?? stop.label ?? '',
    school: stop.SchoolCode ?? stop.SchlCode ?? stop.school ?? '',
    scheduled: stop.StopTime ?? stop.Time ?? stop.DepartTime ?? stop.scheduled ?? '',
    lat: stop.Ycoord ?? stop.YCoord ?? stop.Latitude ?? stop.Lat ?? stop.lat,
    lon: stop.Xcoord ?? stop.XCoord ?? stop.Longitude ?? stop.Long ?? stop.lon,
  };
}

function habitTripFromItem(item, buses) {
  const name = String(item?.Name || '').trim();
  const start = String(item?.StartTime || '').trim();
  const end = String(item?.FinishTime || item?.EndTime || '').trim();
  if (!name || !start || !end) return null;
  const vehicleId = Number(item?.VehicleId) || 0;
  const trip = {
    name,
    session: item?.Session,
    type: item?.TripTypeName || '',
    start,
    end,
    disabled: Boolean(item?.Disabled),
    bus: buses.get(vehicleId) || '',
    tripStops: (item?.TripStops || item?.TripStop || []).map(slimHabitStop).filter(Boolean),
  };
  for (const day of TRIP_WEEKDAYS) {
    if (typeof item?.[day] === 'boolean') trip[day] = item[day];
  }
  return trip;
}

function tripsIncludeStops(json) {
  return (json?.Items || []).some((item) => {
    const stops = item?.TripStops || item?.TripStop;
    return Array.isArray(stops) && stops.length > 0;
  });
}

function habitTripDir() {
  try {
    return getAppDataDir();
  } catch {
    return '';
  }
}

// Planned trips with the stop list still attached. Dispatch Dash uses a shorter trip.
// This one stays on the server so stop coordinates are not sent to the browser.
// The catalog is saved for the rest of the Pacific day, so a later visit does not ask again.
export async function tripsForHabits(auth) {
  const today = pacificDate();
  if (!habitTripsNeedFetch && habitTripCache.day === today && habitTripCache.trips) return habitTripCache.trips;
  const dir = habitTripDir();
  if (!habitTripsNeedFetch && dir) {
    const saved = habitTripsFromCache(await readHabitTripCache(dir), today);
    if (saved) {
      habitTripCache = { day: today, trips: saved };
      return saved;
    }
  }
  const trips = await fetchHabitTrips(auth);
  habitTripsNeedFetch = false;
  habitTripCache = { day: today, trips };
  if (dir && trips.length) await writeHabitTripCache(dir, today, trips).catch(() => {});
  return trips;
}

async function fetchHabitTrips(auth) {
  const current = await tokenFor(auth);
  const vehiclesQuery = new URLSearchParams({ '@fields': 'Id,BusNum,Inactive' });
  const vehiclePromise = routeFinder(`/${encodeURIComponent(current.dbid)}/vehicles?${vehiclesQuery}`, current, {
    maxBytes: CATALOG_BYTES,
  }).catch(() => null);
  const queries = [
    `/trips?DBID=${encodeURIComponent(current.dbid)}&@relationships=TripStop`,
    `/trips?DBID=${encodeURIComponent(current.dbid)}&@relationships=TripStops`,
    `/trips?DBID=${encodeURIComponent(current.dbid)}&$expand=TripStops`,
  ];
  let json = null;
  let lastError = null;
  for (const path of queries) {
    try {
      const next = await routeFinder(path, current, { maxBytes: HABIT_TRIP_BYTES });
      json = next;
      if (tripsIncludeStops(next)) break;
    } catch (error) {
      lastError = error;
    }
  }
  if (!json) throw lastError || new Error('Routefinder did not return trips.');
  const vehicleJson = await vehiclePromise;
  const buses = busByVehicleId((vehicleJson?.Items || []).map(normalizeVehicle).filter(Boolean));
  return (json?.Items || []).map((item) => habitTripFromItem(item, buses)).filter(Boolean);
}

function scheduledTrip(item) {
  const id = Number(item?.Id);
  const name = String(item?.Name || '').trim();
  if (!name || !Number.isInteger(id) || id <= 0) return null;
  const session = Number(item?.Session);
  const trip = {
    id,
    name,
    session: Number.isInteger(session) ? session : item?.Session,
    type: item?.TripTypeName || '',
    start: item?.StartTime || '',
    end: item?.FinishTime || item?.EndTime || '',
    disabled: Boolean(item?.Disabled),
  };
  for (const day of TRIP_WEEKDAYS) {
    if (typeof item?.[day] === 'boolean') trip[day] = item[day];
  }
  return trip;
}

async function scheduledTrips(current, studentId) {
  const schedules = await routeFinder(
    `/studentschedules?DBID=${encodeURIComponent(current.dbid)}&StudentID=${studentId}`,
    current
  );
  const tripIds = [];
  for (const row of schedules?.Items || []) {
    const tripId = Number(row?.TripId);
    const dbid = Number(row?.DBID);
    if (!Number.isInteger(tripId) || tripId <= 0) continue;
    if (Number.isInteger(dbid) && String(dbid) !== String(current.dbid)) continue;
    if (!tripIds.includes(tripId)) tripIds.push(tripId);
  }
  const trips = await Promise.all(
    tripIds.map(async (tripId) => {
      const json = await routeFinder(`/trips?DBID=${encodeURIComponent(current.dbid)}&Id=${tripId}`, current);
      const trip = (json?.Items || []).find((item) => Number(item?.Id) === tripId) || json?.Items?.[0];
      return scheduledTrip(trip);
    })
  );
  return trips.filter(Boolean);
}

export async function studentRoutes(id, auth) {
  const studentId = Number(id);
  if (!Number.isInteger(studentId) || studentId <= 0) throw new Error('Choose a student.');
  const current = await tokenFor(auth);
  return portionsFromTrips(await scheduledTrips(current, studentId));
}

const CATALOG_BYTES = 8_000_000;

function resourceFields() {
  return [
    'Id',
    'TripId',
    'VehicleId',
    'DriverId',
    'AideId',
    'StartDate',
    'EndDate',
    'StartTime',
    'EndTime',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
    'IsTripLevel',
    'VehicleName',
  ].join(',');
}

async function substitutionResources(current, today) {
  const shared = {
    DBID: current.dbid,
    '@relationships': 'Vehicle',
    '@fields': resourceFields(),
  };
  const filtered = new URLSearchParams({
    ...shared,
    '@filter': `eq(IsTripLevel,false)&ge(EndDate,${today}T00:00:00)`,
  });
  try {
    const json = await routeFinder(`/tripresources?${filtered}`, current, { maxBytes: CATALOG_BYTES });
    return json?.Items || [];
  } catch {
    const wider = new URLSearchParams({
      ...shared,
      '@filter': `ge(EndDate,${today}T00:00:00)`,
    });
    const json = await routeFinder(`/tripresources?${wider}`, current, { maxBytes: CATALOG_BYTES });
    return json?.Items || [];
  }
}

async function loadSubstitutionContext(auth) {
  const current = await tokenFor(auth);
  const today = pacificDate();
  // The vehicle catalog is /{database}/vehicles. A DBID query on /vehicles is a 404,
  // and that one miss drops the whole substitution pull.
  const vehiclesQuery = new URLSearchParams({ '@fields': 'Id,BusNum,Inactive' });
  const tripsQuery = new URLSearchParams({
    DBID: current.dbid,
    '@fields': 'Id,Name,Session,StartTime,FinishTime,VehicleId,DriverId,AideId,Disabled,TripTypeName',
  });
  const [vehicleJson, tripJson, resourceItems] = await Promise.all([
    routeFinder(`/${encodeURIComponent(current.dbid)}/vehicles?${vehiclesQuery}`, current, { maxBytes: CATALOG_BYTES }),
    routeFinder(`/trips?${tripsQuery}`, current, { maxBytes: CATALOG_BYTES }),
    substitutionResources(current, today),
  ]);
  return {
    current,
    today,
    vehicles: (vehicleJson?.Items || []).map(normalizeVehicle).filter(Boolean),
    trips: (tripJson?.Items || []).map(normalizeTrip).filter(Boolean),
    resources: resourceItems.map(normalizeResource).filter(Boolean),
  };
}

async function deleteSubstitutions(current, ids) {
  for (let index = 0; index < ids.length; index += 25) {
    const slice = ids.slice(index, index + 25);
    const params = new URLSearchParams({
      DBID: current.dbid,
      '@filter': `in(Id,${slice.join(',')})`,
    });
    await routeFinder(`/tripresources?${params}`, current, { method: 'DELETE', maxBytes: 200_000 });
  }
}

export async function boardSubstitutions(auth) {
  const context = await loadSubstitutionContext(auth);
  return { rows: rowsFromSubstitutions(context) };
}

export async function syncBoardSubstitutions({ rows, previousBuses } = {}, auth) {
  const context = await loadSubstitutionContext(auth);
  const plan = planSubstitutionSync({
    rows: Array.isArray(rows) ? rows : [],
    previousBuses: Array.isArray(previousBuses) ? previousBuses : [],
    trips: context.trips,
    resources: context.resources,
    vehicles: context.vehicles,
    today: context.today,
  });
  if (plan.create.length) {
    await routeFinder('/tripresources', context.current, {
      method: 'POST',
      body: JSON.stringify(plan.create.map((entry) => substitutionBody(entry, context.current.dbid))),
      maxBytes: CATALOG_BYTES,
    });
  }
  if (plan.removeIds.length) await deleteSubstitutions(context.current, plan.removeIds);
  return {
    created: plan.create.length,
    removed: plan.removeIds.length,
    missing: plan.missing,
    unmatched: plan.unmatched,
  };
}

function createdRequirementId(json) {
  const item = json?.Items?.[0] || json;
  const id = Number(item?.Id || item?.ID);
  return Number.isInteger(id) && id > 0 ? id : 0;
}

function matchesAbsencePlan(item, plan) {
  const start = String(item?.StartDate || '').slice(0, 10);
  const end = String(item?.EndDate || '').slice(0, 10);
  if (Number(item?.SessionID) !== plan.sessionId || start !== plan.start || end !== plan.end) return false;
  return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].every(
    (day) => Boolean(item?.[day]) === Boolean(plan.weekdays[day])
  );
}

async function requirementIdForPlan(current, studentId, plan, json) {
  const created = createdRequirementId(json);
  if (created) return created;
  const params = new URLSearchParams({
    DBID: current.dbid,
    StudentID: String(studentId),
    '@fields': 'Id,StudentId,SessionID,StartDate,EndDate,Type,NoTransportationId,Sunday,Monday,Tuesday,Wednesday,Thursday,Friday,Saturday',
  });
  const listed = await routeFinder(`/studentrequirements?${params}`, current, { maxBytes: 200_000 });
  const found = (listed?.Items || []).find(
    (item) => absenceRequirementOwned(item, studentId) && matchesAbsencePlan(item, plan)
  );
  return Number(found?.Id) || 0;
}

function requirementQuery(body) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(body)) {
    if (value == null) continue;
    params.set(key, String(value));
  }
  return params;
}

async function readRequirement(current, requirementId) {
  const params = new URLSearchParams({ DBID: current.dbid, Id: String(requirementId) });
  const json = await routeFinder(`/studentrequirements?${params}`, current, { maxBytes: 100_000 });
  return (json?.Items || []).find((item) => Number(item?.Id) === requirementId) || null;
}

function absenceRequirementOwned(item, studentId) {
  return (
    Number(item?.StudentId) === studentId &&
    Number(item?.Type) === 1 &&
    Number(item?.NoTransportationId) === ABSENCE_NO_TRANSPORTATION_ID
  );
}

async function deleteAbsenceRequirement(current, studentId, requirementId) {
  const item = await readRequirement(current, requirementId);
  if (!item) return;
  if (!absenceRequirementOwned(item, studentId)) return;
  const params = requirementQuery({
    Id: requirementId,
    DBID: Number(current.dbid),
    StudentId: studentId,
    UnAssignAll: true,
  });
  await routeFinder(`/requirementaffectedtrips?${params}`, current, { method: 'PUT', maxBytes: 200_000 });
  const remove = new URLSearchParams({ DBID: current.dbid });
  await routeFinder(`/studentrequirements/${requirementId}?${remove}`, current, {
    method: 'DELETE',
    maxBytes: 100_000,
  });
}

// The days the office chose become additional No Transportation requirements.
// Each requirement is attached to the student's trips for that part of the day,
// so the absence comes off that route. Removing the absence deletes only
// requirements this board created.
export async function syncAbsenceRequirements({ studentId, days, requirementIds } = {}, auth) {
  const id = Number(studentId);
  if (!Number.isInteger(id) || id <= 0) throw new Error('Choose a student.');
  const chosen = Array.isArray(days) ? days : [];
  if (chosen.length > 60) throw new Error('Keep an absence to 60 days.');
  const previous = requirementIdsOf(requirementIds);
  const current = await tokenFor(auth);
  const plans = absenceRequirementPlans(chosen);
  const trips = plans.length ? await scheduledTrips(current, id) : [];
  const linked = plans.map((plan) => {
    const tripIds = tripIdsForAbsencePlan(trips, plan);
    if (!tripIds.length) throw new Error('Wayfinder did not connect that absence to a route.');
    return { plan, tripIds };
  });
  const created = [];
  try {
    for (const { plan, tripIds } of linked) {
      const body = absenceRequirementBody(plan, { studentId: id, dbid: current.dbid });
      const saved = await routeFinder(`/studentrequirements/${encodeURIComponent(current.dbid)}/${id}`, current, {
        method: 'POST',
        body: JSON.stringify(body),
        maxBytes: 200_000,
      });
      const requirementId = await requirementIdForPlan(current, id, plan, saved);
      if (!requirementId) throw new Error('Wayfinder did not save the absence.');
      const params = requirementQuery({
        Id: requirementId,
        DBID: Number(current.dbid),
        StudentId: id,
      });
      await routeFinder(`/requirementaffectedtrips?${params}`, current, {
        method: 'PUT',
        body: JSON.stringify(tripIds),
        maxBytes: 200_000,
      });
      created.push(requirementId);
    }
  } catch (error) {
    for (const requirementId of created) {
      await deleteAbsenceRequirement(current, id, requirementId).catch(() => {});
    }
    throw error;
  }
  const kept = [];
  for (const requirementId of previous) {
    if (created.includes(requirementId)) continue;
    try {
      await deleteAbsenceRequirement(current, id, requirementId);
    } catch {
      kept.push(requirementId);
    }
  }
  return { requirementIds: [...created, ...kept], pendingRemoval: kept.length > 0 };
}
