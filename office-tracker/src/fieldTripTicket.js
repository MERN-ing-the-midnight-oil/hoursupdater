import { BELLINGHAM_SCHOOLS, bellinghamSchool } from './lateRoutes.js';

export const TIME_ZONE = 'America/Los_Angeles';

export const BUS_YARD = {
  name: 'Bellingham Public School Transportation',
  address: '1801 James St, Bellingham, WA 98225',
};

// Street addresses are the ones published on the district schools-and-boundaries page.
// The school name is included so the route call still resolves if a street number is stale.
const SCHOOL_ADDRESSES = {
  AW: 'Alderwood Elementary School, 3400 Hollywood Avenue, Bellingham, WA',
  BW: 'Birchwood Elementary School, 3200 Pinewood Avenue, Bellingham, WA',
  CC: 'Carl Cozier Elementary School, 1330 Lincoln Street, Bellingham, WA',
  COL: 'Columbia Elementary School, 2508 Utter Street, Bellingham, WA',
  COR: 'Cordata Elementary School, 4420 Aldrich Road, Bellingham, WA',
  GEN: 'Geneva Elementary School, 1401 Geneva Street, Bellingham, WA',
  HV: 'Happy Valley Elementary School, 1041 24th Street, Bellingham, WA',
  LOW: 'Lowell Elementary School, 914 15th Street, Bellingham, WA',
  NH: 'Northern Heights Elementary School, 4000 Magrath Road, Bellingham, WA',
  PV: 'Parkview Elementary School, 3030 Cornwall Avenue, Bellingham, WA',
  ROO: 'Roosevelt Elementary School, 2900 Yew Street, Bellingham, WA',
  SB: 'Silver Beach Elementary School, 4101 Academy Street, Bellingham, WA',
  SL: 'Sunnyland Elementary School, 2800 James Street, Bellingham, WA',
  WK: 'Wade King Elementary School, 2155 Yew Street Road, Bellingham, WA',
  FMS: 'Fairhaven Middle School, 110 Park Ridge Road, Bellingham, WA',
  KMS: 'Kulshan Middle School, 1250 Kenoyer Drive, Bellingham, WA',
  SMS: 'Shuksan Middle School, 2717 Alderwood Avenue, Bellingham, WA',
  WMS: 'Whatcom Middle School, 810 Halleck Street, Bellingham, WA',
  BHS: 'Bellingham High School, 2020 Cornwall Avenue, Bellingham, WA',
  OPT: 'Options High School, 2015 Franklin Street, Bellingham, WA',
  SHS: 'Sehome High School, 2700 Bill McDonald Parkway, Bellingham, WA',
  SQHS: 'Squalicum High School, 3773 E McLeod Road, Bellingham, WA',
};

export const DEFAULT_CLOCK_IN_LEAD_MINUTES = 10;
export const DEFAULT_LOAD_MINUTES = 5;
export const DEFAULT_UNLOAD_MINUTES = 10;
export const DEFAULT_POST_TRIP_MINUTES = 10;
export const DEFAULT_ROUND_CLOCK_IN = true;
export const DEFAULT_ROUND_CLOCK_OUT = true;
export const TO_ONLY_TURNAROUND_MINUTES = 5;

export class FieldTripError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function busYardQuery() {
  return `${BUS_YARD.name}, ${BUS_YARD.address}`;
}

export function fieldTripSchools() {
  return BELLINGHAM_SCHOOLS.map((school) => ({
    code: school.code,
    name: school.name,
    level: school.level,
    address: SCHOOL_ADDRESSES[school.code] || '',
  }));
}

export function fieldTripSchool(code) {
  const school = bellinghamSchool(code);
  const address = school ? SCHOOL_ADDRESSES[school.code] : '';
  if (!school || !address) return null;
  return { code: school.code, name: school.name, level: school.level, address };
}

export function parseTripDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return { year, month, day };
}

export function parseClock(value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

export function pacificOffsetMinutes(instant) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    timeZoneName: 'shortOffset',
    hour: '2-digit',
  }).formatToParts(instant);
  const name = parts.find((part) => part.type === 'timeZoneName')?.value || '';
  const match = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(name);
  if (!match) return -480;
  const sign = match[1] === '-' ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3] || 0));
}

// minutesFromMidnight may cross into the next or previous local day.
export function pacificInstant(year, month, day, minutesFromMidnight) {
  const dayOffset = Math.floor(minutesFromMidnight / 1440);
  const minuteOfDay = ((minutesFromMidnight % 1440) + 1440) % 1440;
  const shifted = new Date(Date.UTC(year, month - 1, day + dayOffset));
  const y = shifted.getUTCFullYear();
  const m = shifted.getUTCMonth();
  const d = shifted.getUTCDate();
  const hour = Math.floor(minuteOfDay / 60);
  const minute = minuteOfDay % 60;
  let utc = Date.UTC(y, m, d, hour, minute);
  for (let pass = 0; pass < 3; pass += 1) {
    const offset = pacificOffsetMinutes(new Date(utc));
    const next = Date.UTC(y, m, d, hour, minute) - offset * 60_000;
    if (next === utc) break;
    utc = next;
  }
  return new Date(utc);
}

export function pacificDateKey(instant) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const value = (type) => parts.find((part) => part.type === type)?.value || '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export function formatTripDate(date) {
  const instant = pacificInstant(date.year, date.month, date.day, 12 * 60);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(instant);
}

// 24-hour Pacific clock for the paper form, which circles AM or PM itself.
export function pacificHourMinute(instant) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const value = (type) => parts.find((part) => part.type === type)?.value || '';
  return `${value('hour')}:${value('minute')}`;
}

export function formatClock(instant) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(instant);
  const value = (type) => parts.find((part) => part.type === type)?.value || '';
  const period = value('dayPeriod').toLowerCase() === 'pm' ? 'p.m.' : 'a.m.';
  return `${value('hour')}:${value('minute')} ${period}`;
}

export function formatTicketTime(instant, tripKey) {
  const clock = formatClock(instant);
  if (pacificDateKey(instant) === tripKey) return clock;
  const when = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(instant);
  return `${when}, ${clock}`;
}

export function formatMiles(meters) {
  if (!Number.isFinite(meters)) return '';
  const miles = meters / 1609.344;
  const digits = miles >= 100 ? 0 : 1;
  return `${miles.toFixed(digits)} mi`;
}

function readLeg(value) {
  if (value == null) return 'whole';
  const leg = String(value);
  if (leg === 'whole' || leg === 'to_only' || leg === 'return_only') return leg;
  throw new FieldTripError('Mark Whole, To Only, or Return Only.');
}

function readDefaultOn(value) {
  if (value === false || value === 'false' || value === 0 || value === '0' || value === 'off') return false;
  return true;
}

// Whole minutes. A remainder of 1 or 2 stays on the lower mark; 3 or 4 moves up.
export function nearestFiveMinutes(minutes) {
  return Math.round(minutes / 5) * 5;
}

export function estimatedTotalMinutes(clockInAt, clockOutAt) {
  const start = new Date(clockInAt).getTime();
  const end = new Date(clockOutAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return Math.round((end - start) / 60000);
}

const QUARTER_FRACTIONS = ['0', '25', '5', '75'];

export function formatQuarterHours(minutes) {
  const quarters = Math.round(minutes / 15);
  const whole = Math.trunc(quarters / 4);
  const fraction = QUARTER_FRACTIONS[((quarters % 4) + 4) % 4];
  return `${whole}.${fraction} hr`;
}

export function estimatedTotalLabel(clockInAt, clockOutAt) {
  const raw = estimatedTotalMinutes(clockInAt, clockOutAt);
  if (raw == null) return '';
  return formatQuarterHours(raw);
}

function punchMinutes(minutes, enabled) {
  if (!enabled) return { minutes, moved: false };
  const nearest = nearestFiveMinutes(minutes);
  return { minutes: nearest, moved: nearest !== minutes };
}

function punchSentence(exactSentence, date, rawMinutes, punch, key) {
  if (!punch.moved) return exactSentence;
  return `${exactSentence} Rounded to ${clock(date, punch.minutes, key)}.`;
}

function punchDetail(detail, moved) {
  if (!moved) return detail;
  return `${String(detail).replace(/\.$/, '')}. Rounded to the nearest 5 minutes`;
}

function readWholeMinutes(value, { name, fallback, min, max }) {
  if (value === undefined || value === null || value === '') return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new FieldTripError(`${name} must be a whole number from ${min} to ${max}.`);
  }
  return number;
}

function readSchoolOptional(body) {
  const code = String(body?.schoolCode || '').trim();
  if (!code) return null;
  if (code.toUpperCase() === 'OTHER') {
    const address = String(body?.schoolLocation || '').replace(/\s+/g, ' ').trim();
    if (address.length < 3) return null;
    return { code: '', name: address, level: '', address };
  }
  return fieldTripSchool(code);
}

// A preview can run before every box is filled. Missing places and clocks stay empty.
export function readFlowInput(body) {
  const site = String(body?.site || '').replace(/\s+/g, ' ').trim();
  return {
    date: parseTripDate(body?.date),
    leg: readLeg(body?.leg),
    school: readSchoolOptional(body),
    site: site.length >= 3 ? site : '',
    schoolDepartureMinutes: parseClock(body?.schoolDeparture),
    siteDepartureMinutes: parseClock(body?.siteDeparture),
    siteDepartureDate: parseTripDate(body?.siteDepartureDate),
    clockInLeadMinutes: readWholeMinutes(body?.clockInLeadMinutes, {
      name: 'Pre-trip',
      fallback: DEFAULT_CLOCK_IN_LEAD_MINUTES,
      min: 0,
      max: 180,
    }),
    loadMinutes: readWholeMinutes(body?.loadMinutes, {
      name: 'Load and safety talk',
      fallback: DEFAULT_LOAD_MINUTES,
      min: 0,
      max: 180,
    }),
    unloadMinutes: readWholeMinutes(body?.unloadMinutes, {
      name: 'School unload allotment',
      fallback: DEFAULT_UNLOAD_MINUTES,
      min: 0,
      max: 180,
    }),
    postTripMinutes: readWholeMinutes(body?.postTripMinutes, {
      name: 'Post-trip allotment',
      fallback: DEFAULT_POST_TRIP_MINUTES,
      min: 0,
      max: 180,
    }),
    roundClockIn: readDefaultOn(body?.roundClockIn),
    roundClockOut: readDefaultOn(body?.roundClockOut),
  };
}

export function readFieldTripInput(body) {
  const date = parseTripDate(body?.date);
  if (!date) throw new FieldTripError('Choose the trip date.');
  const leg = readLeg(body?.leg);
  const schoolDepartureMinutes = parseClock(body?.schoolDeparture);
  const siteDepartureMinutes = parseClock(body?.siteDeparture);
  if (leg !== 'return_only' && schoolDepartureMinutes == null) {
    throw new FieldTripError('Enter the Depart School time.');
  }
  if (leg !== 'to_only' && siteDepartureMinutes == null) {
    throw new FieldTripError('Enter the Leave Destination time.');
  }
  const site = String(body?.site || '').replace(/\s+/g, ' ').trim();
  if (site.length < 3 || site.length > 300) throw new FieldTripError('Enter the destination.');

  const code = String(body?.schoolCode || '').trim();
  let school;
  if (code.toUpperCase() === 'OTHER') {
    const address = String(body?.schoolLocation || '').replace(/\s+/g, ' ').trim();
    if (address.length < 3 || address.length > 300) throw new FieldTripError('Enter the school location.');
    school = { code: '', name: address, level: '', address };
  } else {
    school = fieldTripSchool(code);
    if (!school) throw new FieldTripError('Choose a school.');
  }

  return {
    date,
    leg,
    school,
    site,
    schoolDepartureMinutes,
    siteDepartureMinutes,
    siteDepartureDate: parseTripDate(body?.siteDepartureDate),
    clockInLeadMinutes: readWholeMinutes(body?.clockInLeadMinutes, {
      name: 'Pre-trip',
      fallback: DEFAULT_CLOCK_IN_LEAD_MINUTES,
      min: 0,
      max: 180,
    }),
    loadMinutes: readWholeMinutes(body?.loadMinutes, {
      name: 'Load and safety talk',
      fallback: DEFAULT_LOAD_MINUTES,
      min: 0,
      max: 180,
    }),
    unloadMinutes: readWholeMinutes(body?.unloadMinutes, {
      name: 'School unload allotment',
      fallback: DEFAULT_UNLOAD_MINUTES,
      min: 0,
      max: 180,
    }),
    postTripMinutes: readWholeMinutes(body?.postTripMinutes, {
      name: 'Post-trip allotment',
      fallback: DEFAULT_POST_TRIP_MINUTES,
      min: 0,
      max: 180,
    }),
    roundClockIn: readDefaultOn(body?.roundClockIn),
    roundClockOut: readDefaultOn(body?.roundClockOut),
  };
}

function tripKey(date) {
  return `${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;
}

function stamp(date, minutesFromMidnight, key) {
  const instant = pacificInstant(date.year, date.month, date.day, minutesFromMidnight);
  return {
    at: instant.toISOString(),
    time: formatTicketTime(instant, key),
  };
}

function driveDetail(leg, from, to) {
  const miles = formatMiles(leg.distanceMeters);
  const traffic = leg.traffic === 'live' ? 'with traffic' : 'typical drive time';
  const distance = miles ? `, ${miles}` : '';
  return `${leg.minutes} min from ${from} to ${to}${distance}, ${traffic}`;
}

function allotmentDetail(minutes, phrase, samePhrase) {
  if (!minutes) return samePhrase;
  const unit = minutes === 1 ? 'minute' : 'minutes';
  return `${minutes} ${unit} ${phrase}`;
}

// Minutes from the trip date's midnight to the Leave Destination clock.
// An explicit leave date counts the days after Depart School. Without one,
// a clock at or before the school departure is still the next morning.
export function calendarDayOffset(fromDate, toDate) {
  if (!fromDate || !toDate) return 0;
  const from = Date.UTC(fromDate.year, fromDate.month - 1, fromDate.day);
  const to = Date.UTC(toDate.year, toDate.month - 1, toDate.day);
  return Math.round((to - from) / 86_400_000);
}

export function siteLeaveMinutes(input) {
  const minutes = input?.siteDepartureMinutes;
  if (minutes == null) return null;
  if (input.siteDepartureDate && input.date) {
    return minutes + calendarDayOffset(input.date, input.siteDepartureDate) * 1440;
  }
  if (input.leg !== 'return_only' && input.schoolDepartureMinutes != null) {
    return siteDepartureOffset(input.schoolDepartureMinutes, minutes);
  }
  return minutes;
}

// A site clock time at or before the school departure is the next morning.
export function siteDepartureOffset(schoolDepartureMinutes, siteDepartureMinutes) {
  if (siteDepartureMinutes <= schoolDepartureMinutes) return siteDepartureMinutes + 1440;
  return siteDepartureMinutes;
}

function loadStartMinutes(schoolDepartureMinutes, loadMinutes) {
  if (schoolDepartureMinutes == null) return null;
  return schoolDepartureMinutes - (loadMinutes || 0);
}

function trafficNoteFor(legs) {
  const liveCount = legs.filter((leg) => leg?.traffic === 'live').length;
  if (liveCount === legs.length) {
    return 'Drive times use Google Maps Compute Routes Pro with traffic at each departure.';
  }
  if (liveCount > 0) {
    return 'Departures that are still ahead use Compute Routes Pro with traffic. The others are typical driving times.';
  }
  return 'Drive times are typical driving times. Compute Routes Pro traffic is only available for a departure that is still in the future.';
}

function timeRow(id, label, date, minutes, key, detail) {
  return { id, label, ...stamp(date, minutes, key), detail };
}

function blankRow(id, label, detail) {
  return { id, label, at: null, time: '', detail };
}

const LEG_LABELS = {
  whole: 'Whole',
  to_only: 'To Only',
  return_only: 'Return Only',
};

function ticketShell(input, { warnings, legs, rows, steps }) {
  return {
    dateLabel: formatTripDate(input.date),
    leg: input.leg,
    legLabel: LEG_LABELS[input.leg] || LEG_LABELS.whole,
    yard: BUS_YARD,
    school: input.school,
    site: input.site,
    warnings,
    trafficNote: trafficNoteFor(legs),
    steps,
    rows,
  };
}

function clock(date, minutes, key) {
  return stamp(date, minutes, key).time;
}

function driveWords(leg) {
  const unit = leg.minutes === 1 ? 'minute' : 'minutes';
  const miles = formatMiles(leg.distanceMeters);
  const milesBit = miles ? ` and ${miles}` : '';
  const traffic = leg.traffic === 'live' ? 'with traffic' : 'using a typical drive time';
  return `${leg.minutes} ${unit}${milesBit}, ${traffic}`;
}

function step(title, time, text) {
  return { title, time: time || '', text: text.replace(/([ap]\.m\.)\./g, '$1') };
}

export function assembleFieldTripTicket(input, legs) {
  if (input.leg === 'to_only') return assembleToOnlyTicket(input, legs);
  if (input.leg === 'return_only') return assembleReturnOnlyTicket(input, legs);
  return assembleWholeTicket(input, legs);
}

function assembleWholeTicket(input, legs) {
  const key = tripKey(input.date);
  const siteOffset = siteLeaveMinutes(input);
  const loadStart = loadStartMinutes(input.schoolDepartureMinutes, input.loadMinutes);
  const yardDeparture = loadStart - legs.yardToSchool.minutes;
  const yardClockIn = yardDeparture - input.clockInLeadMinutes;
  const clockInPunch = punchMinutes(yardClockIn, input.roundClockIn);
  const siteArrival = input.schoolDepartureMinutes + legs.schoolToSite.minutes;
  const schoolReturn = siteOffset + legs.siteToSchool.minutes;
  const schoolUnload = schoolReturn + input.unloadMinutes;
  const yardReturn = schoolUnload + legs.schoolToYard.minutes;
  const clockOutRaw = yardReturn + input.postTripMinutes;
  const clockOutPunch = punchMinutes(clockOutRaw, input.roundClockOut);
  const schoolName = input.school.name;
  const warnings = [];
  if (siteOffset < siteArrival) {
    warnings.push('Leave Destination is before the bus is estimated to arrive. The return to school still starts from the Leave Destination time you entered.');
  }
  const departSchool = clock(input.date, input.schoolDepartureMinutes, key);
  const leaveBus = clock(input.date, yardDeparture, key);
  const clockInExact = clock(input.date, yardClockIn, key);
  const clockIn = clock(input.date, clockInPunch.minutes, key);
  const arriveTrip = clock(input.date, siteArrival, key);
  const leaveDestination = clock(input.date, siteOffset, key);
  const enteredLeave = clock(input.date, input.siteDepartureMinutes, key);
  const schoolArrivalTime = clock(input.date, schoolReturn, key);
  const unloadDone = clock(input.date, schoolUnload, key);
  const yardArrival = clock(input.date, yardReturn, key);
  const clockOutExact = clock(input.date, clockOutRaw, key);
  const clockOutTime = clock(input.date, clockOutPunch.minutes, key);
  const leaveSentence = input.siteDepartureDate && siteOffset !== input.siteDepartureMinutes
    ? `Leave Destination is ${leaveDestination}.`
    : siteOffset === input.siteDepartureMinutes
      ? `You entered ${enteredLeave}. The bus waits at ${input.site} until then.`
      : `You entered ${enteredLeave}. That clock is at or before Depart School, so it is the next morning. Leave Destination is ${leaveDestination}.`;
  const steps = [
    step('Depart School', departSchool, `You entered ${departSchool}. The students get on at ${schoolName} at that time.`),
    step('Leave Bus Garage', leaveBus, `Load and safety talk is ${input.loadMinutes} minutes, so the bus reaches ${schoolName} at ${clock(input.date, loadStart, key)}. Google Maps says the drive from the bus yard takes ${driveWords(legs.yardToSchool)}. Depart School Loaded at ${departSchool} minus that time and that drive is ${leaveBus}.`),
    step('Clock in Time', clockIn, punchSentence(input.clockInLeadMinutes
      ? `Pre-trip is ${input.clockInLeadMinutes} minutes. ${leaveBus} minus ${input.clockInLeadMinutes} minutes is ${clockInExact}.`
      : `Pre-trip is 0 minutes, so Clock in Time is the same as Leave Bus Garage, ${clockInExact}.`, input.date, yardClockIn, clockInPunch, key)),
    step('Arrive at Trip', arriveTrip, `Google Maps says the drive from ${schoolName} to ${input.site} takes ${driveWords(legs.schoolToSite)}. ${departSchool} plus that drive is ${arriveTrip}.`),
    step('Leave Destination', leaveDestination, leaveSentence),
    step('Back at the school', schoolArrivalTime, `Google Maps says the drive from ${input.site} back to ${schoolName} takes ${driveWords(legs.siteToSchool)}. ${leaveDestination} plus that drive is ${schoolArrivalTime}.`),
    step('Unload', unloadDone, input.unloadMinutes
      ? `School unload is ${input.unloadMinutes} minutes. ${schoolArrivalTime} plus ${input.unloadMinutes} minutes is ${unloadDone}. The bus heads for the yard then.`
      : `School unload is 0 minutes, so the bus heads for the yard at ${unloadDone}, as soon as it reaches the school.`),
    step('Back at the yard', yardArrival, `Google Maps says the drive from ${schoolName} to the bus yard takes ${driveWords(legs.schoolToYard)}. ${unloadDone} plus that drive is ${yardArrival}.`),
    step('Clock out', clockOutTime, punchSentence(input.postTripMinutes
      ? `Post-trip is ${input.postTripMinutes} minutes. ${yardArrival} plus ${input.postTripMinutes} minutes is ${clockOutExact}.`
      : `Post-trip is 0 minutes, so Clock out is the yard arrival, ${clockOutExact}.`, input.date, clockOutRaw, clockOutPunch, key)),
  ];
  return ticketShell(input, {
    warnings,
    legs: [legs.yardToSchool, legs.schoolToSite, legs.siteToSchool, legs.schoolToYard],
    steps,
    rows: [
      timeRow('yardClockIn', 'Clock in Time', input.date, clockInPunch.minutes, key, punchDetail(allotmentDetail(input.clockInLeadMinutes, 'before Leave Bus Garage', 'Same time as Leave Bus Garage'), clockInPunch.moved)),
      timeRow('yardDeparture', 'Leave Bus Garage', input.date, yardDeparture, key, driveDetail(legs.yardToSchool, 'the bus yard', schoolName)),
      timeRow('siteArrival', 'Arrive at Trip', input.date, siteArrival, key, driveDetail(legs.schoolToSite, schoolName, input.site)),
      timeRow('schoolDeparture', 'Depart School', input.date, input.schoolDepartureMinutes, key, 'Time the bus leaves the school with the students'),
      timeRow('siteDeparture', 'Leave Destination', input.date, siteOffset, key, 'Time the bus leaves the destination'),
      timeRow('clockOut', 'Clock out', input.date, clockOutPunch.minutes, key, punchDetail(`${driveDetail(legs.schoolToYard, schoolName, 'the bus yard')} after unloading. ${allotmentDetail(input.postTripMinutes, 'to post-trip', 'Clock out is the yard arrival')}.`, clockOutPunch.moved)),
    ],
  });
}

function assembleToOnlyTicket(input, legs) {
  const key = tripKey(input.date);
  const loadStart = loadStartMinutes(input.schoolDepartureMinutes, input.loadMinutes);
  const yardDeparture = loadStart - legs.yardToSchool.minutes;
  const yardClockIn = yardDeparture - input.clockInLeadMinutes;
  const clockInPunch = punchMinutes(yardClockIn, input.roundClockIn);
  const siteArrival = input.schoolDepartureMinutes + legs.schoolToSite.minutes;
  const leaveDestinationMinutes = siteArrival + TO_ONLY_TURNAROUND_MINUTES;
  const yardReturn = leaveDestinationMinutes + legs.siteToYard.minutes;
  const clockOutRaw = yardReturn + input.postTripMinutes;
  const clockOutPunch = punchMinutes(clockOutRaw, input.roundClockOut);
  const schoolName = input.school.name;
  const departSchool = clock(input.date, input.schoolDepartureMinutes, key);
  const leaveBus = clock(input.date, yardDeparture, key);
  const clockInExact = clock(input.date, yardClockIn, key);
  const clockIn = clock(input.date, clockInPunch.minutes, key);
  const arriveTrip = clock(input.date, siteArrival, key);
  const leaveDestination = clock(input.date, leaveDestinationMinutes, key);
  const yardArrival = clock(input.date, yardReturn, key);
  const clockOutExact = clock(input.date, clockOutRaw, key);
  const clockOutTime = clock(input.date, clockOutPunch.minutes, key);
  const steps = [
    step('Depart School', departSchool, `You entered ${departSchool}. The students get on at ${schoolName} at that time.`),
    step('Leave Bus Garage', leaveBus, `Load and safety talk is ${input.loadMinutes} minutes, so the bus reaches ${schoolName} at ${clock(input.date, loadStart, key)}. Google Maps says the drive from the bus yard takes ${driveWords(legs.yardToSchool)}. Depart School Loaded at ${departSchool} minus that time and that drive is ${leaveBus}.`),
    step('Clock in Time', clockIn, punchSentence(input.clockInLeadMinutes
      ? `Pre-trip is ${input.clockInLeadMinutes} minutes. ${leaveBus} minus ${input.clockInLeadMinutes} minutes is ${clockInExact}.`
      : `Pre-trip is 0 minutes, so Clock in Time is the same as Leave Bus Garage, ${clockInExact}.`, input.date, yardClockIn, clockInPunch, key)),
    step('Arrive at Trip', arriveTrip, `Google Maps says the drive from ${schoolName} to ${input.site} takes ${driveWords(legs.schoolToSite)}. ${departSchool} plus that drive is ${arriveTrip}.`),
    step('Leave Destination', leaveDestination, `To Only does not use a Leave Destination you type in. The bus waits 5 minutes after Arrive at Trip, then goes straight back to the yard. ${arriveTrip} plus 5 minutes is ${leaveDestination}. Another ticket brings the students home, so this bus does not return to ${schoolName}.`),
    step('Back at the yard', yardArrival, `Google Maps says the drive from ${input.site} to the bus yard takes ${driveWords(legs.siteToYard)}. ${leaveDestination} plus that drive is ${yardArrival}.`),
    step('Clock out', clockOutTime, punchSentence(input.postTripMinutes
      ? `Post-trip is ${input.postTripMinutes} minutes. ${yardArrival} plus ${input.postTripMinutes} minutes is ${clockOutExact}.`
      : `Post-trip is 0 minutes, so Clock out is the yard arrival, ${clockOutExact}.`, input.date, clockOutRaw, clockOutPunch, key)),
  ];
  return ticketShell(input, {
    warnings: [],
    legs: [legs.yardToSchool, legs.schoolToSite, legs.siteToYard],
    steps,
    rows: [
      timeRow('yardClockIn', 'Clock in Time', input.date, clockInPunch.minutes, key, punchDetail(allotmentDetail(input.clockInLeadMinutes, 'before Leave Bus Garage', 'Same time as Leave Bus Garage'), clockInPunch.moved)),
      timeRow('yardDeparture', 'Leave Bus Garage', input.date, yardDeparture, key, driveDetail(legs.yardToSchool, 'the bus yard', schoolName)),
      timeRow('siteArrival', 'Arrive at Trip', input.date, siteArrival, key, driveDetail(legs.schoolToSite, schoolName, input.site)),
      timeRow('schoolDeparture', 'Depart School', input.date, input.schoolDepartureMinutes, key, 'Time the bus leaves the school with the students'),
      timeRow('siteDeparture', 'Leave Destination', input.date, leaveDestinationMinutes, key, `Five minutes after Arrive at Trip, the bus goes straight back to the yard. ${driveDetail(legs.siteToYard, input.site, 'the bus yard')}.`),
      timeRow('clockOut', 'Clock out', input.date, clockOutPunch.minutes, key, punchDetail(allotmentDetail(input.postTripMinutes, 'to post-trip after the yard arrival', 'Clock out is the yard arrival'), clockOutPunch.moved)),
    ],
  });
}

function assembleReturnOnlyTicket(input, legs) {
  const key = tripKey(input.date);
  const arriveAtTrip = siteLeaveMinutes(input);
  const yardDeparture = arriveAtTrip - legs.yardToSite.minutes;
  const yardClockIn = yardDeparture - input.clockInLeadMinutes;
  const clockInPunch = punchMinutes(yardClockIn, input.roundClockIn);
  const schoolArrival = arriveAtTrip + legs.siteToSchool.minutes;
  const yardReturn = schoolArrival + input.unloadMinutes + legs.schoolToYard.minutes;
  const clockOutRaw = yardReturn + input.postTripMinutes;
  const clockOutPunch = punchMinutes(clockOutRaw, input.roundClockOut);
  const schoolName = input.school.name;
  const leaveDestination = clock(input.date, arriveAtTrip, key);
  const leaveBus = clock(input.date, yardDeparture, key);
  const clockInExact = clock(input.date, yardClockIn, key);
  const clockIn = clock(input.date, clockInPunch.minutes, key);
  const schoolArrivalTime = clock(input.date, schoolArrival, key);
  const unloadDone = clock(input.date, schoolArrival + input.unloadMinutes, key);
  const yardArrival = clock(input.date, yardReturn, key);
  const clockOutExact = clock(input.date, clockOutRaw, key);
  const clockOutTime = clock(input.date, clockOutPunch.minutes, key);
  const steps = [
    step('Leave Destination', leaveDestination, `You entered ${leaveDestination}. The bus goes straight to ${input.site} and leaves with the students at that time. Arrive at Trip is the same time. This trip does not pick the students up at ${schoolName}, so Depart School stays blank.`),
    step('Leave Bus Garage', leaveBus, `Google Maps says the drive from the bus yard to ${input.site} takes ${driveWords(legs.yardToSite)}. ${leaveDestination} minus that drive is ${leaveBus}.`),
    step('Clock in Time', clockIn, punchSentence(input.clockInLeadMinutes
      ? `Pre-trip is ${input.clockInLeadMinutes} minutes. ${leaveBus} minus ${input.clockInLeadMinutes} minutes is ${clockInExact}.`
      : `Pre-trip is 0 minutes, so Clock in Time is the same as Leave Bus Garage, ${clockInExact}.`, input.date, yardClockIn, clockInPunch, key)),
    step('Back at the school', schoolArrivalTime, `Google Maps says the drive from ${input.site} to ${schoolName} takes ${driveWords(legs.siteToSchool)}. ${leaveDestination} plus that drive is ${schoolArrivalTime}.`),
    step('Unload', unloadDone, input.unloadMinutes
      ? `School unload is ${input.unloadMinutes} minutes. ${schoolArrivalTime} plus ${input.unloadMinutes} minutes is ${unloadDone}. The bus heads for the yard then.`
      : `School unload is 0 minutes, so the bus heads for the yard at ${unloadDone}, as soon as it reaches the school.`),
    step('Back at the yard', yardArrival, `Google Maps says the drive from ${schoolName} to the bus yard takes ${driveWords(legs.schoolToYard)}. ${unloadDone} plus that drive is ${yardArrival}.`),
    step('Clock out', clockOutTime, punchSentence(input.postTripMinutes
      ? `Post-trip is ${input.postTripMinutes} minutes. ${yardArrival} plus ${input.postTripMinutes} minutes is ${clockOutExact}.`
      : `Post-trip is 0 minutes, so Clock out is the yard arrival, ${clockOutExact}.`, input.date, clockOutRaw, clockOutPunch, key)),
  ];
  return ticketShell(input, {
    warnings: [],
    legs: [legs.yardToSite, legs.siteToSchool, legs.schoolToYard],
    steps,
    rows: [
      timeRow('yardClockIn', 'Clock in Time', input.date, clockInPunch.minutes, key, punchDetail(allotmentDetail(input.clockInLeadMinutes, 'to pre-trip before Leave Bus Garage', 'Same time as Leave Bus Garage'), clockInPunch.moved)),
      timeRow('yardDeparture', 'Leave Bus Garage', input.date, yardDeparture, key, driveDetail(legs.yardToSite, 'the bus yard', input.site)),
      timeRow('siteArrival', 'Arrive at Trip', input.date, arriveAtTrip, key, 'The bus goes straight to the destination and leaves with the students'),
      blankRow('schoolDeparture', 'Depart School', 'Return Only does not pick the students up at the school'),
      timeRow('siteDeparture', 'Leave Destination', input.date, arriveAtTrip, key, driveDetail(legs.siteToSchool, input.site, schoolName)),
      timeRow('clockOut', 'Clock out', input.date, clockOutPunch.minutes, key, punchDetail(`${driveDetail(legs.schoolToYard, schoolName, 'the bus yard')} after unloading. ${allotmentDetail(input.postTripMinutes, 'to post-trip', 'Clock out is the yard arrival')}.`, clockOutPunch.moved)),
    ],
  });
}

function blankStop(detail) {
  return { time: '', detail, prompt: detail, ready: false, link: '' };
}

// A calculator is offered once the typed fields for that clock are present.
// The drive itself can still be on its way; pressing the button waits for it.
function armCalculators(stops, input) {
  const school = Boolean(input.school);
  const site = Boolean(input.site);
  const schoolDep = input.schoolDepartureMinutes != null;
  const siteDep = input.siteDepartureMinutes != null;
  const returning = input.leg === 'return_only';
  const toOnly = input.leg === 'to_only';
  const outbound = school && schoolDep;
  const bothTimes = school && site && schoolDep && siteDep;
  const home = returning ? school && site && siteDep : (toOnly ? school && site && schoolDep : bothTimes);
  const ready = {
    pretrip: returning ? site && siteDep : outbound,
    yardDepart: returning ? site && siteDep : outbound,
    schoolArrive: !returning && outbound,
    schoolDepartFull: false,
    destinationArrive: returning ? site && siteDep : school && site && schoolDep,
    destinationDepart: toOnly && school && site && schoolDep,
    schoolReturn: !toOnly && (returning ? school && site && siteDep : bothTimes),
    schoolDepartEmpty: !toOnly && (returning ? school && site && siteDep : bothTimes),
    yardArrive: home,
    clockOut: home,
  };
  const needSchool = 'Enter the school and Depart School Loaded.';
  const needReturn = 'Enter the destination and the time the bus leaves it.';
  const needBoth = 'Enter the school, the destination, and both departure times.';
  const needDrop = 'Enter the school, the destination, and Depart School Loaded.';
  const prompts = {
    pretrip: returning ? needReturn : needSchool,
    yardDepart: returning ? needReturn : needSchool,
    schoolArrive: needSchool,
    schoolDepartFull: schoolDep ? 'The students are on the bus.' : 'Enter the time the bus leaves the school loaded.',
    destinationArrive: returning ? needReturn : needDrop,
    destinationDepart: toOnly ? needDrop : 'Enter the time the bus leaves the destination.',
    schoolReturn: returning ? 'Enter the school, the destination, and the time the bus leaves it.' : needBoth,
    schoolDepartEmpty: returning ? 'Enter the school, the destination, and the time the bus leaves it.' : needBoth,
    yardArrive: toOnly ? needDrop : (returning ? 'Enter the school, the destination, and the time the bus leaves it.' : needBoth),
    clockOut: toOnly ? needDrop : (returning ? 'Enter the school, the destination, and the time the bus leaves it.' : needBoth),
  };
  for (const [id, stop] of Object.entries(stops)) {
    stop.ready = Boolean(input.date && ready[id]);
    stop.prompt = prompts[id] || stop.prompt || '';
  }
}

function cleanClockText(text) {
  return String(text || '').replace(/([ap]\.m\.)\./g, '$1');
}

function filledStop(time, detail) {
  return { time: time || '', detail: cleanClockText(detail), prompt: '', ready: false, link: '' };
}

function driveSentence(leg, from, to) {
  return `The drive from ${from} to ${to} takes ${driveWords(leg)}.`;
}

function driveLink(leg, fallback) {
  if (!leg || !Number.isFinite(leg.minutes)) return fallback;
  const miles = formatMiles(leg.distanceMeters);
  return miles ? `${leg.minutes} min · ${miles}` : `${leg.minutes} min`;
}

function wholeReady(input, drives) {
  return Boolean(
    input.date && input.school && input.site
    && input.schoolDepartureMinutes != null && input.siteDepartureMinutes != null
    && drives.yardToSchool && drives.schoolToSite && drives.siteToSchool && drives.schoolToYard
  );
}

function toOnlyReady(input, drives) {
  return Boolean(
    input.date && input.school && input.site && input.schoolDepartureMinutes != null
    && drives.yardToSchool && drives.schoolToSite && drives.siteToYard
  );
}

function returnReady(input, drives) {
  return Boolean(
    input.date && input.school && input.site && input.siteDepartureMinutes != null
    && drives.yardToSite && drives.siteToSchool && drives.schoolToYard
  );
}

// Turns the drives we have so far into the clocks drawn on the flowchart.
// Boxes that still need a place or a time keep a short prompt instead of a clock.
export function flowSnapshot(input, drives = {}) {
  const schoolName = input.school?.name || 'the school';
  const siteName = input.site || 'the destination';
  const date = input.date;
  const key = date ? tripKey(date) : '';
  const say = (minutes) => (date && minutes != null ? clock(date, minutes, key) : '');
  const departSchool = input.leg === 'return_only' ? null : input.schoolDepartureMinutes;
  const stops = {
    pretrip: blankStop('Clock in appears once the yard departure is known.'),
    yardDepart: blankStop('The yard departure appears once the next stop has a time.'),
    schoolArrive: blankStop(input.school ? `Heading for ${schoolName}.` : 'Choose the school.'),
    schoolDepartFull: filledStop('', departSchool != null ? 'The students are on the bus.' : 'Enter the time the bus leaves the school loaded.'),
    destinationArrive: blankStop(input.site ? `Heading for ${siteName}.` : 'Enter the destination.'),
    destinationDepart: blankStop(input.leg === 'to_only' ? 'Five minutes after arrival, this bus heads for the yard.' : 'Enter the time the bus leaves the destination.'),
    schoolReturn: blankStop('The ride back to the school appears once the destination departure is known.'),
    schoolDepartEmpty: blankStop('Unload, then head for the yard.'),
    yardArrive: blankStop('The yard arrival appears once the last drive is known. Post-trip starts then.'),
    clockOut: blankStop('Clock out is the yard arrival plus post-trip.'),
  };
  const warnings = [];

  let yardDeparture = null;
  let siteArrival = null;
  let leaveDestination = null;
  let schoolReturn = null;

  if (input.leg === 'return_only') {
    leaveDestination = siteLeaveMinutes(input);
    if (leaveDestination != null && drives.yardToSite) yardDeparture = leaveDestination - drives.yardToSite.minutes;
    if (leaveDestination != null) {
      stops.destinationArrive = filledStop(
        say(leaveDestination),
        drives.yardToSite
          ? `The bus arrives at ${siteName} in time to leave at ${say(leaveDestination)}. ${driveSentence(drives.yardToSite, 'the bus yard', siteName)}`
          : `The bus leaves ${siteName} at ${say(leaveDestination)}. The drive from the yard is still being checked.`
      );
      stops.destinationDepart = filledStop('', `The students get on at ${siteName} at ${say(leaveDestination)}.`);
    }
    if (leaveDestination != null && drives.siteToSchool) {
      schoolReturn = leaveDestination + drives.siteToSchool.minutes;
      stops.schoolReturn = filledStop(
        say(schoolReturn),
        `${driveSentence(drives.siteToSchool, siteName, schoolName)} ${say(leaveDestination)} plus that drive is ${say(schoolReturn)}.`
      );
    }
  } else {
    const loadStart = loadStartMinutes(departSchool, input.loadMinutes);
    if (loadStart != null && drives.yardToSchool) yardDeparture = loadStart - drives.yardToSchool.minutes;
    if (departSchool != null && drives.schoolToSite) siteArrival = departSchool + drives.schoolToSite.minutes;
    if (drives.schoolToSite && siteArrival == null) {
      stops.destinationArrive = filledStop(
        `${drives.schoolToSite.minutes} min`,
        `The drive from ${schoolName} to ${siteName} is about ${driveWords(drives.schoolToSite)}. The arrival clock appears when Depart School Loaded is filled in.`
      );
    } else if (siteArrival != null) {
      stops.destinationArrive = filledStop(
        say(siteArrival),
        `${driveSentence(drives.schoolToSite, schoolName, siteName)} ${say(departSchool)} plus that drive is ${say(siteArrival)}.`
      );
    }
    if (loadStart != null) {
      const loaded = say(departSchool);
      const started = say(loadStart);
      const loadSentence = input.loadMinutes
        ? `Load and safety talk is ${input.loadMinutes} minutes. ${loaded} minus ${input.loadMinutes} minutes is ${started}.`
        : `Load and safety talk is 0 minutes, so it starts at ${started}, when the bus leaves loaded.`;
      stops.schoolArrive = filledStop(started, loadSentence);
    }
    if (input.leg === 'to_only') {
      if (siteArrival != null) {
        leaveDestination = siteArrival + TO_ONLY_TURNAROUND_MINUTES;
        stops.destinationDepart = filledStop(
          say(leaveDestination),
          `To Only waits 5 minutes, then goes straight back to the yard. ${say(siteArrival)} plus 5 minutes is ${say(leaveDestination)}. Another ticket brings the students home.`
        );
      }
    } else if (departSchool != null && input.siteDepartureMinutes != null) {
      leaveDestination = siteLeaveMinutes(input);
      const entered = say(input.siteDepartureMinutes);
      const shifted = leaveDestination !== input.siteDepartureMinutes;
      const leaveText = input.siteDepartureDate && shifted
        ? `Leave destination is ${say(leaveDestination)}.`
        : shifted
          ? `You entered ${entered}. That is at or before the school departure, so it is the next morning. Leave destination is ${say(leaveDestination)}.`
          : `The bus waits at ${siteName} until ${entered}.`;
      stops.destinationDepart = filledStop(shifted ? say(leaveDestination) : '', leaveText);
      if (siteArrival != null && leaveDestination < siteArrival) {
        warnings.push('Leave Destination is before the bus is estimated to arrive. The return to school still starts from the Leave Destination time you entered.');
      }
      if (drives.siteToSchool) {
        schoolReturn = leaveDestination + drives.siteToSchool.minutes;
        stops.schoolReturn = filledStop(
          say(schoolReturn),
          `${driveSentence(drives.siteToSchool, siteName, schoolName)} ${say(leaveDestination)} plus that drive is ${say(schoolReturn)}.`
        );
      }
    }
  }

  const clockInRaw = yardDeparture == null ? null : yardDeparture - input.clockInLeadMinutes;
  const clockInPunch = clockInRaw == null ? null : punchMinutes(clockInRaw, input.roundClockIn);
  if (yardDeparture != null) {
    const yardDrive = input.leg === 'return_only' ? drives.yardToSite : drives.yardToSchool;
    const toward = input.leg === 'return_only' ? siteName : schoolName;
    const yardSentence = input.leg === 'return_only'
      ? `${driveSentence(yardDrive, 'the bus yard', toward)} ${say(leaveDestination)} minus that drive is ${say(yardDeparture)}.`
      : `${driveSentence(yardDrive, 'the bus yard', toward)} Depart School Loaded is ${say(departSchool)}. Subtracting ${input.loadMinutes} minutes of load and safety talk and that drive is ${say(yardDeparture)}.`;
    stops.yardDepart = filledStop(say(yardDeparture), yardSentence);
    const exact = say(clockInRaw);
    const leadSentence = input.clockInLeadMinutes
      ? `Pre-trip is ${input.clockInLeadMinutes} minutes. ${say(yardDeparture)} minus ${input.clockInLeadMinutes} minutes is ${exact}.`
      : `Pre-trip is 0 minutes, so clock in is the same as the yard departure, ${exact}.`;
    stops.pretrip = filledStop(say(clockInPunch.minutes), punchSentence(leadSentence, date, clockInRaw, clockInPunch, key));
  }

  let unloadDone = null;
  if (input.leg !== 'to_only' && schoolReturn != null) {
    unloadDone = schoolReturn + input.unloadMinutes;
    const unloadSentence = input.unloadMinutes
      ? `School unload is ${input.unloadMinutes} minutes. ${say(schoolReturn)} plus ${input.unloadMinutes} minutes is ${say(unloadDone)}. The bus is empty and heads for the yard.`
      : `School unload is 0 minutes, so the bus heads for the yard at ${say(unloadDone)}.`;
    stops.schoolDepartEmpty = filledStop(say(unloadDone), unloadSentence);
  }

  let yardReturn = null;
  if (input.leg === 'to_only' && leaveDestination != null && drives.siteToYard) {
    yardReturn = leaveDestination + drives.siteToYard.minutes;
    stops.yardArrive = filledStop(
      say(yardReturn),
      `${driveSentence(drives.siteToYard, siteName, 'the bus yard')} ${say(leaveDestination)} plus that drive is ${say(yardReturn)}. Post-trip starts now.`
    );
  } else if (input.leg !== 'to_only' && unloadDone != null && drives.schoolToYard) {
    yardReturn = unloadDone + drives.schoolToYard.minutes;
    stops.yardArrive = filledStop(
      say(yardReturn),
      `${driveSentence(drives.schoolToYard, schoolName, 'the bus yard')} ${say(unloadDone)} plus that drive is ${say(yardReturn)}. Post-trip starts now.`
    );
  }

  let clockOutAt = '';
  let clockInAt = '';
  if (yardReturn != null && date) {
    const clockOutRaw = yardReturn + input.postTripMinutes;
    const clockOutPunch = punchMinutes(clockOutRaw, input.roundClockOut);
    const exact = say(clockOutRaw);
    const postSentence = input.postTripMinutes
      ? `Post-trip is ${input.postTripMinutes} minutes. ${say(yardReturn)} plus ${input.postTripMinutes} minutes is ${exact}.`
      : `Post-trip is 0 minutes, so clock out is the yard arrival, ${exact}.`;
    let detail = punchSentence(postSentence, date, clockOutRaw, clockOutPunch, key);
    if (clockInPunch) {
      clockInAt = stamp(date, clockInPunch.minutes, key).at;
      clockOutAt = stamp(date, clockOutPunch.minutes, key).at;
      const total = estimatedTotalLabel(clockInAt, clockOutAt);
      if (total) detail = `${detail} Estimated total time is ${total}.`;
    }
    stops.clockOut = filledStop(say(clockOutPunch.minutes), detail);
  }

  const lead = input.clockInLeadMinutes;
  const unload = input.unloadMinutes;
  const post = input.postTripMinutes;
  stops.pretrip.link = lead ? `${lead} min pre-trip` : 'Leave the yard';
  stops.yardDepart.link = input.leg === 'return_only'
    ? driveLink(drives.yardToSite, 'To the destination')
    : driveLink(drives.yardToSchool, 'To the school');
  stops.schoolArrive.link = 'Students board';
  stops.schoolDepartFull.link = driveLink(drives.schoolToSite, 'To the destination');
  stops.destinationArrive.link = input.leg === 'to_only' ? '5 min turnaround' : 'At the destination';
  stops.destinationDepart.link = input.leg === 'to_only'
    ? driveLink(drives.siteToYard, 'Back to the yard')
    : driveLink(drives.siteToSchool, 'Back to the school');
  stops.schoolReturn.link = unload ? `${unload} min unload` : 'Head for the yard';
  stops.schoolDepartEmpty.link = driveLink(drives.schoolToYard, 'Back to the yard');
  stops.yardArrive.link = post ? `${post} min post-trip` : 'Clock out';
  stops.clockOut.link = '';
  armCalculators(stops, input);

  let ticket = null;
  const ready = input.leg === 'to_only'
    ? toOnlyReady(input, drives)
    : input.leg === 'return_only'
      ? returnReady(input, drives)
      : wholeReady(input, drives);
  if (ready) {
    ticket = assembleFieldTripTicket(input, drives);
    for (const warning of ticket.warnings || []) {
      if (!warnings.includes(warning)) warnings.push(warning);
    }
  }

  return { stops, warnings, ticket, clockInAt, clockOutAt };
}
