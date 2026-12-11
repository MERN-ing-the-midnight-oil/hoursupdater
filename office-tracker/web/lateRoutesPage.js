import { consistentLateMatches } from '../src/lateRoutes.js';

const OFFICE_KEY = 'transportation-timechange.v1';
const statusNode = document.querySelector('#late-status');
const reportNode = document.querySelector('#late-report');
const sensitivityNode = document.querySelector('#late-sensitivity');
const SENSITIVITY_KEY = 'late-routes-sensitivity.v1';
const ALERT_KEY = 'late-routes-consistent.v1';
const ALERT_SEEN_KEY = 'late-routes-alert-seen.v1';
const SENSITIVITY_LIMIT = 10;
const LEVELS = [
  ['elementary', 'Elementary'],
  ['middle', 'Middle school'],
  ['high', 'High school'],
];

let report = null;
let sensitivity = loadSensitivity();
let tipSerial = 0;
const tipStore = new Map();

function setStatus(message, kind) {
  if (!statusNode) return;
  statusNode.textContent = message || '';
  statusNode.classList.toggle('is-error', kind === 'error');
}

function prettyDate(iso) {
  const match = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return iso;
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))));
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function loadSensitivity() {
  const blank = {
    elementary: { am: 0, pm: 0 },
    middle: { am: 0, pm: 0 },
    high: { am: 0, pm: 0 },
  };
  try {
    const saved = JSON.parse(localStorage.getItem(SENSITIVITY_KEY) || 'null');
    for (const [level] of LEVELS) {
      for (const side of ['am', 'pm']) {
        const value = Number(saved?.[level]?.[side]);
        if (Number.isInteger(value)) blank[level][side] = Math.max(-SENSITIVITY_LIMIT, Math.min(SENSITIVITY_LIMIT, value));
      }
    }
  } catch {
    /* keep the Bells themselves as the cutoff */
  }
  return blank;
}

function saveSensitivity() {
  try {
    localStorage.setItem(SENSITIVITY_KEY, JSON.stringify(sensitivity));
  } catch {
    /* the slider still works for this visit */
  }
}

function clock(minutes) {
  const day = ((Math.round(minutes) % 1440) + 1440) % 1440;
  let hour = Math.floor(day / 60);
  const minute = day % 60;
  const suffix = hour >= 12 ? 'p.m.' : 'a.m.';
  hour = hour % 12 || 12;
  return `${hour}:${String(minute).padStart(2, '0')} ${suffix}`;
}

function timeName(side) {
  return side === 'pm' ? 'Dismissal Time' : 'Start Time';
}

function sensitivityPhrase(minutes, side) {
  const name = timeName(side);
  if (minutes === 0) return `at the ${name}`;
  const count = Math.abs(minutes);
  const unit = count === 1 ? 'minute' : 'minutes';
  return minutes < 0 ? `${count} ${unit} before the ${name}` : `${count} ${unit} after the ${name}`;
}

function boardRouteNumber(route) {
  const label = String(route || '').trim().replace(/\s+/g, ' ');
  const sped = label.match(/^s(?:-|\s+)?(\d+)$/i);
  return sped ? sped[1] : label;
}

function compareRouteNames(a, b) {
  const aSped = /^s/i.test(a) ? 1 : 0;
  const bSped = /^s/i.test(b) ? 1 : 0;
  const aNumber = Number(String(a).replace(/\D/g, '')) || 0;
  const bNumber = Number(String(b).replace(/\D/g, '')) || 0;
  return aSped - bSped || aNumber - bNumber || String(a).localeCompare(String(b));
}

function spanMode() {
  return reportNode?.querySelector('input[name="late-span"]:checked')?.value || 'day';
}

function chooseSpan(mode) {
  const radio = reportNode?.querySelector(`input[name="late-span"][value="${mode}"]`);
  if (radio) radio.checked = true;
}

function selectedDays() {
  const days = report?.days || [];
  const mode = spanMode();
  if (mode === 'last') {
    const count = Math.max(1, Math.min(days.length, Number(reportNode?.querySelector('#late-last')?.value) || 1));
    return days.slice(0, count);
  }
  if (mode === 'range') {
    const fromValue = reportNode?.querySelector('#late-from')?.value || '';
    const toValue = reportNode?.querySelector('#late-to')?.value || '';
    const from = fromValue <= toValue ? fromValue : toValue;
    const to = fromValue <= toValue ? toValue : fromValue;
    return days.filter((day) => day.date >= from && day.date <= to);
  }
  const date = reportNode?.querySelector('#late-day')?.value || days[0]?.date || '';
  return days.filter((day) => day.date === date);
}

function spanHeading(days) {
  const dates = days.map((day) => day.date).sort();
  if (!dates.length) return 'No school days selected';
  if (dates.length === 1) return prettyDate(dates[0]);
  const span = `${prettyDate(dates[0])} – ${prettyDate(dates[dates.length - 1])}`;
  return spanMode() === 'last' ? `Last ${dates.length} school days, ${span}` : span;
}

function bellFor(level, side, day) {
  const bells = report?.bells?.[level];
  if (!bells) return null;
  if (side === 'am') return bells.am;
  return day?.earlyRelease ? bells.earlyPm : bells.pm;
}

function lateArrivals(arrivals, sensitivityMinutes) {
  return (arrivals || [])
    .filter((item) => Number(item.minutesAfterBell) >= sensitivityMinutes)
    .slice()
    .sort((a, b) => compareRouteNames(a.route, b.route));
}

function minutesLabel(minutes) {
  const shown = Math.round(minutes);
  return shown === 1 ? '1 min' : `${shown} min`;
}

function pillScale(minutesLate) {
  const minutes = Math.max(0, Math.round(Number(minutesLate) || 0));
  return 1 + minutes * 0.14;
}

function officeProfiles() {
  try {
    const parsed = JSON.parse(localStorage.getItem(OFFICE_KEY) || 'null');
    const profiles = parsed?.profiles;
    if (!profiles || typeof profiles !== 'object') return [];
    return Object.values(profiles);
  } catch {
    return [];
  }
}

function routeIdentity(route) {
  const text = String(route || '').trim();
  const sped = text.match(/^s\s*-?\s*0*(\d+)\b/i);
  if (sped) return `s${Number(sped[1])}`;
  const plain = text.match(/^0*(\d+)$/);
  if (plain) return `r${Number(plain[1])}`;
  return text.toLowerCase();
}

function driverForRoute(route, date) {
  const id = routeIdentity(route);
  const profile = officeProfiles().find((item) => routeIdentity(item?.name || item?.route || '') === id);
  if (!profile) return '';
  const assignments = Array.isArray(profile.assignments) ? profile.assignments : [];
  const match = [...assignments]
    .reverse()
    .find((item) => item?.from && item.from <= date && (!item.until || date < item.until));
  return String(match?.driver_name || profile.driver_name || '').trim();
}

function minuteMark(instance) {
  const scale = pillScale(instance.minutesLate).toFixed(2);
  const arrived = Number.isFinite(instance.arrived) ? clock(instance.arrived) : '';
  const date = prettyDate(instance.date);
  const label = arrived ? `${date}, arrived ${arrived}` : date;
  return `<span class="late-mins" style="--late-scale:${scale}" data-date="${escapeHtml(date)}" data-arrived="${escapeHtml(arrived)}" aria-label="${escapeHtml(label)}">${escapeHtml(minutesLabel(instance.minutesLate))}</span>`;
}

function rememberTip(group) {
  const id = String(++tipSerial);
  tipStore.set(id, group);
  return id;
}

function routeCluster(group) {
  const route = boardRouteNumber(group.route);
  const instances = group.instances.slice().sort((a, b) => b.date.localeCompare(a.date));
  const detail = { ...group, instances };
  const id = rememberTip(detail);
  const label = tipPlain(detail);
  if (instances.length === 1) {
    const scale = pillScale(instances[0].minutesLate).toFixed(2);
    return `<span class="late-pill" style="--late-scale:${scale}" data-tip="${id}" tabindex="0" aria-label="${escapeHtml(label)}"><span class="late-route-num">${escapeHtml(route)}</span>${minuteMark(instances[0])}</span>`;
  }
  const worst = Math.max(...instances.map((item) => item.minutesLate));
  const marks = instances.map((item) => minuteMark(item)).join('');
  return `<span class="late-pill late-cluster" data-tip="${id}" tabindex="0" aria-label="${escapeHtml(label)}"><span class="late-route-num" style="--late-scale:${pillScale(worst).toFixed(2)}">${escapeHtml(route)}</span><span class="late-instances">${marks}</span></span>`;
}

function tipPlain(group) {
  const route = boardRouteNumber(group.route);
  return group.instances
    .map((item) => {
      const driver = driverForRoute(group.route, item.date) || 'No driver saved for this route';
      const bus = item.bus ? `Bus ${item.bus}` : 'Bus not recorded';
      const schools = (item.schools || []).join(', ');
      const arrived = Number.isFinite(item.arrived) ? `Arrived ${clock(item.arrived)}` : '';
      const scheduled = Number.isFinite(item.scheduled) ? `scheduled ${clock(item.scheduled)}` : '';
      const times = [arrived, scheduled, `${minutesLabel(item.minutesLate)} late`].filter(Boolean).join(', ');
      return [driver, `Route ${route} ${item.portion || ''}`.trim(), bus, prettyDate(item.date), times, schools]
        .filter(Boolean)
        .join('. ');
    })
    .join(' ');
}

function tipMarkup(group) {
  const route = boardRouteNumber(group.route);
  const blocks = group.instances
    .map((item) => {
      const driver = driverForRoute(group.route, item.date) || 'No driver saved for this route';
      const bus = item.bus ? `Bus ${escapeHtml(item.bus)}` : 'Bus not recorded';
      const schools = (item.schools || []).map((name) => escapeHtml(name)).join(', ');
      const arrived = Number.isFinite(item.arrived) ? `Arrived ${escapeHtml(clock(item.arrived))}` : '';
      const scheduled = Number.isFinite(item.scheduled) ? `scheduled ${escapeHtml(clock(item.scheduled))}` : '';
      const times = [arrived, scheduled, `${escapeHtml(minutesLabel(item.minutesLate))} late`].filter(Boolean).join(', ');
      return `<div class="late-tip-day"><p class="late-tip-driver">${escapeHtml(driver)}</p><p>${escapeHtml(prettyDate(item.date))} · ${bus}</p><p>${times}.</p>${schools ? `<p>${schools}</p>` : ''}</div>`;
    })
    .join('');
  return `<p class="late-tip-route">Route ${escapeHtml(route)}${group.portion ? ` · ${escapeHtml(group.portion)}` : ''}</p>${blocks}`;
}

function lateGroups(days, code, side, sensitivityMinutes) {
  const groups = new Map();
  for (const day of days) {
    const school = (day.schools || []).find((item) => item.code === code);
    for (const item of lateArrivals(school?.[side], sensitivityMinutes)) {
      const group = groups.get(item.route) || { route: item.route, portion: item.portion || '', instances: [] };
      group.instances.push({
        date: day.date,
        minutesLate: Number(item.minutesAfterBell) - sensitivityMinutes,
        bus: item.bus || '',
        schools: item.schools || [],
        scheduled: item.scheduled,
        arrived: item.arrived,
        portion: item.portion || '',
      });
      groups.set(item.route, group);
    }
  }
  return [...groups.values()].sort((a, b) => compareRouteNames(a.route, b.route));
}

function groupedPills(days, school, side) {
  const groups = lateGroups(days, school.code, side, sensitivity[school.level]?.[side] ?? 0);
  if (!groups.length) return '';
  return `<div class="late-pills">${groups.map((group) => routeCluster(group)).join('')}</div>`;
}

function sharedSide(side) {
  const values = LEVELS.map(([level]) => sensitivity[level][side]);
  return values.every((value) => value === values[0]) ? values[0] : null;
}

function masterPhrase(minutes, side) {
  const name = timeName(side);
  const which = side === 'pm' ? 'PM' : 'AM';
  if (minutes == null) return `Each level has its own ${which} cutoff.`;
  if (minutes === 0) return `Every ${which} cutoff is at the ${name}.`;
  const count = Math.abs(minutes);
  const unit = count === 1 ? 'minute' : 'minutes';
  return `${count} ${unit} ${minutes < 0 ? 'before' : 'after'} every ${name}.`;
}

function masterSlider(side, label) {
  const value = sharedSide(side) ?? 0;
  return `<label class="late-slider"><span class="late-slider-name">${label}</span><input id="late-master-${side}" data-master="${side}" type="range" min="${-SENSITIVITY_LIMIT}" max="${SENSITIVITY_LIMIT}" step="1" value="${value}" aria-label="${label}" /><span class="late-scale"><span>${SENSITIVITY_LIMIT} min before</span><span>${timeName(side)}</span><span>${SENSITIVITY_LIMIT} min after</span></span><span class="late-cutoff" data-cutoff="master-${side}"></span></label>`;
}

function sensitivityMarkup() {
  const levels = LEVELS.map(
    ([level, label]) => `<div class="late-level late-${level}"><h3>${label}</h3>${slider(level, 'am', 'AM arrival')}${slider(level, 'pm', 'PM arrival')}</div>`
  ).join('');
  const master = `<div class="late-master">${masterSlider('am', 'All AM')}${masterSlider('pm', 'All PM')}<button type="button" id="late-reset">Reset</button></div>`;
  return `<section class="late-sensitivity"><h2>What are we calling LATE?</h2><p class="late-note">All AM sets every morning cutoff. All PM sets every afternoon cutoff. A level slider changes only that arrival. A route is late when it arrives at the cutoff or later.</p>${master}<div class="late-levels">${levels}</div></section>`;
}

function writeSide(side, minutes) {
  const value = Math.max(-SENSITIVITY_LIMIT, Math.min(SENSITIVITY_LIMIT, Number(minutes) || 0));
  for (const [level] of LEVELS) {
    sensitivity[level][side] = value;
    const input = sensitivityNode?.querySelector(`input[data-level="${level}"][data-side="${side}"]`);
    if (input) input.value = String(value);
  }
  const master = sensitivityNode?.querySelector(`#late-master-${side}`);
  if (master) master.value = String(value);
}

function setSideSensitivity(side, minutes) {
  writeSide(side, minutes);
  saveSensitivity();
  paint();
}

function resetSensitivity() {
  writeSide('am', 0);
  writeSide('pm', 0);
  saveSensitivity();
  paint();
}

function slider(level, side, name) {
  const value = sensitivity[level][side];
  return `<label class="late-slider"><span class="late-slider-name">${name}</span><input type="range" min="${-SENSITIVITY_LIMIT}" max="${SENSITIVITY_LIMIT}" step="1" data-level="${level}" data-side="${side}" value="${value}" aria-label="${name}" /><span class="late-scale"><span>${SENSITIVITY_LIMIT} min before</span><span>${timeName(side)}</span><span>${SENSITIVITY_LIMIT} min after</span></span><span class="late-cutoff" data-cutoff="${level}-${side}"></span></label>`;
}

function paintCutoffs(days) {
  const sample = days.find((day) => day) || null;
  const mixedAfternoon = days.some((day) => day.earlyRelease) && days.some((day) => !day.earlyRelease);
  for (const [level] of LEVELS) {
    for (const side of ['am', 'pm']) {
      const node = sensitivityNode?.querySelector(`[data-cutoff="${level}-${side}"]`);
      const input = sensitivityNode?.querySelector(`input[data-level="${level}"][data-side="${side}"]`);
      const minutes = sensitivity[level][side];
      const bell = bellFor(level, side, sample);
      const phrase = sensitivityPhrase(minutes, side);
      const cutoff =
        side === 'pm' && mixedAfternoon
          ? `${phrase}. The Dismissal Time follows each day.`
          : bell == null
            ? phrase
            : `${phrase}. Cutoff ${clock(bell + minutes)}`;
      if (node) node.textContent = cutoff;
      if (input) {
        input.value = String(minutes);
        input.setAttribute('aria-valuetext', cutoff);
      }
    }
  }
  for (const side of ['am', 'pm']) {
    const master = sensitivityNode?.querySelector(`#late-master-${side}`);
    const masterNote = sensitivityNode?.querySelector(`[data-cutoff="master-${side}"]`);
    const shared = sharedSide(side);
    const masterText = masterPhrase(shared, side);
    if (shared != null && master) master.value = String(shared);
    if (masterNote) masterNote.textContent = masterText;
    if (master) master.setAttribute('aria-valuetext', masterText);
  }
}

function earlyNote(days) {
  if (!days.length || days.every((day) => !day.earlyRelease)) return '';
  if (days.every((day) => day.earlyRelease)) {
    return '<p class="late-note">Early dismissal. The afternoon Bell is <span class="late-elementary">elementary 12:20 p.m.</span>, <span class="late-high">high school 1:15 p.m.</span>, and <span class="late-middle">middle school 2:00 p.m.</span></p>';
  }
  const count = days.filter((day) => day.earlyRelease).length;
  return `<p class="late-note">Includes ${count} early dismissal ${count === 1 ? 'day' : 'days'}. Those afternoons use the early dismissal Bell.</p>`;
}

function paintChart(days) {
  const chart = reportNode?.querySelector('#late-chart');
  if (!chart) return;
  tipStore.clear();
  hideTip();
  if (!(report?.days || []).length) {
    chart.innerHTML = '<p class="late-note">No school days have bus data yet.</p>';
    return;
  }
  if (!days.length) {
    chart.innerHTML = '<p class="late-note">No school days are in this span.</p>';
    return;
  }
  const unscored = days.filter((day) => day.note === 'no-gps').map((day) => prettyDate(day.date));
  const note = unscored.length ? `<p class="late-note">Zonar had no path for ${escapeHtml(unscored.join(', '))}, so ${unscored.length === 1 ? 'that day was' : 'those days were'} not scored.</p>` : '';
  const roster = days.find((day) => day.schools?.length)?.schools || [];
  const rows = roster.map((school) => ({
    school,
    am: groupedPills(days, school, 'am'),
    pm: groupedPills(days, school, 'pm'),
  }));
  const groups = LEVELS.map(([level, label]) => {
    const body = rows
      .filter((row) => row.school.level === level)
      .map(
        (row) =>
          `<tr><td><span class="late-school">${escapeHtml(row.school.name)}</span></td><td data-label="Late AM arrivals">${row.am}</td><td data-label="Late PM arrivals">${row.pm}</td></tr>`
      )
      .join('');
    if (!body) return '';
    return `<section class="late-group late-${level}"><h3>${label}</h3><table class="late-table"><thead><tr><th>School</th><th>Late AM arrivals</th><th>Late PM arrivals</th></tr></thead><tbody>${body}</tbody></table></section>`;
  }).join('');
  const table = groups || '<p class="late-note">No routes arrived at or after these cutoffs.</p>';
  chart.innerHTML = `<article class="late-card"><h2>${escapeHtml(spanHeading(days))}</h2>${earlyNote(days)}${note}${table}</article>`;
}

function paint() {
  const days = selectedDays();
  paintCutoffs(days);
  paintChart(days);
}

function mount() {
  const days = report?.days || [];
  sensitivityNode.innerHTML = sensitivityMarkup();
  if (!days.length) {
    reportNode.innerHTML = '<p class="late-note">No school days have bus data yet.</p>';
    paintCutoffs([]);
    return;
  }
  const options = days.map((day) => `<option value="${escapeHtml(day.date)}">${escapeHtml(prettyDate(day.date))}</option>`).join('');
  const lastCount = Math.min(5, days.length);
  reportNode.innerHTML = `<div class="late-span"><div class="late-span-row"><label class="late-span-choice"><input type="radio" name="late-span" value="day" checked /> One day</label><select id="late-day" aria-label="School day">${options}</select></div><div class="late-span-row"><label class="late-span-choice"><input type="radio" name="late-span" value="last" /> Last</label><input id="late-last" type="number" min="1" max="${days.length}" value="${lastCount}" aria-label="Number of school days" /><span>school days</span></div><div class="late-span-row"><label class="late-span-choice"><input type="radio" name="late-span" value="range" /> From</label><select id="late-from" aria-label="From school day">${options}</select><span>to</span><select id="late-to" aria-label="To school day">${options}</select></div></div><div id="late-chart"></div>`;
  paint();
}

sensitivityNode?.addEventListener('input', (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.type !== 'range') return;
  if (input.dataset.master === 'am' || input.dataset.master === 'pm') {
    setSideSensitivity(input.dataset.master, Number(input.value));
    return;
  }
  const level = input.dataset.level;
  const side = input.dataset.side;
  if (!sensitivity[level] || (side !== 'am' && side !== 'pm')) return;
  sensitivity[level][side] = Number(input.value);
  saveSensitivity();
  paint();
});

sensitivityNode?.addEventListener('click', (event) => {
  if (!(event.target instanceof Element) || !event.target.closest('#late-reset')) return;
  resetSensitivity();
});

reportNode?.addEventListener('change', (event) => {
  const id = event.target.id;
  if (id === 'late-day') chooseSpan('day');
  if (id === 'late-last') chooseSpan('last');
  if (id === 'late-from' || id === 'late-to') chooseSpan('range');
  if (event.target.name === 'late-span' || id === 'late-day' || id === 'late-last' || id === 'late-from' || id === 'late-to') paint();
});

reportNode?.addEventListener('input', (event) => {
  if (event.target.id !== 'late-last') return;
  chooseSpan('last');
  paint();
});

function tipElement() {
  let tip = document.querySelector('#late-tip');
  if (tip) return tip;
  tip = document.createElement('div');
  tip.id = 'late-tip';
  tip.className = 'late-tip';
  tip.hidden = true;
  document.body.appendChild(tip);
  return tip;
}

function hideTip() {
  const tip = document.querySelector('#late-tip');
  if (tip) tip.hidden = true;
}

function showTip(subject) {
  const tip = tipElement();
  if (subject.classList.contains('late-mins')) {
    const date = subject.dataset.date || '';
    const arrived = subject.dataset.arrived || '';
    if (!date && !arrived) {
      hideTip();
      return;
    }
    tip.innerHTML = `<p class="late-tip-driver">${escapeHtml(date)}</p>${arrived ? `<p>Arrived ${escapeHtml(arrived)}</p>` : ''}`;
  } else {
    const detail = tipStore.get(subject.dataset.tip || '');
    if (!detail) {
      hideTip();
      return;
    }
    tip.innerHTML = tipMarkup(detail);
  }
  tip.hidden = false;
  const rect = subject.getBoundingClientRect();
  const width = tip.offsetWidth;
  const height = tip.offsetHeight;
  const left = Math.min(window.innerWidth - width - 8, Math.max(8, rect.left));
  let top = rect.bottom + 8;
  if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 8);
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

function tipSubject(node) {
  if (!(node instanceof Element)) return null;
  return node.closest('.late-mins') || node.closest('.late-pill');
}

reportNode?.addEventListener('mouseover', (event) => {
  const subject = tipSubject(event.target);
  if (!subject || subject === tipSubject(event.relatedTarget)) return;
  showTip(subject);
});

reportNode?.addEventListener('mouseout', (event) => {
  const subject = tipSubject(event.target);
  if (!subject || subject === tipSubject(event.relatedTarget)) return;
  hideTip();
});

reportNode?.addEventListener('focusin', (event) => {
  const subject = tipSubject(event.target);
  if (subject) showTip(subject);
});

reportNode?.addEventListener('focusout', (event) => {
  const subject = tipSubject(event.target);
  if (!subject || subject === tipSubject(event.relatedTarget)) return;
  hideTip();
});

window.addEventListener('scroll', hideTip, true);

const alertDialog = document.querySelector('#late-alert-dialog');
const alertBody = document.querySelector('#late-alert-body');
const alertIcon = document.querySelector('#late-alert-icon');
const alertSummary = document.querySelector('#late-alert-summary');
const alertFlash = document.querySelector('#late-flash');
let alertSettings = loadAlertSettings();
let alertDismissed = loadAlertSeen();

function loadAlertSeen() {
  try {
    const parsed = JSON.parse(localStorage.getItem(ALERT_SEEN_KEY) || 'null');
    return typeof parsed?.signature === 'string' ? parsed.signature : '';
  } catch {
    return '';
  }
}

function saveAlertSeen(signature) {
  try {
    localStorage.setItem(ALERT_SEEN_KEY, JSON.stringify({ signature: String(signature || '') }));
  } catch {
    /* the alert still shows for this visit */
  }
}

function clampAlert(value, min, max, fallback) {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}

function loadAlertSettings() {
  const blank = { minutes: 10, times: 3, days: 5, flashScreen: true, flashIcon: true };
  try {
    const parsed = JSON.parse(localStorage.getItem(ALERT_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object') return blank;
    return {
      minutes: clampAlert(parsed.minutes, 1, 90, blank.minutes),
      times: clampAlert(parsed.times, 1, 180, blank.times),
      days: clampAlert(parsed.days, 1, 180, blank.days),
      flashScreen: parsed.flashScreen !== false,
      flashIcon: parsed.flashIcon !== false,
    };
  } catch {
    return blank;
  }
}

function saveAlertSettings() {
  localStorage.setItem(ALERT_KEY, JSON.stringify(alertSettings));
}

function readAlertSettings() {
  alertSettings = {
    minutes: clampAlert(document.querySelector('#late-alert-minutes')?.value, 1, 90, 10),
    times: clampAlert(document.querySelector('#late-alert-times')?.value, 1, 180, 3),
    days: clampAlert(document.querySelector('#late-alert-days')?.value, 1, 180, 5),
    flashScreen: Boolean(document.querySelector('#late-alert-screen')?.checked),
    flashIcon: Boolean(document.querySelector('#late-alert-icon-flash')?.checked),
  };
  const minutes = document.querySelector('#late-alert-minutes');
  const times = document.querySelector('#late-alert-times');
  const days = document.querySelector('#late-alert-days');
  if (minutes) minutes.value = String(alertSettings.minutes);
  if (times) times.value = String(alertSettings.times);
  if (days) days.value = String(alertSettings.days);
  saveAlertSettings();
}

function applyAlertSettings() {
  const minutes = document.querySelector('#late-alert-minutes');
  const times = document.querySelector('#late-alert-times');
  const days = document.querySelector('#late-alert-days');
  const screen = document.querySelector('#late-alert-screen');
  const icon = document.querySelector('#late-alert-icon-flash');
  if (minutes) minutes.value = String(alertSettings.minutes);
  if (times) times.value = String(alertSettings.times);
  if (days) days.value = String(alertSettings.days);
  if (screen) screen.checked = alertSettings.flashScreen;
  if (icon) icon.checked = alertSettings.flashIcon;
}

function schoolName(code) {
  return report?.days?.[0]?.schools?.find((school) => school.code === code)?.name || code;
}

function sideName(side) {
  return side === 'am' ? 'morning' : 'afternoon';
}

function alertSourceDays() {
  return (report?.days || []).filter((day) => day.forAlert !== false);
}

function alertWindowDays() {
  return Math.min(alertSettings.days, alertSourceDays().length);
}

function consistentMatches() {
  return consistentLateMatches(alertSourceDays(), alertSettings);
}

function alertSignature(matches) {
  return matches
    .map((match) => `${match.route}|${match.school}|${match.side}:${match.arrivals.map((item) => `${item.date}@${item.arrived}`).join(',')}`)
    .join('|');
}

function alertMarkup(matches) {
  const windowDays = alertWindowDays();
  const span = `in the last ${windowDays} consecutive school ${windowDays === 1 ? 'day' : 'days'}`;
  return matches
    .map((match) => {
      const count = match.arrivals.length;
      const times = count === 1 ? '1 time' : `${count} times`;
      const rows = match.arrivals
        .map((item) => {
          const bus = item.bus ? `, bus ${escapeHtml(item.bus)}` : '';
          const late = Math.round(item.minutesLate);
          return `<li>${escapeHtml(prettyDate(item.date))}${bus}. Arrived ${escapeHtml(clock(item.arrived))}, scheduled ${escapeHtml(clock(item.scheduled))}, ${late} min late.</li>`;
        })
        .join('');
      return `<div class="late-alert-route"><p><strong>Route ${escapeHtml(match.route)}</strong> was at least ${alertSettings.minutes} minutes late at ${escapeHtml(schoolName(match.school))} in the ${sideName(match.side)} ${times} ${span}.</p><ul class="late-alert-list">${rows}</ul></div>`;
    })
    .join('');
}

function flashAlertScreen() {
  if (!alertSettings.flashScreen || !alertFlash) return;
  alertFlash.hidden = false;
  alertFlash.classList.remove('is-on');
  void alertFlash.offsetWidth;
  alertFlash.classList.add('is-on');
  const stop = () => {
    alertFlash.classList.remove('is-on');
    alertFlash.hidden = true;
  };
  alertFlash.addEventListener('animationend', stop, { once: true });
  setTimeout(stop, 2600);
}

function openAlertModal(matches, { flash = false } = {}) {
  if (!alertDialog || !matches.length) return;
  if (alertBody) alertBody.innerHTML = alertMarkup(matches);
  if (!alertDialog.open) alertDialog.showModal();
  if (flash) flashAlertScreen();
}

function acknowledgeAlert(matches = consistentMatches()) {
  alertDismissed = alertSignature(matches);
  saveAlertSeen(alertDismissed);
  alertIcon?.classList.remove('is-flashing');
}

function paintAlert(matches) {
  if (alertSummary) {
    alertSummary.textContent = matches.length
      ? `${matches.length === 1 ? '1 route meets' : `${matches.length} routes meet`} this alert.`
      : 'No route meets this alert.';
  }
  const signature = alertSignature(matches);
  const pending = Boolean(matches.length) && signature !== alertDismissed;
  if (alertIcon) {
    alertIcon.hidden = !matches.length;
    alertIcon.classList.toggle('is-flashing', pending && alertSettings.flashIcon);
    alertIcon.setAttribute('aria-label', matches.length ? `Consistently late: ${matches.map((match) => match.route).join(', ')}` : 'Consistently late routes');
  }
  if (!matches.length) {
    alertDismissed = '';
    if (alertDialog?.open) alertDialog.close();
    return;
  }
  if (pending) openAlertModal(matches, { flash: true });
}

function watchConsistentRoutes() {
  applyAlertSettings();
  paintAlert(consistentMatches());
}

document.querySelector('#late-alert-form')?.addEventListener('submit', (event) => {
  event.preventDefault();
  readAlertSettings();
  alertDismissed = '';
  saveAlertSeen('');
  paintAlert(consistentMatches());
});

alertIcon?.addEventListener('click', () => {
  const matches = consistentMatches();
  acknowledgeAlert(matches);
  openAlertModal(matches);
});

alertDialog?.addEventListener('close', () => {
  acknowledgeAlert();
});

alertDialog?.addEventListener('cancel', () => {
  acknowledgeAlert();
});

document.querySelector('#late-alert-close')?.addEventListener('click', () => {
  acknowledgeAlert();
  alertDialog?.close();
});

async function openReport() {
  const response = await fetch('/api/late-routes');
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Late to School could not be opened.');
  report = data;
  mount();
  watchConsistentRoutes();
  if (data.downloadError && !/Wayfinder login/i.test(data.downloadError)) setStatus(data.downloadError, 'error');
  else setStatus('');
}

const wayfinderDialog = document.querySelector('#routefinder-dialog');
const wayfinderUser = document.querySelector('#routefinder-user');
const wayfinderPassword = document.querySelector('#routefinder-password');
const wayfinderState = document.querySelector('#routefinder-state');
const wayfinderStatus = document.querySelector('#routefinder-status');
const wayfinderSignOut = document.querySelector('#routefinder-sign-out');
let wayfinderLoginLanded = false;

function wayfinderMessage(node, message) {
  if (!node) return;
  node.hidden = !message;
  node.textContent = message || '';
}

function paintWayfinder(login) {
  const connected = Boolean(login?.connected);
  const opener = document.querySelector('#routefinder-open');
  const name = document.querySelector('#routefinder-name');
  const who = connected ? String(login.user || '').trim() : 'Sign in';
  if (wayfinderState) {
    wayfinderState.textContent = connected ? `Signed in as ${login.user}.` : 'Wayfinder is not signed in.';
  }
  if (name) name.textContent = who;
  if (opener) {
    const accessible = connected ? `Wayfinder, signed in as ${who}` : 'Wayfinder sign-in';
    opener.title = accessible;
    opener.setAttribute('aria-label', accessible);
    opener.classList.toggle('needs-wayfinder', !connected);
  }
  if (wayfinderSignOut) wayfinderSignOut.hidden = !login?.saved;
  if (wayfinderUser && login?.user) wayfinderUser.value = login.user;
  if (!login?.unknown && !connected && !wayfinderLoginLanded && !wayfinderDialog?.open) {
    wayfinderLoginLanded = true;
    wayfinderDialog?.showModal();
    wayfinderUser?.focus();
  }
}

function openWayfinder() {
  wayfinderLoginLanded = true;
  if (wayfinderPassword) wayfinderPassword.value = '';
  wayfinderMessage(wayfinderStatus, '');
  if (!wayfinderDialog?.open) wayfinderDialog?.showModal();
  wayfinderUser?.focus();
}

async function loadWayfinder() {
  try {
    const response = await fetch('/api/the-board/routefinder');
    const data = await response.json().catch(() => ({}));
    if (response.ok) paintWayfinder(data);
  } catch {
    paintWayfinder({ connected: false, unknown: true });
  }
}

document.querySelector('#routefinder-open')?.addEventListener('click', () => openWayfinder());
document.querySelector('#routefinder-cancel')?.addEventListener('click', () => wayfinderDialog?.close());

document.querySelector('#routefinder-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  wayfinderMessage(wayfinderStatus, 'Signing in…');
  try {
    const response = await fetch('/api/the-board/routefinder', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user: wayfinderUser?.value || '',
        password: wayfinderPassword?.value || '',
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'That Wayfinder sign-in was not accepted.');
    if (wayfinderPassword) wayfinderPassword.value = '';
    paintWayfinder(data);
    wayfinderDialog?.close();
  } catch (error) {
    wayfinderMessage(wayfinderStatus, error.message || 'That Wayfinder sign-in was not accepted.');
  }
});

wayfinderSignOut?.addEventListener('click', async () => {
  wayfinderMessage(wayfinderStatus, 'Signing out…');
  try {
    const response = await fetch('/api/the-board/routefinder', { method: 'DELETE' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Wayfinder could not be signed out.');
    if (wayfinderPassword) wayfinderPassword.value = '';
    paintWayfinder(data);
    wayfinderMessage(wayfinderStatus, data.connected ? `Signed in as ${data.user}.` : 'Signed out.');
  } catch (error) {
    wayfinderMessage(wayfinderStatus, error.message || 'Wayfinder could not be signed out.');
  }
});

const lateTabs = [...document.querySelectorAll('.late-tab')];

function selectLateTab(name) {
  for (const tab of lateTabs) {
    const selected = tab.dataset.lateTab === name;
    tab.setAttribute('aria-selected', selected ? 'true' : 'false');
    tab.tabIndex = selected ? 0 : -1;
    const panel = document.getElementById(tab.getAttribute('aria-controls') || '');
    if (panel) panel.hidden = !selected;
  }
}

document.querySelector('.late-tabs')?.addEventListener('click', (event) => {
  const tab = event.target.closest('.late-tab');
  if (!tab) return;
  selectLateTab(tab.dataset.lateTab);
});

document.querySelector('.late-tabs')?.addEventListener('keydown', (event) => {
  const index = lateTabs.indexOf(document.activeElement);
  if (index < 0) return;
  let next = index;
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % lateTabs.length;
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + lateTabs.length) % lateTabs.length;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = lateTabs.length - 1;
  else return;
  event.preventDefault();
  selectLateTab(lateTabs[next].dataset.lateTab);
  lateTabs[next].focus();
});

openReport().catch((error) => setStatus(error.message, 'error'));
loadWayfinder();
