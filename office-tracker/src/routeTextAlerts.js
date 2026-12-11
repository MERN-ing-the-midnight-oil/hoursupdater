// Route text alerts. The phone belongs to a driver. The assignment list
// says which route and bus that driver has. An absence texts the driver on
// that route. A bus that is out of service texts the driver on that bus.

const BRAND = 'MeepleUp, LLC';

function clean(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function token(value) {
  return clean(value).toLowerCase();
}

function busToken(value) {
  return token(value).replace(/^0+(?=\d)/, '');
}

function routeNumber(value) {
  const text = clean(value);
  const match = text.match(/(\d+[A-Za-z]?)/);
  return match ? match[1] : text;
}

export function riderInitials(name) {
  const text = clean(name);
  const dotted = text.match(/^([A-Za-z])\s*\.?\s*([A-Za-z])\s*\.?$/);
  if (dotted) return `${dotted[1].toUpperCase()}.${dotted[2].toUpperCase()}.`;
  const parts = text.split(' ').filter(Boolean);
  if (!parts.length) return '';
  const first = parts[0][0] || '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] || '' : '';
  if (!last) return `${first.toUpperCase()}.`;
  return `${first.toUpperCase()}.${last.toUpperCase()}.`;
}

export function absenceAlertText({ route, portion, rider } = {}) {
  const number = routeNumber(route);
  const run = clean(portion).toUpperCase();
  const initials = riderInitials(rider);
  if (!number || !run || !initials) return '';
  return `${BRAND}: RT ${number} ${run} ${initials} NOT RIDING`;
}

// Absent-student texts can go out when the absence is saved, or wait for the
// route's clock-in. Out-of-service texts still go out when the bus is marked.
export const DEFAULT_TEXT_ALERT_SETTINGS = Object.freeze({
  absentAtClockIn: false,
});

export function normalizeTextAlertSettings(saved) {
  return {
    absentAtClockIn:
      saved?.absentAtClockIn == null ? DEFAULT_TEXT_ALERT_SETTINGS.absentAtClockIn : Boolean(saved.absentAtClockIn),
  };
}

function runKey(value) {
  const text = token(value);
  if (text.startsWith('mid')) return 'mid';
  if (text.startsWith('am')) return 'am';
  if (text.startsWith('pm')) return 'pm';
  return text;
}

function clockMinutes(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const minutes = Math.round(value);
    if (minutes < 0 || minutes >= 24 * 60) return null;
    return minutes;
  }
  const text = clean(value).toUpperCase();
  const match = text.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  if (minute > 59 || hour > 23) return null;
  if (/\bPM\b/.test(text) && hour < 12) hour += 12;
  if (/\bAM\b/.test(text) && hour === 12) hour = 0;
  if (hour > 23) return null;
  return hour * 60 + minute;
}

function formatClock(minutes) {
  const hour24 = Math.floor(minutes / 60);
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 || 12;
  return `${hour12}:${String(minutes % 60).padStart(2, '0')} ${suffix}`;
}

export function routeClockInMinutes(assignments, route, portion) {
  const key = token(routeNumber(route));
  const run = runKey(portion);
  if (!key || !run) return null;
  const row = (assignments || []).find(
    (item) => token(routeNumber(item?.route)) === key && runKey(item?.run) === run && clockMinutes(item?.clockIn) != null
  );
  return row ? clockMinutes(row.clockIn) : null;
}

export function absenceReminderKey({ route, portion, rider, date } = {}) {
  return [
    'absence-reminder',
    token(routeNumber(route)),
    runKey(portion),
    token(rider),
    clean(date),
  ].join('|');
}

function reminderItem({ route, portion, rider, date }) {
  return {
    id: absenceReminderKey({ route, portion, rider, date }),
    rider: clean(rider),
    route: clean(route),
    portion: clean(portion).toUpperCase(),
    date: clean(date),
  };
}

// A reminder for today goes out once that route's clock-in has arrived.
// A later day waits. No clock-in on file goes out now, so the driver is not left without a text.
export function planAbsenceReminders({
  rider,
  posts,
  assignments,
  today,
  nowMinutes,
  pending,
} = {}) {
  const day = clean(today);
  const now = Number(nowMinutes);
  const held = (Array.isArray(pending) ? pending : []).map((item) => ({ ...item }));
  const heldIds = new Set(held.map((item) => item.id));
  const sendNow = [];
  const notes = [];
  for (const post of posts || []) {
    const date = clean(post?.date);
    const route = clean(post?.route);
    if (!date || !route || date < day) continue;
    for (const portion of post?.portions || []) {
      const item = reminderItem({ route, portion, rider, date });
      if (!item.portion || heldIds.has(item.id)) continue;
      const clock = routeClockInMinutes(assignments, route, portion);
      const ready = date === day && (clock == null || (Number.isFinite(now) && now >= clock));
      if (ready) {
        sendNow.push({ route, portions: [item.portion], date });
        if (clock == null) {
          notes.push(`Route ${routeNumber(route)} ${item.portion} has no clock-in, so the reminder goes out now.`);
        }
        continue;
      }
      held.push(item);
      heldIds.add(item.id);
      const when = clock == null ? 'clock-in' : formatClock(clock);
      notes.push(
        date === day
          ? `Route ${routeNumber(route)} ${item.portion} reminder waits until ${when}.`
          : `Route ${routeNumber(route)} ${item.portion} reminder waits until clock-in on ${date}.`
      );
    }
  }
  return { sendNow, pending: held, notes };
}

export function dueAbsenceReminders(pending, { today, nowMinutes, assignments } = {}) {
  const day = clean(today);
  const now = Number(nowMinutes);
  const due = [];
  const waiting = [];
  for (const item of pending || []) {
    const date = clean(item?.date);
    if (!date || date < day) continue;
    if (date > day) {
      waiting.push(item);
      continue;
    }
    const clock = routeClockInMinutes(assignments, item?.route, item?.portion);
    if (clock == null || (Number.isFinite(now) && now >= clock)) due.push(item);
    else waiting.push(item);
  }
  return { due, waiting };
}

export function absenceReminderLabel(item, assignments, today) {
  const route = routeNumber(item?.route);
  const portion = clean(item?.portion).toUpperCase();
  const rider = clean(item?.rider);
  const date = clean(item?.date);
  const clock = routeClockInMinutes(assignments, item?.route, portion);
  let when = 'clock-in';
  if (date && date !== clean(today)) when = `clock-in on ${date}`;
  else if (clock != null) when = formatClock(clock);
  return `${rider} · Route ${route} ${portion} · ${when}`;
}

export function outOfServiceAlertText(bus) {
  const number = clean(bus);
  if (!number) return '';
  return `${BRAND}: B ${number} OUT OF SERVICE`;
}

export function phoneDigits(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) return digits.slice(1);
  return digits;
}

function postedDrivers(assignments) {
  const names = [];
  for (const row of assignments || []) {
    const driver = clean(row?.driver);
    if (!driver || names.some((name) => token(name) === token(driver))) continue;
    names.push(driver);
  }
  return names;
}

function firstName(value) {
  return token(value).split(' ')[0] || '';
}

// The name the driver types has to be one person on the assignment list.
// "Rhys" matches the one Rhys. "David" does not choose between David B and David S.
export function matchPostedDriver(assignments, typedName) {
  const typed = token(typedName);
  if (!typed) return '';
  const drivers = postedDrivers(assignments);
  const exact = drivers.filter((name) => token(name) === typed);
  if (exact.length === 1) return exact[0];
  const first = typed.split(' ')[0];
  const byFirst = drivers.filter((name) => firstName(name) === first);
  if (byFirst.length === 1 && (typed === first || typed.startsWith(`${first} `))) return byFirst[0];
  return '';
}

export function normalizeOptIn(entry, assignments) {
  const driver = matchPostedDriver(assignments, entry?.driver);
  const phone = phoneDigits(entry?.phone);
  if (!driver) {
    throw new Error('That name is not on the transportation staff list. Use the published name, such as Rhys Smoker.');
  }
  if (phone.length !== 10) throw new Error('Enter a 10-digit mobile number.');
  return {
    driver,
    phone,
    signedUpAt: clean(entry?.signedUpAt) || new Date().toISOString(),
  };
}

export function optInForDriver(optIns, driverName, assignments) {
  const posted = matchPostedDriver(assignments, driverName) || clean(driverName);
  if (!posted) return null;
  const exact = (optIns || []).find((row) => token(row?.driver) === token(posted));
  if (exact) return exact;
  const wanted = firstName(posted);
  const sameFirst = postedDrivers(assignments).filter((name) => firstName(name) === wanted);
  if (sameFirst.length !== 1) return null;
  return (optIns || []).find((row) => firstName(row?.driver) === wanted) || null;
}

function assignmentForRoute(assignments, route) {
  const key = token(routeNumber(route));
  return (
    (assignments || []).find((row) => token(routeNumber(row?.route)) === key && clean(row?.driver)) || null
  );
}

function assignmentsForBus(assignments, bus) {
  const key = busToken(bus);
  const seen = new Set();
  const found = [];
  for (const row of assignments || []) {
    if (!key || busToken(row?.bus) !== key) continue;
    const driver = clean(row?.driver);
    if (!driver || seen.has(token(driver))) continue;
    seen.add(token(driver));
    found.push(row);
  }
  return found;
}

export function alertsForAbsence({ rider, route, portions, date, dates } = {}, assignments, optIns) {
  const row = assignmentForRoute(assignments, route);
  const number = routeNumber(route);
  if (!row) return { messages: [], reason: `Route ${number} has no posted driver.` };
  const opt = optInForDriver(optIns, row.driver, assignments);
  if (!opt) {
    return { messages: [], reason: `${row.driver} on route ${number} has not signed up for texts.` };
  }
  const days = [
    ...new Set(
      [...(Array.isArray(dates) ? dates : []), date].map((value) => clean(value)).filter(Boolean)
    ),
  ].sort();
  const who = token(rider);
  const messages = [];
  for (const portion of portions || []) {
    const body = absenceAlertText({ route: row.route || number, portion, rider });
    if (!body) continue;
    const id = `absence|${token(routeNumber(row.route))}|${token(portion)}|${who}|${opt.phone}`;
    messages.push({
      id: days.length ? `${id}|${days.join(',')}` : id,
      driver: row.driver,
      phone: opt.phone,
      route: routeNumber(row.route),
      body,
    });
  }
  return { messages, reason: messages.length ? '' : 'That absence has no text.' };
}

export function alertsForOutOfService(bus, assignments, optIns, date = '') {
  const number = clean(bus);
  const day = clean(date);
  const rows = assignmentsForBus(assignments, number);
  if (!rows.length) return { messages: [], reason: `Bus ${number} is not on a posted route.` };
  const messages = [];
  const skipped = [];
  for (const row of rows) {
    const opt = optInForDriver(optIns, row.driver, assignments);
    if (!opt) {
      skipped.push(row.driver);
      continue;
    }
    messages.push({
      id: day ? `oos|${busToken(row.bus)}|${opt.phone}|${day}` : `oos|${busToken(row.bus)}|${opt.phone}`,
      driver: row.driver,
      phone: opt.phone,
      route: routeNumber(row.route),
      body: outOfServiceAlertText(row.bus || number),
    });
  }
  const reason = skipped.length
    ? `${skipped.join(', ')} ${skipped.length === 1 ? 'has' : 'have'} not signed up for texts.`
    : '';
  return { messages, reason };
}

export function freshAlerts(sentIds, messages) {
  const sent = new Set(sentIds || []);
  return (messages || []).filter((message) => message?.id && !sent.has(message.id));
}

export function rememberAlerts(sentIds, messages) {
  const sent = new Set(sentIds || []);
  for (const message of messages || []) {
    if (message?.id) sent.add(message.id);
  }
  return [...sent];
}
