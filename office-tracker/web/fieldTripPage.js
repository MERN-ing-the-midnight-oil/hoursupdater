import { SHEET_DAYS, formatSheetDate, sheetWeekday, splitClock } from '../../public/board/sheetFormat.js';
import { estimatedTotalLabel, flowSnapshot, pacificDateKey, pacificHourMinute, readFlowInput } from '../src/fieldTripTicket.js';
import { signupRoster } from '../src/seniorityRoster.js';

const form = document.querySelector('#trip-form');
const statusNode = document.querySelector('#trip-status');
const schoolNode = document.querySelector('#trip-school');
const schoolLocationLabel = document.querySelector('#trip-school-location-label');
const schoolLocationNode = document.querySelector('#trip-school-location');
const schoolAddressNode = document.querySelector('#trip-school-address');
const postingNode = document.querySelector('#trip-posting-sheet');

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
const DRIVER_MARKS_KEY = 'field-trip-driver-marks.v1';
const PEN_KEY = 'field-trip-pen.v1';
const PEN_FONTS = {
  handwriting: '"Caveat", "Bradley Hand", "Segoe Print", cursive',
  plain: 'Arial, "Helvetica Neue", Helvetica, sans-serif',
  serif: 'Georgia, "Times New Roman", Times, serif',
};
const DEFAULT_PEN = { size: 30, color: '#1d4ed8', font: 'handwriting' };

function normalizePen(raw) {
  const size = Number(raw?.size);
  const color = /^#[0-9a-fA-F]{6}$/.test(String(raw?.color || '')) ? String(raw.color).toLowerCase() : DEFAULT_PEN.color;
  const font = Object.prototype.hasOwnProperty.call(PEN_FONTS, raw?.font) ? raw.font : DEFAULT_PEN.font;
  return {
    size: Number.isFinite(size) ? Math.min(72, Math.max(14, Math.round(size))) : DEFAULT_PEN.size,
    color,
    font,
  };
}

function loadPen() {
  try {
    return normalizePen(JSON.parse(localStorage.getItem(PEN_KEY) || 'null'));
  } catch {
    return normalizePen(null);
  }
}

function applyPen(settings) {
  const pen = normalizePen(settings);
  const sheet = document.querySelector('.posting-sheet');
  if (!sheet) return;
  sheet.style.setProperty('--pen', pen.color);
  sheet.style.setProperty('--pen-font', PEN_FONTS[pen.font]);
  sheet.style.setProperty('--pen-size', `${pen.size}px`);
}

let paintingPen = false;

function paintPenControls() {
  const pen = loadPen();
  paintingPen = true;
  document.querySelectorAll('.pen-setting').forEach((field) => {
    const size = field.querySelector('.pen-size');
    const color = field.querySelector('.pen-color');
    const font = field.querySelector('.pen-font');
    if (size) size.value = String(pen.size);
    if (color) color.value = pen.color;
    if (font) font.value = pen.font;
  });
  paintingPen = false;
}

function savePenFrom(field) {
  if (paintingPen || !field) return;
  const pen = normalizePen({
    size: field.querySelector('.pen-size')?.value,
    color: field.querySelector('.pen-color')?.value,
    font: field.querySelector('.pen-font')?.value,
  });
  localStorage.setItem(PEN_KEY, JSON.stringify(pen));
  applyPen(pen);
  paintPenControls();
}

function bindPenSetting(field) {
  if (!field || field.dataset.bound === '1') return;
  field.dataset.bound = '1';
  const save = (event) => {
    event.stopPropagation();
    savePenFrom(field);
  };
  field.addEventListener('input', save);
  field.addEventListener('change', save);
}

function penSettingFieldset() {
  const field = document.createElement('fieldset');
  field.className = 'trip-choice pen-setting';
  const source = document.querySelector('#pen-setting');
  field.innerHTML = source ? source.innerHTML : '';
  bindPenSetting(field);
  return field;
}
const SHEET_DOC_KEY = 'field-trip-hallway-sheet.v1';
const hallwaySheetWindow = new URLSearchParams(location.search).has('hallway-sheet');

let latestTicket = null;
let sheetState = null;
const spinStarted = new Map();
let lastDrives = {};
let lastDriveKey = '';
let previewTimer = 0;
let previewAbort = null;
let previewSerial = 0;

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

function clockParts(clock) {
  const split = splitClock(clock?.time || '');
  return { text: split.display, meridiem: split.meridiem, extra: clock?.extra || '' };
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function saveDraft() {
  if (!sheetState) return;
  const json = JSON.stringify(sheetState);
  sessionStorage.setItem(DRAFT_KEY, json);
  if (hallwaySheetWindow) localStorage.setItem(SHEET_DOC_KEY, json);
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
    times: Object.fromEntries(TIME_ROWS.map(([key]) => [key, clockParts(times[key])])),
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
    signups: {},
  };
}

function officeDrivers() {
  try {
    const raw = localStorage.getItem('transportation-timechange.v1');
    const state = raw ? JSON.parse(raw) : null;
    return Array.isArray(state?.drivers) ? state.drivers : [];
  } catch {
    return [];
  }
}

function loadDriverMarks() {
  try {
    const saved = JSON.parse(localStorage.getItem(DRIVER_MARKS_KEY) || '{}');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

function marksFor(row, saved) {
  const choice = saved[row.id];
  return {
    overnight: choice && typeof choice.overnight === 'boolean' ? choice.overnight : Boolean(row.overnight),
    mountain: choice && typeof choice.mountain === 'boolean' ? choice.mountain : Boolean(row.mountain),
  };
}

function markToggle(letter, on, label, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `mark-toggle${on ? ' is-on' : ''}`;
  button.textContent = letter;
  button.setAttribute('aria-pressed', on ? 'true' : 'false');
  button.setAttribute('aria-label', label);
  button.addEventListener('click', () => onClick(button));
  return button;
}

function signupCells(row, signups, savedMarks) {
  if (!row) return [el('td'), el('td'), el('td')];
  const number = el('td', 'sen', row.bidding ? String(row.seniority) : `*${row.seniority}`);
  const name = el('td', 'driver');
  name.append(el('span', 'driver-name', row.sheetName));
  const marks = el('span', 'driver-marks');
  const spoken = row.first && row.last ? `${row.first} ${row.last}` : row.sheetName;
  const current = marksFor(row, savedMarks);
  const saveMark = (key, button) => {
    const next = marksFor(row, loadDriverMarks());
    next[key] = !button.classList.contains('is-on');
    const saved = loadDriverMarks();
    saved[row.id] = next;
    localStorage.setItem(DRIVER_MARKS_KEY, JSON.stringify(saved));
    const on = next[key];
    button.classList.toggle('is-on', on);
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
  };
  marks.append(
    markToggle('O', current.overnight, `${spoken} had an overnight`, (button) => saveMark('overnight', button)),
    markToggle('M', current.mountain, `${spoken} is mountain qualified`, (button) => saveMark('mountain', button)),
  );
  name.append(marks);
  const initial = el('td', 'initial');
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'posting-ink-field is-initial';
  input.maxLength = 12;
  input.value = signups[row.id] || '';
  input.setAttribute('aria-label', `Initial for ${row.sheetName}`);
  input.addEventListener('input', () => {
    signups[row.id] = input.value;
    saveDraft();
  });
  initial.append(input);
  return [number, name, initial];
}

function signupSection(state) {
  const roster = signupRoster(officeDrivers());
  const signups = state.signups && typeof state.signups === 'object' ? state.signups : {};
  const savedMarks = loadDriverMarks();
  state.signups = signups;
  const section = el('section', 'posting-signup');
  section.append(el('h2', 'posting-signup-title', 'Driver sign up'));
  const table = document.createElement('table');
  table.className = 'posting-roster';
  const headRow = document.createElement('tr');
  for (const label of ['Sen. #', 'Driver name', 'Initial', 'Sen. #', 'Driver name', 'Initial']) {
    headRow.append(el('th', '', label));
  }
  const head = document.createElement('thead');
  head.append(headRow);
  const body = document.createElement('tbody');
  const split = Math.floor(roster.length / 2);
  const left = roster.slice(0, split);
  const right = roster.slice(split);
  const count = Math.max(left.length, right.length);
  for (let index = 0; index < count; index += 1) {
    const row = document.createElement('tr');
    row.append(...signupCells(left[index], signups, savedMarks), ...signupCells(right[index], signups, savedMarks));
    body.append(row);
  }
  table.append(head, body);
  section.append(
    table,
    el('p', 'posting-roster-note', '* Non bidding driver    O = had an overnight    M = mountain qualified'),
  );
  return section;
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
  form.scrollIntoView({ block: 'start' });
  document.querySelector('#trip-date')?.focus();
}

function revealPosting() {
  form.hidden = true;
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
    if (!state.times[key]) state.times[key] = { text: '', meridiem: '', extra: '' };
    const clock = state.times[key];
    const row = el('div', 'posting-time');
    const value = el('span', 'posting-time-value');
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
    row.append(el('span', 'lbl', `${label}:`), value);
    timesCol.append(row);
  }
  const total = el('div', 'posting-time is-total');
  const totalValue = el('span', 'posting-time-value');
  totalValue.append(inkInput(state.estimatedTotal, 'Estimated Total Time', 'posting-ink-field', (text) => {
    state.estimatedTotal = text;
    saveDraft();
  }));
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
  sheet.append(columns, signupSection(state));

  const tools = el('div', 'posting-tools');
  tools.append(penSettingFieldset());
  const printButton = el('button', 'trip-quiet', 'Print');
  printButton.type = 'button';
  printButton.addEventListener('click', () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.print();
  });
  if (hallwaySheetWindow) {
    const saveButton = el('button', 'trip-quiet', 'Save');
    saveButton.type = 'button';
    const savedNote = el('span', 'posting-saved', '');
    saveButton.addEventListener('click', () => {
      saveDraft();
      savedNote.textContent = 'Saved.';
    });
    tools.append(saveButton, printButton, savedNote);
  } else {
    const backButton = el('button', 'trip-quiet', 'Back to the form');
    backButton.type = 'button';
    backButton.addEventListener('click', showEntry);
    tools.append(backButton, printButton);
  }
  sheet.append(tools);

  postingNode.replaceChildren(sheet);
  applyPen(loadPen());
  paintPenControls();
  postingNode.hidden = !visible;
  if (scroll && visible) sheet.scrollIntoView({ block: 'start' });
}

let syncedTripDate = '';

function syncLeaveDate() {
  const tripDate = fieldValue('#trip-date');
  const leave = document.querySelector('#trip-site-date');
  if (!leave || !tripDate) return;
  if (!leave.value || leave.value === syncedTripDate) leave.value = tripDate;
  syncedTripDate = tripDate;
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
  const leg = checkedValue('leg') || 'whole';
  document.querySelectorAll('[data-legs]').forEach((node) => {
    node.hidden = !node.dataset.legs.split(/\s+/).includes(leg);
  });
  const toOnly = leg === 'to_only';
  const returnOnly = leg === 'return_only';
  document.querySelector('#trip-school-departure').disabled = returnOnly;
  document.querySelector('#trip-site-departure').disabled = toOnly;
  document.querySelector('#trip-site-date').disabled = toOnly;
  document.querySelector('#trip-unload').disabled = toOnly;
  document.querySelector('#destination-depart-entry').hidden = toOnly;
  const departBox = document.querySelector('[data-stop="destinationDepart"]');
  departBox.classList.toggle('is-calculated', toOnly);
  departBox.classList.toggle('is-entry', !toOnly);
  const slot = returnOnly ? '#school-slot-return' : '#school-slot-out';
  document.querySelector(slot).append(document.querySelector('#trip-school-label'));
  const dateLabel = document.querySelector('#trip-date-label');
  const dateSlot = document.querySelector('#trip-date-slot');
  if (returnOnly) {
    dateSlot.hidden = false;
    dateSlot.append(dateLabel);
  } else {
    document.querySelector('#trip-depart-label').before(dateLabel);
    dateSlot.hidden = true;
  }
  document.querySelector('.flow').classList.toggle('is-round', leg === 'whole');
  syncLinks();
  markNeededInputs();
  const hint = document.querySelector('#trip-leg-hint');
  if (toOnly) {
    hint.textContent = 'To Only drops the students off, waits five minutes, and goes straight back to the yard. Another ticket brings them home.';
  } else if (returnOnly) {
    hint.textContent = 'Return Only pre-trips, goes straight to the destination, brings the students to the school, and then returns to the yard.';
  } else {
    hint.textContent = 'Whole leaves the school full, spends the time at the destination, and brings the students back to that school.';
  }
}

function showSchool() {
  const other = schoolNode.value === 'OTHER';
  schoolLocationLabel.hidden = !other;
  schoolLocationNode.required = other;
  const school = selectedSchool();
  schoolAddressNode.hidden = !school;
  schoolAddressNode.textContent = school ? school.address : '';
  markNeededInputs();
}

function markNeededInputs() {
  const leg = checkedValue('leg') || 'whole';
  const other = schoolNode.value === 'OTHER';
  const needed = [
    ['#trip-date', !fieldValue('#trip-date')],
    ['#trip-school', !schoolNode.value],
    ['#trip-school-location', other && !fieldValue('#trip-school-location')],
    ['#trip-school-departure', leg !== 'return_only' && !fieldValue('#trip-school-departure')],
    ['#trip-site', !fieldValue('#trip-site')],
    ['#trip-site-departure', leg !== 'to_only' && !fieldValue('#trip-site-departure')],
  ];
  for (const [selector, missing] of needed) {
    const node = document.querySelector(selector);
    if (!node) continue;
    const hidden = Boolean(node.closest('[hidden]'));
    node.classList.toggle('needs-input', missing && !node.disabled && !hidden);
  }
}

function requestBody() {
  return {
    date: fieldValue('#trip-date'),
    schoolCode: schoolNode.value,
    schoolLocation: schoolLocationNode.value,
    leg: checkedValue('leg') || 'whole',
    schoolDeparture: document.querySelector('#trip-school-departure').disabled ? '' : fieldValue('#trip-school-departure'),
    site: fieldValue('#trip-site'),
    siteDeparture: document.querySelector('#trip-site-departure').disabled ? '' : fieldValue('#trip-site-departure'),
    siteDepartureDate: document.querySelector('#trip-site-date').disabled ? '' : fieldValue('#trip-site-date'),
    clockInLeadMinutes: fieldValue('#trip-lead'),
    loadMinutes: fieldValue('#trip-load'),
    unloadMinutes: document.querySelector('#trip-unload').disabled ? '' : fieldValue('#trip-unload'),
    postTripMinutes: fieldValue('#trip-post'),
    roundClockIn: document.querySelector('#trip-round-in').checked,
    roundClockOut: document.querySelector('#trip-round-out').checked,
  };
}

function driveKey(body) {
  return [
    body.date,
    body.leg,
    body.schoolCode,
    body.schoolLocation,
    body.site,
    body.schoolDeparture,
    body.loadMinutes,
    body.siteDeparture,
    body.siteDepartureDate,
    body.unloadMinutes,
  ].join('|');
}

function syncSpin(id, key, active) {
  const current = spinStarted.get(id);
  if (!active) {
    if (current) window.clearTimeout(current.timer);
    spinStarted.delete(id);
    return;
  }
  if (current && current.key === key) return;
  if (current) window.clearTimeout(current.timer);
  const state = { key, due: false, timer: 0 };
  state.timer = window.setTimeout(() => {
    if (spinStarted.get(id) !== state) return;
    state.due = true;
    paintFromDrives(lastDrives);
  }, 1000);
  spinStarted.set(id, state);
}

function installSpinners() {
  document.querySelectorAll('[data-time]').forEach((time) => {
    const id = time.dataset.time;
    if (id === 'schoolDepartFull' || time.closest('.flow-result')) return;
    const wrap = document.createElement('div');
    wrap.className = 'flow-result';
    time.replaceWith(wrap);
    wrap.append(time);
    const spinner = document.createElement('span');
    spinner.className = 'flow-spin';
    spinner.dataset.spin = id;
    spinner.hidden = true;
    const title = time.closest('article')?.querySelector('h2')?.textContent || 'this time';
    spinner.setAttribute('aria-label', `Calculating ${title}`);
    spinner.innerHTML = '<span class="flow-spin-icon" aria-hidden="true"></span>';
    wrap.append(spinner);
  });
}

function dependencyKey(id, body) {
  const leg = body.leg || 'whole';
  const head = `${leg}|${body.date}|${body.schoolCode}|${body.schoolLocation}|${body.site}`;
  const leave = `${body.siteDeparture}|${body.siteDepartureDate}`;
  if (id === 'pretrip') {
    const clock = `|${body.clockInLeadMinutes}|${body.roundClockIn}`;
    const load = leg === 'return_only' ? '' : `|${body.loadMinutes}`;
    return leg === 'return_only' ? `${head}|${leave}${clock}` : `${head}|${body.schoolDeparture}${load}${clock}`;
  }
  if (id === 'yardDepart' || id === 'schoolArrive') {
    return leg === 'return_only' ? `${head}|${leave}` : `${head}|${body.schoolDeparture}|${body.loadMinutes}`;
  }
  if (id === 'destinationArrive' || id === 'destinationDepart') {
    return leg === 'return_only' ? `${head}|${leave}` : `${head}|${body.schoolDeparture}`;
  }
  if (id === 'schoolReturn' || id === 'schoolDepartEmpty') {
    return leg === 'return_only'
      ? `${head}|${leave}|${body.unloadMinutes}`
      : `${head}|${body.schoolDeparture}|${leave}|${body.unloadMinutes}`;
  }
  const post = id === 'clockOut' ? `|${body.postTripMinutes}|${body.roundClockOut}` : '';
  if (leg === 'to_only') return `${head}|${body.schoolDeparture}${post}`;
  if (leg === 'return_only') return `${head}|${leave}|${body.unloadMinutes}${post}`;
  return `${head}|${body.schoolDeparture}|${leave}|${body.unloadMinutes}${post}`;
}

function isCalculated(id, leg) {
  return id !== 'schoolDepartFull' && (id !== 'destinationDepart' || leg === 'to_only');
}

// A clock that is derived from another clock waits until that clock is on the page.
function calculatedUpstream(id, leg) {
  if (id === 'pretrip') return 'yardDepart';
  if (id === 'yardDepart' && leg !== 'return_only') return 'schoolArrive';
  if (id === 'destinationDepart' && leg === 'to_only') return 'destinationArrive';
  if (id === 'schoolDepartEmpty') return 'schoolReturn';
  if (id === 'yardArrive') return leg === 'to_only' ? 'destinationDepart' : 'schoolDepartEmpty';
  if (id === 'clockOut') return 'yardArrive';
  return null;
}

function syncLinks() {
  document.querySelectorAll('.flow-stop').forEach((stop) => {
    const link = document.querySelector(`[data-link="${stop.dataset.stop}"]`);
    if (link) link.hidden = stop.hidden;
  });
  const visible = [...document.querySelectorAll('.flow-stop')].filter((stop) => !stop.hidden);
  const last = visible.at(-1);
  if (!last) return;
  const link = document.querySelector(`[data-link="${last.dataset.stop}"]`);
  if (link) link.hidden = true;
}

function paintSnapshot(snapshot, body) {
  const leg = body.leg || 'whole';
  const reveal = new Map();
  function revealStop(id) {
    if (reveal.has(id)) return reveal.get(id);
    const stop = snapshot.stops[id];
    const calculated = isCalculated(id, leg);
    const key = dependencyKey(id, body);
    const parent = calculated ? calculatedUpstream(id, leg) : null;
    const parentShown = !parent || revealStop(parent).showValue;
    const active = calculated && Boolean(stop?.ready) && parentShown;
    syncSpin(id, key, active);
    const spin = spinStarted.get(id);
    const elapsed = Boolean(spin && spin.key === key && spin.due);
    const showValue = active && elapsed && Boolean(stop?.time);
    const state = { calculated, showValue, spinning: active && !showValue };
    reveal.set(id, state);
    return state;
  }
  for (const [id, stop] of Object.entries(snapshot.stops)) {
    const state = revealStop(id);
    const time = document.querySelector(`[data-time="${id}"]`);
    const detail = document.querySelector(`[data-detail="${id}"]`);
    const spinner = document.querySelector(`[data-spin="${id}"]`);
    if (!state.calculated) {
      if (time) {
        time.textContent = stop.time || '';
        time.classList.remove('is-pending');
      }
      if (detail) detail.textContent = stop.detail || stop.prompt || '';
    } else {
      if (time) {
        time.textContent = state.showValue ? stop.time : 'Calculated';
        time.classList.toggle('is-pending', !state.showValue);
      }
      if (detail) detail.textContent = state.showValue ? (stop.detail || '') : '';
    }
    if (spinner) spinner.hidden = !state.spinning;
  }
  syncLinks();
  const postingButton = document.querySelector('#trip-posting-open');
  const postingSpin = document.querySelector('#trip-posting-spin');
  if (postingButton && postingSpin) {
    const calculatedIds = Object.keys(snapshot.stops).filter((id) => {
      const card = document.querySelector(`[data-stop="${id}"]`);
      return isCalculated(id, leg) && card && !card.hidden;
    });
    const pending = calculatedIds.some((id) => !reveal.get(id)?.showValue);
    const postingReady = Boolean(snapshot.ticket) && !pending;
    const postingKey = calculatedIds.map((id) => dependencyKey(id, body)).join('||');
    syncSpin('posting', postingKey, postingReady);
    const posting = spinStarted.get('posting');
    const postingDue = Boolean(posting && posting.key === postingKey && posting.due);
    postingSpin.hidden = !postingReady || postingDue;
    postingButton.hidden = !postingReady || !postingDue;
  }
  latestTicket = snapshot.ticket;
  return snapshot;
}

function paintFromDrives(drives) {
  let input;
  try {
    input = readFlowInput(requestBody());
  } catch (error) {
    setStatus(error.message || 'Check the minutes you entered.', 'error');
    return null;
  }
  const snapshot = paintSnapshot(flowSnapshot(input, drives), requestBody());
  if (snapshot.warnings?.[0]) setStatus(snapshot.warnings[0], 'error');
  else setStatus('');
  return snapshot;
}

function schedulePreview() {
  window.clearTimeout(previewTimer);
  syncLeaveDate();
  markNeededInputs();
  paintFromDrives(lastDrives);
  previewTimer = window.setTimeout(runPreview, 350);
}

async function runPreview() {
  const body = requestBody();
  const key = driveKey(body);
  if (key === lastDriveKey) {
    paintFromDrives(lastDrives);
    return;
  }
  const schoolReady = Boolean(body.schoolCode && (body.schoolCode !== 'OTHER' || body.schoolLocation.length >= 3));
  const siteReady = body.site.length >= 3;
  if (!schoolReady && !siteReady) {
    lastDriveKey = key;
    lastDrives = {};
    paintFromDrives(lastDrives);
    return;
  }
  const serial = ++previewSerial;
  previewAbort?.abort();
  previewAbort = new AbortController();
  setStatus('Checking the drive…', 'wait');
  try {
    const response = await fetch('/api/field-trip-preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: previewAbort.signal,
    });
    const payload = await response.json().catch(() => ({}));
    if (serial !== previewSerial) return;
    if (!response.ok) throw new Error(payload.error || 'Could not check that drive.');
    lastDriveKey = key;
    lastDrives = payload.drives || {};
    const snapshot = paintFromDrives(lastDrives);
    if (payload.errors?.[0]) setStatus(payload.errors[0], 'error');
    else if (snapshot?.warnings?.[0]) setStatus(snapshot.warnings[0], 'error');
  } catch (error) {
    if (error.name === 'AbortError' || serial !== previewSerial) return;
    setStatus(error.message || 'Could not check that drive.', 'error');
  }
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
  if (defaults.loadMinutes != null) document.querySelector('#trip-load').value = defaults.loadMinutes;
  if (defaults.unloadMinutes != null) document.querySelector('#trip-unload').value = defaults.unloadMinutes;
  if (defaults.postTripMinutes != null) document.querySelector('#trip-post').value = defaults.postTripMinutes;
  if (defaults.roundClockIn != null) document.querySelector('#trip-round-in').checked = Boolean(defaults.roundClockIn);
  if (defaults.roundClockOut != null) document.querySelector('#trip-round-out').checked = Boolean(defaults.roundClockOut);
}

form.addEventListener('submit', (event) => event.preventDefault());
form.addEventListener('input', schedulePreview);
form.addEventListener('change', schedulePreview);
schoolNode.addEventListener('change', showSchool);
form.querySelectorAll('input[name="leg"]').forEach((radio) => {
  radio.addEventListener('change', () => {
    showLeg();
    schedulePreview();
  });
});
document.querySelector('#trip-posting-open').addEventListener('click', () => {
  if (!latestTicket) {
    setStatus('Fill in the school, the destination, and the times the bus leaves. The hallway posting opens once those clocks are in.', 'error');
    return;
  }
  localStorage.setItem(SHEET_DOC_KEY, JSON.stringify(stateFromForm()));
  const url = `/field-trip?hallway-sheet=${Date.now()}`;
  const features = 'popup=yes,width=1100,height=900,resizable=yes,scrollbars=yes';
  const opened = window.open(url, 'hallway-trip-sheet', features);
  const finish = (sheetWindow) => {
    if (!sheetWindow || sheetWindow.closed) return false;
    let href = '';
    try {
      href = sheetWindow.location.href;
    } catch {
      href = '';
    }
    if (!href.includes('hallway-sheet')) return false;
    sheetWindow.focus();
    setStatus('');
    return true;
  };
  if (finish(opened)) return;
  window.setTimeout(() => {
    const existing = window.open('', 'hallway-trip-sheet');
    if (finish(existing)) return;
    if (existing && !existing.closed) {
      try {
        if (existing.location.href === 'about:blank') existing.close();
      } catch {
        existing.close();
      }
    }
    setStatus('Allow pop-up windows to open the hallway trip sheet.', 'error');
  }, 300);
});

function bootHallwaySheet() {
  document.title = 'Hallway Trip Sheet';
  let state = null;
  try {
    state = JSON.parse(localStorage.getItem(SHEET_DOC_KEY) || 'null');
  } catch {
    state = null;
  }
  if (!state) {
    setStatus('Create the hallway trip sheet from the field trip form.', 'error');
    return;
  }
  renderPosting(state, { scroll: false });
  revealPosting();
}

bindPenSetting(document.querySelector('#pen-setting'));
paintPenControls();
window.addEventListener('storage', (event) => {
  if (event.key !== PEN_KEY) return;
  applyPen(loadPen());
  paintPenControls();
});

if (hallwaySheetWindow) {
  bootHallwaySheet();
} else {
  installSpinners();
  showLeg();
  document.querySelector('#trip-date').value = todayKey();
  paintFromDrives({});
  schedulePreview();
}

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
  setStatus('Sample trip is filled in.', 'ok');
  schedulePreview();
}

loadSchools()
  .then(() => {
    if (hallwaySheetWindow) return;
    if (new URLSearchParams(location.search).has('example')) fillExample();
  })
  .catch((error) => {
    setStatus(error.message || 'The school list could not be loaded.', 'error');
  });
