import { SHEET_DAYS, formatSheetDate, sheetWeekday, splitClock } from '../../public/board/sheetFormat.js';
import { estimatedTotalLabel, pacificDateKey, pacificHourMinute } from '../src/fieldTripTicket.js';

const form = document.querySelector('#trip-form');
const statusNode = document.querySelector('#trip-status');
const ticketNode = document.querySelector('#trip-ticket');
const calcModal = document.querySelector('#trip-calc-modal');
const calcBody = document.querySelector('#trip-calc-body');
const schoolNode = document.querySelector('#trip-school');
const schoolLocationLabel = document.querySelector('#trip-school-location-label');
const schoolLocationNode = document.querySelector('#trip-school-location');
const schoolAddressNode = document.querySelector('#trip-school-address');
const calculateNode = document.querySelector('#trip-calculate');
const postingNode = document.querySelector('#trip-posting-sheet');
const leadNode = document.querySelector('.trip-lead');

const schools = new Map();
const TIME_ROWS = [
  ['clock_in', 'Clock in Time'],
  ['leave_garage', 'Leave Bus Garage'],
  ['arrive_trip', 'Arrive at Trip'],
  ['depart_school', 'Depart School'],
  ['leave_destination', 'Leave Destination'],
  ['clock_out', 'Clock out'],
];
const DRAFT_KEY = 'field-trip-hallway-posting.v1';

let latestTicket = null;
let sheetState = null;
let revealPostingOnClose = false;

function fieldValue(id) {
  return document.querySelector(id)?.value?.trim() || '';
}

function checkedValue(name) {
  return form.querySelector(`input[name="${name}"]:checked`)?.value || '';
}

function sheetSchool() {
  if (schoolNode.value === 'OTHER') return fieldValue('#trip-school-location');
  return schoolNode.value || '';
}

function clockFromTicket(row, tripDate) {
  if (!row?.at) return { time: '', extra: '' };
  const instant = new Date(row.at);
  const day = pacificDateKey(instant);
  return {
    time: pacificHourMinute(instant),
    extra: day && tripDate && day !== tripDate ? formatSheetDate(day) : '',
  };
}

function enteredClock(selector, skipped) {
  if (checkedValue('leg') === skipped) return { time: '', extra: '' };
  return { time: fieldValue(selector), extra: '' };
}

function postingTimes(tripDate) {
  const rows = new Map((latestTicket?.rows || []).map((row) => [row.id, row]));
  const depart = rows.get('schoolDeparture');
  const leave = rows.get('siteDeparture');
  return {
    clock_in: clockFromTicket(rows.get('yardClockIn'), tripDate),
    leave_garage: clockFromTicket(rows.get('yardDeparture'), tripDate),
    arrive_trip: clockFromTicket(rows.get('siteArrival'), tripDate),
    depart_school: depart?.at ? clockFromTicket(depart, tripDate) : enteredClock('#trip-school-departure', 'return_only'),
    leave_destination: leave?.at ? clockFromTicket(leave, tripDate) : enteredClock('#trip-site-departure', 'to_only'),
    clock_out: clockFromTicket(rows.get('clockOut'), tripDate),
  };
}

function timeIsLocked(key, leg) {
  if (key === 'clock_in' || key === 'leave_garage' || key === 'arrive_trip' || key === 'clock_out') return true;
  if (key === 'leave_destination' && leg === 'to_only') return true;
  if (key === 'depart_school' && leg === 'return_only') return true;
  return false;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function saveDraft() {
  if (!sheetState) return;
  sessionStorage.setItem(DRAFT_KEY, JSON.stringify(sheetState));
}

function parseWrittenDate(text) {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(String(text || '').trim());
  if (!match) return '';
  const month = Number(match[1]);
  const day = Number(match[2]);
  let year = Number(match[3]);
  if (year < 100) year += 2000;
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return '';
  return iso;
}

function clockParts(clock, locked = false) {
  const split = splitClock(clock?.time || '');
  return { text: split.display, meridiem: split.meridiem, extra: clock?.extra || '', locked };
}

function ticketSpan() {
  const rows = new Map((latestTicket?.rows || []).map((row) => [row.id, row]));
  return {
    clockInAt: rows.get('yardClockIn')?.at || '',
    clockOutAt: rows.get('clockOut')?.at || '',
  };
}

function stateFromForm() {
  const tripDate = fieldValue('#trip-date');
  const times = postingTimes(tripDate);
  const span = ticketSpan();
  return {
    dateText: formatSheetDate(tripDate),
    day: sheetWeekday(tripDate),
    school: sheetSchool(),
    pickup: fieldValue('#trip-pickup'),
    leg: checkedValue('leg'),
    destination: fieldValue('#trip-site'),
    activity: fieldValue('#trip-activity'),
    passengers: fieldValue('#trip-passengers'),
    capacity: fieldValue('#trip-passenger-capacity'),
    times: Object.fromEntries(TIME_ROWS.map(([key]) => [key, clockParts(times[key], timeIsLocked(key, checkedValue('leg')))])),
    clockInAt: span.clockInAt,
    clockOutAt: span.clockOutAt,
    estimatedTotal: estimatedTotalLabel(span.clockInAt, span.clockOutAt),
    buses: {
      big: document.querySelector('#trip-bus-big').checked,
      small: document.querySelector('#trip-bus-small').checked,
      wc: document.querySelector('#trip-bus-wc').checked,
    },
    storage: checkedValue('storage'),
    tripNumber: fieldValue('#trip-number'),
    comments: fieldValue('#trip-comments'),
  };
}

function inkInput(value, label, className, onInput) {
  const input = document.createElement('input');
  input.type = 'text';
  input.className = className;
  input.value = value || '';
  input.placeholder = ' ';
  input.setAttribute('aria-label', label);
  input.addEventListener('input', () => onInput(input.value));
  return input;
}

function hitButton(className, label, pressed, onClick) {
  const button = el('button', className, label);
  button.type = 'button';
  button.setAttribute('aria-pressed', pressed ? 'true' : 'false');
  button.addEventListener('click', onClick);
  return button;
}

function paintDays(days, active) {
  days.querySelectorAll('[data-day]').forEach((button) => {
    const on = button.dataset.day === active;
    button.classList.toggle('is-on', on);
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

function mark(label, on, onClick) {
  const button = hitButton(`posting-mark${on ? ' is-on' : ''}`, '', on, onClick);
  const box = el('span', 'posting-box');
  if (on) box.append(el('span', 'posting-x', 'X'));
  button.append(box, document.createTextNode(label));
  return button;
}

function showEntry() {
  postingNode.hidden = true;
  form.hidden = false;
  leadNode.hidden = false;
  form.scrollIntoView({ block: 'start' });
  document.querySelector('#trip-date')?.focus();
}

function revealPosting() {
  form.hidden = true;
  leadNode.hidden = true;
  postingNode.hidden = false;
  postingNode.querySelector('.posting-sheet')?.scrollIntoView({ block: 'start' });
}

function renderPosting(state, { scroll = true, visible = true } = {}) {
  sheetState = state;
  saveDraft();
  const sheet = el('article', 'posting-sheet');
  sheet.append(
    el('p', 'posting-kicker', 'Roster trip information. Read carefully.'),
    el('p', 'posting-disclaimer', 'All trips are Subject to change based on driver availability.')
  );

  const dateLine = el('div', 'posting-line posting-date');
  const dateGroup = el('span', 'posting-date-group');
  const days = el('span', 'posting-days');
  days.append(el('span', 'lbl', 'Day:'));
  for (const day of SHEET_DAYS) {
    days.append(hitButton(`posting-day${day === state.day ? ' is-on' : ''}`, day, day === state.day, () => {
      state.day = state.day === day ? '' : day;
      paintDays(days, state.day);
      saveDraft();
    }));
    days.lastElementChild.dataset.day = day;
  }
  dateGroup.append(
    el('span', 'lbl', 'Trip date:'),
    inkInput(state.dateText, 'Trip date', 'posting-ink-field is-date', (value) => {
      state.dateText = value;
      const iso = parseWrittenDate(value);
      if (iso) {
        state.day = sheetWeekday(iso);
        paintDays(days, state.day);
      }
      saveDraft();
    })
  );
  dateLine.append(dateGroup, days);
  sheet.append(dateLine);

  const line = (label, key, className) => {
    const row = el('div', 'posting-line');
    row.append(el('span', 'lbl', label), inkInput(state[key], label, className, (value) => {
      state[key] = value;
      saveDraft();
    }));
    return row;
  };
  sheet.append(line('School:', 'school', 'posting-ink-field is-wide'));
  sheet.append(line('Pick up location:', 'pickup', 'posting-ink-field is-wide'));

  const checks = el('div', 'posting-line');
  const legChoices = [['whole', 'Whole'], ['to_only', 'To Only'], ['return_only', 'Return Only']];
  const paintLegs = () => {
    checks.querySelectorAll('[data-leg]').forEach((button) => {
      const on = button.dataset.leg === state.leg;
      button.classList.toggle('is-on', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
      const box = button.querySelector('.posting-box');
      box.replaceChildren();
      if (on) box.append(el('span', 'posting-x', 'X'));
    });
  };
  for (const [value, label] of legChoices) {
    const button = mark(label, state.leg === value, () => {
      state.leg = state.leg === value ? '' : value;
      paintLegs();
      saveDraft();
    });
    button.dataset.leg = value;
    checks.append(button);
  }
  sheet.append(checks);
  sheet.append(line('Destination:', 'destination', 'posting-ink-field is-wide'));

  const activity = el('div', 'posting-line is-activity');
  const passengers = el('span', 'posting-passengers');
  passengers.append(
    el('span', 'lbl', 'Passengers'),
    inkInput(state.passengers, 'Passenger count', 'posting-ink-field is-short', (value) => {
      state.passengers = value;
      saveDraft();
    }),
    document.createTextNode('/'),
    inkInput(state.capacity, 'Passenger capacity', 'posting-ink-field is-short', (value) => {
      state.capacity = value;
      saveDraft();
    })
  );
  activity.append(
    el('span', 'lbl', 'Activity:'),
    inkInput(state.activity, 'Activity', 'posting-ink-field is-activity', (value) => {
      state.activity = value;
      saveDraft();
    }),
    passengers
  );
  sheet.append(activity);

  const columns = el('div', 'posting-columns');
  const timesCol = el('div');
  timesCol.append(el('h2', '', 'Trip Times'));
  for (const [key, label] of TIME_ROWS) {
    if (!state.times[key]) state.times[key] = { text: '', meridiem: '', extra: '', locked: timeIsLocked(key, state.leg) };
    const clock = state.times[key];
    const row = el('div', 'posting-time');
    const value = el('span', 'posting-time-value');
    if (clock.locked) {
      if (clock.extra) value.append(el('span', 'posting-ink', clock.extra));
      value.append(clock.text ? el('span', 'posting-ink', clock.text) : el('span', 'posting-blank short'));
      const ampm = el('span', 'posting-ampm');
      for (const mer of ['AM', 'PM']) {
        ampm.append(el('span', `posting-mer${clock.meridiem === mer ? ' is-on' : ''}`, mer));
      }
      value.append(ampm);
    } else {
      value.append(inkInput(clock.extra, `${label} date`, 'posting-ink-field is-extra', (text) => {
        clock.extra = text;
        saveDraft();
      }));
      value.append(inkInput(clock.text, label, 'posting-ink-field is-short', (text) => {
        clock.text = text;
        saveDraft();
      }));
      const ampm = el('span', 'posting-ampm');
      const paintMeridiem = () => {
        ampm.querySelectorAll('[data-meridiem]').forEach((button) => {
          const on = button.dataset.meridiem === clock.meridiem;
          button.classList.toggle('is-on', on);
          button.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      };
      for (const mer of ['AM', 'PM']) {
        const button = hitButton(`posting-mer${clock.meridiem === mer ? ' is-on' : ''}`, mer, clock.meridiem === mer, () => {
          clock.meridiem = clock.meridiem === mer ? '' : mer;
          paintMeridiem();
          saveDraft();
        });
        button.dataset.meridiem = mer;
        ampm.append(button);
      }
      value.append(ampm);
    }
    row.append(el('span', 'lbl', `${label}:`), value);
    timesCol.append(row);
  }
  const total = el('div', 'posting-time is-total');
  const totalValue = el('span', 'posting-time-value');
  totalValue.append(state.estimatedTotal
    ? el('span', 'posting-ink', state.estimatedTotal)
    : el('span', 'posting-blank'));
  total.append(el('span', 'lbl', 'Estimated Total Time:'), totalValue);
  timesCol.append(total);

  const busLabel = el('div', 'posting-line');
  busLabel.append(el('span', 'lbl', 'Number of Buses:'));
  const busMarks = el('div', 'posting-line');
  const busChoices = [['big', 'Big Bus'], ['small', 'Small bus'], ['wc', 'W/C Bus']];
  for (const [key, label] of busChoices) {
    const button = mark(label, state.buses[key], () => {
      state.buses[key] = !state.buses[key];
      const box = button.querySelector('.posting-box');
      box.replaceChildren();
      if (state.buses[key]) box.append(el('span', 'posting-x', 'X'));
      button.classList.toggle('is-on', state.buses[key]);
      button.setAttribute('aria-pressed', state.buses[key] ? 'true' : 'false');
      saveDraft();
    });
    busMarks.append(button);
  }
  const storage = el('div', 'posting-line');
  storage.append(el('span', 'lbl', 'Storage:'));
  const paintStorage = () => {
    storage.querySelectorAll('[data-storage]').forEach((button) => {
      const on = button.dataset.storage === state.storage;
      button.classList.toggle('is-on', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
      const box = button.querySelector('.posting-box');
      box.replaceChildren();
      if (on) box.append(el('span', 'posting-x', 'X'));
    });
  };
  for (const [value, label] of [['yes', 'Yes'], ['no', 'No']]) {
    const button = mark(label, state.storage === value, () => {
      state.storage = state.storage === value ? '' : value;
      paintStorage();
      saveDraft();
    });
    button.dataset.storage = value;
    storage.append(button);
    if (value === 'yes') storage.append(document.createTextNode('/'));
  }
  timesCol.append(busLabel, busMarks, storage);

  const commentsCol = el('div');
  commentsCol.append(el('h2', '', 'Comments'));
  const tripNumber = el('div', 'posting-line');
  tripNumber.append(el('span', 'lbl', 'Trip #'), inkInput(state.tripNumber, 'Trip number', 'posting-ink-field', (value) => {
    state.tripNumber = value;
    saveDraft();
  }));
  const comments = document.createElement('textarea');
  comments.className = 'posting-ink-field posting-comments';
  comments.value = state.comments || '';
  comments.setAttribute('aria-label', 'Comments');
  comments.addEventListener('input', () => {
    state.comments = comments.value;
    saveDraft();
  });
  commentsCol.append(tripNumber, comments);
  columns.append(timesCol, commentsCol);
  sheet.append(columns);

  const tools = el('div', 'posting-tools');
  const backButton = el('button', 'trip-quiet', 'Back to the form');
  backButton.type = 'button';
  backButton.addEventListener('click', showEntry);
  const printButton = el('button', 'trip-quiet', 'Print');
  printButton.type = 'button';
  printButton.addEventListener('click', () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.print();
  });
  tools.append(backButton, printButton);
  sheet.append(tools);

  postingNode.replaceChildren(sheet);
  postingNode.hidden = !visible;
  if (scroll && visible) sheet.scrollIntoView({ block: 'start' });
}

function todayKey() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function setStatus(message, kind) {
  statusNode.hidden = !message;
  statusNode.textContent = message || '';
  statusNode.className = kind ? `status is-${kind}` : 'status';
}

function selectedSchool() {
  return schools.get(schoolNode.value) || null;
}

function showLeg() {
  const leg = checkedValue('leg');
  const departLabel = document.querySelector('#trip-depart-label');
  const leaveLabel = document.querySelector('#trip-leave-label');
  const unloadLabel = document.querySelector('#trip-unload-label');
  const depart = document.querySelector('#trip-school-departure');
  const leave = document.querySelector('#trip-site-departure');
  const unload = document.querySelector('#trip-unload');
  const hint = document.querySelector('#trip-leg-hint');
  const returnOnly = leg === 'return_only';
  const toOnly = leg === 'to_only';
  departLabel.hidden = returnOnly;
  depart.required = !returnOnly;
  depart.disabled = returnOnly;
  leaveLabel.hidden = toOnly;
  leave.required = !toOnly;
  leave.disabled = toOnly;
  unloadLabel.hidden = toOnly;
  unload.required = !toOnly;
  unload.disabled = toOnly;
  if (toOnly) {
    hint.textContent = 'To Only ignores Leave Destination. Five minutes after Arrive at Trip, the bus goes straight back to the yard and post-trips. Another ticket brings the students home.';
  } else if (returnOnly) {
    hint.textContent = 'Return Only does not pick the students up at the school. The bus pre-trips, goes straight to the destination, leaves at Leave Destination, drops them at the school, and returns to the yard.';
  } else if (leg === 'whole') {
    hint.textContent = 'Whole leaves the school at Depart School and leaves the destination at Leave Destination, then brings the students back to the school before the yard.';
  } else {
    hint.textContent = 'Mark Whole, To Only, or Return Only.';
  }
}

function showSchool() {
  const other = schoolNode.value === 'OTHER';
  schoolLocationLabel.hidden = !other;
  schoolLocationNode.required = other;
  const school = selectedSchool();
  schoolAddressNode.hidden = !school;
  schoolAddressNode.textContent = school ? school.address : '';
}

function appendCell(row, tag, className, text) {
  const cell = document.createElement(tag);
  if (className) cell.className = className;
  cell.textContent = text;
  row.append(cell);
  return cell;
}

function renderTicket(ticket) {
  const schoolLabel = ticket.school.code ? `${ticket.school.name} (${ticket.school.code})` : ticket.school.name;
  const body = document.createElement('div');
  body.className = 'trip-modal-body';
  const where = document.createElement('p');
  where.className = 'trip-modal-where';
  where.textContent = `${ticket.legLabel || 'Whole'} · ${ticket.dateLabel} · ${schoolLabel} to ${ticket.site}`;
  body.append(where);

  for (const warning of ticket.warnings || []) {
    const note = document.createElement('p');
    note.className = 'trip-warning';
    note.textContent = warning;
    body.append(note);
  }

  const list = document.createElement('ol');
  list.className = 'trip-steps';
  (ticket.steps || []).forEach((item, index) => {
    const li = document.createElement('li');
    const number = document.createElement('span');
    number.className = 'trip-step-num';
    number.textContent = String(index + 1);
    const copy = document.createElement('div');
    const title = document.createElement('h3');
    title.append(document.createTextNode(`${item.title}: `));
    const time = document.createElement('span');
    time.textContent = item.time || '—';
    title.append(time);
    const text = document.createElement('p');
    text.textContent = item.text;
    copy.append(title, text);
    li.append(number, copy);
    list.append(li);
  });
  body.append(list);

  const table = document.createElement('table');
  table.className = 'trip-modal-times';
  const caption = document.createElement('caption');
  caption.className = 'visually-hidden';
  caption.textContent = 'Finished ticket times';
  const tableBody = document.createElement('tbody');
  table.append(caption, tableBody);
  for (const row of ticket.rows) {
    const tr = document.createElement('tr');
    const label = appendCell(tr, 'th', '', row.label);
    label.scope = 'row';
    appendCell(tr, 'td', '', row.time || '—');
    tableBody.append(tr);
  }
  body.append(table);

  const traffic = document.createElement('p');
  traffic.className = 'trip-note';
  traffic.textContent = `${ticket.trafficNote} The yard is ${ticket.yard.name}, ${ticket.yard.address}.`;
  body.append(traffic);

  calcBody.replaceChildren(body);
  if (calcModal.open) calcModal.close();
  calcModal.showModal();
  ticketNode.hidden = true;
}

function ticketText(ticket) {
  const schoolLabel = ticket.school.code ? `${ticket.school.name} (${ticket.school.code})` : ticket.school.name;
  const lines = [
    `Field trip ticket — ${ticket.dateLabel}`,
    `${schoolLabel} to ${ticket.site}`,
    '',
    ...ticket.rows.map((row) => `${row.label}: ${row.time}`),
  ];
  if (ticket.warnings?.length) lines.push('', ...ticket.warnings);
  lines.push('', ticket.trafficNote);
  return lines.join('\n');
}

async function copyTicket(ticket, button) {
  const text = ticketText(ticket);
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    setStatus('The times could not be copied from this browser.', 'error');
    return;
  }
  window.setTimeout(() => {
    button.textContent = 'Copy times';
  }, 1600);
}

async function loadSchools() {
  const response = await fetch('/api/field-trip-ticket/schools');
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'The school list could not be loaded.');
  for (const school of payload.schools || []) {
    schools.set(school.code, school);
    const option = document.createElement('option');
    option.value = school.code;
    option.textContent = `${school.code} — ${school.name}`;
    schoolNode.append(option);
  }
  const other = document.createElement('option');
  other.value = 'OTHER';
  other.textContent = 'Other location';
  schoolNode.append(other);
  const defaults = payload.defaults || {};
  if (defaults.clockInLeadMinutes != null) document.querySelector('#trip-lead').value = defaults.clockInLeadMinutes;
  if (defaults.unloadMinutes != null) document.querySelector('#trip-unload').value = defaults.unloadMinutes;
  if (defaults.postTripMinutes != null) document.querySelector('#trip-post').value = defaults.postTripMinutes;
  if (defaults.roundClockIn != null) document.querySelector('#trip-round-in').checked = Boolean(defaults.roundClockIn);
  if (defaults.roundClockOut != null) document.querySelector('#trip-round-out').checked = Boolean(defaults.roundClockOut);
}

document.querySelector('#trip-calc-close').addEventListener('click', () => calcModal.close());
calcModal.addEventListener('click', (event) => {
  if (event.target === calcModal) calcModal.close();
});
calcModal.addEventListener('close', () => {
  if (!revealPostingOnClose) return;
  revealPostingOnClose = false;
  revealPosting();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  setStatus('Checking drive times…');
  ticketNode.hidden = true;
  calculateNode.disabled = true;
  const body = {
    date: document.querySelector('#trip-date').value,
    schoolCode: schoolNode.value,
    schoolLocation: schoolLocationNode.value,
    leg: checkedValue('leg'),
    schoolDeparture: document.querySelector('#trip-school-departure').value,
    site: document.querySelector('#trip-site').value,
    siteDeparture: document.querySelector('#trip-site-departure').value,
    clockInLeadMinutes: Number(document.querySelector('#trip-lead').value),
    unloadMinutes: Number(document.querySelector('#trip-unload').value),
    postTripMinutes: Number(document.querySelector('#trip-post').value),
    roundClockIn: document.querySelector('#trip-round-in').checked,
    roundClockOut: document.querySelector('#trip-round-out').checked,
  };
  try {
    const response = await fetch('/api/field-trip-ticket', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || 'Could not build that field trip ticket.');
    setStatus('');
    latestTicket = payload;
    renderPosting(stateFromForm(), { scroll: false, visible: false });
    renderTicket(payload);
    revealPostingOnClose = true;
  } catch (error) {
    revealPostingOnClose = false;
    setStatus(error.message || 'Could not build that field trip ticket.', 'error');
  } finally {
    calculateNode.disabled = false;
  }
});

schoolNode.addEventListener('change', showSchool);
form.querySelectorAll('input[name="leg"]').forEach((radio) => {
  radio.addEventListener('change', showLeg);
});
showLeg();
document.querySelector('#trip-date').value = todayKey();

function fillExample() {
  document.querySelector('#trip-date').value = '2026-12-16';
  schoolNode.value = 'SHS';
  document.querySelector('#trip-pickup').value = 'SHS';
  form.querySelector('input[name="leg"][value="whole"]').checked = true;
  document.querySelector('#trip-site').value = 'Civic Field';
  document.querySelector('#trip-activity').value = 'Boys Wrestling';
  document.querySelector('#trip-passengers').value = '22';
  document.querySelector('#trip-passenger-capacity').value = '44';
  document.querySelector('#trip-school-departure').value = '15:00';
  document.querySelector('#trip-site-departure').value = '19:30';
  document.querySelector('#trip-lead').value = '10';
  document.querySelector('#trip-unload').value = '10';
  document.querySelector('#trip-post').value = '10';
  document.querySelector('#trip-round-in').checked = true;
  document.querySelector('#trip-round-out').checked = true;
  document.querySelector('#trip-bus-big').checked = true;
  form.querySelector('input[name="storage"][value="no"]').checked = true;
  document.querySelector('#trip-number').value = '70208';
  document.querySelector('#trip-comments').value = 'will do take it route allows';
  showSchool();
  showLeg();
  setStatus('Sample trip is filled in. Calculate ticket when you are ready.', 'ok');
}

loadSchools()
  .then(() => {
    if (new URLSearchParams(location.search).has('example')) fillExample();
  })
  .catch((error) => {
    setStatus(error.message || 'The school list could not be loaded.', 'error');
  });
