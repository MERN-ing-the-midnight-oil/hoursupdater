import {
  FieldTripError,
  assembleFieldTripTicket,
  busYardQuery,
  pacificInstant,
  siteLeaveMinutes,
  TO_ONLY_TURNAROUND_MINUTES,
} from './fieldTripTicket.js';

export const ROUTES_ENDPOINT = 'https://routes.googleapis.com/directions/v2:computeRoutes';

// TRAFFIC_AWARE is the Compute Routes Pro feature. Tolls, traffic polylines,
// and a wildcard field mask are left off so the call stays on that SKU.
export const FIELD_MASK = 'routes.duration,routes.distanceMeters';

const LIVE_LEAD_MS = 20_000;

export function durationToMinutes(raw) {
  const match = /^(\d+(?:\.\d+)?)s$/.exec(String(raw ?? ''));
  if (!match) return null;
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  return Math.ceil(seconds / 60);
}

export function legUsesLiveTraffic(departure, now) {
  return departure.getTime() > now.getTime() + LIVE_LEAD_MS;
}

export function drivingRequest({ origin, destination, departure, live }) {
  const body = {
    origin: { address: origin },
    destination: { address: destination },
    travelMode: 'DRIVE',
    routingPreference: live ? 'TRAFFIC_AWARE' : 'TRAFFIC_UNAWARE',
    computeAlternativeRoutes: false,
    languageCode: 'en-US',
    regionCode: 'us',
    units: 'IMPERIAL',
  };
  if (live) body.departureTime = departure.toISOString();
  return body;
}

export function parseDrivingResponse(payload) {
  const minutes = durationToMinutes(payload?.routes?.[0]?.duration);
  if (minutes == null) {
    throw new FieldTripError('Google Maps did not return a driving time for that leg.', 502);
  }
  const distanceMeters = Number(payload.routes[0].distanceMeters);
  return {
    minutes,
    distanceMeters: Number.isFinite(distanceMeters) ? distanceMeters : null,
  };
}

async function requestOnce(fetchImpl, { apiKey, origin, destination, departure, live }) {
  const response = await fetchImpl(ROUTES_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': FIELD_MASK,
    },
    body: JSON.stringify(drivingRequest({ origin, destination, departure, live })),
    signal: AbortSignal.timeout(20_000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = String(payload?.error?.message || `Google Maps could not calculate that drive (${response.status}).`)
      .replace(/\s+/g, ' ')
      .slice(0, 400);
    throw new FieldTripError(message, 502);
  }
  return parseDrivingResponse(payload);
}

export async function computeDrivingLeg(fetchImpl, { apiKey, origin, destination, departure, now }) {
  if (!departure) {
    const leg = await requestOnce(fetchImpl, { apiKey, origin, destination, departure: now, live: false });
    return { ...leg, traffic: 'typical' };
  }
  const live = legUsesLiveTraffic(departure, now);
  try {
    const leg = await requestOnce(fetchImpl, { apiKey, origin, destination, departure, live });
    return { ...leg, traffic: live ? 'live' : 'typical' };
  } catch (error) {
    // A past or too-distant departure is rejected for traffic-aware driving.
    // The same pair of addresses still has a typical drive time.
    if (!live || !/departure time/i.test(error.message || '')) throw error;
    const fallback = await requestOnce(fetchImpl, { apiKey, origin, destination, departure, live: false });
    return { ...fallback, traffic: 'typical' };
  }
}

function at(date, minutesFromMidnight) {
  return pacificInstant(date.year, date.month, date.day, minutesFromMidnight);
}

// Ask for the drive at the target arrival, then again at the departure that
// would reach it, so the traffic matches the time printed on the ticket.
async function arriveByLeg(fetchImpl, { apiKey, origin, destination, arriveMinutes, date, now }) {
  const arrival = at(date, arriveMinutes);
  const first = await computeDrivingLeg(fetchImpl, {
    apiKey,
    origin,
    destination,
    departure: arrival,
    now,
  });
  const candidate = at(date, arriveMinutes - first.minutes);
  if (!legUsesLiveTraffic(candidate, now) || candidate.getTime() === arrival.getTime()) return first;
  return computeDrivingLeg(fetchImpl, {
    apiKey,
    origin,
    destination,
    departure: candidate,
    now,
  });
}

export async function quoteFieldTrip(input, { fetchImpl = fetch, apiKey = '', now = new Date() } = {}) {
  const key = String(apiKey || '').trim();
  if (!key) {
    throw new FieldTripError('Add GOOGLE_MAPS_API_KEY to the office .env file, then start the office server again.', 503);
  }
  const yard = busYardQuery();
  const school = input.school.address;
  if (input.leg === 'to_only') {
    const [yardToSchool, schoolToSite] = await Promise.all([
      arriveByLeg(fetchImpl, {
        apiKey: key,
        origin: yard,
        destination: school,
        arriveMinutes: input.schoolDepartureMinutes - input.loadMinutes,
        date: input.date,
        now,
      }),
      computeDrivingLeg(fetchImpl, {
        apiKey: key,
        origin: school,
        destination: input.site,
        departure: at(input.date, input.schoolDepartureMinutes),
        now,
      }),
    ]);
    const leaveDestination = input.schoolDepartureMinutes + schoolToSite.minutes + TO_ONLY_TURNAROUND_MINUTES;
    const siteToYard = await computeDrivingLeg(fetchImpl, {
      apiKey: key,
      origin: input.site,
      destination: yard,
      departure: at(input.date, leaveDestination),
      now,
    });
    return assembleFieldTripTicket(input, { yardToSchool, schoolToSite, siteToYard });
  }
  if (input.leg === 'return_only') {
    const [yardToSite, siteToSchool] = await Promise.all([
      arriveByLeg(fetchImpl, {
        apiKey: key,
        origin: yard,
        destination: input.site,
        arriveMinutes: siteLeaveMinutes(input),
        date: input.date,
        now,
      }),
      computeDrivingLeg(fetchImpl, {
        apiKey: key,
        origin: input.site,
        destination: school,
        departure: at(input.date, siteLeaveMinutes(input)),
        now,
      }),
    ]);
    const leaveSchool = siteLeaveMinutes(input) + siteToSchool.minutes + input.unloadMinutes;
    const schoolToYard = await computeDrivingLeg(fetchImpl, {
      apiKey: key,
      origin: school,
      destination: yard,
      departure: at(input.date, leaveSchool),
      now,
    });
    return assembleFieldTripTicket(input, { yardToSite, siteToSchool, schoolToYard });
  }
  const siteOffset = siteLeaveMinutes(input);
  const [yardToSchool, schoolToSite, siteToSchool] = await Promise.all([
    arriveByLeg(fetchImpl, {
      apiKey: key,
      origin: yard,
      destination: school,
      arriveMinutes: input.schoolDepartureMinutes - input.loadMinutes,
      date: input.date,
      now,
    }),
    computeDrivingLeg(fetchImpl, {
      apiKey: key,
      origin: school,
      destination: input.site,
      departure: at(input.date, input.schoolDepartureMinutes),
      now,
    }),
    computeDrivingLeg(fetchImpl, {
      apiKey: key,
      origin: input.site,
      destination: school,
      departure: at(input.date, siteOffset),
      now,
    }),
  ]);
  const schoolUnload = siteOffset + siteToSchool.minutes + input.unloadMinutes;
  const schoolToYard = await computeDrivingLeg(fetchImpl, {
    apiKey: key,
    origin: school,
    destination: yard,
    departure: at(input.date, schoolUnload),
    now,
  });
  return assembleFieldTripTicket(input, { yardToSchool, schoolToSite, siteToSchool, schoolToYard });
}

const DRIVE_CACHE = new Map();
const DRIVE_CACHE_MS = 10 * 60 * 1000;

// Repeat previews while someone is typing should not call Maps again for the same drive.
export function cachingFetch(fetchImpl, now = Date.now()) {
  return async (url, init) => {
    const key = `${url}\n${init?.body || ''}`;
    const hit = DRIVE_CACHE.get(key);
    if (hit && hit.expires > now) {
      return new Response(hit.body, { status: 200, headers: { 'content-type': 'application/json' } });
    }
    const response = await fetchImpl(url, init);
    const text = await response.text();
    if (response.ok) DRIVE_CACHE.set(key, { expires: now + DRIVE_CACHE_MS, body: text });
    return new Response(text, { status: response.status, headers: { 'content-type': 'application/json' } });
  };
}

async function takeDrive(drives, errors, name, promise) {
  try {
    drives[name] = await promise;
  } catch (error) {
    errors.push(error.message || 'Google Maps could not calculate that drive.');
  }
}

// Compute whichever drives already have a place, and a clock when the flow has one.
// A school and a destination are enough for the destination drive. The arrival clock
// waits until the departure time is filled in.
export async function previewFieldTrip(input, { fetchImpl = fetch, apiKey = '', now = new Date() } = {}) {
  const key = String(apiKey || '').trim();
  if (!key) {
    throw new FieldTripError('Add GOOGLE_MAPS_API_KEY to the office .env file, then start the office server again.', 503);
  }
  const yard = busYardQuery();
  const school = input.school?.address || '';
  const site = input.site || '';
  const drives = {};
  const errors = [];
  const first = [];

  if (input.leg !== 'return_only' && school && input.date && input.schoolDepartureMinutes != null) {
    first.push(takeDrive(drives, errors, 'yardToSchool', arriveByLeg(fetchImpl, {
      apiKey: key,
      origin: yard,
      destination: school,
      arriveMinutes: input.schoolDepartureMinutes - input.loadMinutes,
      date: input.date,
      now,
    })));
  }
  if (input.leg !== 'return_only' && school && site) {
    const departure = input.date && input.schoolDepartureMinutes != null
      ? at(input.date, input.schoolDepartureMinutes)
      : null;
    first.push(takeDrive(drives, errors, 'schoolToSite', computeDrivingLeg(fetchImpl, {
      apiKey: key,
      origin: school,
      destination: site,
      departure,
      now,
    })));
  }
  if (input.leg === 'return_only' && site && input.date && input.siteDepartureMinutes != null) {
    first.push(takeDrive(drives, errors, 'yardToSite', arriveByLeg(fetchImpl, {
      apiKey: key,
      origin: yard,
      destination: site,
      arriveMinutes: siteLeaveMinutes(input),
      date: input.date,
      now,
    })));
  }
  const leaveMinutes = input.leg === 'return_only'
    ? siteLeaveMinutes(input)
    : (input.schoolDepartureMinutes != null && input.siteDepartureMinutes != null
      ? siteLeaveMinutes(input)
      : null);
  if (input.leg !== 'to_only' && school && site && input.date && leaveMinutes != null) {
    first.push(takeDrive(drives, errors, 'siteToSchool', computeDrivingLeg(fetchImpl, {
      apiKey: key,
      origin: site,
      destination: school,
      departure: at(input.date, leaveMinutes),
      now,
    })));
  }
  await Promise.all(first);

  if (input.leg === 'to_only' && drives.schoolToSite && input.date && input.schoolDepartureMinutes != null) {
    const leave = input.schoolDepartureMinutes + drives.schoolToSite.minutes + TO_ONLY_TURNAROUND_MINUTES;
    await takeDrive(drives, errors, 'siteToYard', computeDrivingLeg(fetchImpl, {
      apiKey: key,
      origin: site,
      destination: yard,
      departure: at(input.date, leave),
      now,
    }));
  }
  if (input.leg !== 'to_only' && drives.siteToSchool && school && input.date && leaveMinutes != null) {
    const unloadDone = leaveMinutes + drives.siteToSchool.minutes + input.unloadMinutes;
    await takeDrive(drives, errors, 'schoolToYard', computeDrivingLeg(fetchImpl, {
      apiKey: key,
      origin: school,
      destination: yard,
      departure: at(input.date, unloadDone),
      now,
    }));
  }
  return { drives, errors };
}
