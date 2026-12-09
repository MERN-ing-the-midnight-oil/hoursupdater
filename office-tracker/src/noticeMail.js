import {
  formatClockAmPm,
  formatDurationLabel,
  splitSegmentRange,
} from '../../employee-tracker/src/clockTimes.js';
import { prettyDate } from './historyMarkup.js';

export const CHANGE_NOTICE_SENT_KEY = 'transportation-timechange.change-notice-sent.v1';

export const DEFAULT_DRIVER_NOTICE_SUBJECT = 'Clock-time notice for {{driver_name}}';

export const DEFAULT_DRIVER_NOTICE_BODY = 'Hi {{driver_name}},\n\n{{notices}}';

export const DEFAULT_OOS_NOTICE_SUBJECT = '{{driver_name}}: Bus {{usual_bus}} is out of service';

// Placeholders the out-of-service letter can use. `detail` is the definition shown in the editor.
export const OOS_NOTICE_FIELDS = [
  { key: 'driver_name', detail: 'The driver this letter is for.' },
  { key: 'usual_bus', detail: 'The bus marked out of service.' },
  { key: 'spare_bus', detail: 'The spare bus. A split day lists each spare.' },
  { key: 'spare_plan', detail: 'The sentence that says which spare covers the day.' },
  { key: 'route_name', detail: 'The route this bus runs.' },
  { key: 'date', detail: 'The day this notice is written.' },
  { key: 'covers', detail: 'How long the bus stays out: today, a number of days, or until further notice.' },
  { key: 'note', detail: 'The note typed on this form.' },
];

export const DEFAULT_OOS_NOTICE_BODY = `Hi {{driver_name}},

Bus {{usual_bus}} on route {{route_name}} is out of service as of {{date}}. {{spare_plan}}

{{note}}
`;

// The memorandum used as the email until another one is chosen.
export const DEFAULT_MEMORANDUM_ID = 'student-route-time';

// Email bodies an admin can choose. Add another object here to offer another memorandum.
// `label` is the choice on the settings page. `subject` and `body` are the usual template.
// The settings page lets each one be opened and edited. Placeholders:
export const DRIVER_MEMORANDA = [
  {
    id: 'student-route-time',
    label:
      'Route Time Changes due to added student(s) or loss of student(s) on or after October 1',
    subject:
      '{{driver_name}}: Route Time Changes due to added student(s) or loss of student(s) on or after October 1',
    body: `Action Required

MEMORANDUM

TO: {{driver_name}}

FROM: Rachel Hrutfiord, Transportation Director

DATE: {{date}}

SUBJECT: Route Time Changes due to added student(s) or loss of student(s) on or after October 1

Effective {{effective_date}} your route times (punch-in and punch-out time) will be: {{route_times}}.

John and Jamie will be tracking the number of days, so please just mark your timecard with the timecard code #1 each day. It is your responsibility to notify Rachel Hrutfiord, Transportation Director, if the student has not been on the bus for two weeks.

This is not yet contracted time so if the student is absent, you should clock out at your regularly contracted time. If you sign up for work on the daily/weekly boards, please include this time as part of your day.

If these route changes are a decrease in time of 15 minutes or less, you will receive an official notice of your reduced contract time and the date it will take effect. If the decrease is 30 minutes or more, you will receive notification of the effective date of change, which will be 15 days from the effective date as well as your options regarding this decrease.

Please sign and date this form as your acknowledgement of receipt of your new route time. Please return your completed form to Jamie and she will get you a copy for your records. Feel free to see me if you have any questions.

Driver Signature: ______________________________

Date: ______________________________
`,
  },
];

export function memorandumById(id) {
  const key = String(id ?? '').trim();
  return DRIVER_MEMORANDA.find((item) => item.id === key) || DRIVER_MEMORANDA[0];
}

function yesNo(value, fallback) {
  if (value === true || value === 'yes' || value === 'true') return true;
  if (value === false || value === 'no' || value === 'false') return false;
  return fallback;
}

function emailOrBlank(value) {
  const email = String(value ?? '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

// Wording saved for each memorandum. A blank or unchanged template stays on the usual text.
export function normalizeMemorandumTemplates(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const templates = {};
  for (const memo of DRIVER_MEMORANDA) {
    const saved = source[memo.id];
    if (!saved || typeof saved !== 'object') continue;
    const subject = String(saved.subject ?? '').trim();
    const body = String(saved.body ?? '').trim();
    const usualSubject = memo.subject.trim();
    const usualBody = memo.body.trim();
    const nextSubject = subject || usualSubject;
    const nextBody = body || usualBody;
    if (nextSubject === usualSubject && nextBody === usualBody) continue;
    templates[memo.id] = { subject: nextSubject, body: nextBody };
  }
  return templates;
}

// Subject and body for one memorandum, using a saved template when there is one.
export function memorandumTemplate(id, templates) {
  const memo = memorandumById(id);
  const saved = normalizeMemorandumTemplates(templates)[memo.id];
  return {
    ...memo,
    subject: saved?.subject || memo.subject,
    body: saved?.body || memo.body,
  };
}

// Which memorandum is the driver email, and whether the older clock-time
// notice is also downloaded as a PDF to attach.
export function normalizeDriverNotice(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const subject = String(source.subject ?? '').trim();
  const body = String(source.body ?? '').trim();
  return {
    memorandumId: memorandumById(source.memorandumId).id,
    memorandumTemplates: normalizeMemorandumTemplates(source.memorandumTemplates),
    attachTimeChangeNotice: yesNo(source.attachTimeChangeNotice, false),
    secretaryCc: emailOrBlank(source.secretaryCc),
    subject: subject || DEFAULT_DRIVER_NOTICE_SUBJECT,
    body: body || DEFAULT_DRIVER_NOTICE_BODY,
  };
}

// The secretary is copied unless that address is blank or already the driver.
export function noticeCcAddress(to, cc) {
  const copy = emailOrBlank(cc);
  const recipient = String(to || '').trim();
  if (!copy || copy.toLowerCase() === recipient.toLowerCase()) return '';
  return copy;
}

// Chrome navigates to an error page instead of opening Outlook when a mailto
// link is longer than this. The route-time memorandum is longer.
export const MAILTO_SAFE_LIMIT = 1800;

// Outlook shows a "+" in the letter when a space is written that way, so a
// space stays "%20".
function mailtoPart(value) {
  return encodeURIComponent(String(value ?? ''));
}

// mailto draft for one driver notice. A secretary address is the Cc line.
export function noticeMailto({ to, cc, subject, body }) {
  const parts = [];
  const copy = noticeCcAddress(to, cc);
  if (copy) parts.push(`cc=${mailtoPart(copy)}`);
  parts.push(`subject=${mailtoPart(subject)}`);
  parts.push(`body=${mailtoPart(body)}`);
  return `mailto:${mailtoPart(String(to || '').trim())}?${parts.join('&')}`;
}

// Outlook already shows To, the subject, and the date. Those repeated lines
// are left out of the draft so the instructions still fit in a mailto link.
export function compactMemorandumBody(body) {
  const kept = String(body ?? '')
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(
      (paragraph) =>
        paragraph &&
        !/^(Action Required|MEMORANDUM)$/.test(paragraph) &&
        !/^(TO|DATE|SUBJECT):/.test(paragraph)
    );
  return kept.length ? `${kept.join('\n\n')}\n` : '';
}

export function noticeMailFits(mail) {
  return noticeMailto(mail).length <= MAILTO_SAFE_LIMIT;
}

// A long name and all three runs, so the save warning counts a full letter.
const NOTICE_LENGTH_SAMPLE = {
  driverName: 'Mary-Elizabeth Montgomery',
  to: 'mary.elizabeth.montgomery@bellinghamschools.org',
  routeName: '142',
  row: {
    date: '2026-11-02',
    schedule: {
      AM: { clock_in: '6:15', clock_out: '8:30' },
      MIDDAY: { clock_in: '11:00', clock_out: '12:15' },
      PM: { clock_in: '14:10', clock_out: '16:40' },
    },
  },
  asOf: '2026-11-20',
};

// How long the Outlook link is for the letter that Save will send.
export function memorandumNoticeLength({ memorandumId, templates, secretaryCc } = {}) {
  const mail = memorandumMail({
    memorandumId,
    templates,
    driverName: NOTICE_LENGTH_SAMPLE.driverName,
    routeName: NOTICE_LENGTH_SAMPLE.routeName,
    row: NOTICE_LENGTH_SAMPLE.row,
    asOf: NOTICE_LENGTH_SAMPLE.asOf,
  });
  const length = noticeMailto({
    to: NOTICE_LENGTH_SAMPLE.to,
    cc: secretaryCc,
    subject: mail.subject,
    body: compactMemorandumBody(mail.body),
  }).length;
  return { length, limit: MAILTO_SAFE_LIMIT };
}

// The save confirmation. It always states the length, and warns when Outlook cannot open it.
export function memorandumSaveStatus({ length, limit = MAILTO_SAFE_LIMIT }) {
  const saved = `Driver time-change notice saved. This letter is ${length} characters.`;
  if (length <= limit) {
    return { kind: 'ok', message: `${saved} Outlook opens it up to ${limit}.` };
  }
  const over = length - limit;
  return {
    kind: 'warn',
    message: `${saved} That is ${over} over the ${limit} Outlook can open. Shorten the template and save again.`,
  };
}

export function noticeLetterFilename(driverName) {
  const compact = String(driverName ?? '').replace(/[^A-Za-z0-9]+/g, '');
  return `${compact || 'Driver'}-route-notice.eml`;
}

// Outlook opens this as an unsent draft, so the full memorandum can be the letter
// when a mailto link would be too long.
export function noticeLetterEml({ to, cc, subject, body }) {
  const header = [`To: ${String(to || '').trim()}`];
  const copy = noticeCcAddress(to, cc);
  if (copy) header.push(`Cc: ${copy}`);
  header.push(`Subject: ${String(subject ?? '').replace(/[\r\n]+/g, ' ').trim()}`);
  header.push('X-Unsent: 1');
  header.push('MIME-Version: 1.0');
  header.push('Content-Type: text/plain; charset=utf-8');
  header.push('Content-Transfer-Encoding: 8bit');
  const text = String(body ?? '').replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
  return `${header.join('\r\n')}\r\n\r\n${text}`;
}

const TYPE_FROM_STATUS = {
  became_contracted: 'contracted',
  bid_pending: 'bid',
  bump_eligible: 'bump',
};

const PHRASE = {
  contracted: 'automatically contracted',
  bid_eligible: 'up for bid',
  bid: 'posted for bid',
  bump: 'bump eligible',
};

function runLabel(segment) {
  if (segment === 'MIDDAY') return 'midday';
  if (segment === 'AM' || segment === 'PM') return segment;
  return 'clock-time';
}

export function routesPhrase(routeNames) {
  const names = routeNames.filter(Boolean);
  const noun = names.length === 1 ? 'route' : 'routes';
  return `${noun} ${names.join(', ')}`;
}

// A row that is already headed for bid, with a known bid date.
function upcomingBidType(contracted) {
  if (
    contracted?.status === 'predicted' &&
    contracted?.projected_outcome === 'BID_PENDING' &&
    contracted?.becomes_on
  ) {
    return 'bid_eligible';
  }
  return null;
}

export function noticeFromChange({ driverName, routeName, row }) {
  const type = upcomingBidType(row?.contracted) || TYPE_FROM_STATUS[row?.contracted?.status] || '';
  return {
    driverName,
    routeName,
    type,
    changeId: row?.change_id || row?.id || '',
    segment: row?.segment,
    establishedOn: row?.date,
    resolvedOn: row?.contracted?.becomes_on || null,
    phrase: PHRASE[type] || '',
    deltaLabel: row?.delta_label || '',
    statusLabel: row?.contracted?.label || '',
    previousTime: row?.previous_time || '',
    newTime: row?.new_time || '',
  };
}

// A missing change date is a blank, not a time. "from —" reads as a missing clock.
function changeIntro(notice) {
  const run = runLabel(notice.segment);
  const route = `Route ${notice.routeName}: the ${run} change`;
  if (!notice.establishedOn) return `${route}, date not recorded,`;
  return `${route} from ${prettyDate(notice.establishedOn)}`;
}

function lengthChangePhrase(beforeMinutes, afterMinutes) {
  if (typeof beforeMinutes !== 'number' || typeof afterMinutes !== 'number') return '';
  const delta = afterMinutes - beforeMinutes;
  if (delta === 0) return 'same length';
  const amount = formatDurationLabel(Math.abs(delta));
  return delta > 0 ? `${amount} longer` : `${amount} shorter`;
}

// The noticed run, with whether that span got longer or shorter.
// A row that covers more than one run has no single previous/new pair.
function noticedRunSentence(notice) {
  if (notice.segment !== 'AM' && notice.segment !== 'PM' && notice.segment !== 'MIDDAY') {
    return '';
  }
  const previousTime = formatClockAmPm(notice.previousTime);
  const newTime = formatClockAmPm(notice.newTime);
  if (!previousTime || !newTime || previousTime === newTime) return '';
  const direction = lengthChangePhrase(
    splitSegmentRange(notice.previousTime)?.duration_minutes,
    splitSegmentRange(notice.newTime)?.duration_minutes
  );
  const run = notice.segment === 'MIDDAY' ? 'Midday' : notice.segment;
  return ` ${run} changed from ${previousTime} to ${newTime}${direction ? `, ${direction}` : ''}.`;
}

export function formatNoticeLine(notice) {
  const route = changeIntro(notice);
  const shift = noticedRunSentence(notice);
  if (notice.type === 'bid_eligible' && notice.resolvedOn) {
    return `${route} will be up for bid on ${prettyDate(notice.resolvedOn)}.${shift}`;
  }
  if (notice.phrase && notice.resolvedOn) {
    return `${route} is ${notice.phrase} as of ${prettyDate(notice.resolvedOn)}.${shift}`;
  }
  if (notice.phrase) return `${route} is ${notice.phrase}.${shift}`;
  const previousTime = formatClockAmPm(notice.previousTime);
  const newTime = formatClockAmPm(notice.newTime);
  const times =
    previousTime && newTime ? `, ${previousTime} to ${newTime}` : '';
  const delta = notice.deltaLabel ? ` (${notice.deltaLabel})` : '';
  const status = notice.statusLabel ? ` ${notice.statusLabel}.` : '';
  return `${route}${times}${delta}.${status}`;
}

// The letter saved for an out-of-service bus. A blank template stays on the usual text.
export function normalizeOutOfServiceNotice(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const subject = String(source.subject ?? '').trim();
  const body = String(source.body ?? '').trim();
  return {
    subject: subject || DEFAULT_OOS_NOTICE_SUBJECT,
    body: body || DEFAULT_OOS_NOTICE_BODY,
  };
}

function scheduledCoversPhrase(periods) {
  if (!Array.isArray(periods) || !periods.length) return '';
  const bits = periods
    .map((period) => {
      const start = prettyDate(period?.start);
      if (!start) return '';
      if (period?.end === 'indefinitely') return `from ${start} until further notice`;
      if (period?.end === period?.start) return `on ${start}`;
      const end = prettyDate(period?.end);
      return end ? `from ${start} through ${end}` : '';
    })
    .filter(Boolean);
  if (!bits.length) return '';
  if (bits.length === 1) return bits[0];
  return `${bits.slice(0, -1).join(', ')} and ${bits.at(-1)}`;
}

export function outOfServiceCoversPhrase(covers, periods) {
  const scheduled = scheduledCoversPhrase(periods);
  if (scheduled) return scheduled;
  if (covers === 'indefinitely') return 'until further notice';
  if (covers === 'today') return 'for today only';
  const days = Number(covers);
  if (Number.isInteger(days) && days >= 1) return days === 1 ? 'for 1 day' : `for ${days} days`;
  return 'for today';
}

const OOS_PORTIONS = ['AM', 'MID', 'PM'];

function oosPortionMap(spares) {
  if (!spares || typeof spares !== 'object' || Array.isArray(spares)) return null;
  return {
    AM: String(spares.AM ?? '').trim(),
    MID: String(spares.MID ?? '').trim(),
    PM: String(spares.PM ?? '').trim(),
  };
}

function oosBusKey(bus) {
  return String(bus ?? '').trim().toLowerCase().replace(/^0+(?=\d)/, '');
}

const OOS_DAY = { AM: 'morning', MID: 'midday', PM: 'afternoon' };

function oosDayList(runs) {
  const words = runs.map((run) => OOS_DAY[run] || run);
  if (words.length <= 1) return words[0] || '';
  if (words.length === 2) return `${words[0]} and ${words[1]}`;
  return `${words.slice(0, -1).join(', ')}, and ${words.at(-1)}`;
}

function portionStaysOn(spare, usual) {
  const bus = oosBusKey(usual);
  return Boolean(bus) && oosBusKey(spare) === bus;
}

// One spare all day keeps the usual sentence. Mixed spares name each part of the day.
// A spare that is the usual bus is in service for that part, so the letter leaves it out.
export function outOfServiceSparePlan({ spareBus, spares, days, covers, periods, usualBus } = {}) {
  const phrase = outOfServiceCoversPhrase(covers, periods);
  const map = oosPortionMap(spares);
  const dayCount = days && typeof days === 'object' ? Object.keys(days).filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day)).length : 0;
  const dayNote = dayCount ? ' Some days use a different spare.' : '';
  const outRuns = map && usualBus ? OOS_PORTIONS.filter((run) => !portionStaysOn(map[run], usualBus)) : OOS_PORTIONS;
  if (map && usualBus && outRuns.length < OOS_PORTIONS.length) {
    const named = outRuns.filter((run) => map[run]);
    const empty = outRuns.filter((run) => !map[run]);
    const sameSpare = named.length > 0 && named.every((run) => oosBusKey(map[run]) === oosBusKey(map[named[0]]));
    let sentence = `No spare is assigned for ${oosDayList(outRuns)} ${phrase}.`;
    let listed = 'none';
    if (!outRuns.length) {
      sentence = `This bus stays in service ${phrase}.`;
      listed = '';
    } else if (!empty.length && sameSpare) {
      sentence = `Spare bus ${map[named[0]]} covers ${oosDayList(named)} ${phrase}.`;
      listed = named.length === 1 ? `${map[named[0]]} for ${oosDayList(named)}` : map[named[0]];
    } else if (named.length) {
      const bits = named.map((run) => `Spare bus ${map[run]} covers ${OOS_DAY[run]}.`);
      if (empty.length) bits.push(`No spare is assigned for ${oosDayList(empty)}.`);
      sentence = `${bits.join(' ')} This lasts ${phrase}.`;
      const compact = named.map((run) => `${map[run]} for ${OOS_DAY[run]}`);
      if (empty.length) compact.push(`none for ${oosDayList(empty)}`);
      listed = compact.length === 1 ? compact[0] : `${compact.slice(0, -1).join(', ')} and ${compact.at(-1)}`;
    }
    return { spareBus: listed, sparePlan: `${sentence}${dayNote}` };
  }
  const uniform = !map || OOS_PORTIONS.every((run) => oosBusKey(map[run]) === oosBusKey(map.AM));
  if (uniform) {
    const bus = map ? map.AM : String(spareBus || '').trim();
    const sentence = bus ? `Spare bus ${bus} covers it ${phrase}.` : `No spare is assigned ${phrase}.`;
    return { spareBus: bus, sparePlan: `${sentence}${dayNote}` };
  }
  const sentences = OOS_PORTIONS.map((run) => (map[run] ? `Spare bus ${map[run]} covers ${run}.` : `${run} has no spare.`));
  const compact = OOS_PORTIONS.map((run) => (map[run] ? `${map[run]} for ${run}` : `none for ${run}`));
  const listed = compact.length === 1 ? compact[0] : `${compact.slice(0, -1).join(', ')} and ${compact.at(-1)}`;
  return {
    spareBus: listed,
    sparePlan: `${sentences.join(' ')} This lasts ${phrase}.${dayNote}`,
  };
}

// The words each out-of-service placeholder becomes for one bus.
export function outOfServiceNoticeValues({
  driverName,
  usualBus,
  spareBus,
  spares,
  days,
  routeName,
  covers,
  periods,
  note,
  asOf,
} = {}) {
  const plan = outOfServiceSparePlan({ spareBus, spares, days, covers, periods, usualBus });
  return {
    driver_name: String(driverName || '').trim(),
    usual_bus: String(usualBus || '').trim(),
    spare_bus: plan.spareBus,
    spare_plan: plan.sparePlan,
    route_name: String(routeName || '').trim() || 'your route',
    date: prettyDate(asOf),
    covers: outOfServiceCoversPhrase(covers, periods),
    note: String(note || '').trim(),
  };
}

// The Outlook draft for the driver of a bus that was just marked out of service.
export function outOfServiceNoticeMail({
  subject,
  body,
  driverName,
  usualBus,
  spareBus,
  spares,
  days,
  routeName,
  covers,
  periods,
  note,
  asOf,
}) {
  const settings = normalizeOutOfServiceNotice({ subject, body });
  const values = outOfServiceNoticeValues({
    driverName,
    usualBus,
    spareBus,
    spares,
    days,
    routeName,
    covers,
    periods,
    note,
    asOf,
  });
  const text = fillNoticeTemplate(settings.body, values)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();
  return {
    subject: fillNoticeTemplate(settings.subject, values),
    body: `${text}\n`,
  };
}

// One filled letter per driver. A driver with no usable address is left out.
export function outOfServiceDriverMails(drivers, details = {}) {
  return (Array.isArray(drivers) ? drivers : []).flatMap((person) => {
    const driverName = String(person?.driverName || '').trim();
    const to = String(person?.email || '').trim();
    if (!driverName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return [];
    const mail = outOfServiceNoticeMail({
      ...details,
      driverName,
      routeName: person.route || details.routeName,
    });
    return [{ to, driverName, subject: mail.subject, body: mail.body }];
  });
}

export function outOfServiceLetterFilename(usualBus, driverName = '') {
  const compact = String(usualBus ?? '').replace(/[^A-Za-z0-9]+/g, '');
  const who = String(driverName ?? '').replace(/[^A-Za-z0-9]+/g, '');
  return `Bus${compact || 'Out'}${who ? `-${who}` : ''}-out-of-service.eml`;
}

export function fillNoticeTemplate(template, values) {
  return String(template ?? '').replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key] ?? '') : match
  );
}

function runClockText(schedule, segment) {
  const item = schedule?.[segment];
  if (!item?.clock_in || !item?.clock_out) return '';
  return formatClockAmPm(`${item.clock_in}-${item.clock_out}`);
}

function scheduleClockLines(schedule) {
  return [
    ['AM', 'AM'],
    ['MIDDAY', 'Midday'],
    ['PM', 'PM'],
  ]
    .map(([segment, label]) => {
      const times = runClockText(schedule, segment);
      return times ? `${label} ${times}` : '';
    })
    .filter(Boolean);
}

const HISTORY_RUNS = [
  ['AM', 'AM'],
  ['MIDDAY', 'Midday'],
  ['PM', 'PM'],
];

function runRange(item) {
  if (!item) return '';
  if (item.range) return String(item.range);
  if (item.clock_in && item.clock_out) return `${item.clock_in}-${item.clock_out}`;
  return '';
}

function runDuration(item) {
  if (typeof item?.duration_minutes === 'number') return item.duration_minutes;
  return splitSegmentRange(runRange(item))?.duration_minutes ?? null;
}

function describeRunChange(label, before, after) {
  const from = formatClockAmPm(runRange(before));
  const to = formatClockAmPm(runRange(after));
  if (from && to && from !== to) {
    const direction = lengthChangePhrase(runDuration(before), runDuration(after));
    return `${label} changed from ${from} to ${to}${direction ? `, ${direction}` : ''}.`;
  }
  if (!from && to) return `${label} was added at ${to}.`;
  if (from && !to) return `${label} was removed. It had been ${from}.`;
  return '';
}

// Every run that moved on this row. A saved row can change AM and PM together;
// the row's own previous/new pair is only the last run and hides the other.
function shiftsOnRow(beforeSchedule, row) {
  const fromSchedule = HISTORY_RUNS.map(([segment, label]) =>
    describeRunChange(label, beforeSchedule?.[segment], row.schedule?.[segment])
  ).filter(Boolean);
  if (fromSchedule.length) return fromSchedule;
  const from = row.previous?.range || row.previous_time || '';
  const to = row.next?.range || row.new_time || '';
  const shift = changeClockShift(row);
  if (!shift) return [];
  const direction = lengthChangePhrase(
    splitSegmentRange(from)?.duration_minutes,
    splitSegmentRange(to)?.duration_minutes
  );
  const run = row.segment === 'MIDDAY' ? 'Midday' : row.segment || 'Clock time';
  return [`${run} changed${shift}${direction ? `, ${direction}` : ''}.`];
}

function changeClockShift(row) {
  const from = formatClockAmPm(row.previous?.range || row.previous_time || '');
  const to = formatClockAmPm(row.next?.range || row.new_time || '');
  if (from && to) return ` from ${from} to ${to}`;
  if (to) return ` to ${to}`;
  return '';
}

// Original clock times, then each change to date, oldest first.
export function noticeHistoryText(routeName, history) {
  const rows = Array.isArray(history) ? history : [];
  const route = String(routeName || '').trim() || 'this route';
  const initial = rows.find((row) => row.kind === 'initial') || rows[0];
  const lines = [`Changes to date on route ${route}:`, ''];
  if (!initial) {
    lines.push('No clock times are recorded yet.');
    return lines.join('\n');
  }
  lines.push(`Original clock times, established ${prettyDate(initial.date)}:`);
  const clocks = scheduleClockLines(initial.schedule);
  lines.push(...(clocks.length ? clocks : ['No clock times are recorded.']));
  const changes = rows.filter((row) => row.kind === 'change');
  lines.push('');
  if (!changes.length) {
    lines.push('No clock-time changes yet.');
    return lines.join('\n');
  }
  let previousSchedule = initial.schedule;
  let previousChange = null;
  for (const row of changes) {
    const shifts = shiftsOnRow(previousSchedule, row);
    const note = String(row.note || '').trim();
    const when = row.date ? prettyDate(row.date) : 'Date not recorded';
    const sameDay =
      row.date && previousChange?.date && row.date === previousChange.date
        ? ', same day as the change above'
        : '';
    const heading = `${when}${sameDay}.`;
    if (shifts.length > 1) {
      lines.push(`${heading} These runs were entered together:`);
      lines.push(...shifts);
      if (note) lines.push(note);
    } else if (shifts.length === 1) {
      lines.push(`${heading} ${shifts[0]}${note ? ` ${note}` : ''}`);
    } else {
      lines.push(`${heading}${note ? ` ${note}` : ''}`);
    }
    lines.push('');
    if (row.schedule) previousSchedule = row.schedule;
    previousChange = row;
  }
  if (changes.length > 1 && changes.some((row) => !row.date)) {
    lines.push(
      'Each block is its own change. Runs in one block were entered together. Date not recorded means that date was left blank, so that change is not known to be the same day as any other.'
    );
  }
  return lines.join('\n');
}

// Punch-in and punch-out for each run on the schedule after this change.
export function routeTimesPhrase(routeName, schedule) {
  const parts = [
    ['AM', 'AM'],
    ['MIDDAY', 'Midday'],
    ['PM', 'PM'],
  ]
    .map(([segment, label]) => {
      const item = schedule?.[segment];
      if (!item?.clock_in || !item?.clock_out) return '';
      return `${label} punch-in ${formatClockAmPm(item.clock_in)}, punch-out ${formatClockAmPm(item.clock_out)}`;
    })
    .filter(Boolean);
  const route = String(routeName || '').trim();
  if (!parts.length) {
    return route ? `route ${route}, not recorded yet` : 'not recorded yet';
  }
  const listed = parts.join('; ');
  return route ? `route ${route}, ${listed}` : listed;
}

// The email opened from one clock-time change. The body is the chosen memorandum.
export function memorandumMail({ memorandumId, templates, driverName, routeName, row, asOf }) {
  const memo = memorandumTemplate(memorandumId, templates);
  const values = {
    driver_name: driverName,
    route_name: String(routeName || '').trim(),
    date: prettyDate(asOf),
    effective_date: prettyDate(row?.date),
    route_times: routeTimesPhrase(routeName, row?.schedule),
  };
  return {
    id: memo.id,
    subject: fillNoticeTemplate(memo.subject, values),
    body: `${fillNoticeTemplate(memo.body, values).trimEnd()}\n`,
  };
}

// The previous email, kept as the optional driver time-change notice PDF.
export function changeNoticeMail({ driverName, routeName, row, asOf, history, subject, body }) {
  const notice = noticeFromChange({ driverName, routeName, row });
  const settings = normalizeDriverNotice({ subject, body });
  const values = {
    driver_name: driverName,
    routes: routesPhrase([routeName]),
    notices: formatNoticeLine(notice),
    date: prettyDate(asOf || row?.date),
  };
  const story = noticeHistoryText(routeName, history);
  const opening = fillNoticeTemplate(settings.body, values).trimEnd();
  return {
    changeId: notice.changeId,
    subject: fillNoticeTemplate(settings.subject, values),
    body: `${opening}\n\n${story}\n`,
  };
}

// Email whose body is one route’s clock-time history.
export function routeHistoryMail({ driverName, routeName, history }) {
  const route = String(routeName || '').trim() || 'this route';
  return {
    subject: `Route clock-time history for route ${route}`,
    body: `Hi ${driverName},\n\n${noticeHistoryText(route, history)}\n`,
  };
}

// Calendar download for a route history email, named apart from a driver notice.
export function routeHistoryFilename(routeName) {
  const compact = String(routeName ?? '').replace(/[^A-Za-z0-9]+/g, '');
  return `Route${compact || 'History'}-clock-history.pdf`;
}

// Calendar download named like JohnSmith.pdf.
export function noticeCalendarFilename(driverName) {
  const compact = String(driverName ?? '').replace(/[^A-Za-z0-9]+/g, '');
  return `${compact || 'Driver'}.pdf`;
}

// Optional clock-time notice PDF, named apart from the calendar.
export function timeChangeNoticeFilename(driverName) {
  const compact = String(driverName ?? '').replace(/[^A-Za-z0-9]+/g, '');
  return `${compact || 'Driver'}-time-change-notice.pdf`;
}

// Text of the optional driver time-change notice PDF.
export function timeChangeNoticeDocument(input) {
  const mail = changeNoticeMail(input);
  return {
    filename: timeChangeNoticeFilename(input.driverName),
    text: `${mail.subject}\n\n${mail.body}`.trimEnd() + '\n',
  };
}

const SENT_NAME_MAX = 80;

function readSentRaw(storage, key) {
  try {
    const parsed = JSON.parse(storage?.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// A stored id may be a plain string from before sender names were kept.
export function normalizeNoticeSentRecord(item) {
  if (typeof item === 'string') {
    const id = item.trim();
    return id ? { id, by: '', at: '', by_user_id: null } : null;
  }
  if (!item || typeof item !== 'object') return null;
  const id = String(item.id || '').trim();
  if (!id) return null;
  const by = String(item.by || '').trim().slice(0, SENT_NAME_MAX);
  const at = String(item.at || '').trim();
  const when = at ? new Date(at) : null;
  const iso = when && !Number.isNaN(when.getTime()) ? when.toISOString() : '';
  const byUserId = String(item.by_user_id || '').trim();
  return { id, by, at: iso, by_user_id: byUserId || null };
}

export function loadNoticeSentRecords(storage, key) {
  const seen = new Map();
  for (const item of readSentRaw(storage, key)) {
    const record = normalizeNoticeSentRecord(item);
    if (!record) continue;
    const prior = seen.get(record.id);
    if (!prior || record.by || record.at) seen.set(record.id, record);
  }
  return [...seen.values()];
}

// 10/03/26, in the browser's local calendar.
export function noticeSentDay(iso) {
  const when = new Date(iso);
  if (!iso || Number.isNaN(when.getTime())) return '';
  const month = String(when.getMonth() + 1).padStart(2, '0');
  const day = String(when.getDate()).padStart(2, '0');
  const year = String(when.getFullYear()).slice(-2);
  return `${month}/${day}/${year}`;
}

export function noticeSentLine(record) {
  const by = String(record?.by || '').trim();
  const on = noticeSentDay(record?.at);
  if (by && on) return `Sent By ${by} on ${on}`;
  if (on) return `Sent on ${on}`;
  return '';
}

// The latest named send among these change ids, when a same-day group shares one notice.
export function noticeSentLineForIds(ids, records) {
  const wanted = new Set(
    (Array.isArray(ids) ? ids : [ids]).map((id) => String(id || '')).filter(Boolean)
  );
  const matches = (records || []).filter((record) => wanted.has(record.id) && (record.by || record.at));
  matches.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return noticeSentLine(matches[0]);
}

export function rememberNoticeSent(key, changeIds, storage = globalThis.localStorage, sender) {
  const incoming = (Array.isArray(changeIds) ? changeIds : [changeIds])
    .map((id) => String(id || ''))
    .filter(Boolean);
  const records = loadNoticeSentRecords(storage, key);
  if (!incoming.length) return records.map((record) => record.id);
  const stamped = sender && typeof sender === 'object';
  const by = stamped ? String(sender.by || '').trim().slice(0, SENT_NAME_MAX) : '';
  const when = stamped ? new Date(sender.at || Date.now()) : null;
  const at = when && !Number.isNaN(when.getTime()) ? when.toISOString() : '';
  const byUserId = stamped ? String(sender.by_user_id || '').trim() || null : null;
  const map = new Map(records.map((record) => [record.id, record]));
  for (const id of incoming) {
    if (stamped && (by || at)) map.set(id, { id, by, at, by_user_id: byUserId });
    else if (!map.has(id)) map.set(id, { id, by: '', at: '', by_user_id: null });
  }
  const next = [...map.values()];
  storage.setItem(key, JSON.stringify(next));
  return next.map((record) => record.id);
}

export function loadSentChangeRecords(storage = globalThis.localStorage) {
  return loadNoticeSentRecords(storage, CHANGE_NOTICE_SENT_KEY);
}

export function loadSentChangeIds(storage = globalThis.localStorage) {
  return loadSentChangeRecords(storage).map((record) => record.id);
}

export function isChangeNoticeSent(changeId, storage = globalThis.localStorage) {
  const id = String(changeId || '');
  if (!id) return false;
  return loadSentChangeIds(storage).includes(id);
}

export function forgetNoticeSent(key, changeIds, storage = globalThis.localStorage) {
  const drop = new Set(
    (Array.isArray(changeIds) ? changeIds : [changeIds]).map((id) => String(id || '')).filter(Boolean)
  );
  const records = loadNoticeSentRecords(storage, key);
  if (!drop.size) return records.map((record) => record.id);
  const next = records.filter((record) => !drop.has(record.id));
  storage.setItem(key, JSON.stringify(next));
  return next.map((record) => record.id);
}

export function rememberChangeNoticesSent(changeIds, storage = globalThis.localStorage, sender) {
  return rememberNoticeSent(CHANGE_NOTICE_SENT_KEY, changeIds, storage, sender);
}

export function forgetChangeNoticesSent(changeIds, storage = globalThis.localStorage) {
  return forgetNoticeSent(CHANGE_NOTICE_SENT_KEY, changeIds, storage);
}

export function rememberChangeNoticeSent(changeId, storage = globalThis.localStorage, sender) {
  return rememberChangeNoticesSent([changeId], storage, sender);
}

// Same-day changes on one route share one notice. A sent id covers that day.
// A blank date stays on its own id.
export function noticeCoveredIds(changes, sentIds) {
  const sent = new Set((sentIds || []).map((id) => String(id || '')).filter(Boolean));
  const groups = new Map();
  for (const change of changes || []) {
    const id = String(change?.id || '');
    if (!id) continue;
    const date = String(change?.effectiveDate ?? change?.effective_date ?? '').trim();
    const route = String(change?.routeId ?? change?.route_id ?? change?.routeName ?? '');
    const key = date ? `${route}\n${date}` : id;
    const bucket = groups.get(key);
    if (bucket) bucket.push(id);
    else groups.set(key, [id]);
  }
  const covered = new Set();
  for (const ids of groups.values()) {
    if (ids.some((id) => sent.has(id))) {
      for (const id of ids) covered.add(id);
    }
  }
  return covered;
}
