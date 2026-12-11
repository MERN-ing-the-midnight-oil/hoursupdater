import {
  HABIT_MAIL_SECTIONS,
  driverHabitsMarkup,
  driverZoomMarkup,
  driversFromOfficeState,
  yardChangesFromProfiles,
} from '../src/driverHabits.js';

const OFFICE_KEY = 'transportation-timechange.v1';

const mailForm = document.querySelector('#habit-mail');
const mailIncludes = document.querySelector('#mail-includes');
const driverSelect = document.querySelector('#habit-driver');
const driverNameLabel = document.querySelector('#habit-driver-name-label');
const driverNameInput = document.querySelector('#habit-driver-name');
const routesLabel = document.querySelector('#habit-routes-label');
const routesInput = document.querySelector('#habit-routes');
const driverRoutes = document.querySelector('#habit-driver-routes');
const updateButton = document.querySelector('#habit-update');
const statusNode = document.querySelector('#habit-status');
const reportNode = document.querySelector('#habit-report');
let currentReport = null;
let zoomName = '';

function setStatus(node, message, kind) {
  if (!node) return;
  node.textContent = message || '';
  node.classList.toggle('is-error', kind === 'error');
}

function pacificToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function officeState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(OFFICE_KEY) || 'null');
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function officeProfiles() {
  const profiles = officeState()?.profiles ? Object.values(officeState().profiles) : [];
  return profiles.map((profile) => ({
    name: profile?.name || '',
    driver_name: profile?.driver_name || '',
    assignments: Array.isArray(profile?.assignments) ? profile.assignments : [],
  }));
}

function yardSince() {
  return yardChangesFromProfiles(officeProfiles());
}

function reportBody(extra = {}) {
  return JSON.stringify({ yardSince: yardSince(), profiles: officeProfiles(), ...extra });
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    method: options.method || 'GET',
    headers: {
      ...(options.body ? { 'content-type': 'application/json' } : {}),
    },
    body: options.body,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Driver Habits could not be opened.');
  return data;
}

function mailChecks() {
  const include = {};
  for (const section of HABIT_MAIL_SECTIONS) {
    const box = mailIncludes?.querySelector(`#mail-${section.id}`);
    include[section.id] = Boolean(box?.checked);
  }
  return include;
}

function renderMailChecks(include) {
  if (!mailIncludes) return;
  if (!mailIncludes.childElementCount) {
    for (const section of HABIT_MAIL_SECTIONS) {
      const label = document.createElement('label');
      label.className = 'habit-check';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.id = `mail-${section.id}`;
      box.checked = include?.[section.id] !== false;
      label.append(box, document.createTextNode(section.label));
      mailIncludes.append(label);
    }
    return;
  }
  for (const section of HABIT_MAIL_SECTIONS) {
    const box = mailIncludes.querySelector(`#mail-${section.id}`);
    if (box) box.checked = include?.[section.id] !== false;
  }
}

function fillDrivers() {
  if (!driverSelect) return;
  const drivers = driversFromOfficeState(officeState(), pacificToday());
  const current = driverSelect.value;
  driverSelect.replaceChildren();
  for (const driver of drivers) {
    const option = document.createElement('option');
    option.value = driver.name;
    option.textContent = driver.name;
    option.dataset.routes = JSON.stringify(driver.routes);
    driverSelect.append(option);
  }
  const custom = document.createElement('option');
  custom.value = '__custom__';
  custom.textContent = drivers.length ? 'Someone else' : 'Type a name';
  driverSelect.append(custom);
  if ([...driverSelect.options].some((option) => option.value === current)) driverSelect.value = current;
  else driverSelect.value = drivers[0]?.name || '__custom__';
  showDriverFields();
}

function chosenDriver() {
  const custom = !driverSelect || driverSelect.value === '__custom__';
  if (!custom) {
    const option = driverSelect.selectedOptions[0];
    let routes = [];
    try {
      routes = JSON.parse(option?.dataset.routes || '[]');
    } catch {
      routes = [];
    }
    return { name: driverSelect.value, routes };
  }
  const routes = String(routesInput?.value || '')
    .split(',')
    .map((route) => route.trim())
    .filter(Boolean);
  return { name: driverNameInput?.value.trim() || '', routes };
}

function showDriverFields() {
  const custom = !driverSelect || driverSelect.value === '__custom__';
  if (driverNameLabel) driverNameLabel.hidden = !custom;
  if (routesLabel) routesLabel.hidden = !custom;
  const chosen = chosenDriver();
  if (!driverRoutes) return;
  if (custom) {
    driverRoutes.textContent = chosen.routes.length ? '' : 'Type the driver and the routes this letter should cover.';
    return;
  }
  driverRoutes.textContent = chosen.routes.length ? `Routes: ${chosen.routes.join(', ')}` : 'That driver has no route saved on this computer.';
}

function showReport(report) {
  currentReport = report;
  if (reportNode) reportNode.innerHTML = driverHabitsMarkup(report);
  renderMailChecks(report?.mail);
  fillDrivers();
  if (updateButton) {
    updateButton.textContent = report?.progress?.remaining ? 'Update from the buses' : 'Read today again';
  }
  if (zoomName) showZoom(zoomName);
}

function showZoom(name, { scroll = false } = {}) {
  zoomName = name || '';
  const node = reportNode?.querySelector('#habit-zoom');
  const select = reportNode?.querySelector('[data-habit-zoom]');
  if (select && select.value !== zoomName) select.value = zoomName;
  if (!node) return;
  const driver = (currentReport?.year?.summary?.drivers || []).find((item) => item.name === zoomName);
  if (!driver) {
    node.hidden = true;
    node.replaceChildren();
    return;
  }
  node.hidden = false;
  node.innerHTML = driverZoomMarkup(driver);
  if (scroll) node.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function showCategory(id) {
  if (!reportNode || !id) return;
  for (const button of reportNode.querySelectorAll('[data-habit-category]')) {
    const selected = button.getAttribute('data-habit-category') === id;
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-pressed', selected ? 'true' : 'false');
  }
  for (const panel of reportNode.querySelectorAll('[data-habit-panel]')) {
    panel.hidden = panel.getAttribute('data-habit-panel') !== id;
  }
}

async function openReport() {
  const data = await request('/api/driver-habits/report', {
    method: 'POST',
    body: reportBody(),
  });
  showReport(data.report);
  setStatus(statusNode, '');
}

reportNode?.addEventListener('click', (event) => {
  const category = event.target.closest('[data-habit-category]');
  if (category && reportNode.contains(category)) {
    showCategory(category.getAttribute('data-habit-category'));
    return;
  }
  const driver = event.target.closest('[data-habit-driver]');
  if (driver && reportNode.contains(driver)) {
    showZoom(driver.getAttribute('data-habit-driver'), { scroll: true });
    return;
  }
  if (event.target.closest('[data-habit-zoom-close]')) showZoom('');
});

reportNode?.addEventListener('change', (event) => {
  if (!event.target.matches('[data-habit-zoom]')) return;
  showZoom(event.target.value, { scroll: true });
});

driverSelect?.addEventListener('change', showDriverFields);

mailForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const driver = chosenDriver();
  const submit = mailForm.querySelector('button[type="submit"]');
  if (submit) submit.disabled = true;
  try {
    await request('/api/driver-habits/settings', {
      method: 'PUT',
      body: reportBody({ mail: mailChecks() }),
    });
    const data = await request('/api/driver-habits/email', {
      method: 'POST',
      body: reportBody({ name: driver.name, routes: driver.routes }),
    });
    setStatus(statusNode, `A draft is open in Mail for ${data.to}. It is not sent until you send it.`);
  } catch (error) {
    setStatus(statusNode, error.message, 'error');
  } finally {
    if (submit) submit.disabled = false;
  }
});

updateButton?.addEventListener('click', async () => {
  updateButton.disabled = true;
  try {
    let guard = 0;
    while (guard < 220) {
      const step = await request('/api/driver-habits/collect', {
        method: 'POST',
        body: reportBody({ force: false }),
      });
      if (!step.date) break;
      setStatus(statusNode, `Saved ${step.date}. ${step.collected} of ${step.schoolDaysSoFar} school days.`);
      guard += 1;
    }
    const latest = await request('/api/driver-habits/collect', {
      method: 'POST',
      body: reportBody({ force: true }),
    });
    showReport(latest.report);
    setStatus(
      statusNode,
      latest.date ? `Saved ${latest.date}. ${latest.collected} of ${latest.schoolDaysSoFar} school days.` : 'The saved school days are up to date.'
    );
  } catch (error) {
    setStatus(statusNode, error.message, 'error');
    try {
      await openReport();
    } catch {
      // The status line already says what failed.
    }
  } finally {
    updateButton.disabled = false;
  }
});

openReport().catch((error) => {
  setStatus(statusNode, error.message, 'error');
});
