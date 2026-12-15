import {
  absenceDayLabel,
  absenceMarkup,
  absencePortions,
  absencesForDate,
  addOutOfService,
  availableDrivers,
  availableMarkup,
  normalizeAvailableDrivers,
  boardDate,
  boardRuns,
  ALARM_SOUNDS,
  darkBusKey,
  darkBusBubbleRoutes,
  darkBusBubbleLines,
  darkBusAlertLabel,
  darkBuses,
  startupDismissals,
  darkBusPageMarkup,
  darkBusPills,
  darkBusScreen,
  darkBusSwitchNote,
  dispatchTileCopy,
  layoutOfficeTiles,
  moveOfficeTile,
  normalizeOfficeTileOrder,
  officePaneFocus,
  officeTileIndexAt,
  officeTileOrderFromFractions,
  outOfServiceBusesOn,
  OFFICE_TILE_IDS,
  indexPowerEvents,
  applyPowerOns,
  POWER_ON_HISTORY_DAYS,
  powerOnHistoryRows,
  powerOnHistoryMarkup,
  examplePowerOnHistory,
  sparePowerLive,
  busesAwaitingPower,
  rememberPowerOns,
  withRememberedPowerOns,
  rememberAlertTimes,
  withAlertedAt,
  darkBusSkip,
  earlyReleaseScreenFromRuns,
  earlyReleaseWatch,
  minutesNow,
  noteSchoolVisits,
  noteYardReturns,
  normalizeStudentCheckAlert,
  studentCheckBubbleLines,
  studentCheckBubbleRoutes,
  studentCheckAlerts,
  studentCheckDepartures,
  studentCheckPageMarkup,
  studentCheckRuns,
  studentCheckPills,
  studentCheckSchoolVisits,
  studentCheckScreen,
  studentCheckSwitchNote,
  studentCheckYardReturns,
  studentChecksByRun,
  studentCheckKey,
  absenceKind,
  absencePortionPosts,
  absenceSchedules,
  calendarCells,
  normalizeDarkBusAlert,
  applyOutOfServiceSpares,
  assignOutOfServiceSpare,
  keyRackMarkup,
  keyRackPanelMarkup,
  routesByBus,
  mergeRoutefinderOutOfService,
  normalizeOutOfServicePeriods,
  outOfServiceDateChoices,
  outOfServiceDateLabel,
  outOfServiceAddLabel,
  shiftBoardDate,
  outOfServicePeriodLabel,
  outOfServiceRecordLabel,
  outPortionsForRow,
  sparesForOutPortions,
  outOfServiceHasSpare,
  outOfServiceManagerView,
  placeOutOfServiceSpare,
  portionSpareMap,
  pairedAbsenceBus,
  postAbsenceDays,
  recordAdminAbsenceNote,
  normalizeAdminAbsenceNotes,
  removeAdminAbsenceNote,
  adminAbsenceNotesMarkup,
  officeTableMarkup,
  absenceStopState,
  trackAbsenceRoute,
  markAbsenceStop,
  shouldMarkAbsenceStop,
  announcementInk,
  announcementLook,
  announcementTextClass,
  announcementTableMarkup,
  announcementTypeMarkup,
  announcementTypes,
  defaultAnnouncementTypes,
  postAnnouncement,
  removeAnnouncement,
  saveAnnouncementType,
  removeAnnouncementType,
  setDriverContacted,
  absenceAttempts,
  setAbsenceAttempts,
  carryAbsenceNotices,
  postRouteNotes,
  noteWhenParts,
  hallwayExamples,
  sampleBoardPreview,
  radioQueueSandbox,
  hallwayDisplaySettings,
  hallwayRoutePlacements,
  announcementBlocks,
  replaceAbsenceSchedule,
  toggleAbsenceDay,
  normalizeStudentName,
  rememberedNames,
  rememberStudent,
  removeAbsence,
  removeAbsencePortion,
  removeOutOfService,
  routeRunChoices,
  routeSegmentStartMinutes,
  substitutionSyncDue,
  isSpedRoute,
  spareAssignmentWarnings,
  spareAssignPrompt,
  spareBusyFacts,
  wheelchairCount,
  sparePoolMarkup,
  sparePortionWarnings,
  routeBusSheet,
  mainFleetFromSheet,
  mainFleetWarnings,
  normalizeSparePools,
  routeWheelchairNeed,
  watchOutOfService,
} from '../src/theBoard.js';
import { publishDarkBusBubble, publishStudentCheckBubble, raiseNoticeDialog } from './darkBusBubble.js';
import { focusSchoolDays, habitCalendar } from '../src/driverHabits.js';
import { buildHallwaySnapshot } from '../src/hallwaySnapshot.js';
import { assignedBusesFromTrips, expandRunsWithTrips, runsWithAssignedBuses } from '../src/routefinderStudents.js';
import { WAYFINDER_SIGN_IN, needsWayfinderSignIn } from '../src/routefinderLoginStatus.js';
import {
  DEFAULT_OOS_NOTICE_BODY,
  DEFAULT_OOS_NOTICE_SUBJECT,
  OOS_NOTICE_FIELDS,
  noticeLetterEml,
  noticeMailFits,
  noticeMailto,
  outOfServiceDriverMails,
  outOfServiceLetterFilename,
  outOfServiceNoticeMail,
  outOfServiceNoticeValues,
} from '../src/noticeMail.js';
import {
  appendFilledTemplate,
  findTemplateToken,
  paintTemplateFieldBackdrop,
  templateFillClass,
  wireTemplateHighlightField,
} from './templateFields.js';
import {
  absenceReminderLabel,
  alertsForAbsence,
  alertsForOutOfService,
  dueAbsenceReminders,
  freshAlerts,
  normalizeTextAlertSettings,
  planAbsenceReminders,
  rememberAlerts,
} from '../src/routeTextAlerts.js';
import { bindCalculatorStore, buildSnapshot, useSchoolYearCalendar } from '../../employee-tracker/web/engine.js';
import { localDateString } from '../../employee-tracker/src/clockTimes.js';
import { earlyReleaseClock } from '../../src/logic/earlyRelease.js';
import { isOfficeEarlyReleaseDate, savedSchoolYear } from '../../src/logic/schoolYear.js';
import { driverPhotoSrc } from './driverPhotos.js';
import {
  externalTimeclockScreens,
  timeclockScreenLabel,
  timeclockWindowBounds,
  timeclockWindowFeatures,
} from './timeclockScreen.js';
import {
  STORAGE_KEY,
  contractSnapOptions,
  listDrivers,
  listProfiles,
  loadOutOfServiceNotice,
  loadState,
  saveOutOfServiceNotice,
} from './store.js';
import QRCode from 'qrcode';

const boardSample =
  typeof location !== 'undefined' && new URLSearchParams(location.search).get('sample') === '1';
const radioSandbox =
  boardSample && typeof location !== 'undefined' && new URLSearchParams(location.search).get('sandbox') === 'radio';

if (boardSample && typeof window !== 'undefined') {
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    if (!String(url).includes('/api/the-board/')) return nativeFetch(input, init);
    const method = String(init?.method || (typeof input === 'object' ? input.method : '') || 'GET').toUpperCase();
    if (method !== 'GET') {
      return Promise.resolve(
        new Response(JSON.stringify({ error: 'Example preview does not contact Routefinder.' }), {
          status: 403,
          headers: { 'content-type': 'application/json' },
        })
      );
    }
    return Promise.resolve(
      new Response(
        JSON.stringify({
          connected: false,
          saved: false,
          trips: [],
          rows: [],
          buses: [],
          events: [],
          inspections: [],
          matches: [],
          optIns: [],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );
  };
}

const ROSTER_KEY = 'the-board-roster';
const ABSENCE_KEY = 'the-board-absences';
const ADMIN_NOTES_KEY = 'the-board-admin-absence-notes';
const TEXT_OPT_IN_KEY = 'the-board-text-opt-ins';
const TEXT_SENT_KEY = 'the-board-text-sent';
const TEXT_LOG_KEY = 'the-board-text-log';
const TEXT_SETTINGS_KEY = 'the-board-text-alert-settings';
const TEXT_PENDING_KEY = 'the-board-text-pending';
// Texting, the signup QR, and the hallway scan line stay out of the first release.
const TEXTING_IN_RELEASE = false;
const RUNS_KEY = 'the-board-runs';
const ALERTED_KEY = 'the-board-dark-alerted';
const POWER_ON_KEY = 'the-board-dark-powered-on';
const OOS_KEY = 'the-board-out-of-service';
const PAIRING_KEY = 'the-board-pairings';
const ROUTE_BUS_KEY = 'the-board-route-buses';
const ROUTE_WC_KEY = 'the-board-route-wheelchairs';
const HALLWAY_EXAMPLE_KEY = 'the-board-hallway-examples';
const HALLWAY_EXAMPLE_VERSION = '5';
const HALLWAY_DISPLAY_KEY = 'the-board-hallway-display';
const ANNOUNCEMENTS_KEY = 'the-board-announcements';
const ANNOUNCEMENT_TYPES_KEY = 'the-board-announcement-types';
const USUAL_KEY = 'the-board-usual-starts';
const ALERT_KEY = 'the-board-dark-alert';
const ACK_KEY = 'the-board-dark-ack';
const SCHOOL_VISIT_KEY = 'the-board-school-visits';
const YARD_RETURN_KEY = 'the-board-yard-returns';
const STUDENT_ALERT_KEY = 'the-board-student-alert';
const AVAILABLE_KEY = 'the-board-available-drivers';
const STUDENT_ACK_KEY = 'the-board-student-ack';
const STUDENT_DONE_KEY = 'the-board-student-done';
const STUDENT_VISIT_KEY = 'the-board-student-visits';
const STUDENT_DEPART_KEY = 'the-board-student-departures';
const STUDENT_RETURN_KEY = 'the-board-student-returns';

const absentList = document.querySelector('#absent-list');
const driverNoteList = document.querySelector('#driver-note-list');
const announcementList = document.querySelector('#announcement-list');
const availableList = document.querySelector('#available-list');
const nowEl = document.querySelector('#board-now');
const absentDialog = document.querySelector('#absent-dialog');
const absentForm = document.querySelector('#absent-form');
const absentFormStatus = document.querySelector('#absent-form-status');
const darkPage = document.querySelector('#dark-bus-page');
const darkPills = document.querySelector('#dark-bus-pills');
const darkNote = document.querySelector('#dark-bus-switch-note');
const graceInput = document.querySelector('#dark-bus-grace');
const midAtInput = document.querySelector('#dark-bus-mid-at');
const pmAtInput = document.querySelector('#dark-bus-pm-at');
const earlyMidAtInput = document.querySelector('#dark-bus-early-mid-at');
const earlyPmAtInput = document.querySelector('#dark-bus-early-pm-at');
const flashInput = document.querySelector('#dark-bus-flash');
const noiseInput = document.querySelector('#dark-bus-noise');
const noiseEveryInput = document.querySelector('#dark-bus-noise-frequency');
const noiseSoundInput = document.querySelector('#dark-bus-noise-sound');
const popupInput = document.querySelector('#dark-bus-popup');
const coverInput = document.querySelector('#dark-bus-cover');
const countEl = document.querySelector('#dark-bus-count');
const alertButton = document.querySelector('#dark-bus-open');
const configStatus = document.querySelector('#dark-bus-config-status');
const oosForm = document.querySelector('#oos-form');
const oosDialog = document.querySelector('#oos-dialog');
const oosFormStatus = document.querySelector('#oos-form-status');
const spareStatus = document.querySelector('#dark-bus-spare-status');
const studentPage = document.querySelector('#student-check-page');
const studentPills = document.querySelector('#student-check-pills');
const studentNote = document.querySelector('#student-check-switch-note');
const studentGraceInput = document.querySelector('#student-check-grace');
const studentFlashInput = document.querySelector('#student-check-flash');
const studentNoiseInput = document.querySelector('#student-check-noise');
const studentNoiseEveryInput = document.querySelector('#student-check-noise-frequency');
const studentNoiseSoundInput = document.querySelector('#student-check-noise-sound');
const studentPopupInput = document.querySelector('#student-check-popup');
const studentCoverInput = document.querySelector('#student-check-cover');
const studentCountEl = document.querySelector('#student-check-count');
const studentButton = document.querySelector('#student-check-open');
const studentConfigStatus = document.querySelector('#student-check-config-status');
const studentStatus = document.querySelector('#student-check-status');
const availableSettingsDialog = document.querySelector('#available-settings-dialog');
const availablePostTripInput = document.querySelector('#available-post-trip');

let announced = new Set();
let latestAlerts = [];
const ABSENCE_PARTS = ['AM', 'MID', 'PM'];
let absencePlan = {};
let absenceAuto = { AM: { bus: false, route: false }, MID: { bus: false, route: false }, PM: { bus: false, route: false } };
let absenceMode = 'today';
let absenceStep = 'find';
let absenceEdit = null;
let phoneOnFile = '';
let calendarYear = new Date().getFullYear();
let calendarMonth = new Date().getMonth();

const samplePreview = boardSample ? sampleBoardPreview(new Date()) : null;
const radioPreview = radioSandbox ? radioQueueSandbox(new Date()) : null;
const sampleMemory = samplePreview
  ? {
      [ABSENCE_KEY]: radioPreview?.absences || samplePreview.absences,
      [RUNS_KEY]: radioPreview ? [...samplePreview.runs, ...radioPreview.runs] : samplePreview.runs,
      [OOS_KEY]: samplePreview.outOfService,
      [ANNOUNCEMENTS_KEY]: samplePreview.announcements,
      [ANNOUNCEMENT_TYPES_KEY]: samplePreview.announcementTypes,
      [ALERT_KEY]: samplePreview.darkAlert,
      [STUDENT_ALERT_KEY]: samplePreview.studentAlert,
      [SCHOOL_VISIT_KEY]: { date: boardDate(), keys: samplePreview.schoolVisitKeys },
      [STUDENT_VISIT_KEY]: { date: boardDate(), keys: samplePreview.studentVisitKeys },
      [STUDENT_DEPART_KEY]: { date: boardDate(), keys: samplePreview.studentDepartureKeys },
      [STUDENT_RETURN_KEY]: { date: boardDate(), returns: samplePreview.studentReturns },
    }
  : null;

function readJson(key, fallback) {
  if (sampleMemory) return Object.prototype.hasOwnProperty.call(sampleMemory, key) ? sampleMemory[key] : fallback;
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '');
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  if (sampleMemory) {
    sampleMemory[key] = value;
    return;
  }
  localStorage.setItem(key, JSON.stringify(value));
  if (hallwayPublishKeys().has(key)) scheduleHallwayPublish();
}

function roster() {
  const rows = readJson(ROSTER_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

function absences() {
  const rows = readJson(ABSENCE_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

function runs() {
  const rows = readJson(RUNS_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

function routeCatalog() {
  if (boardSample) {
    return [...new Set(runs().map((run) => String(run?.route || '').trim()).filter(Boolean))];
  }
  return listProfiles()
    .map((profile) => profile?.name)
    .filter(Boolean);
}

function outOfService() {
  const rows = readJson(OOS_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

let substitutionPending = 0;
let substitutionFailed = false;
let lastSubstitutionPublish = null;
const routeFinderBuses = new Set();
const substitutionQuiet = new Set();
const substitutionPushed = new Set();

function outOfServiceSignature(rows) {
  return JSON.stringify(
    (rows || []).map((row) => ({
      id: row.id,
      usual: row.usualBus || '',
      route: row.route || '',
      note: row.note || '',
      run: row.run || '',
      spareBus: row.spareBus || '',
      spares: row.spares || null,
      periods: row.periods || null,
      days: row.days || null,
      weekdaysByPortion: row.weekdaysByPortion || null,
    }))
  );
}

async function publishOutOfService(rows, previousBuses) {
  if (boardSample) return;
  const payload = { rows, previousBuses };
  lastSubstitutionPublish = payload;
  substitutionPending += 1;
  substitutionFailed = false;
  try {
    const response = await fetch('/api/the-board/substitutions', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Routefinder did not take the substitution.');
    noteWayfinderReady();
    substitutionFailed = false;
    for (const row of rows || []) {
      if (outOfServiceHasSpare(row)) substitutionPushed.add(busToken(row.usualBus));
    }
    for (const bus of data.unmatched || []) substitutionQuiet.add(busToken(bus));
    if (Array.isArray(data.missing) && data.missing.length) {
      setOosStatus(`Saved on the board. ${data.missing.join(' ')}`);
    }
  } catch (error) {
    substitutionFailed = true;
    if (needsWayfinderSignIn(error.message)) {
      askForWayfinderLogin('Saved on the board.', document.querySelector('#oos-manager'));
    } else {
      setOosStatus(`Saved on the board. Routefinder did not take the substitution. ${error.message || ''}`.trim());
    }
  } finally {
    substitutionPending -= 1;
  }
}

function commitOutOfService(next) {
  const previousBuses = outOfService().map((row) => row.usualBus).filter(Boolean);
  for (const row of next || []) {
    substitutionQuiet.delete(busToken(row?.usualBus));
    substitutionPushed.delete(busToken(row?.usualBus));
  }
  writeJson(OOS_KEY, next);
  paintBoard();
  publishOutOfService(next, previousBuses);
}

let lastSubstitutionSyncAt = null;
let substitutionStartsKey = '';
let substitutionStarts = [];

function substitutionSegmentStarts(now = new Date()) {
  const key = `${boardDate(now)}:${minutesNow(now)}`;
  if (key === substitutionStartsKey) return substitutionStarts;
  const runs = releaseWatch(watchedRuns(now).filter((run) => String(run?.route || '').trim()));
  substitutionStartsKey = key;
  substitutionStarts = routeSegmentStartMinutes(runs);
  return substitutionStarts;
}

// Looking at the hooks is not editing. A refresh still waits while a spare
// menu, the key card, or the out-of-service form is open.
function oosEditing() {
  if (oosDialog?.open || document.querySelector('#spare-lists-dialog')?.open) return true;
  const panel = document.querySelector('#oos-key-panel');
  if (panel && !panel.hidden) return true;
  if (document.querySelector('#oos-manager .board-spare-menu-panel:not([hidden])')) return true;
  return Boolean(document.activeElement?.closest('#oos-form, [data-oos-assign], [data-spare-place]'));
}

function substitutionSyncReady() {
  return !(substitutionPending || oosEditing());
}

let substitutionLoadFlight = false;

function syncSubstitutionsIfDue(now = new Date()) {
  if (substitutionLoadFlight) return;
  if (!substitutionSyncDue({ now, lastCheckAt: lastSubstitutionSyncAt, starts: substitutionSegmentStarts(now) })) return;
  if (!substitutionSyncReady()) return;
  lastSubstitutionSyncAt = now;
  substitutionLoadFlight = true;
  loadSubstitutions().finally(() => {
    substitutionLoadFlight = false;
  });
}

async function loadSubstitutions() {
  if (boardSample) return;
  if (!substitutionSyncReady()) return;
  if (substitutionFailed && lastSubstitutionPublish) {
    publishOutOfService(lastSubstitutionPublish.rows, lastSubstitutionPublish.previousBuses);
    return;
  }
  try {
    const response = await fetch('/api/the-board/substitutions');
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !Array.isArray(data.rows)) {
      if (needsWayfinderSignIn(data.error)) noticeWayfinderSignedOut();
      return;
    }
    if (!substitutionSyncReady()) {
      lastSubstitutionSyncAt = null;
      return;
    }
    noteWayfinderReady();
    const remoteBuses = new Set(data.rows.map((row) => busToken(row?.usualBus)).filter(Boolean));
    const dropBuses = [...routeFinderBuses].filter((bus) => !remoteBuses.has(bus) && !substitutionPushed.has(bus));
    const merged = mergeRoutefinderOutOfService(outOfService(), data.rows, { dropBuses });
    for (const bus of remoteBuses) {
      routeFinderBuses.add(bus);
      substitutionPushed.delete(bus);
    }
    if (outOfServiceSignature(merged) !== outOfServiceSignature(outOfService())) {
      writeJson(OOS_KEY, merged);
      paintBoard();
    }
    const unpublished = merged.filter(
      (row) =>
        outOfServiceHasSpare(row) &&
        !String(row.note || '').startsWith('Example:') &&
        !remoteBuses.has(busToken(row.usualBus)) &&
        !substitutionQuiet.has(busToken(row.usualBus)) &&
        !substitutionPushed.has(busToken(row.usualBus))
    );
    if (unpublished.length) {
      publishOutOfService(
        unpublished,
        unpublished.map((row) => row.usualBus)
      );
    }
  } catch {
    // The board keeps its list until Routefinder answers.
  }
}

function routeBuses() {
  const rows = readJson(ROUTE_BUS_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

function usualStarts() {
  const rows = readJson(USUAL_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

function migratePairings() {
  const old = readJson(PAIRING_KEY, null);
  if (!Array.isArray(old) || !old.length) return;
  if (localStorage.getItem(ROUTE_BUS_KEY) == null && localStorage.getItem(USUAL_KEY) == null) {
    writeJson(ROUTE_BUS_KEY, old.filter((row) => String(row?.route || '').trim()));
    writeJson(USUAL_KEY, old.filter((row) => !String(row?.route || '').trim()));
  }
  localStorage.removeItem(PAIRING_KEY);
}

function liveStatus(rows) {
  const live = {};
  for (const run of rows || []) {
    const bus = String(run?.bus || '').trim().toLowerCase();
    if (!bus) continue;
    const piece = String(run?.run || '').trim().toLowerCase();
    const status = {
      poweredOnAt: run.poweredOnAt || '',
      lastStopVisited: Boolean(run.lastStopVisited),
    };
    live[`${bus}|${piece}`] = status;
    if (!piece) live[bus] = status;
  }
  return live;
}

let busZones = [];
let powerEventsByBus = null;
const powerKnownBuses = new Set();

function powerBusKey(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/^0+(?=\d)/, '');
}

function isPowerPending(bus) {
  if (!powerKnownBuses.size) return true;
  const key = powerBusKey(bus);
  if (!key) return false;
  return !powerKnownBuses.has(key);
}
let studentInspections = null;

function withPostedDrivers(runs) {
  if (boardSample) return runs || [];
  return (runs || []).map((run) => ({
    ...run,
    driver: regularDriverName(run.route) || run?.driver || '',
  }));
}

function regularDriverName(route) {
  if (boardSample) {
    const want = String(route || '').trim().toLowerCase();
    const match = runs().find((run) => String(run?.route || '').trim().toLowerCase() === want && String(run?.driver || '').trim());
    return String(match?.driver || '').trim();
  }
  const profile = routeProfile(route);
  return String(profile?.driver_name || '').trim();
}

async function loadBusZones(watch = false) {
  if (boardSample) return;
  try {
    const response = await fetch(watch ? '/api/the-board/availability?watch=1' : '/api/the-board/availability');
    if (!response.ok) return;
    const data = await response.json();
    busZones = Array.isArray(data?.buses) ? data.buses : [];
    paintBoard();
  } catch {
    // The roster still shows. Yard status fills in on the next check.
  }
}

// One request cannot ask Zonar about the whole fleet. The page call stops
// after too many buses, and then every route looks like it never powered on.
const POWER_BUS_GROUP = 20;

function powerWatchRuns() {
  return releaseWatch(watchedRuns(new Date()));
}

async function loadPowerEvents() {
  if (boardSample) return;
  const now = new Date();
  const names = busesAwaitingPower(
    powerWatchRuns(),
    outOfService(),
    readJson(POWER_ON_KEY, null),
    minutesNow(now),
    boardDate(now)
  );
  if (!names.length) return;
  const groups = [];
  for (let i = 0; i < names.length; i += POWER_BUS_GROUP) groups.push(names.slice(i, i + POWER_BUS_GROUP));
  let anyOk = false;
  const known = [];
  const batches = await Promise.all(
    groups.map(async (group) => {
      try {
        const response = await fetch(`/api/the-board/power?buses=${encodeURIComponent(group.join(','))}`);
        if (!response.ok) return [];
        const data = await response.json();
        anyOk = true;
        known.push(...group);
        return Array.isArray(data?.events) ? data.events : [];
      } catch {
        return [];
      }
    })
  );
  if (!anyOk) return;
  const incoming = indexPowerEvents(batches.flat());
  if (!powerEventsByBus) powerEventsByBus = new Map();
  for (const bus of known) {
    const key = powerBusKey(bus);
    if (!key) continue;
    powerKnownBuses.add(key);
    const next = incoming.get(key) || [];
    const prev = powerEventsByBus.get(key);
    if (!next.length && Array.isArray(prev) && prev.length) continue;
    powerEventsByBus.set(key, next);
  }
  paintBoard();
}

async function loadInspections() {
  if (boardSample) return;
  try {
    const response = await fetch('/api/the-board/inspections');
    if (!response.ok) return;
    const data = await response.json();
    studentInspections = Array.isArray(data?.inspections) ? data.inspections : [];
    paintBoard();
  } catch {
    // A missing list stays quiet. The alert waits until Zonar answers.
  }
}

let boardTripsLoaded = false;

function wayfinderBusRows(date = new Date()) {
  if (!boardTripsLoaded) return [];
  return assignedBusesFromTrips(boardTrips, {
    date: boardDate(date),
    earlyRelease: Boolean(officeEarlyRelease()),
  });
}

// Clock-in still comes from Time Changes. The bus is the vehicle Wayfinder
// assigned to that route and part of the day. A usual start has no route
// and keeps the bus someone typed.
function clockedRouteRuns() {
  const rows = [];
  for (const route of routeCatalog()) {
    const detail = clocksForRoute(route);
    if (detail.skip) continue;
    for (const run of detail.runs || []) {
      if (!run?.clockIn || !run?.run) continue;
      rows.push({ route, bus: '', run: run.run, clockIn: run.clockIn, clockOut: run.clockOut || '' });
    }
  }
  return rows;
}

function plannedRouteRuns(date = new Date()) {
  if (boardSample) return runs();
  return runsWithAssignedBuses(clockedRouteRuns(), wayfinderBusRows(date), { known: boardTripsLoaded });
}

function watchedRuns(date = new Date()) {
  if (boardSample) {
    const assigned = boardRuns(routeBuses(), usualStarts(), liveStatus(runs()));
    return assigned.length ? assigned : runs();
  }
  const routed = plannedRouteRuns(date);
  const merged = boardRuns(routed, usualStarts(), liveStatus(runs()));
  return runsWithAssignedBuses(merged, wayfinderBusRows(date), { known: boardTripsLoaded });
}

let clocksBound = false;

function bindOfficeClocks() {
  if (clocksBound) return;
  bindCalculatorStore({
    contractSnapOptions: () => contractSnapOptions(loadState()),
  });
  clocksBound = true;
}

function skippedRoutes() {
  if (boardSample) return [];
  return routeCatalog().flatMap((route) => {
    const reason = clocksForRoute(route).skip;
    return reason ? [{ route, reason }] : [];
  });
}

function routeProfile(name) {
  if (boardSample) return null;
  const want = String(name || '').trim().toLowerCase();
  const profiles = listProfiles();
  const exact = profiles.find((item) => String(item?.name || '').trim().toLowerCase() === want);
  if (exact) return exact;
  const number = Number(want);
  if (!Number.isInteger(number) || number <= 0) return null;
  return (
    profiles.find((item) => {
      const match = /^s\s*0*(\d+)$/i.exec(String(item?.name || '').trim());
      return match && Number(match[1]) === number;
    }) || null
  );
}

function sameDriver(posted, full) {
  const short = String(posted || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const name = String(full || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!short.length || !name.length || short[0] !== name[0]) return false;
  if (short.length === 1) return true;
  return name[name.length - 1].startsWith(short[1].replace(/\./g, ''));
}

function clocksForRoute(name) {
  if (boardSample) {
    const want = String(name || '').trim().toLowerCase();
    return { known: true, runs: runs().filter((run) => String(run?.route || '').trim().toLowerCase() === want), skip: '' };
  }
  const profile = routeProfile(name);
  if (!profile) return { known: false, runs: [], skip: '' };
  const skip = darkBusSkip(profile);
  if (skip) return { known: true, runs: [], skip };
  try {
    bindOfficeClocks();
    const state = loadState();
    useSchoolYearCalendar(savedSchoolYear(state));
    const today = localDateString();
    const schedule = buildSnapshot(profile, today)?.schedule || {};
    return { known: true, runs: routeRunChoices(schedule), skip: '' };
  } catch {
    return { known: true, runs: [], skip: '' };
  }
}

function alertSettings() {
  return normalizeDarkBusAlert(readJson(ALERT_KEY, null));
}

function officeEarlyRelease() {
  if (boardSample) return null;
  try {
    bindOfficeClocks();
    const state = loadState();
    useSchoolYearCalendar(savedSchoolYear(state));
    const today = localDateString();
    if (!isOfficeEarlyReleaseDate(state, today)) return null;
    return state;
  } catch {
    return null;
  }
}

function earlyPmClock(route) {
  const profile = routeProfile(route);
  if (!profile) return '';
  try {
    return earlyReleaseClock(profile.note, loadState().clockEarlyReleaseTimes);
  } catch {
    return '';
  }
}

function releaseWatch(runs) {
  if (!officeEarlyRelease()) return runs;
  const clocks = new Map();
  for (const run of runs || []) {
    const route = String(run?.route || '').trim().toLowerCase();
    if (!route || clocks.has(route)) continue;
    const next = earlyPmClock(run.route);
    if (next) clocks.set(route, next);
  }
  return earlyReleaseWatch(runs, clocks, { trips: boardTrips, date: boardDate() }).runs;
}

function darkScreenSettings(settings = alertSettings()) {
  if (!officeEarlyRelease()) return settings;
  const runs = darkWatch.length ? darkWatch : studentWatch;
  return earlyReleaseScreenFromRuns({ ...settings, earlyRelease: true }, runs);
}

function schoolVisits(date = new Date()) {
  const saved = readJson(SCHOOL_VISIT_KEY, null);
  if (!saved || saved.date !== boardDate(date) || !Array.isArray(saved.keys)) return [];
  return saved.keys;
}

function rememberSchoolVisits(runs, now, zones, date = new Date()) {
  const next = noteSchoolVisits(runs, now, zones, schoolVisits(date));
  const prev = schoolVisits(date);
  if (next.length !== prev.length || next.some((key, index) => key !== prev[index])) {
    writeJson(SCHOOL_VISIT_KEY, { date: boardDate(date), keys: next });
  }
  return next;
}

function yardReturns(date = new Date()) {
  const saved = readJson(YARD_RETURN_KEY, null);
  if (!saved || saved.date !== boardDate(date) || !Array.isArray(saved.returns)) return [];
  return saved.returns;
}

function rememberYardReturns(runs, now, zones, schoolKeys, date = new Date()) {
  const next = noteYardReturns(runs, now, zones, schoolKeys, yardReturns(date));
  const prev = yardReturns(date);
  const same =
    next.length === prev.length &&
    next.every((item, index) => item.key === prev[index]?.key && item.at === prev[index]?.at);
  if (!same) writeJson(YARD_RETURN_KEY, { date: boardDate(date), returns: next });
  return next;
}

function acknowledgeRoute(key) {
  const routeKey = String(key || '');
  if (!routeKey) return;
  const acked = new Set(acknowledged());
  if (acked.has(routeKey)) return;
  acked.add(routeKey);
  writeAcknowledged([...acked]);
}

function acknowledged() {
  const saved = readJson(ACK_KEY, null);
  if (!saved || saved.date !== boardDate() || !Array.isArray(saved.keys)) return [];
  return saved.keys;
}

function writeAcknowledged(keys) {
  writeJson(ACK_KEY, { date: boardDate(), keys });
}

function setOosStatus(message) {
  const el = document.querySelector('#oos-manager-status');
  if (!el) return;
  el.hidden = !message;
  el.textContent = message || '';
}

function toneBurst(ctx, at, duration, frequency, type = 'sine', gainValue = 0.18) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(40, frequency), at);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(gainValue, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + duration + 0.02);
}

function playAlertSound(settings) {
  if (!isBoardBack()) return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  const sound = ALARM_SOUNDS.some((item) => item.id === settings?.noiseSound) ? settings.noiseSound : 'beep';
  try {
    const ctx = playAlertSound.ctx || new AudioCtx();
    playAlertSound.ctx = ctx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const start = ctx.currentTime;
    if (sound === 'double') {
      toneBurst(ctx, start, 0.12, 880);
      toneBurst(ctx, start + 0.18, 0.12, 880);
    } else if (sound === 'chime') {
      toneBurst(ctx, start, 0.22, 660, 'triangle', 0.16);
      toneBurst(ctx, start + 0.14, 0.28, 990, 'sine', 0.14);
    } else if (sound === 'buzz') {
      toneBurst(ctx, start, 0.28, 180, 'square', 0.07);
    } else if (sound === 'siren') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(480, start);
      osc.frequency.linearRampToValueAtTime(960, start + 0.45);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.07, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.48);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.5);
    } else {
      toneBurst(ctx, start, 0.16, 880);
    }
  } catch {
    // A browser can block sound until the page has been clicked.
  }
}

function paintClock(date = new Date()) {
  if (!nowEl) return;
  const day = date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const time = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
  const dateEl = nowEl.querySelector('.the-board-date');
  const clockEl = nowEl.querySelector('.the-board-clock');
  if (!dateEl || !clockEl) {
    nowEl.textContent = `${day} ${time}`;
    return;
  }
  dateEl.textContent = day;
  clockEl.textContent = time;
}

let paintedPills = '';
let darkWatch = [];
let darkSkipped = [];
let darkLive = {};
let darkPowered = [];
let pinnedDarkTab = '';
let pinnedDuring = '';

function shownDarkTab(now, settings) {
  const scheduled = darkBusScreen(now, settings);
  if (pinnedDarkTab && pinnedDuring === scheduled) return pinnedDarkTab;
  pinnedDarkTab = '';
  pinnedDuring = '';
  return scheduled;
}

const BOARD_FRONT_PATH = '/the-board';
const BOARD_ADMIN_PATH = '/the-board/admin';
const DRIVER_WINDOW_NAME = 'board-front';

function cleanPath(pathname) {
  const path = String(pathname || '/');
  return path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
}

function isBoardBack() {
  const path = cleanPath(location.pathname);
  return path === BOARD_ADMIN_PATH || path.startsWith(`${BOARD_ADMIN_PATH}/`);
}

function boardTabTitle() {
  return isBoardBack() ? 'Dispatch Dash' : 'The Hallway Board';
}

function boardHomePath() {
  return isBoardBack() ? BOARD_ADMIN_PATH : BOARD_FRONT_PATH;
}

function tileTabHref(id) {
  const hrefs = {
    absent: `${BOARD_ADMIN_PATH}?pane=absent`,
    notes: `${BOARD_ADMIN_PATH}?pane=notes`,
    announcements: `${BOARD_ADMIN_PATH}?pane=announcements`,
    available: `${BOARD_ADMIN_PATH}?pane=available`,
    hallway: `${BOARD_ADMIN_PATH}?tool=hallway`,
    oos: `${BOARD_ADMIN_PATH}?tool=oos`,
    dark: darkBusPath(),
    student: studentCheckPath(),
  };
  const href = hrefs[id] || '';
  if (!href || !boardSample) return href;
  const url = new URL(href, 'http://local');
  url.searchParams.set('sample', '1');
  if (radioSandbox) url.searchParams.set('sandbox', 'radio');
  return `${url.pathname}${url.search}`;
}

function openTileTab(id) {
  const href = tileTabHref(id);
  if (!href) return false;
  // noopener makes some browsers return null even after the new tab opens.
  window.open(new URL(href, location.origin).toString(), '_blank', 'noopener');
  return true;
}

function boardToolName() {
  const value = new URLSearchParams(location.search).get('tool') || '';
  return value === 'oos' || value === 'hallway' ? value : '';
}

function clearBoardToolQuery() {
  if (!boardToolName()) return;
  const url = new URL(location.href);
  url.searchParams.delete('tool');
  history.replaceState({ screen: boardHomePath() }, '', `${url.pathname}${url.search}${url.hash}`);
}

function openHallwaySettings() {
  if (!isBoardBack()) return;
  fillHallwayDisplayForm();
  const dialog = document.querySelector('#hallway-display-dialog');
  if (dialog && !dialog.open) dialog.showModal();
}

function openBoardTool(name) {
  if (name === 'oos') openOosManager();
  else if (name === 'hallway') openHallwaySettings();
}

function darkBusPath() {
  return `${boardHomePath()}/darkbus`;
}

function studentCheckPath() {
  return `${boardHomePath()}/studentcheck`;
}

function isDarkBusPath() {
  return cleanPath(location.pathname) === darkBusPath();
}

// Noise stays on the office board. The driver monitor never sounds.
function alarmSoundOn(settings) {
  if (!isBoardBack()) return false;
  return Boolean(settings?.noise);
}

function fillSoundSelect(select, soundId) {
  if (!select) return;
  const current = [...select.options].map((option) => option.value).join();
  const next = ALARM_SOUNDS.map((sound) => sound.id).join();
  if (current !== next) {
    select.replaceChildren(
      ...ALARM_SOUNDS.map((sound) => {
        const option = document.createElement('option');
        option.value = sound.id;
        option.textContent = sound.label;
        return option;
      })
    );
  }
  select.value = soundId;
}

// The alert pill and the route buttons flash together. The Board title stays still.
function paintAlarmChrome(button, page, flashing, live) {
  const on = Boolean(flashing) && live;
  button?.classList.toggle('is-live', live);
  button?.classList.toggle('is-pill-flash', on);
  page?.classList.toggle('is-flash-routes', on);
}

function clearDriverAlarms() {
  alertButton?.classList.remove('is-live', 'is-pill-flash');
  studentButton?.classList.remove('is-live', 'is-pill-flash');
  darkPage?.classList.remove('is-alarming', 'is-flash-routes');
  studentPage?.classList.remove('is-alarming', 'is-flash-routes');
  screenFlashFrom = '';
  studentFrameFlash = false;
  document.body.classList.remove('is-flashing');
  stopNoise('dark');
  stopNoise('student');
  darkNotice?.sync({ enabled: false, lines: [], heading: '', flash: false });
  studentNotice?.sync({ enabled: false, lines: [], heading: '', flash: false });
}

let driverWindowRef = null;

let boardHistoryDepth = 0;

function setScreenAddress(path, mode) {
  if (!mode || cleanPath(location.pathname) === path) return;
  const state = { screen: path };
  if (mode === 'replace') history.replaceState(state, '', path);
  else {
    history.pushState(state, '', path);
    boardHistoryDepth += 1;
  }
}

function openDarkPage(address = 'push') {
  if (!isBoardBack()) return;
  const manager = document.querySelector('#oos-manager');
  if (manager) manager.hidden = true;
  const editor = document.querySelector('#absent-editor');
  if (editor) editor.hidden = true;
  if (studentPage) studentPage.hidden = true;
  document.body.classList.remove('is-student-open');
  if (darkPage) darkPage.hidden = false;
  document.body.classList.add('is-dark-open');
  document.title = 'Dark Bus Alerts';
  setScreenAddress(darkBusPath(), address);
  guardWayfinderApp();
}

function closeDarkPage(address = 'push') {
  if (darkPage) darkPage.hidden = true;
  document.body.classList.remove('is-dark-open');
  document.title = boardTabTitle();
  setScreenAddress(boardHomePath(), address);
  syncWayfinderBanner();
}

function paintDarkPage(now, settings) {
  const view = darkScreenSettings(settings);
  const scheduled = darkBusScreen(now, view);
  const tab = shownDarkTab(now, view);
  for (const button of document.querySelectorAll('[data-dark-tab]')) {
    const on = button.dataset.darkTab === tab;
    button.setAttribute('aria-selected', on ? 'true' : 'false');
    button.tabIndex = on ? 0 : -1;
  }
  if (darkPills) darkPills.setAttribute('aria-labelledby', `dark-tab-${tab.toLowerCase()}`);
  if (darkNote) darkNote.textContent = darkBusSwitchNote(tab, scheduled, view);
  const acked = acknowledged();
  const markup = darkBusPageMarkup(darkWatch, {
    nowMinutes: now,
    graceMinutes: settings.graceMinutes,
    tab,
    acknowledged: acked,
  });
  if (darkPills && markup !== paintedPills) {
    paintedPills = markup;
    darkPills.innerHTML = markup;
  }
}

function paintAlert(alerts, settings, now = minutesNow()) {
  latestAlerts = alerts;
  const ackedSet = new Set(acknowledged());
  const pending = alerts.filter((alert) => !ackedSet.has(darkBusKey(alert)));
  const fresh = pending.filter((alert) => !announced.has(darkBusKey(alert)));
  announced = new Set(alerts.map(darkBusKey));
  if (!isBoardBack()) {
    clearDriverAlarms();
    return;
  }
  const pills = darkBusPills(darkWatch, now, settings.graceMinutes, ackedSet);
  const reds = pills.filter((pill) => pill.tone === 'dark');
  latestDarkRoutes = reds.map((pill) => darkBusAlertLabel(pill)).filter(Boolean);
  latestDarkChecking = pills.some((pill) => pill.tone === 'pending');
  const noticeRoutes = darkBusBubbleRoutes(pills);
  if (!boardSample) publishDarkBusBubble(noticeRoutes, { popup: Boolean(settings.popup) });

  if (countEl) {
    countEl.hidden = reds.length === 0;
    countEl.textContent = String(reds.length);
  }
  paintAlarmChrome(alertButton, darkPage, settings.flash, reds.length > 0);

  // Stay on the board. Dark Bus opens only from its button, the address, or Back/Forward.
  if (darkPage && !darkPage.hidden) paintDarkPage(now, settings);
  const pageOpen = Boolean(darkPage && !darkPage.hidden);
  const coverHolding = Boolean(settings.cover) && pending.length > 0;
  const flashing = Boolean(settings.flash);
  if (isBoardBack() && fresh.length && flashing && !(coverHolding && pageOpen)) flashScreen('dark');
  else if (!flashing) stopScreenFlash('dark');
  syncNoise('dark', pending, settings);
  darkNotice?.sync({
    enabled: Boolean(settings.popup) && !pageOpen,
    seen: pageOpen,
    lines: darkBusBubbleLines(noticeRoutes),
    heading: noticeRoutes.length === 1 ? 'Dark bus' : 'Dark buses',
    flash: flashing,
  });
  paintDashTiles();
  const anyFlashing = reds.length > 0;
  darkPage?.classList.toggle('is-alarming', anyFlashing && flashing && pageOpen);
  if (!anyFlashing) stopScreenFlash('dark');
}

// Which alarm started the wash across the screen. Clicking the other alarm does not cut it off.
let screenFlashFrom = '';
// Student Check's page border and screen wash. A click on the route that opened them turns both off
// until a new route is late. Other routes can keep flashing their own pills.
let studentFrameFlash = false;

function flashScreen(source) {
  screenFlashFrom = source;
  document.body.classList.remove('is-flashing');
  void document.body.offsetWidth;
  document.body.classList.add('is-flashing');
}

function stopScreenFlash(source) {
  if (source && screenFlashFrom !== source) return;
  screenFlashFrom = '';
  document.body.classList.remove('is-flashing');
}

window.speechSynthesis?.cancel();

let darkNoiseTimer = 0;
let darkNoiseEveryMs = 0;
let studentNoiseTimer = 0;
let studentNoiseEveryMs = 0;

function stopNoise(which) {
  if (which === 'student') {
    if (studentNoiseTimer) window.clearInterval(studentNoiseTimer);
    studentNoiseTimer = 0;
    studentNoiseEveryMs = 0;
    return;
  }
  if (darkNoiseTimer) window.clearInterval(darkNoiseTimer);
  darkNoiseTimer = 0;
  darkNoiseEveryMs = 0;
}

// One noise for the alarm. It keeps playing while any route is still unacknowledged.
function syncNoise(which, pending, settings) {
  const every = Math.round(Number(settings?.noiseEvery) * 1000) || 2000;
  const running = which === 'student' ? studentNoiseTimer : darkNoiseTimer;
  const runningEvery = which === 'student' ? studentNoiseEveryMs : darkNoiseEveryMs;
  if (!alarmSoundOn(settings) || !pending.length) {
    stopNoise(which);
    return;
  }
  if (running && runningEvery === every) return;
  stopNoise(which);
  const read = which === 'student' ? studentSettings : alertSettings;
  playAlertSound(settings);
  const timer = window.setInterval(() => playAlertSound(read()), every);
  if (which === 'student') {
    studentNoiseTimer = timer;
    studentNoiseEveryMs = every;
  } else {
    darkNoiseTimer = timer;
    darkNoiseEveryMs = every;
  }
}

function showNoticeDialog(dialog) {
  raiseNoticeDialog(dialog);
  if (!dialog || dialog.open) return;
  try {
    dialog.showModal();
  } catch {
    const body = dialog.ownerDocument?.body;
    if (body && dialog.parentNode !== body) body.appendChild(dialog);
    try {
      dialog.showModal();
    } catch {
      // A browser can block a modal until the page has been clicked.
    }
  }
}

function bindNoticeDialog({ dialog, list, title, openButton, dismissButton, onOpen }) {
  let dismissed = '';
  let shown = '';
  let closingForUpdate = false;

  function hide() {
    shown = '';
    if (!dialog?.open) return;
    closingForUpdate = true;
    dialog.close();
  }

  dialog?.addEventListener('close', () => {
    if (closingForUpdate) {
      closingForUpdate = false;
      return;
    }
    if (!shown) return;
    dismissed = shown;
    shown = '';
  });
  dismissButton?.addEventListener('click', () => {
    if (dialog?.open) dialog.close();
  });
  openButton?.addEventListener('click', () => {
    if (dialog?.open) {
      closingForUpdate = true;
      dialog.close();
    }
    onOpen?.();
  });

  return {
    sync({ enabled, seen, lines, heading, flash }) {
      if (!(dialog instanceof HTMLDialogElement) || !list || !title) return;
      const signature = (lines || []).join('\n');
      if (!signature) {
        dismissed = '';
        hide();
        return;
      }
      if (seen) dismissed = signature;
      if (!enabled || signature === dismissed) {
        hide();
        return;
      }
      raiseNoticeDialog(dialog);
      title.textContent = heading || '';
      if (signature !== shown) {
        list.replaceChildren(
          ...(lines || []).map((line) => {
            const item = document.createElement('li');
            item.textContent = line;
            return item;
          })
        );
        shown = signature;
      }
      dialog.classList.toggle('is-alarming', Boolean(flash));
      showNoticeDialog(dialog);
    },
  };
}

const darkNotice = bindNoticeDialog({
  dialog: document.querySelector('#dark-bus-notice'),
  list: document.querySelector('#dark-bus-notice-list'),
  title: document.querySelector('#dark-bus-notice-title'),
  openButton: document.querySelector('#dark-bus-notice-open'),
  dismissButton: document.querySelector('#dark-bus-notice-dismiss'),
  onOpen() {
    openDarkPage();
    refreshDarkBus();
  },
});

const studentNotice = bindNoticeDialog({
  dialog: document.querySelector('#student-check-notice'),
  list: document.querySelector('#student-check-notice-list'),
  title: document.querySelector('#student-check-notice-title'),
  openButton: document.querySelector('#student-check-notice-open'),
  dismissButton: document.querySelector('#student-check-notice-dismiss'),
  onOpen() {
    openStudentPage();
    refreshStudentCheck();
  },
});

function rememberDarkWatch(date = new Date()) {
  const watched = releaseWatch(withPostedDrivers(watchedRuns(date)));
  const baseLive = liveStatus(runs());
  const now = minutesNow(date);
  const today = boardDate(date);
  darkPowered = powerEventsByBus ? applyPowerOns(watched, powerEventsByBus, now) : watched;
  darkLive = powerEventsByBus
    ? { ...baseLive, ...sparePowerLive(watched, outOfService(), powerEventsByBus, now, today) }
    : baseLive;
  const covered = withRememberedPowerOns(
    watchOutOfService(darkPowered, outOfService(), darkLive, today),
    readJson(POWER_ON_KEY, null),
    today
  );
  const savedOns = readJson(POWER_ON_KEY, null);
  const recordedOns = rememberPowerOns(savedOns, covered, today);
  if (JSON.stringify(savedOns) !== JSON.stringify(recordedOns)) writeJson(POWER_ON_KEY, recordedOns);
  darkSkipped = skippedRoutes();
  const quiet = new Set(darkSkipped.map((item) => String(item.route || '').trim().toLowerCase()));
  darkWatch = covered
    .filter((run) => !quiet.has(String(run.route || '').trim().toLowerCase()))
    .map((run) => {
      const driver = regularDriverName(run.route) || String(run.driver || '').trim();
      const knownOn = typeof run.poweredOnAt === 'number' || String(run.poweredOnAt || '').trim();
      return {
        ...run,
        driver,
        photo: driverPhotoSrc(driver),
        powerPending: !knownOn && (Boolean(run.vehiclePending) || isPowerPending(run.bus)),
      };
    });
  return date;
}

function refreshDarkBus(date = new Date()) {
  const settings = alertSettings();
  const now = minutesNow(date);
  const today = boardDate(date);
  const started = startupDismissals(darkWatch, now, settings.graceMinutes, darkSkipped);
  if (started.length) {
    const keys = new Set(acknowledged());
    let added = false;
    for (const key of started) {
      if (keys.has(key)) continue;
      keys.add(key);
      added = true;
    }
    if (added) writeAcknowledged([...keys]);
  }
  const alerts = darkBuses(darkWatch, now, settings.graceMinutes, darkSkipped);
  const recorded = rememberAlertTimes(readJson(ALERTED_KEY, null), alerts, now, today);
  if (JSON.stringify(readJson(ALERTED_KEY, null)) !== JSON.stringify(recorded)) writeJson(ALERTED_KEY, recorded);
  paintAlert(withAlertedAt(alerts, recorded), settings, now);
}

let studentAnnounced = new Set();
let latestStudentAlerts = [];
let paintedStudentPills = '';
let studentWatch = [];
let pinnedStudentTab = '';
let pinnedStudentDuring = '';

function studentSettings() {
  return normalizeStudentCheckAlert(readJson(STUDENT_ALERT_KEY, null));
}

function studentVisits(date = new Date()) {
  const saved = readJson(STUDENT_VISIT_KEY, null);
  if (!saved || saved.date !== boardDate(date) || !Array.isArray(saved.keys)) return [];
  return saved.keys;
}

function rememberStudentVisits(runs, now, zones, date = new Date()) {
  const next = studentCheckSchoolVisits(runs, now, zones, studentVisits(date));
  const prev = studentVisits(date);
  if (next.length !== prev.length || next.some((key, index) => key !== prev[index])) {
    writeJson(STUDENT_VISIT_KEY, { date: boardDate(date), keys: next });
  }
  return next;
}

function studentDepartures(date = new Date()) {
  const saved = readJson(STUDENT_DEPART_KEY, null);
  if (!saved || saved.date !== boardDate(date) || !Array.isArray(saved.keys)) return [];
  return saved.keys;
}

function rememberStudentDepartures(runs, now, zones, date = new Date()) {
  const next = studentCheckDepartures(runs, now, zones, studentDepartures(date));
  const prev = studentDepartures(date);
  if (next.length !== prev.length || next.some((key, index) => key !== prev[index])) {
    writeJson(STUDENT_DEPART_KEY, { date: boardDate(date), keys: next });
  }
  return next;
}

function studentReturns(date = new Date()) {
  const saved = readJson(STUDENT_RETURN_KEY, null);
  if (!saved || saved.date !== boardDate(date) || !Array.isArray(saved.returns)) return [];
  return saved.returns;
}

function rememberStudentReturns(runs, now, zones, schoolKeys, date = new Date()) {
  const next = studentCheckYardReturns(runs, now, zones, schoolKeys, studentReturns(date));
  const prev = studentReturns(date);
  const same =
    next.length === prev.length &&
    next.every(
      (item, index) =>
        item.key === prev[index]?.key && item.at === prev[index]?.at && item.firm === prev[index]?.firm
    );
  if (!same) writeJson(STUDENT_RETURN_KEY, { date: boardDate(date), returns: next });
  return next;
}

function studentAcknowledged() {
  const saved = readJson(STUDENT_ACK_KEY, null);
  if (!saved || saved.date !== boardDate() || !Array.isArray(saved.keys)) return [];
  return saved.keys;
}

function writeStudentAcknowledged(keys) {
  writeJson(STUDENT_ACK_KEY, { date: boardDate(), keys });
}

function acknowledgeStudentRoute(key) {
  const routeKey = String(key || '');
  if (!routeKey) return;
  const acked = new Set(studentAcknowledged());
  if (acked.has(routeKey)) return;
  acked.add(routeKey);
  writeStudentAcknowledged([...acked]);
}

function studentDone() {
  const saved = readJson(STUDENT_DONE_KEY, null);
  if (!saved || saved.date !== boardDate() || !Array.isArray(saved.keys)) return [];
  return saved.keys;
}

function markStudentCheckDone(key) {
  const routeKey = String(key || '');
  if (!routeKey) return;
  acknowledgeStudentRoute(routeKey);
  const done = new Set(studentDone());
  if (done.has(routeKey)) return;
  done.add(routeKey);
  writeJson(STUDENT_DONE_KEY, { date: boardDate(), keys: [...done] });
}

function shownStudentTab(now, screenSettings) {
  const scheduled = studentCheckScreen(now, screenSettings);
  if (pinnedStudentTab && pinnedStudentDuring === scheduled) return pinnedStudentTab;
  pinnedStudentTab = '';
  pinnedStudentDuring = '';
  return scheduled;
}

function isStudentCheckPath() {
  return cleanPath(location.pathname) === studentCheckPath();
}

function openStudentPage(address = 'push') {
  if (!isBoardBack()) return;
  const manager = document.querySelector('#oos-manager');
  if (manager) manager.hidden = true;
  const editor = document.querySelector('#absent-editor');
  if (editor) editor.hidden = true;
  if (darkPage) darkPage.hidden = true;
  document.body.classList.remove('is-dark-open');
  if (studentPage) studentPage.hidden = false;
  document.body.classList.add('is-student-open');
  document.title = 'Student Check Alerts';
  setScreenAddress(studentCheckPath(), address);
  guardWayfinderApp();
}

function closeStudentPage(address = 'push') {
  if (studentPage) studentPage.hidden = true;
  document.body.classList.remove('is-student-open');
  if (!darkPage || darkPage.hidden) document.title = boardTabTitle();
  setScreenAddress(boardHomePath(), address);
  syncWayfinderBanner();
}

function paintStudentPage(now, settings, context) {
  const screenSettings = darkScreenSettings();
  const scheduled = studentCheckScreen(now, screenSettings);
  const tab = shownStudentTab(now, screenSettings);
  for (const button of document.querySelectorAll('[data-student-tab]')) {
    const on = button.dataset.studentTab === tab;
    button.setAttribute('aria-selected', on ? 'true' : 'false');
    button.tabIndex = on ? 0 : -1;
  }
  if (studentPills) studentPills.setAttribute('aria-labelledby', `student-tab-${tab.toLowerCase()}`);
  if (studentNote) studentNote.textContent = studentCheckSwitchNote(tab, scheduled, screenSettings);
  const markup = studentCheckPageMarkup(studentWatch, {
    nowMinutes: now,
    graceMinutes: settings.graceMinutes,
    tab,
    ...context,
  });
  if (studentPills && markup !== paintedStudentPills) {
    paintedStudentPills = markup;
    studentPills.innerHTML = markup;
  }
}

function paintStudentAlert(alerts, settings, context, now) {
  latestStudentAlerts = alerts;
  const ackedSet = new Set(studentAcknowledged());
  const pending = alerts.filter((alert) => !ackedSet.has(studentCheckKey(alert)));
  const fresh = pending.filter((alert) => !studentAnnounced.has(studentCheckKey(alert)));
  studentAnnounced = new Set(alerts.map(studentCheckKey));
  if (!isBoardBack()) {
    clearDriverAlarms();
    return;
  }
  const pills = studentCheckPills(studentWatch, now, settings.graceMinutes, { ...context, acknowledged: [...ackedSet] });
  const reds = pills.filter((pill) => pill.tone === 'dark');
  const noticeRoutes = studentCheckBubbleRoutes(pills);
  latestStudentRoutes = reds.map(routeLabelOf).filter(Boolean);
  if (!boardSample) publishStudentCheckBubble(noticeRoutes, { popup: Boolean(settings.popup) });
  if (studentCountEl) {
    studentCountEl.hidden = reds.length === 0;
    studentCountEl.textContent = String(reds.length);
  }
  paintAlarmChrome(studentButton, studentPage, settings.flash, reds.length > 0);
  // Stay on the board. Student Check opens only from its button, the address, or Back/Forward.
  if (studentPage && !studentPage.hidden) paintStudentPage(now, settings, { ...context, acknowledged: [...ackedSet] });
  const pageOpen = Boolean(studentPage && !studentPage.hidden);
  const coverHolding = Boolean(settings.cover) && pending.length > 0;
  const anyFlashing = reds.length > 0;
  if (fresh.length) studentFrameFlash = true;
  if (!anyFlashing) studentFrameFlash = false;
  const flashing = Boolean(settings.flash);
  if (isBoardBack() && fresh.length && flashing && !(coverHolding && pageOpen)) flashScreen('student');
  else if (!flashing) stopScreenFlash('student');
  syncNoise('student', pending, settings);
  studentNotice?.sync({
    enabled: Boolean(settings.popup) && !pageOpen,
    seen: pageOpen,
    lines: studentCheckBubbleLines(noticeRoutes),
    heading: noticeRoutes.length === 1 ? 'Student Check' : 'Student Checks',
    flash: flashing,
  });
  paintDashTiles();
  const frame = studentFrameFlash && anyFlashing && flashing;
  studentPage?.classList.toggle('is-alarming', frame && pageOpen);
  if (!frame) stopScreenFlash('student');
}

function rememberStudentWatch(date = new Date()) {
  const watched = releaseWatch(withRouteNotes(withPostedDrivers(watchedRuns(date))));
  const covered = studentCheckRuns(watched, outOfService(), boardDate(date));
  studentWatch = covered.map((run) => {
    const driver = regularDriverName(run.route) || String(run.driver || '').trim();
    return { ...run, driver, photo: driverPhotoSrc(driver) };
  });
  return date;
}

function studentContext(visits, returns, departures) {
  return {
    visits,
    returns,
    departures,
    checks: studentChecksByRun(studentWatch, studentInspections || []),
    inspectionsKnown: studentInspections != null,
    done: studentDone(),
  };
}

function refreshStudentCheck(
  date = new Date(),
  visits = studentVisits(date),
  returns = studentReturns(date),
  departures = studentDepartures(date)
) {
  const settings = studentSettings();
  const now = minutesNow(date);
  const context = studentContext(visits, returns, departures);
  const alerts = studentCheckAlerts(studentWatch, now, settings.graceMinutes, context);
  paintStudentAlert(alerts, settings, context, now);
}

function pendingStudentAlerts() {
  const acked = new Set(studentAcknowledged());
  return latestStudentAlerts.filter((alert) => !acked.has(studentCheckKey(alert)));
}

function fillStudentForm() {
  const settings = studentSettings();
  if (studentGraceInput) studentGraceInput.value = String(settings.graceMinutes);
  if (studentFlashInput) studentFlashInput.checked = settings.flash;
  if (studentNoiseInput) studentNoiseInput.checked = settings.noise;
  if (studentNoiseEveryInput && document.activeElement !== studentNoiseEveryInput) {
    studentNoiseEveryInput.value = String(settings.noiseEvery);
  }
  fillSoundSelect(studentNoiseSoundInput, settings.noiseSound);
  if (studentPopupInput) studentPopupInput.checked = settings.popup;
  if (studentCoverInput) studentCoverInput.checked = settings.cover;
}

function saveStudentSettings() {
  if (!isBoardBack()) return;
  const next = normalizeStudentCheckAlert({
    ...studentSettings(),
    graceMinutes: Number(studentGraceInput?.value),
    flash: Boolean(studentFlashInput?.checked),
    noise: Boolean(studentNoiseInput?.checked),
    noiseEvery: Number(studentNoiseEveryInput?.value),
    noiseSound: studentNoiseSoundInput?.value,
    popup: Boolean(studentPopupInput?.checked),
    cover: Boolean(studentCoverInput?.checked),
  });
  writeJson(STUDENT_ALERT_KEY, next);
  if (document.activeElement !== studentGraceInput && studentGraceInput) {
    studentGraceInput.value = String(next.graceMinutes);
  }
  if (document.activeElement !== studentNoiseEveryInput && studentNoiseEveryInput) {
    studentNoiseEveryInput.value = String(next.noiseEvery);
  }
  paintBoard();
  setNamedStatus(studentConfigStatus, 'Saved.');
}

function tryCloseStudentPage() {
  if (studentSettings().cover && pendingStudentAlerts().length) {
    setNamedStatus(studentStatus, 'Click a flashing route to stop its alarm.');
    return;
  }
  closeStudentPage();
  refreshStudentCheck();
}

// Dark Bus and Student Check read the school list from Time Changes.
// A note already sitting on the run is replaced when that route has one.
function withRouteNotes(runs) {
  return (runs || []).map((run) => {
    const note = String(routeProfile(run?.route)?.note ?? '').trim();
    if (note) return { ...run, note };
    return run;
  });
}

function driverFaces(rows) {
  const seen = new Set();
  const faces = [];
  for (const row of rows || []) {
    const route = String(row?.route || '').trim();
    const key = route.toLowerCase();
    if (!route || seen.has(key)) continue;
    seen.add(key);
    const name = regularDriverName(route);
    faces.push({ route, name, photo: name ? driverPhotoSrc(name) : '' });
  }
  return faces;
}

let driverNoteBox = { width: 0, height: 0 };

function driverNoteBoxSize() {
  const box = absentList?.getBoundingClientRect();
  const width = Math.round(box?.width || 0);
  const height = Math.round(box?.height || 0);
  if (width > 80 && height > 80) return { width, height };
  return {
    width: Math.max(320, Math.round(window.innerWidth - 32)),
    height: Math.max(240, Math.round(window.innerHeight - 120)),
  };
}

// How many grid rows the route's notes and names need at the normal type size.
// `parts` splits each row so a wrapped cell only keeps about half of the
// empty space a full extra row would add.
function routeRowSpan(line, rowPx, gapPx, parts = 1) {
  const body = line.querySelector('.board-route-body');
  const content = body ? body.getBoundingClientRect().height : line.getBoundingClientRect().height;
  const slices = Math.max(1, Math.floor(Number(parts) || 1));
  const pad = 10;
  let full = 1;
  while (full < 6) {
    const room = full * rowPx + Math.max(0, full - 1) * gapPx - (full > 1 ? pad : 0);
    if (content <= room + 3) break;
    full += 1;
  }
  if (slices === 1 || full <= 1) return full * slices;
  const unit = (rowPx + gapPx) / slices;
  const fullColored = full * rowPx + (full - 1) * gapPx;
  const desired = (fullColored + content) / 2;
  const breath = 6;
  const maxUnits = full * slices;
  for (let units = slices; units < maxUnits; units += 1) {
    const colored = units * unit - gapPx;
    if (colored + 0.5 >= content + breath && colored + 0.5 >= desired - unit / 2) return units;
  }
  return maxUnits;
}

function applyRoutePlacements(lines, placed, unit = 1) {
  lines.forEach((line, index) => {
    const spot = placed.placements[index];
    if (!spot) return;
    line.style.gridColumn = String(spot.column);
    line.style.gridRow = spot.span > 1 ? `${spot.row} / span ${spot.span}` : String(spot.row);
    line.classList.toggle('is-wrapped', spot.span > unit);
  });
}

function fullGridRows(value) {
  const text = String(value || '').trim();
  const span = text.match(/^(\d+)\s*\/\s*span\s+(\d+)$/i);
  if (span) {
    const start = Number(span[1]);
    return { start, end: start + Number(span[2]) - 1 };
  }
  const range = text.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (range) return { start: Number(range[1]), end: Number(range[2]) - 1 };
  const row = Number(text) || 1;
  return { start: row, end: row };
}

function scaleAnnouncements(board, unit) {
  board.querySelectorAll('.board-announcement').forEach((item) => {
    if (!item.dataset.fullRowStart) {
      const parsed = fullGridRows(item.style.gridRow);
      item.dataset.fullRowStart = String(parsed.start);
      item.dataset.fullRowEnd = String(parsed.end);
    }
    const start = Number(item.dataset.fullRowStart) || 1;
    const end = Number(item.dataset.fullRowEnd) || start;
    const nextStart = (start - 1) * unit + 1;
    const nextEnd = end * unit;
    item.style.gridRow = nextEnd > nextStart ? `${nextStart} / ${nextEnd + 1}` : String(nextStart);
  });
}

// Keep the type size. A route that does not fit in one row takes the row below.
// It stays in one column. A cell that would hang off the bottom of a column
// leaves that space empty and starts at the top of the next column.
function fitDriverNotes() {
  if (isBoardBack() || !absentList) return;
  const board = absentList.querySelector('.board-absent-columns');
  if (!board) return;
  const lines = [...board.querySelectorAll('.board-driver-line:not(.board-announcement)')];
  if (!lines.length || lines.some((line) => line.clientHeight < 8)) return;
  for (const line of lines) line.style.setProperty('--cell-scale', '1');
  const rowPx = Number.parseFloat(board.style.getPropertyValue('--board-row')) || 77;
  const gapPx = Number.parseFloat(board.style.getPropertyValue('--board-gap')) || 0;
  const scan = board.classList.contains('is-scan-line');
  const notices = board.querySelectorAll('.board-announcement').length;
  if (!board.dataset.boardCols) {
    board.dataset.boardCols = String(Math.max(1, Number.parseInt(board.style.getPropertyValue('--board-cols'), 10) || 3));
  }
  const cols = Math.max(1, Number.parseInt(board.dataset.boardCols, 10) || 3);
  const routeColumns = Array.from({ length: cols }, (_, index) => index + 1);
  const glass = board.parentElement?.clientHeight || 0;
  const fromGlass = glass > 0 ? Math.floor((glass + gapPx) / (rowPx + gapPx)) : 0;
  const laidRows = Number.parseInt(board.style.getPropertyValue('--board-lines'), 10) || 0;
  const glassRows = fromGlass > 0 ? fromGlass : laidRows;
  const parts = !scan && glassRows > 0 ? 4 : 1;
  const packRows = glassRows > 0 ? glassRows * parts : 0;
  const measure = () => lines.map((line) => routeRowSpan(line, rowPx, gapPx, parts));
  let spans = measure();
  const blockedFor = (unit) =>
    announcementBlocks(notices, { scanRow: scan ? 3 : 0, parts: unit, rows: packRows || 0 });
  let placed = hallwayRoutePlacements(spans, {
    columns: routeColumns,
    rows: packRows,
    scanRow: scan ? 3 : 0,
    blocked: blockedFor(parts),
  });
  if (!placed.placements.length) return;
  const applyFit = (result) => {
    const linesHigh = Math.max(result.rows, packRows);
    const columnCount = Math.max(cols, ...result.placements.map((item) => item.column));
    board.classList.toggle('is-packed', parts > 1);
    if (parts > 1) {
      board.style.setProperty('--board-unit', `${(rowPx + gapPx) / parts}px`);
      scaleAnnouncements(board, parts);
    }
    if (columnCount > 0) board.style.setProperty('--board-cols', String(columnCount));
    if (linesHigh > 0) board.style.setProperty('--board-lines', String(linesHigh));
    applyRoutePlacements(lines, result, parts);
    if (scan && result.rows > 0) {
      const tracks = board.style.getPropertyValue('--board-rows').split(/\s+/).filter(Boolean);
      while (tracks.length < result.rows) tracks.push(`${Math.round(rowPx)}px`);
      if (tracks.length) board.style.setProperty('--board-rows', tracks.join(' '));
    }
  };
  applyFit(placed);
  const again = measure();
  if (again.some((span, index) => span !== spans[index])) {
    const retry = hallwayRoutePlacements(again, {
      columns: routeColumns,
      rows: packRows,
      scanRow: scan ? 3 : 0,
      blocked: blockedFor(parts),
    });
    if (retry.placements.length) applyFit(retry);
  }
}

function clockMinutes(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const match = String(value ?? '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

function runsForAbsenceWatch(date = new Date()) {
  const today = boardDate(date);
  const watched = withRouteNotes(withPostedDrivers(watchedRuns(date)));
  const covered = watchOutOfService(watched, outOfService(), liveStatus(runs()), today);
  return expandRunsWithTrips(covered, boardTrips, {
    date: today,
    earlyRelease: Boolean(officeEarlyRelease()),
  });
}

function absenceRouteFacts(routeRuns) {
  const byRoute = new Map();
  for (const run of routeRuns || []) {
    const portion = absencePortions(run?.run)[0];
    const route = String(run?.route || '').trim().toLowerCase();
    if (!portion || !route) continue;
    const bucket = byRoute.get(route) || { stops: [], clockOuts: {}, buses: {} };
    for (const stop of run.stops || []) {
      const minutes = clockMinutes(stop?.depart);
      if (minutes == null || bucket.stops.some((item) => item.portion === portion && item.minutes === minutes)) continue;
      bucket.stops.push({ portion, minutes });
    }
    const end = clockMinutes(run.clockOut);
    if (end != null) bucket.clockOuts[portion] = Math.max(bucket.clockOuts[portion] ?? 0, end);
    if (String(run.bus || '').trim()) bucket.buses[portion] = String(run.bus).trim();
    byRoute.set(route, bucket);
  }
  return byRoute;
}

function absenceFacts(date = new Date()) {
  return absenceRouteFacts(runsForAbsenceWatch(date));
}

function factForRoute(facts, route) {
  return facts.get(String(route || '').trim().toLowerCase()) || { stops: [], clockOuts: {}, buses: {} };
}

function zoneReading(bus) {
  const key = powerBusKey(bus);
  if (!key) return null;
  return busZones.find((item) => powerBusKey(item.fleet) === key) || null;
}

function speedForFleet(bus) {
  const zone = zoneReading(bus);
  return zone && Number.isFinite(Number(zone.speed)) ? Number(zone.speed) : null;
}

function zoneNameForFleet(bus) {
  return String(zoneReading(bus)?.zone || '');
}

function portionZones(fact) {
  const zones = {};
  for (const part of ['AM', 'MID', 'PM']) {
    if (fact?.buses?.[part]) zones[part] = zoneNameForFleet(fact.buses[part]);
  }
  return zones;
}

function routeNoteFor(route) {
  const runs = clocksForRoute(route).runs || [];
  return String(runs.find((run) => String(run?.note || '').trim())?.note || '');
}

function absenceLiveContext(item, fact, now) {
  return {
    nowMinutes: now,
    clocks: clocksForRoute(item.route).runs,
    stops: fact.stops,
    clockOuts: fact.clockOuts,
    zones: portionZones(fact),
    note: routeNoteFor(item.route),
  };
}

function rememberAbsenceStops(date = new Date()) {
  if (!isBoardBack()) return;
  const now = minutesNow(date);
  const facts = absenceFacts(date);
  let list = absences();
  let changed = false;
  for (const item of absencesForDate(list, boardDate(date))) {
    if (absenceKind(item?.kind) === 'note') continue;
    const fact = factForRoute(facts, item.route);
    const state = absenceStopState(item, absenceLiveContext(item, fact, now));
    const bus = fact.buses[state.previousPortion] || fact.buses[state.portion] || '';
    const tracked = trackAbsenceRoute(item, { zone: zoneNameForFleet(bus), previousSchool: state.previousSchool });
    if (tracked !== item) {
      list = list.map((row) => (row?.id === item.id ? tracked : row));
      changed = true;
    }
    if (!shouldMarkAbsenceStop(state, speedForFleet(bus))) continue;
    const marked = markAbsenceStop(list, item.id, state.portion);
    if (marked !== list) {
      list = marked;
      changed = true;
    }
  }
  if (changed) writeJson(ABSENCE_KEY, list);
}

function absenceNeedsCloseWatch(date = new Date()) {
  if (!isBoardBack()) return false;
  const now = minutesNow(date);
  const facts = absenceFacts(date);
  return absencesForDate(absences(), boardDate(date)).some((item) => {
    if (absenceKind(item?.kind) === 'note') return false;
    const fact = factForRoute(facts, item.route);
    const state = absenceStopState(item, absenceLiveContext(item, fact, now));
    return state.watch || state.waiting;
  });
}

function paintBoard(date = new Date()) {
  const now = minutesNow(date);
  const today = boardDate(date);
  paintOosManager();
  if (isBoardBack()) rememberAbsenceStops(date);
  const todaysNotes = absencesForDate(absences(), today);
  if (isBoardBack()) {
    const facts = absenceFacts(date);
    const clocksFor = (route) => clocksForRoute(route).runs;
    const driverFor = (route) => regularDriverName(route);
    absentList.innerHTML = officeTableMarkup(todaysNotes, {
      only: 'student',
      clocksFor,
      driverFor,
      nowMinutes: now,
      stopsFor: (item) => factForRoute(facts, item.route).stops,
      clockOutsFor: (item) => factForRoute(facts, item.route).clockOuts,
      zonesFor: (item) => portionZones(factForRoute(facts, item.route)),
      noteFor: (item) => routeNoteFor(item.route),
      busFor: (item, state) => {
        const buses = factForRoute(facts, item.route).buses;
        return buses[state?.portion] || buses.AM || buses.MID || buses.PM || '';
      },
      speedFor: (item, state) => {
        const buses = factForRoute(facts, item.route).buses;
        return speedForFleet(buses[state?.portion] || buses.AM || buses.MID || buses.PM || '');
      },
    });
    if (driverNoteList) driverNoteList.innerHTML = officeTableMarkup(todaysNotes, { only: 'note' });
  } else {
    const box = driverNoteBoxSize();
    driverNoteBox = box;
    const service = outOfService();
    const assignments = plannedRouteRuns(date);
    absentList.innerHTML = absenceMarkup(todaysNotes, {
      routes: routeCatalog(),
      date: today,
      driverView: true,
      drivers: driverFaces([...todaysNotes, ...service, ...assignments]),
      outOfService: service,
      assignments,
      runsFor: (route) => clocksForRoute(route).runs,
      width: box.width,
      height: box.height,
      display: hallwayDisplay(),
      sparePools: sparePools(),
      announcements: announcementRows(),
      announcementTypes: announcementTypeRows(),
      scanUrl: scanSignupUrl(),
    });
    fitDriverNotes();
    void paintScanAnnouncement();
  }
  paintAnnouncements();
  paintAbsenceEditor();
  const watched = withRouteNotes(withPostedDrivers(watchedRuns(date)));
  // Out of Service names the bus that is actually on the route.
  const covered = watchOutOfService(watched, outOfService(), liveStatus(runs()), today);
  const timed = expandRunsWithTrips(covered, boardTrips, {
    date: today,
    earlyRelease: Boolean(officeEarlyRelease()),
  });
  const left = rememberSchoolVisits(covered, now, busZones, date);
  rememberYardReturns(covered, now, busZones, left, date);
  latestAvailable = availableDrivers(timed, now, busZones, left, availableSettings().postTripMinutes);
  availableList.innerHTML = availableMarkup(latestAvailable);
  paintClock(date);
  rememberDarkWatch(date);
  refreshDarkBus(date);
  rememberStudentWatch(date);
  const studentDeparted = rememberStudentDepartures(studentWatch, now, busZones, date);
  const studentLeft = rememberStudentVisits(studentWatch, now, busZones, date);
  const studentBack = rememberStudentReturns(studentWatch, now, busZones, studentLeft, date);
  refreshStudentCheck(date, studentLeft, studentBack, studentDeparted);
  paintDashTiles();
}

let latestAvailable = [];
let latestDarkRoutes = [];
let latestDarkChecking = true;
let latestStudentRoutes = [];

function routeLabelOf(pill) {
  return String(pill?.route || pill?.bus || '').trim();
}

function paintDashTiles() {
  if (!isBoardBack() || document.body.classList.contains('is-office-pane')) return;
  const today = boardDate();
  const rows = absencesForDate(absences(), today);
  const copy = dispatchTileCopy({
    students: rows.filter((row) => row?.kind !== 'note'),
    notes: rows.filter((row) => row?.kind === 'note'),
    announcements: announcementRows(),
    drivers: latestAvailable,
    buses: outOfServiceBusesOn(outOfService(), today),
    darkRoutes: latestDarkRoutes,
    darkChecking: latestDarkChecking,
    studentRoutes: latestStudentRoutes,
  });
  for (const [id, fact] of Object.entries(copy)) {
    const tile = document.querySelector(`[data-tile-open="${id}"]`);
    const list = tile?.querySelector('[data-tile-preview]');
    if (!list) continue;
    const lines = fact.lines || [];
    list.innerHTML = lines.length
      ? lines.map((line) => `<li>${escapeText(line)}</li>`).join('')
      : `<li class="is-empty">${escapeText(fact.empty)}</li>`;
    const name = tile.querySelector('.board-tile-name')?.textContent?.trim() || '';
    const spoken = lines.length
      ? `${lines.slice(0, 6).join(', ')}${lines.length > 6 ? `, and ${lines.length - 6} more` : ''}`
      : fact.empty;
    if (name) tile.setAttribute('aria-label', `${name}. ${spoken}. Opens in a new tab.`);
  }
}

let studentSearchTimer = 0;
let studentSearchSerial = 0;
let studentPick = '';
let studentPickId = 0;
const WAYFINDER_ABSENCE_KEY = 'the-board-wayfinder-absences';

function clearStudentMatches() {
  const list = document.querySelector('#absent-matches');
  if (!list) return;
  list.hidden = true;
  list.innerHTML = '';
}

function formatPhone(value) {
  const digits = String(value || '').replace(/\D/g, '').replace(/^1(\d{10})$/, '$1');
  if (digits.length !== 10) return String(value || '').trim();
  return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
}

function phoneKey(value) {
  return String(value || '').replace(/\D/g, '').replace(/^1(\d{10})$/, '$1');
}

function paintStudentMatches(matches) {
  const list = document.querySelector('#absent-matches');
  if (!list) return;
  if (!matches.length) {
    clearStudentMatches();
    return;
  }
  list.hidden = false;
  list.innerHTML = matches
    .map((match) => {
      const school = match.school ? `<span class="board-student-school">${escapeText(match.school)}</span>` : '';
      const phone = match.phone ? `<span class="board-student-phone">${escapeText(formatPhone(match.phone))}</span>` : '';
      const via = match.contact
        ? `<span class="board-student-via">${escapeText(match.contactRole || 'Contact')} ${escapeText(match.contact)}</span>`
        : '';
      return `<li class="board-student-match-row"><button type="button" class="board-student-match" data-student-id="${escapeAttr(match.id)}" data-student-name="${escapeAttr(match.name)}" data-student-school="${escapeAttr(match.school || '')}" data-contact-id="${escapeAttr(match.contactId || '')}" data-contact-phone="${escapeAttr(match.phone || '')}" data-contact-name="${escapeAttr(match.contact || '')}" data-contact-role="${escapeAttr(match.contactRole || '')}"><span class="board-student-id"><span>${escapeText(match.name)}</span>${via}</span>${phone}${school}</button><button type="button" class="board-stopfinder-link" data-stopfinder-student="${escapeAttr(match.id)}" data-stopfinder-name="${escapeAttr(match.name)}">Stopfinder messages</button></li>`;
    })
    .join('');
}

const PHONE_HISTORY_KEY = 'the-board-phone-history';

function phoneHistory() {
  const saved = readJson(PHONE_HISTORY_KEY, {});
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
}

// The first number kept for a contact stays put. Later numbers are added after it.
function rememberContactPhone(contactId, phone, extra = {}) {
  const id = String(contactId || '').trim();
  const digits = phoneKey(phone);
  if (!id || digits.length !== 10) return;
  const saved = phoneHistory();
  const prior = Array.isArray(saved[id]) ? saved[id] : [];
  if (prior.some((item) => phoneKey(item?.phone) === digits)) return;
  const entry = {
    phone: formatPhone(digits),
    contact: extra.contact || '',
    student: extra.student || document.querySelector('#absent-name')?.value.trim() || '',
    at: new Date().toISOString(),
  };
  saved[id] = prior.length ? [prior[0], entry, ...prior.slice(1)].slice(0, 20) : [entry];
  writeJson(PHONE_HISTORY_KEY, saved);
}

function rememberShownPhone() {
  const input = document.querySelector('#parent-phone');
  const contactId = input?.dataset.contactId || '';
  rememberContactPhone(contactId, phoneOnFile);
  if (phoneKey(input?.value) !== phoneKey(phoneOnFile)) rememberContactPhone(contactId, input?.value);
}

function hideParentPhone() {
  const row = document.querySelector('#parent-phone-row');
  const input = document.querySelector('#parent-phone');
  const who = document.querySelector('#parent-phone-who');
  rememberShownPhone();
  if (row) row.hidden = true;
  if (who) who.textContent = '';
  if (input) {
    input.value = '';
    delete input.dataset.contactId;
  }
  phoneOnFile = '';
  setNamedStatus(document.querySelector('#parent-phone-status'), '');
}

function showParentPhone(contact) {
  const row = document.querySelector('#parent-phone-row');
  const input = document.querySelector('#parent-phone');
  const who = document.querySelector('#parent-phone-who');
  if (!row || !input || !contact?.id) {
    hideParentPhone();
    return;
  }
  rememberShownPhone();
  const shown = formatPhone(contact.phone || '');
  rememberContactPhone(contact.id, shown, {
    contact: contact.name || '',
    student: document.querySelector('#absent-name')?.value.trim() || '',
  });
  row.hidden = false;
  input.value = shown;
  phoneOnFile = shown;
  input.dataset.contactId = String(contact.id);
  if (who) {
    const role = contact.contactRole || contact.role || 'Contact';
    who.textContent = contact.name ? `${role} · ${contact.name}` : 'Phone on file';
  }
}

function applyStudentRoutes(routes) {
  let filled = 0;
  for (const portion of ABSENCE_PARTS) {
    const routeInput = portionField(portion, 'route');
    const busInput = portionField(portion, 'bus');
    if (!routeInput || !busInput) continue;
    const route = String(routes?.[portion] || '').trim();
    routeInput.value = route;
    const bus = route ? pairedAbsenceBus(routeCatalog(), plannedRouteRuns(), route) : '';
    busInput.value = bus;
    absenceAuto[portion] = { bus: Boolean(bus), route: false };
    if (route) filled += 1;
    paintPortionAssignment(portion);
  }
  return filled;
}

function chosenContact(match) {
  if (!match?.contactId) return null;
  return {
    id: match.contactId,
    phone: match.phone || '',
    name: match.contact || '',
    contactRole: match.contactRole || '',
  };
}

function absenceFindKind() {
  const value = absentForm?.querySelector('input[name="absent-find"]:checked')?.value;
  return ['phone', 'name', 'parent', 'address'].includes(value) ? value : 'phone';
}

function findInputSelector(kind = absenceFindKind()) {
  if (kind === 'name') return '#absent-name';
  if (kind === 'parent') return '#find-parent';
  if (kind === 'address') return '#find-address';
  return '#find-phone';
}

function paintWayfinderNote() {
  const note = document.querySelector('#absent-wayfinder-note');
  if (!note) return;
  note.hidden = absenceEntryKind() === 'note';
  note.textContent = studentPickId
    ? 'This absence takes them off the route in Wayfinder for the days you choose. The regular route stays.'
    : 'Choose the student from the list to take them off the route in Wayfinder. A typed name stays on this board only.';
}

function applyAbsenceFind(kind = absenceFindKind()) {
  const value = ['phone', 'name', 'parent', 'address'].includes(kind) ? kind : 'phone';
  const chosen = absentForm?.querySelector(`input[name="absent-find"][value="${value}"]`);
  if (chosen) chosen.checked = true;
  const picked = document.querySelector('#absent-picked');
  const searching = !picked || picked.hidden;
  const fields = {
    phone: '#find-phone-label',
    name: '#absent-name-label',
    parent: '#find-parent-label',
    address: '#find-address-label',
  };
  for (const [key, selector] of Object.entries(fields)) {
    const field = document.querySelector(selector);
    if (field) field.hidden = !searching || key !== value;
  }
  const search = document.querySelector('#absent-search');
  if (search) search.hidden = !searching;
}

function paintPickedStudent(name, extra = '') {
  const card = document.querySelector('#absent-picked');
  const nameEl = document.querySelector('#absent-picked-name');
  const meta = document.querySelector('#absent-picked-meta');
  if (nameEl) nameEl.textContent = name || '';
  if (meta) {
    meta.hidden = !extra;
    meta.textContent = extra || '';
  }
  if (card) card.hidden = !name;
  const stopfinder = document.querySelector('#absent-stopfinder');
  if (stopfinder) {
    stopfinder.hidden = !studentPickId;
    stopfinder.dataset.stopfinderStudent = studentPickId ? String(studentPickId) : '';
    stopfinder.dataset.stopfinderName = name || '';
  }
  applyAbsenceFind();
  paintWayfinderNote();
}

function revealStudentSearch() {
  const card = document.querySelector('#absent-picked');
  if (card) card.hidden = true;
  applyAbsenceFind();
  const field = document.querySelector(findInputSelector());
  field?.focus();
}

function pickedMeta(school, contact) {
  return [school, contact?.name].filter(Boolean).join(' · ');
}

async function chooseStudent(match) {
  const input = document.querySelector('#absent-name');
  studentPick = match.name;
  studentPickId = Number(match.id) || 0;
  if (input) input.value = match.name;
  paintAbsenceSubmit();
  clearStudentMatches();
  const picked = chosenContact(match);
  paintPickedStudent(match.name, pickedMeta(match.school, picked));
  if (picked) showParentPhone(picked);
  else hideParentPhone();
  setNamedStatus(absentFormStatus, 'Looking up routes…');
  try {
    const response = await fetch(`/api/the-board/students?id=${encodeURIComponent(match.id)}`);
    const data = await response.json().catch(() => ({}));
    if (Number(studentPickId) !== Number(match.id)) return;
    if (!response.ok) throw new Error(data.error || 'Student routes are not available right now.');
    noteWayfinderReady();
    const filled = absenceStep === 'find' ? applyStudentRoutes(data.routes) : filledPortionIds().length;
    const contact = picked || data.contact;
    if (contact) showParentPhone(contact);
    else hideParentPhone();
    const card = document.querySelector('#absent-picked');
    if (!card || !card.hidden) paintPickedStudent(match.name, pickedMeta(match.school, contact));
    setNamedStatus(absentFormStatus, filled ? '' : 'No route is on file for that student.');
  } catch (error) {
    if (Number(studentPickId) !== Number(match.id)) return;
    if (needsWayfinderSignIn(error.message)) {
      askForWayfinderLogin('', absentForm);
      setNamedStatus(absentFormStatus, '');
      return;
    }
    setNamedStatus(absentFormStatus, error.message || 'Student routes are not available right now.');
  }
}

async function loadPickedPhone(studentId) {
  const id = Number(studentId);
  if (!id) return;
  try {
    const response = await fetch(`/api/the-board/students?id=${encodeURIComponent(id)}`);
    const data = await response.json().catch(() => ({}));
    if (Number(studentPickId) !== id) return;
    if (!response.ok) {
      if (needsWayfinderSignIn(data.error)) askForWayfinderLogin('', absentForm);
      return;
    }
    noteWayfinderReady();
    if (data.routes) applyStudentRoutes(data.routes);
    if (data.contact) {
      showParentPhone(data.contact);
      const card = document.querySelector('#absent-picked');
      if (card && !card.hidden) {
        const name = document.querySelector('#absent-name')?.value || studentPick;
        paintPickedStudent(name, pickedMeta('', data.contact));
      }
    }
  } catch {
    // The route step is already filled. The phone can be opened from Student.
  }
}

function findQuery(kind, value) {
  const text = String(value || '').trim();
  if (kind === 'phone') return text.replace(/\D/g, '').replace(/^1(\d{10})$/, '$1').length === 10 ? text : '';
  if (kind === 'address') return /\d/.test(text) && /[a-z]/i.test(text) && text.length >= 5 ? text : '';
  return text.length >= 2 ? text : '';
}

function findFieldValue(kind) {
  if (kind === 'student') return document.querySelector('#absent-name')?.value || '';
  if (kind === 'phone') return document.querySelector('#find-phone')?.value || '';
  if (kind === 'parent') return document.querySelector('#find-parent')?.value || '';
  return document.querySelector('#find-address')?.value || '';
}

async function runStudentSearch(kind, query) {
  const serial = ++studentSearchSerial;
  const param = kind === 'student' ? 'q' : kind;
  try {
    const response = await fetch(`/api/the-board/students?${param}=${encodeURIComponent(query)}`);
    const data = await response.json().catch(() => ({}));
    if (serial !== studentSearchSerial) return;
    if (findFieldValue(kind).trim() !== query.trim()) return;
    if (!response.ok) throw new Error(data.error || 'Student search is not available right now.');
    noteWayfinderReady();
    const matches = Array.isArray(data.matches) ? data.matches : [];
    paintStudentMatches(matches);
    const empty = kind === 'phone'
      ? 'No student uses that phone.'
      : kind === 'address'
        ? 'No student is at that address.'
        : kind === 'parent'
          ? 'No student matches that parent.'
          : 'No student matches that name.';
    setNamedStatus(absentFormStatus, matches.length ? '' : empty);
  } catch (error) {
    if (serial !== studentSearchSerial) return;
    clearStudentMatches();
    if (needsWayfinderSignIn(error.message)) {
      askForWayfinderLogin('', absentForm);
      setNamedStatus(absentFormStatus, '');
      return;
    }
    setNamedStatus(absentFormStatus, error.message || 'Student search is not available right now.');
  }
}

function scheduleStudentSearch(event) {
  clearTimeout(studentSearchTimer);
  if (absenceEntryKind() === 'note') {
    clearStudentMatches();
    return;
  }
  const kind = event?.target?.dataset?.find || 'student';
  const query = findFieldValue(kind);
  if (kind === 'student' && query.trim() === studentPick) return;
  if (kind === 'student') {
    studentPick = '';
    studentPickId = 0;
    hideParentPhone();
    paintWayfinderNote();
  }
  const ready = findQuery(kind, query);
  if (!ready) {
    studentSearchSerial += 1;
    clearStudentMatches();
    return;
  }
  studentSearchTimer = setTimeout(() => runStudentSearch(kind, ready), 300);
}

async function saveParentPhone() {
  const input = document.querySelector('#parent-phone');
  const status = document.querySelector('#parent-phone-status');
  const contactId = input?.dataset.contactId || '';
  const phone = input?.value || '';
  if (!contactId) return false;
  rememberShownPhone();
  setNamedStatus(status, 'Saving phone…');
  try {
    const response = await fetch('/api/the-board/students', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contactId, phone }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'The phone could not be updated.');
    noteWayfinderReady();
    const shown = formatPhone(data.phone || phone);
    if (input) input.value = shown;
    phoneOnFile = shown;
    setNamedStatus(status, 'Phone updated.');
    return true;
  } catch (error) {
    if (needsWayfinderSignIn(error.message)) {
      askForWayfinderLogin('', absentForm);
      setNamedStatus(status, '');
      return false;
    }
    setNamedStatus(status, error.message || 'The phone could not be updated.');
    return false;
  }
}

async function savePhoneIfChanged() {
  const row = document.querySelector('#parent-phone-row');
  const input = document.querySelector('#parent-phone');
  if (!row || row.hidden || !input?.dataset.contactId) return true;
  if (phoneKey(input.value) === phoneKey(phoneOnFile)) return true;
  return saveParentPhone();
}

function fillRememberedNames() {
  const list = document.querySelector('#absent-names');
  if (!list) return;
  list.innerHTML = rememberedNames(roster())
    .map((name) => `<option value="${escapeAttr(name)}"></option>`)
    .join('');
}

function escapeText(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(value) {
  return escapeText(value).replace(/"/g, '&quot;');
}

function setNamedStatus(el, message) {
  if (!el) return;
  el.hidden = !message;
  el.textContent = message || '';
}

function fillSettingsForm() {
  const settings = alertSettings();
  if (graceInput) graceInput.value = String(settings.graceMinutes);
  if (midAtInput) midAtInput.value = settings.midAt;
  if (pmAtInput) pmAtInput.value = settings.pmAt;
  if (earlyMidAtInput) earlyMidAtInput.value = settings.earlyMidAt;
  if (earlyPmAtInput) earlyPmAtInput.value = settings.earlyPmAt;
  if (flashInput) flashInput.checked = settings.flash;
  if (noiseInput) noiseInput.checked = settings.noise;
  if (noiseEveryInput && document.activeElement !== noiseEveryInput) {
    noiseEveryInput.value = String(settings.noiseEvery);
  }
  fillSoundSelect(noiseSoundInput, settings.noiseSound);
  if (popupInput) popupInput.checked = settings.popup;
  if (coverInput) coverInput.checked = settings.cover;
}

function pendingAlerts() {
  const acked = new Set(acknowledged());
  return latestAlerts.filter((alert) => !acked.has(darkBusKey(alert)));
}

function moveTab(event, selector) {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
  const list = event.currentTarget;
  const buttons = [...list.querySelectorAll(selector)];
  const index = buttons.findIndex((button) => button.getAttribute('aria-selected') === 'true');
  const step = event.key === 'ArrowRight' ? 1 : -1;
  const next = buttons[(index + step + buttons.length) % buttons.length];
  if (!next) return;
  next.click();
  next.focus();
  event.preventDefault();
}

let powerHistoryRequest = 0;

function powerHistoryTitle(button) {
  const route = button.dataset.historyRoute || '';
  const run = button.dataset.historyRun || '';
  const bus = button.dataset.historyBus || '';
  const who = route ? `Route ${route}` : `Bus ${bus}`;
  return run ? `${who} ${run}` : who;
}

async function openPowerHistory(button) {
  const request = ++powerHistoryRequest;
  const dialog = document.querySelector('#dark-bus-history');
  const title = document.querySelector('#dark-bus-history-title');
  const body = document.querySelector('#dark-bus-history-body');
  if (!dialog || !body) return;
  const clockIn = Number(button.dataset.historyClock);
  const bus = button.dataset.historyBus || '';
  if (title) title.textContent = powerHistoryTitle(button);
  body.innerHTML = '<p>Loading the last 7 school days of Power On times.</p>';
  if (!dialog.open) dialog.showModal();
  let rows = [];
  let example = false;
  try {
    const today = boardDate();
    const dates = focusSchoolDays(habitCalendar(today).schoolDays, today, POWER_ON_HISTORY_DAYS);
    if (boardSample) {
      rows = examplePowerOnHistory(dates, clockIn);
      example = true;
    } else {
      const response = await fetch(
        `/api/the-board/power-history?bus=${encodeURIComponent(bus)}&dates=${encodeURIComponent(dates.join(','))}`
      );
      if (request !== powerHistoryRequest) return;
      if (!response.ok) {
        body.innerHTML =
          response.status === 404
            ? '<p>That bus is not in the yard list right now.</p>'
            : '<p>Power On times are not available right now.</p>';
        return;
      }
      const data = await response.json();
      const siblings = powerWatchRuns().filter((item) => powerBusKey(item?.bus) === powerBusKey(bus));
      rows = powerOnHistoryRows({ dates, days: data?.days, clockIn, siblings });
    }
  } catch {
    if (request !== powerHistoryRequest) return;
    body.innerHTML = '<p>Power On times are not available right now.</p>';
    return;
  }
  if (request !== powerHistoryRequest) return;
  body.innerHTML = powerOnHistoryMarkup({ clockIn, rows, example });
}

document.querySelector('#dark-bus-history-close')?.addEventListener('click', () => {
  document.querySelector('#dark-bus-history')?.close();
});

document.querySelector('#dark-bus-page')?.addEventListener('click', (event) => {
  const history = event.target.closest('[data-dark-history]');
  if (history) {
    openPowerHistory(history);
    return;
  }
  const pill = event.target.closest('[data-dark-key]');
  if (pill) {
    acknowledgeRoute(pill.dataset.darkKey);
    const route = pill.querySelector('.board-dark-route')?.textContent || 'That route';
    setNamedStatus(spareStatus, `${route} is quiet. It stays red until the bus powers on.`);
    refreshDarkBus();
    return;
  }
  const tab = event.target.closest('[data-dark-tab]');
  if (!tab) return;
  const settings = darkScreenSettings();
  const now = minutesNow();
  const scheduled = darkBusScreen(now, settings);
  const choice = tab.dataset.darkTab || '';
  if (choice === scheduled) {
    pinnedDarkTab = '';
    pinnedDuring = '';
  } else {
    pinnedDarkTab = choice;
    pinnedDuring = scheduled;
  }
  refreshDarkBus();
});

document.querySelector('#dark-bus-page .board-dark-tabs')?.addEventListener('keydown', (event) => {
  moveTab(event, '[data-dark-tab]');
});

function tryCloseDarkPage() {
  if (alertSettings().cover && pendingAlerts().length) {
    setNamedStatus(spareStatus, 'Click a flashing route to stop its alarm.');
    return;
  }
  closeDarkPage();
  refreshDarkBus();
}

alertButton?.addEventListener('click', () => {
  if (darkPage && !darkPage.hidden) {
    tryCloseDarkPage();
    return;
  }
  openDarkPage();
  refreshDarkBus();
});

document.querySelector('#dark-bus-close')?.addEventListener('click', () => {
  tryCloseDarkPage();
});

document.body.addEventListener('animationend', (event) => {
  if (event.target === document.body && event.animationName === 'board-dark-flash') {
    screenFlashFrom = '';
    document.body.classList.remove('is-flashing');
  }
});

function saveDarkSettings() {
  if (!isBoardBack()) return;
  const midAt = midAtInput?.value || '';
  const pmAt = pmAtInput?.value || '';
  const earlyMidAt = earlyMidAtInput?.value || '';
  const earlyPmAt = earlyPmAtInput?.value || '';
  if (!midAt || !pmAt || midAt >= pmAt) {
    setNamedStatus(configStatus, 'On a regular day, MID has to start before PM.');
    return;
  }
  if (!earlyPmAt) {
    setNamedStatus(configStatus, 'Enter the early release PM time.');
    return;
  }
  if (earlyMidAt && earlyMidAt >= earlyPmAt) {
    setNamedStatus(configStatus, 'On an early release day, MID has to start before PM.');
    return;
  }
  const before = darkBusScreen(minutesNow(), darkScreenSettings());
  const next = normalizeDarkBusAlert({
    ...alertSettings(),
    graceMinutes: Number(graceInput?.value),
    midAt,
    pmAt,
    earlyMidAt,
    earlyPmAt,
    flash: Boolean(flashInput?.checked),
    noise: Boolean(noiseInput?.checked),
    noiseEvery: Number(noiseEveryInput?.value),
    noiseSound: noiseSoundInput?.value,
    popup: Boolean(popupInput?.checked),
    cover: Boolean(coverInput?.checked),
  });
  writeJson(ALERT_KEY, next);
  if (document.activeElement !== graceInput && graceInput) graceInput.value = String(next.graceMinutes);
  if (document.activeElement !== noiseEveryInput && noiseEveryInput) noiseEveryInput.value = String(next.noiseEvery);
  if (document.activeElement !== earlyMidAtInput && earlyMidAtInput) earlyMidAtInput.value = next.earlyMidAt;
  if (document.activeElement !== earlyPmAtInput && earlyPmAtInput) earlyPmAtInput.value = next.earlyPmAt;
  if (before !== darkBusScreen(minutesNow(), darkScreenSettings())) {
    pinnedDarkTab = '';
    pinnedDuring = '';
  }
  paintBoard();
  setNamedStatus(configStatus, 'Saved.');
}

function previewNoiseChoice(event, settings) {
  const id = event.target?.id || '';
  const soundField = id.endsWith('noise-sound');
  const frequencyField = id.endsWith('noise-frequency');
  if (soundField || (frequencyField && !settings?.noise)) playAlertSound(settings);
}

document.querySelector('#dark-bus-config-form')?.addEventListener('submit', (event) => {
  event.preventDefault();
  saveDarkSettings();
});

document.querySelector('#dark-bus-config-form')?.addEventListener('change', (event) => {
  saveDarkSettings();
  previewNoiseChoice(event, alertSettings());
});

document.querySelector('#student-check-page')?.addEventListener('click', (event) => {
  const done = event.target.closest('[data-student-done]');
  if (done) {
    markStudentCheckDone(done.dataset.studentDone);
    studentFrameFlash = false;
    studentPage?.classList.remove('is-alarming');
    stopScreenFlash('student');
    refreshStudentCheck();
    return;
  }
  const pill = event.target.closest('[data-student-key]');
  if (pill) {
    acknowledgeStudentRoute(pill.dataset.studentKey);
    const route = pill.querySelector('.board-dark-route')?.textContent || 'That route';
    setNamedStatus(studentStatus, `${route} is quiet. It stays red until Zonar has the Student Check.`);
    // This route opened the page border and the screen wash. Stop both now.
    // A later route that turns up late starts them again.
    studentFrameFlash = false;
    studentPage?.classList.remove('is-alarming');
    stopScreenFlash('student');
    refreshStudentCheck();
    return;
  }
  const tab = event.target.closest('[data-student-tab]');
  if (!tab) return;
  const screenSettings = darkScreenSettings();
  const now = minutesNow();
  const scheduled = studentCheckScreen(now, screenSettings);
  const choice = tab.dataset.studentTab || '';
  if (choice === scheduled) {
    pinnedStudentTab = '';
    pinnedStudentDuring = '';
  } else {
    pinnedStudentTab = choice;
    pinnedStudentDuring = scheduled;
  }
  refreshStudentCheck();
});

document.querySelector('#student-check-page .board-dark-tabs')?.addEventListener('keydown', (event) => {
  moveTab(event, '[data-student-tab]');
});

studentButton?.addEventListener('click', () => {
  if (studentPage && !studentPage.hidden) {
    tryCloseStudentPage();
    return;
  }
  openStudentPage();
  refreshStudentCheck();
});

document.querySelector('#student-check-close')?.addEventListener('click', () => {
  tryCloseStudentPage();
});

document.querySelector('#student-check-config-form')?.addEventListener('submit', (event) => {
  event.preventDefault();
  saveStudentSettings();
});

document.querySelector('#student-check-config-form')?.addEventListener('change', (event) => {
  saveStudentSettings();
  previewNoiseChoice(event, studentSettings());
});

function applyAbsenceMode(mode) {
  absenceMode = mode === 'calendar' ? 'calendar' : 'today';
  const chosen = absentForm?.querySelector(`input[name="absent-span"][value="${absenceMode}"]`);
  if (chosen) chosen.checked = true;
  const title = document.querySelector('#absent-dialog-title');
  if (title) title.textContent = absenceDialogTitle();
  paintCalendar();
  showAbsenceStep(absenceStep);
}

function showAbsenceStep(step) {
  absenceStep = step === 'route' || step === 'finish' ? step : 'find';
  for (const panel of absentForm?.querySelectorAll('.board-absent-step') || []) {
    panel.hidden = panel.dataset.step !== absenceStep;
  }
  for (const button of absentForm?.querySelectorAll('[data-absence-step]') || []) {
    if (button.dataset.absenceStep === absenceStep) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  }
  const back = document.querySelector('#absent-back');
  const next = document.querySelector('#absent-next');
  const submit = document.querySelector('#absent-submit');
  if (back) back.hidden = absenceStep === 'find';
  if (next) {
    next.hidden = absenceStep === 'finish';
    next.textContent = absenceStep === 'find' ? 'Next: part of day' : 'Next: finish';
  }
  if (submit) submit.hidden = absenceStep !== 'finish';
  const calendar = document.querySelector('#absent-calendar-panel');
  if (calendar) calendar.hidden = absenceStep !== 'route' || absenceMode !== 'calendar';
  paintAbsenceSubmit();
}

function findStepProblem() {
  const name = document.querySelector('#absent-name')?.value.trim() || '';
  if (!name) return 'Enter a student name, or choose a student from the list.';
  return '';
}

function routeStepProblem() {
  if (absenceEdit) return '';
  const rows = absencePortionFields();
  const known = (portion) => rows.some((row) => row.portion === portion && (row.bus.trim() || row.route.trim()));
  if (absenceMode === 'calendar') {
    if (!absencePlanDays().length) return 'Choose at least one day.';
    const missing = ABSENCE_PARTS.filter((portion) =>
      absencePlanDays().some((day) => (absencePlan[day] || []).includes(portion) && !known(portion))
    );
    if (missing.length) return `No route is on file for ${missing.join(', ')}.`;
    return '';
  }
  const chosen = rows.filter((row) => row.absent);
  if (!chosen.length) {
    return rows.some((row) => known(row.portion))
      ? 'Choose at least one part of the day.'
      : 'No route is on file for that student.';
  }
  const missing = chosen.filter((row) => !known(row.portion)).map((row) => row.portion);
  if (missing.length) return `No route is on file for ${missing.join(', ')}.`;
  return '';
}

async function advanceAbsenceStep() {
  if (absenceStep === 'find') {
    const problem = findStepProblem();
    if (problem) {
      setNamedStatus(absentFormStatus, problem);
      return false;
    }
    const saved = await savePhoneIfChanged();
    if (!saved) return false;
    setNamedStatus(absentFormStatus, '');
    showAbsenceStep('route');
    focusPortionChoice();
    return true;
  }
  if (absenceStep === 'route') {
    const problem = routeStepProblem();
    if (problem) {
      setNamedStatus(absentFormStatus, problem);
      return false;
    }
    setNamedStatus(absentFormStatus, '');
    showAbsenceStep('finish');
    document.querySelector('#absent-admin-note')?.focus();
    return true;
  }
  return false;
}

async function goToAbsenceStep(target) {
  const order = ['find', 'route', 'finish'];
  const to = order.indexOf(target);
  if (to < 0 || target === absenceStep) return;
  if (to < order.indexOf(absenceStep)) {
    setNamedStatus(absentFormStatus, '');
    showAbsenceStep(target);
    return;
  }
  while (order.indexOf(absenceStep) < to) {
    const moved = await advanceAbsenceStep();
    if (!moved) return;
  }
}

function absencePlanDays() {
  return Object.keys(absencePlan)
    .filter((day) => (absencePlan[day] || []).length)
    .sort();
}

function planFromSchedule(schedule) {
  const plan = {};
  for (const item of schedule || []) {
    const parts = absencePortions(item?.when);
    if (!item?.date || !parts.length) continue;
    plan[item.date] = absencePortions([...(plan[item.date] || []), ...parts]);
  }
  return plan;
}

function seedAbsencePlan(days, when) {
  const portions = absencePortions(when);
  const seed = days.length ? days : [boardDate()];
  absencePlan = {};
  if (!portions.length) return;
  for (const day of seed) absencePlan[day] = [...portions];
}

function freshAbsenceAuto() {
  return { AM: { bus: false, route: false }, MID: { bus: false, route: false }, PM: { bus: false, route: false } };
}

function portionRow(portion) {
  return document.querySelector(`#absent-portions [data-absence-portion="${portion}"]`);
}

function portionField(portion, field) {
  return portionRow(portion)?.querySelector(`[data-absence-field="${field}"]`);
}

function absencePortionFields() {
  return ABSENCE_PARTS.map((portion) => ({
    portion,
    bus: portionField(portion, 'bus')?.value || '',
    route: portionField(portion, 'route')?.value || '',
    absent: Boolean(portionField(portion, 'absent')?.checked),
    note: portionField(portion, 'note')?.value || '',
  }));
}

function filledPortionIds() {
  return absencePortionFields()
    .filter((row) => row.absent && (row.bus.trim() || row.route.trim()))
    .map((row) => row.portion);
}

function knownPortionIds() {
  return absencePortionFields()
    .filter((row) => row.bus.trim() || row.route.trim())
    .map((row) => row.portion);
}

function focusPortionChoice() {
  const boxes = ABSENCE_PARTS.map((portion) => portionField(portion, 'absent'));
  (boxes.find((box) => box?.checked && !box.disabled) || boxes.find((box) => box && !box.disabled))?.focus();
}

function paintPortionAssignment(portion) {
  const route = portionField(portion, 'route')?.value.trim() || '';
  const bus = portionField(portion, 'bus')?.value.trim() || '';
  const known = Boolean(route || bus);
  const label = portionRow(portion)?.querySelector('[data-absence-assignment]');
  if (label) {
    label.textContent = route && bus ? `Route ${route} · Bus ${bus}` : route ? `Route ${route}` : bus ? `Bus ${bus}` : 'No route on file';
  }
  const box = portionField(portion, 'absent');
  if (box) {
    box.disabled = !known;
    if (!known) box.checked = false;
  }
  const note = portionRow(portion)?.querySelector('.board-portion-note');
  if (note) note.hidden = !box?.checked;
}

function absenceEntryKind() {
  return absentForm?.querySelector('input[name="absent-entry"]:checked')?.value === 'note' ? 'note' : 'student';
}

function absenceDialogTitle(note = absenceEntryKind() === 'note') {
  if (absenceEdit) return note ? 'Edit note' : 'Edit absence';
  return note ? 'Other note' : 'Add Absent Student';
}

function paintAbsenceSubmit() {
  const submit = document.querySelector('#absent-submit');
  if (!submit) return;
  if (absenceEdit) {
    submit.textContent = 'Save';
    return;
  }
  if (absenceEntryKind() === 'note') {
    submit.textContent = 'Put on the board';
    return;
  }
  const name = document.querySelector('#absent-name')?.value.trim() || '';
  const shown = name ? escapeText(name) : '____________';
  submit.innerHTML = `<span class="board-add-absent-line">Add <span id="absent-submit-name">${shown}</span></span><span class="board-add-absent-line">as an absent student</span>`;
}

function applyAbsenceEntry(kind) {
  const note = kind === 'note';
  const chosen = absentForm?.querySelector(`input[name="absent-entry"][value="${note ? 'note' : 'student'}"]`);
  if (chosen) chosen.checked = true;
  const caption = document.querySelector('#absent-name-caption');
  if (caption) caption.textContent = note ? 'Note' : 'Student';
  const input = document.querySelector('#absent-name');
  if (input) input.placeholder = note ? 'Note for this route' : 'Student name';
  if (note) {
    clearStudentMatches();
    hideParentPhone();
  }
  paintWayfinderNote();
  const title = document.querySelector('#absent-dialog-title');
  if (title) title.textContent = absenceDialogTitle(note);
}

function fillPortionRows(schedule, { onlyEmpty = false } = {}) {
  const picked = {};
  const notes = {};
  for (const item of schedule || []) {
    for (const portion of absencePortions(item?.when)) {
      if (!picked[portion]) picked[portion] = item.route;
      const text = String(item?.portionNotes?.[portion] || '').trim();
      if (text && !notes[portion]) notes[portion] = text;
    }
  }
  for (const portion of ABSENCE_PARTS) {
    const routeInput = portionField(portion, 'route');
    const busInput = portionField(portion, 'bus');
    if (!routeInput || !busInput) continue;
    if (onlyEmpty && (routeInput.value.trim() || busInput.value.trim())) {
      paintPortionAssignment(portion);
      continue;
    }
    const route = picked[portion] || '';
    routeInput.value = route;
    const bus = route ? pairedAbsenceBus(routeCatalog(), plannedRouteRuns(), route) : '';
    busInput.value = bus;
    absenceAuto[portion] = { bus: Boolean(bus), route: false };
    const box = portionField(portion, 'absent');
    if (box) box.checked = Boolean(route);
    const noteInput = portionField(portion, 'note');
    if (noteInput) noteInput.value = notes[portion] || '';
    paintPortionAssignment(portion);
  }
}

function routesFromSchedule(schedule) {
  return [...new Set((schedule || []).map((item) => item.route).filter(Boolean))];
}

function showCalendarPlan() {
  const typedName = document.querySelector('#absent-name')?.value || '';
  if (!absenceEdit && typedName.trim()) {
    const schedule = absenceSchedules(absences(), { name: typedName, kind: absenceEntryKind() });
    if (schedule.length) {
      absenceEdit = {
        name: schedule[0].name,
        kind: schedule[0].kind === 'note' ? 'note' : 'student',
        routes: routesFromSchedule(schedule),
      };
      absencePlan = planFromSchedule(schedule);
      fillPortionRows(schedule, { onlyEmpty: true });
    }
  }
  if (!absencePlanDays().length) seedAbsencePlan([boardDate()], filledPortionIds());
  const focus = absencePlanDays()[0] || boardDate();
  const [year, month] = focus.split('-').map(Number);
  if (year && month) {
    calendarYear = year;
    calendarMonth = month - 1;
  }
  applyAbsenceMode('calendar');
}

function paintCalendar() {
  const root = document.querySelector('#absent-cal');
  const title = document.querySelector('#absent-cal-title');
  const count = document.querySelector('#absent-day-count');
  if (title) {
    title.textContent = new Date(calendarYear, calendarMonth, 1).toLocaleString('en-US', {
      month: 'long',
      year: 'numeric',
    });
  }
  if (count) count.textContent = absenceDayLabel(absencePlanDays().length);
  if (!root) return;
  const today = boardDate();
  const heads = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
    .map((label) => `<span class="board-cal-dow">${label}</span>`)
    .join('');
  const boxes = calendarCells(calendarYear, calendarMonth, absencePlanDays())
    .map((cell) => {
      const portions = absencePlan[cell.date] || [];
      const known = knownPortionIds();
      const allOn = known.length > 0 && known.every((part) => portions.includes(part));
      const choices = [
        { id: 'ALL', label: 'All', checked: allOn, disabled: !known.length },
        ...ABSENCE_PARTS.map((part) => ({
          id: part,
          label: part,
          checked: portions.includes(part),
          disabled: !known.includes(part),
        })),
      ];
      const periods = choices
        .map((choice) => {
          const checked = choice.checked ? 'checked' : '';
          const disabled = choice.disabled ? 'disabled' : '';
          return `<label class="board-cal-period"><input type="checkbox" data-absence-day="${cell.date}" data-absence-portion="${choice.id}" aria-label="${choice.label} on ${cell.date}" ${checked} ${disabled} /><span>${choice.label}</span></label>`;
        })
        .join('');
      const classes = [
        'board-cal-day',
        cell.inMonth ? '' : 'is-out',
        portions.length ? 'is-selected' : '',
        cell.date === today ? 'is-today' : '',
      ]
        .filter(Boolean)
        .join(' ');
      return `<div class="${classes}"><span class="board-cal-num">${cell.day}</span><span class="board-cal-periods">${periods}</span></div>`;
    })
    .join('');
  root.innerHTML = heads + boxes;
}

function paintDaySelection(cell, day) {
  const portions = absencePlan[day] || [];
  cell?.classList.toggle('is-selected', portions.length > 0);
  const all = cell?.querySelector('input[data-absence-portion="ALL"]');
  const known = knownPortionIds();
  if (all) all.checked = known.length > 0 && known.every((part) => portions.includes(part));
  for (const part of ABSENCE_PARTS) {
    const input = cell?.querySelector(`input[data-absence-portion="${part}"]`);
    if (input) input.checked = portions.includes(part);
  }
  const count = document.querySelector('#absent-day-count');
  if (count) count.textContent = absenceDayLabel(absencePlanDays().length);
}

function openAbsenceForm(kind = 'student') {
  if (!isBoardBack()) return;
  const note = kind === 'note';
  fillRememberedNames();
  absenceEdit = null;
  absenceAuto = freshAbsenceAuto();
  absencePlan = {};
  const today = new Date();
  calendarYear = today.getFullYear();
  calendarMonth = today.getMonth();
  absentForm?.reset();
  applyAbsenceEntry(note ? 'note' : 'student');
  setNamedStatus(absentFormStatus, '');
  applyAbsenceMode('today');
  for (const portion of ABSENCE_PARTS) paintPortionAssignment(portion);
  clearTimeout(studentSearchTimer);
  studentSearchSerial += 1;
  studentPick = '';
  studentPickId = 0;
  clearStudentMatches();
  hideParentPhone();
  paintPickedStudent('');
  applyAbsenceFind(note ? 'name' : 'phone');
  showAbsenceStep('find');
  absentForm?.querySelector(':scope > .wayfinder-login-note')?.remove();
  absentDialog?.showModal();
  if (note) syncWayfinderBanner();
  else guardWayfinderApp();
  document.querySelector(note ? '#absent-name' : '#find-phone')?.focus();
}

function openAbsenceEditor(id) {
  if (!isBoardBack()) return;
  const row = absences().find((item) => item.id === id);
  if (!row) return;
  if (row.kind === 'note') {
    openNoteForm(row);
    return;
  }
  const schedule = absenceSchedules(absences(), row);
  fillRememberedNames();
  const ids = [
    ...new Set(schedule.map((item) => Number(item.studentId)).filter((studentId) => studentId > 0)),
  ];
  absenceEdit = {
    name: row.name,
    kind: 'student',
    routes: routesFromSchedule(schedule),
    studentId: ids.length === 1 ? ids[0] : 0,
  };
  absenceAuto = freshAbsenceAuto();
  absencePlan = planFromSchedule(schedule);
  absentForm?.reset();
  applyAbsenceEntry('student');
  studentPick = row.name;
  studentPickId = absenceEdit.studentId;
  const nameInput = document.querySelector('#absent-name');
  if (nameInput) nameInput.value = row.name;
  fillPortionRows(schedule);
  setNamedStatus(absentFormStatus, '');
  hideParentPhone();
  paintPickedStudent(row.name);
  showCalendarPlan();
  showAbsenceStep('route');
  absentDialog?.showModal();
  guardWayfinderApp();
  focusPortionChoice();
  if (studentPickId) void loadPickedPhone(studentPickId);
}

let editorOnly = 'student';

function openBoardEditor(only) {
  if (!isBoardBack()) return;
  editorOnly = only === 'note' ? 'note' : 'student';
  const editor = document.querySelector('#absent-editor');
  const title = document.querySelector('#board-editor-title');
  if (title) title.textContent = editorOnly === 'note' ? 'Edit route-specific notes' : 'Edit absent students';
  if (!editor) return;
  editor.hidden = false;
  paintAbsenceEditor();
}

function paintAbsenceEditor() {
  const editor = document.querySelector('#absent-editor');
  if (!editor || editor.hidden) return;
  const list = document.querySelector('#absent-editor-list');
  if (list) {
    const now = new Date();
    const facts = absenceFacts(now);
    list.innerHTML = officeTableMarkup(absencesForDate(absences(), boardDate()), {
      only: editorOnly,
      controls: true,
      clocksFor: (route) => clocksForRoute(route).runs,
      driverFor: (route) => regularDriverName(route),
      nowMinutes: minutesNow(now),
      stopsFor: (item) => factForRoute(facts, item.route).stops,
      clockOutsFor: (item) => factForRoute(facts, item.route).clockOuts,
      zonesFor: (item) => portionZones(factForRoute(facts, item.route)),
      noteFor: (item) => routeNoteFor(item.route),
      busFor: (item, state) => {
        const buses = factForRoute(facts, item.route).buses;
        return buses[state?.portion] || buses.AM || buses.MID || buses.PM || '';
      },
      speedFor: (item, state) => {
        const buses = factForRoute(facts, item.route).buses;
        return speedForFleet(buses[state?.portion] || buses.AM || buses.MID || buses.PM || '');
      },
    });
  }
}

document.querySelector('#absent-add')?.addEventListener('click', () => openAbsenceForm('student'));
document.querySelector('#note-add')?.addEventListener('click', () => openNoteForm());

const noteDialog = document.querySelector('#note-dialog');
const noteForm = document.querySelector('#note-form');
let noteEdit = null;
let noteDays = [];
let noteYear = new Date().getFullYear();
let noteMonth = new Date().getMonth();

function noteSpan() {
  return noteForm?.querySelector('input[name="note-span"]:checked')?.value || 'today';
}

function notePortions() {
  return [...(noteForm?.querySelectorAll('input[name="note-portion"]:checked') || [])].map((box) => box.value);
}

function setNoteStatus(message) {
  const el = document.querySelector('#note-form-status');
  setNamedStatus(el, message);
  el?.classList.toggle('is-error', Boolean(message));
}

const noteRoutesDialog = document.querySelector('#note-routes-dialog');
let noteRoutes = [];

function allNoteRoutes() {
  const names = [];
  const seen = new Set();
  const add = (route) => {
    const label = String(route || '').trim().replace(/\s+/g, ' ');
    const key = label.toLowerCase();
    if (!label || seen.has(key)) return;
    seen.add(key);
    names.push(label);
  };
  for (const row of plannedRouteRuns()) add(row.route);
  for (const name of routeCatalog()) add(name);
  for (const name of noteRoutes) add(name);
  names.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
  return names;
}

function paintNoteRouteSummary() {
  const summary = document.querySelector('#note-route-summary');
  const button = document.querySelector('#note-routes-open');
  if (summary) summary.textContent = noteRoutes.length ? noteRoutes.join(', ') : 'No routes chosen.';
  if (button) button.textContent = noteRoutes.length ? 'Change routes' : 'Choose routes';
}

function paintNoteRouteList() {
  const list = document.querySelector('#note-route-list');
  if (!list) return;
  const selected = new Set(noteRoutes.map((name) => name.toLowerCase()));
  list.replaceChildren(
    ...allNoteRoutes().map((name) => {
      const label = document.createElement('label');
      label.className = 'board-note-route';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.value = name;
      box.checked = selected.has(name.toLowerCase());
      const text = document.createElement('span');
      text.textContent = name;
      label.append(box, text);
      return label;
    })
  );
}

function openNoteRoutes() {
  paintNoteRouteList();
  if (noteRoutesDialog && !noteRoutesDialog.open) noteRoutesDialog.showModal();
}

function commitNoteRoutes() {
  noteRoutes = [...document.querySelectorAll('#note-route-list input:checked')].map((box) => box.value);
  paintNoteRouteSummary();
  noteRoutesDialog?.close();
}

function applyNoteSpan(mode) {
  const span = mode === 'indefinitely' || mode === 'calendar' ? mode : 'today';
  const chosen = noteForm?.querySelector(`input[name="note-span"][value="${span}"]`);
  if (chosen) chosen.checked = true;
  const panel = document.querySelector('#note-calendar-panel');
  if (panel) panel.hidden = span !== 'calendar';
  const hint = document.querySelector('#note-span-hint');
  if (hint) {
    hint.textContent =
      span === 'indefinitely'
        ? 'Stays on the board every day until you delete it.'
        : span === 'calendar'
          ? 'On the days you pick. Each day uses the AM, mid day, and PM marks above.'
          : 'On the board today.';
  }
  if (span === 'calendar' && !noteDays.length) noteDays = [boardDate()];
  paintNoteCalendar();
}

function paintNoteCalendar() {
  const root = document.querySelector('#note-cal');
  const title = document.querySelector('#note-cal-title');
  const count = document.querySelector('#note-day-count');
  if (title) {
    title.textContent = new Date(noteYear, noteMonth, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });
  }
  if (count) count.textContent = absenceDayLabel(noteDays.length);
  if (!root) return;
  const today = boardDate();
  const heads = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
    .map((label) => `<span class="board-cal-dow">${label}</span>`)
    .join('');
  const boxes = calendarCells(noteYear, noteMonth, noteDays)
    .map((cell) => {
      const classes = ['board-cal-day', cell.inMonth ? '' : 'is-out', cell.selected ? 'is-selected' : '', cell.date === today ? 'is-today' : '']
        .filter(Boolean)
        .join(' ');
      const pressed = cell.selected ? 'true' : 'false';
      return `<button type="button" class="${classes}" data-note-day="${cell.date}" aria-pressed="${pressed}" aria-label="${cell.date}"><span class="board-cal-num">${cell.day}</span></button>`;
    })
    .join('');
  root.innerHTML = heads + boxes;
}

function noteScheduleFor(row) {
  return absenceSchedules(absences(), { name: row.name, kind: 'note' }).filter(
    (item) => String(item.route || '').trim().toLowerCase() === String(row.route || '').trim().toLowerCase()
  );
}

function openNoteForm(row = null) {
  if (!isBoardBack()) return;
  const schedule = row ? noteScheduleFor(row) : [];
  const indefinite = schedule.find((item) => item.until === 'indefinitely');
  const dates = [...new Set(schedule.map((item) => item.date).filter((day) => day && !indefinite))].sort();
  const today = boardDate();
  const span = !row ? 'today' : indefinite ? 'indefinitely' : dates.length === 1 && dates[0] === today ? 'today' : 'calendar';
  noteEdit = row ? { name: row.name, routes: [String(row.route || '').trim()].filter(Boolean), start: indefinite?.date || '' } : null;
  noteRoutes = noteEdit ? [...noteEdit.routes] : [];
  noteDays = span === 'calendar' ? (dates.length ? dates : [today]) : [today];
  const focus = noteDays[0] || today;
  const [year, month] = focus.split('-').map(Number);
  noteYear = year || new Date().getFullYear();
  noteMonth = month ? month - 1 : new Date().getMonth();
  noteForm?.reset();
  const title = document.querySelector('#note-dialog-title');
  const submit = document.querySelector('#note-submit');
  if (title) title.textContent = noteEdit ? 'Edit note' : 'Add note';
  if (submit) submit.textContent = noteEdit ? 'Save note' : 'Put on the board';
  const text = document.querySelector('#note-text');
  if (text) text.value = row?.name || '';
  paintNoteRouteSummary();
  const portions = noteWhenParts(schedule.map((item) => item.when));
  for (const box of noteForm?.querySelectorAll('input[name="note-portion"]') || []) {
    box.checked = portions.includes(box.value);
  }
  setNoteStatus('');
  applyNoteSpan(span);
  if (!noteDialog?.open) noteDialog?.showModal();
  text?.focus();
}

function saveNote(event) {
  event.preventDefault();
  if (!isBoardBack()) return;
  const name = document.querySelector('#note-text')?.value || '';
  const portions = notePortions();
  const span = noteSpan();
  if (!name.trim()) {
    setNoteStatus('Write the note.');
    return;
  }
  if (!noteRoutes.length) {
    setNoteStatus('Choose at least one route.');
    openNoteRoutes();
    return;
  }
  if (!portions.length) {
    setNoteStatus('Choose AM, PM, MID, or Other.');
    return;
  }
  if (span === 'calendar' && !noteDays.length) {
    setNoteStatus('Choose at least one day.');
    return;
  }
  try {
    let next = absences();
    if (noteEdit) {
      for (const route of noteEdit.routes) {
        next = replaceAbsenceSchedule(next, {
          name: noteEdit.name,
          route,
          dates: [],
          kind: 'note',
          previousName: noteEdit.name,
          previousRoute: route,
          previousKind: 'note',
        });
      }
    }
    const start = span === 'indefinitely' && noteEdit?.start ? noteEdit.start : boardDate();
    next = postRouteNotes(next, {
      name,
      routes: noteRoutes,
      when: portions,
      span,
      dates: noteDays,
      start,
    });
    writeJson(ABSENCE_KEY, next);
    noteDialog?.close();
    paintBoard();
    paintAbsenceEditor();
  } catch (error) {
    setNoteStatus(error.message);
  }
}

noteForm?.addEventListener('submit', saveNote);
noteForm?.addEventListener('change', (event) => {
  if (event.target?.name === 'note-span') applyNoteSpan(event.target.value);
});
document.querySelector('#note-cancel')?.addEventListener('click', () => noteDialog?.close());
document.querySelector('#note-cal-prev')?.addEventListener('click', () => {
  noteMonth -= 1;
  if (noteMonth < 0) {
    noteMonth = 11;
    noteYear -= 1;
  }
  paintNoteCalendar();
});
document.querySelector('#note-cal-next')?.addEventListener('click', () => {
  noteMonth += 1;
  if (noteMonth > 11) {
    noteMonth = 0;
    noteYear += 1;
  }
  paintNoteCalendar();
});
document.querySelector('#note-cal')?.addEventListener('click', (event) => {
  const button = event.target.closest?.('[data-note-day]');
  if (!button) return;
  noteDays = toggleAbsenceDay(noteDays, button.dataset.noteDay);
  paintNoteCalendar();
});
document.querySelector('#note-routes-open')?.addEventListener('click', () => openNoteRoutes());
document.querySelector('#note-routes-form')?.addEventListener('submit', (event) => {
  event.preventDefault();
  commitNoteRoutes();
});
document.querySelector('#note-routes-cancel')?.addEventListener('click', () => noteRoutesDialog?.close());
document.querySelector('#note-routes-all')?.addEventListener('click', () => {
  for (const box of document.querySelectorAll('#note-route-list input')) box.checked = true;
});
document.querySelector('#note-routes-none')?.addEventListener('click', () => {
  for (const box of document.querySelectorAll('#note-route-list input')) box.checked = false;
});
noteDialog?.addEventListener('close', () => {
  if (noteRoutesDialog?.open) noteRoutesDialog.close();
});

const ANNOUNCEMENT_PAPER = '#fff4d6';
const ANNOUNCEMENT_EDGE = '#8a6a2f';
const announcementDialog = document.querySelector('#announcement-dialog');
const announcementForm = document.querySelector('#announcement-form');
const announcementTypeDialog = document.querySelector('#announcement-type-dialog');
const announcementTypeForm = document.querySelector('#announcement-type-form');
let announcementEdit = null;
let announcementTypeEdit = null;

function announcementRows() {
  const rows = readJson(ANNOUNCEMENTS_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

function announcementTypeRows() {
  if (!sampleMemory && localStorage.getItem(ANNOUNCEMENT_TYPES_KEY) == null) return defaultAnnouncementTypes();
  const rows = readJson(ANNOUNCEMENT_TYPES_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

function setAnnouncementStatus(message) {
  const el = document.querySelector('#announcement-form-status');
  setNamedStatus(el, message);
  el?.classList.toggle('is-error', Boolean(message));
}

function setAnnouncementTypeStatus(message) {
  const el = document.querySelector('#announcement-type-status');
  setNamedStatus(el, message);
  el?.classList.toggle('is-error', Boolean(message));
}

function paintAnnouncements() {
  if (announcementList) announcementList.innerHTML = announcementTableMarkup(announcementRows(), announcementTypeRows());
  paintAnnouncementTypes();
}

function paintAnnouncementTypes() {
  const list = document.querySelector('#announcement-type-list');
  if (list) list.innerHTML = announcementTypeMarkup(announcementTypeRows());
}

function paintAnnouncementTypePreview() {
  const preview = document.querySelector('#announcement-type-preview');
  const background = document.querySelector('#announcement-type-background')?.value || ANNOUNCEMENT_PAPER;
  const border = document.querySelector('#announcement-type-border')?.value || ANNOUNCEMENT_EDGE;
  const name = document.querySelector('#announcement-type-name')?.value.trim() || 'Preview';
  if (!preview) return;
  preview.textContent = name;
  preview.style.backgroundColor = background;
  preview.style.borderColor = border;
  preview.style.color = announcementInk(background);
}

function setLabeledButton(button, label, { make = false } = {}) {
  if (!button) return;
  button.classList.toggle('board-make', make);
  const icon = button.querySelector('svg');
  button.replaceChildren();
  if (make) button.append(icon || plusIcon());
  button.append(document.createTextNode(label));
}

function plusIcon() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ['M12 5v14', 'M5 12h14']) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

function resetAnnouncementTypeForm() {
  announcementTypeEdit = null;
  announcementTypeForm?.reset();
  const background = document.querySelector('#announcement-type-background');
  const border = document.querySelector('#announcement-type-border');
  if (background) background.value = ANNOUNCEMENT_PAPER;
  if (border) border.value = ANNOUNCEMENT_EDGE;
  setLabeledButton(document.querySelector('#announcement-type-submit'), 'Add type', { make: true });
  const cancel = document.querySelector('#announcement-type-cancel-edit');
  if (cancel) cancel.hidden = true;
  setAnnouncementTypeStatus('');
  paintAnnouncementTypePreview();
}

function fillAnnouncementTypeSelect(selected = '') {
  const select = document.querySelector('#announcement-type');
  if (!select) return 0;
  const types = announcementTypes(announcementTypeRows());
  select.replaceChildren(
    ...types.map((item) => {
      const option = document.createElement('option');
      option.value = item.id;
      option.textContent = item.name;
      if (item.id === selected) option.selected = true;
      return option;
    })
  );
  return types.length;
}

function openAnnouncementTypes(message = '') {
  if (!isBoardBack()) return;
  resetAnnouncementTypeForm();
  paintAnnouncementTypes();
  if (message) setAnnouncementTypeStatus(message);
  if (!announcementTypeDialog?.open) announcementTypeDialog?.showModal();
  document.querySelector('#announcement-type-name')?.focus();
}

function openAnnouncementForm(row = null) {
  if (!isBoardBack()) return;
  const count = fillAnnouncementTypeSelect(row?.typeId || '');
  if (!count) {
    openAnnouncementTypes('Add a type first. A type sets the border and the background.');
    return;
  }
  announcementEdit = row?.id ? { id: row.id } : null;
  const title = document.querySelector('#announcement-dialog-title');
  const submit = document.querySelector('#announcement-submit');
  if (title) title.textContent = announcementEdit ? 'Edit announcement' : 'Add announcement';
  if (submit) submit.textContent = announcementEdit ? 'Save announcement' : 'Put on the board';
  const text = document.querySelector('#announcement-text');
  if (text) text.value = row?.text || '';
  const look = announcementLook(row || {});
  const size = document.querySelector('#announcement-size');
  const font = document.querySelector('#announcement-font');
  const color = document.querySelector('#announcement-color');
  const auto = document.querySelector('#announcement-color-auto');
  const bold = document.querySelector('#announcement-bold');
  const italic = document.querySelector('#announcement-italic');
  if (size) size.value = String(look.size);
  if (font) font.value = look.font;
  if (bold) bold.checked = row ? look.bold : false;
  if (italic) italic.checked = row ? look.italic : false;
  if (auto) auto.checked = !look.color;
  if (color) color.value = look.color || '#1c1814';
  const typeGone = row?.typeId && !announcementTypes(announcementTypeRows()).some((item) => item.id === row.typeId);
  setAnnouncementStatus(typeGone ? 'That type was deleted. Choose a type.' : '');
  paintAnnouncementPreview();
  if (!announcementDialog?.open) announcementDialog?.showModal();
  text?.focus();
}

function selectedAnnouncementType() {
  const id = document.querySelector('#announcement-type')?.value || '';
  return announcementTypes(announcementTypeRows()).find((item) => item.id === id) || null;
}

function paintAnnouncementPreview() {
  const preview = document.querySelector('#announcement-preview');
  if (!preview) return;
  const type = selectedAnnouncementType();
  const background = type?.background || ANNOUNCEMENT_PAPER;
  const border = type?.border || ANNOUNCEMENT_EDGE;
  const auto = document.querySelector('#announcement-color-auto');
  const colorInput = document.querySelector('#announcement-color');
  const matchCard = auto?.checked !== false;
  if (colorInput) colorInput.disabled = matchCard;
  if (matchCard && colorInput) colorInput.value = announcementInk(background);
  const look = announcementLook({
    size: document.querySelector('#announcement-size')?.value,
    color: matchCard ? '' : colorInput?.value,
    font: document.querySelector('#announcement-font')?.value,
    bold: document.querySelector('#announcement-bold')?.checked,
    italic: document.querySelector('#announcement-italic')?.checked,
  });
  preview.textContent = document.querySelector('#announcement-text')?.value.trim() || 'Preview';
  preview.className = ['board-announcement-preview', announcementTextClass(look)].filter(Boolean).join(' ');
  preview.style.backgroundColor = background;
  preview.style.borderColor = border;
  preview.style.color = look.color || announcementInk(background);
  preview.style.fontSize = look.size === 100 ? '' : `${look.size}%`;
}

function editAnnouncementType(id) {
  const row = announcementTypes(announcementTypeRows()).find((item) => item.id === id);
  if (!row) return;
  announcementTypeEdit = row.id;
  const name = document.querySelector('#announcement-type-name');
  const background = document.querySelector('#announcement-type-background');
  const border = document.querySelector('#announcement-type-border');
  if (name) name.value = row.name;
  if (background) background.value = row.background;
  if (border) border.value = row.border;
  setLabeledButton(document.querySelector('#announcement-type-submit'), 'Save type');
  const cancel = document.querySelector('#announcement-type-cancel-edit');
  if (cancel) cancel.hidden = false;
  setAnnouncementTypeStatus('');
  paintAnnouncementTypePreview();
  name?.focus();
}

function saveAnnouncement(event) {
  event.preventDefault();
  if (!isBoardBack()) return;
  const text = document.querySelector('#announcement-text')?.value || '';
  const typeId = document.querySelector('#announcement-type')?.value || '';
  const matchCard = document.querySelector('#announcement-color-auto')?.checked !== false;
  if (!announcementTypes(announcementTypeRows()).length) {
    setAnnouncementStatus('Add a type first. A type sets the border and the background.');
    return;
  }
  if (!text.trim()) {
    setAnnouncementStatus('Write the announcement.');
    return;
  }
  if (!typeId) {
    setAnnouncementStatus('Choose a type.');
    return;
  }
  try {
    writeJson(
      ANNOUNCEMENTS_KEY,
      postAnnouncement(announcementRows(), {
        id: announcementEdit?.id || '',
        text,
        typeId,
        size: document.querySelector('#announcement-size')?.value,
        color: matchCard ? '' : document.querySelector('#announcement-color')?.value,
        font: document.querySelector('#announcement-font')?.value,
        bold: document.querySelector('#announcement-bold')?.checked,
        italic: document.querySelector('#announcement-italic')?.checked,
      })
    );
    announcementDialog?.close();
    paintBoard();
  } catch (error) {
    setAnnouncementStatus(error.message);
  }
}

function submitAnnouncementType(event) {
  event.preventDefault();
  if (!isBoardBack()) return;
  try {
    writeJson(
      ANNOUNCEMENT_TYPES_KEY,
      saveAnnouncementType(announcementTypeRows(), {
        id: announcementTypeEdit || '',
        name: document.querySelector('#announcement-type-name')?.value,
        background: document.querySelector('#announcement-type-background')?.value,
        border: document.querySelector('#announcement-type-border')?.value,
      })
    );
    resetAnnouncementTypeForm();
    paintBoard();
  } catch (error) {
    setAnnouncementTypeStatus(error.message);
  }
}

document.querySelector('#announcement-add')?.addEventListener('click', () => openAnnouncementForm());
document.querySelector('#announcement-types-open')?.addEventListener('click', () => openAnnouncementTypes());
announcementForm?.addEventListener('submit', saveAnnouncement);
announcementForm?.addEventListener('input', paintAnnouncementPreview);
document.querySelector('#announcement-cancel')?.addEventListener('click', () => announcementDialog?.close());
announcementTypeForm?.addEventListener('submit', submitAnnouncementType);
announcementTypeForm?.addEventListener('input', paintAnnouncementTypePreview);
document.querySelector('#announcement-type-close')?.addEventListener('click', () => announcementTypeDialog?.close());
document.querySelector('#announcement-type-cancel-edit')?.addEventListener('click', resetAnnouncementTypeForm);
announcementList?.addEventListener('click', (event) => {
  if (!isBoardBack()) return;
  const edit = event.target.closest('[data-announcement-edit]');
  if (edit) {
    openAnnouncementForm(announcementRows().find((item) => item.id === edit.dataset.announcementEdit));
    return;
  }
  const button = event.target.closest('[data-announcement-delete]');
  if (!button) return;
  writeJson(ANNOUNCEMENTS_KEY, removeAnnouncement(announcementRows(), button.dataset.announcementDelete));
  paintBoard();
});
announcementTypeDialog?.addEventListener('click', (event) => {
  if (!isBoardBack()) return;
  const edit = event.target.closest('[data-announcement-type-edit]');
  if (edit) {
    editAnnouncementType(edit.dataset.announcementTypeEdit);
    return;
  }
  const button = event.target.closest('[data-announcement-type-delete]');
  if (!button) return;
  writeJson(ANNOUNCEMENT_TYPES_KEY, removeAnnouncementType(announcementTypeRows(), button.dataset.announcementTypeDelete));
  if (announcementTypeEdit === button.dataset.announcementTypeDelete) resetAnnouncementTypeForm();
  paintBoard();
});
document.querySelector('#absent-portions')?.addEventListener('change', (event) => {
  if (event.target?.dataset?.absenceField !== 'absent') return;
  const portion = event.target.closest?.('[data-absence-portion]')?.dataset.absencePortion;
  if (portion) paintPortionAssignment(portion);
});

absentForm?.addEventListener('change', (event) => {
  if (event.target?.name === 'absent-find') {
    applyAbsenceFind(event.target.value);
    clearStudentMatches();
    setNamedStatus(absentFormStatus, '');
    document.querySelector(findInputSelector(event.target.value))?.focus();
    return;
  }
  if (event.target?.name === 'absent-entry') {
    applyAbsenceEntry(event.target.value === 'note' ? 'note' : 'student');
    return;
  }
  if (event.target?.name === 'absent-span') {
    if (event.target.value === 'calendar') showCalendarPlan();
    else applyAbsenceMode('today');
    return;
  }
  const box = event.target?.closest?.('input[data-absence-day]');
  if (!box) return;
  const day = box.dataset.absenceDay;
  const portion = box.dataset.absencePortion;
  if (portion === 'ALL') {
    const known = knownPortionIds();
    if (box.checked && known.length) absencePlan[day] = known;
    else delete absencePlan[day];
  } else if (ABSENCE_PARTS.includes(portion)) {
    const current = new Set(absencePlan[day] || []);
    if (box.checked) current.add(portion);
    else current.delete(portion);
    const parts = ABSENCE_PARTS.filter((part) => current.has(part));
    if (parts.length) absencePlan[day] = parts;
    else delete absencePlan[day];
  }
  paintDaySelection(box.closest('.board-cal-day'), day);
});

document.querySelector('#absent-cal-prev')?.addEventListener('click', () => {
  calendarMonth -= 1;
  if (calendarMonth < 0) {
    calendarMonth = 11;
    calendarYear -= 1;
  }
  paintCalendar();
});

document.querySelector('#absent-cal-next')?.addEventListener('click', () => {
  calendarMonth += 1;
  if (calendarMonth > 11) {
    calendarMonth = 0;
    calendarYear += 1;
  }
  paintCalendar();
});

const routefinderDialog = document.querySelector('#routefinder-dialog');
const routefinderUser = document.querySelector('#routefinder-user');
const routefinderPassword = document.querySelector('#routefinder-password');
const routefinderState = document.querySelector('#routefinder-state');
const routefinderStatus = document.querySelector('#routefinder-status');
const routefinderSignOut = document.querySelector('#routefinder-sign-out');

let wayfinderConnected = null;
let wayfinderLoginAsked = false;
let wayfinderLoginLanded = false;

function wayfinderHosts() {
  const hosts = [];
  if (darkPage && !darkPage.hidden) hosts.push(darkPage);
  if (studentPage && !studentPage.hidden) hosts.push(studentPage);
  const manager = document.querySelector('#oos-manager');
  if (manager && !manager.hidden) hosts.push(manager);
  if (absentDialog?.open && absenceEntryKind() !== 'note') hosts.push(absentForm);
  return hosts.filter(Boolean);
}

function wayfinderBannerHost() {
  let banner = document.querySelector('#wayfinder-login-banner');
  if (banner) return banner;
  const bar = document.querySelector('.the-board-bar');
  if (!bar) return null;
  banner = document.createElement('div');
  banner.id = 'wayfinder-login-banner';
  bar.after(banner);
  return banner;
}

function showWayfinderLogin(host, detail = '') {
  if (!host) return;
  let note = host.querySelector(':scope > .wayfinder-login-note');
  if (!note) {
    note = document.createElement('p');
    note.className = 'status is-warn wayfinder-login-note';
    note.setAttribute('role', 'status');
    const anchor = host.querySelector(':scope > .board-child-top, :scope > .board-editor-bar, :scope > h2');
    if (anchor) anchor.after(note);
    else host.prepend(note);
  }
  const nextDetail = detail || note.dataset.detail || '';
  note.dataset.detail = nextDetail;
  note.hidden = false;
  note.replaceChildren();
  note.append(document.createTextNode(`${nextDetail ? `${nextDetail} ` : ''}${WAYFINDER_SIGN_IN} `));
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'wayfinder-login-button';
  button.textContent = 'Sign in';
  button.addEventListener('click', () => openWayfinderSignIn());
  note.append(button);
}

function syncWayfinderBanner() {
  const banner = document.querySelector('#wayfinder-login-banner');
  if (!banner) return;
  banner.hidden = wayfinderHosts().length > 0 || !banner.querySelector('.wayfinder-login-note');
}

function markWayfinderSignedOut() {
  wayfinderConnected = false;
  document.querySelector('#routefinder-open')?.classList.add('needs-wayfinder');
}

function clearWayfinderLoginPrompt() {
  wayfinderConnected = true;
  wayfinderLoginAsked = false;
  wayfinderLoginLanded = false;
  document.querySelector('#routefinder-open')?.classList.remove('needs-wayfinder');
  for (const note of document.querySelectorAll('.wayfinder-login-note')) note.remove();
  const banner = document.querySelector('#wayfinder-login-banner');
  if (banner) banner.hidden = true;
}

function askForWayfinderLogin(detail = '', host = null) {
  if (boardSample || !isBoardBack()) return;
  markWayfinderSignedOut();
  wayfinderLoginAsked = true;
  for (const open of wayfinderHosts()) showWayfinderLogin(open, open === host ? detail : '');
  showWayfinderLogin(wayfinderBannerHost(), detail);
  syncWayfinderBanner();
}

function guardWayfinderApp() {
  if (boardSample || !isBoardBack() || wayfinderConnected !== false) return;
  askForWayfinderLogin();
}

function noticeWayfinderSignedOut() {
  if (boardSample || !isBoardBack()) return;
  markWayfinderSignedOut();
  if (!wayfinderLoginAsked && !wayfinderHosts().length) return;
  askForWayfinderLogin();
}

function noteWayfinderReady() {
  if (boardSample || !isBoardBack()) return;
  if (wayfinderConnected === true && !wayfinderLoginAsked) return;
  clearWayfinderLoginPrompt();
}

function landOnWayfinderLogin() {
  if (boardSample || !isBoardBack() || wayfinderLoginLanded) return;
  wayfinderLoginLanded = true;
  if (routefinderDialog?.open) return;
  if (routefinderPassword) routefinderPassword.value = '';
  setNamedStatus(routefinderStatus, '');
  routefinderDialog?.showModal();
  routefinderUser?.focus();
}

function openWayfinderSignIn() {
  if (!isBoardBack() || boardSample) return;
  wayfinderLoginLanded = true;
  if (routefinderPassword) routefinderPassword.value = '';
  setNamedStatus(routefinderStatus, '');
  loadRoutefinder();
  if (!routefinderDialog?.open) routefinderDialog?.showModal();
  routefinderUser?.focus();
}

function paintRoutefinder(login) {
  const connected = Boolean(login?.connected);
  if (!login?.unknown) {
    if (connected) clearWayfinderLoginPrompt();
    else {
      markWayfinderSignedOut();
      if (wayfinderHosts().length) askForWayfinderLogin();
      landOnWayfinderLogin();
    }
  }
  const account = document.querySelector('#board-routefinder');
  const name = document.querySelector('#routefinder-name');
  const opener = document.querySelector('#routefinder-open');
  const label = connected ? `Wayfinder: ${login.user}` : 'Wayfinder is not signed in';
  const who = connected ? String(login.user || '').trim() : 'Sign in';
  if (routefinderState) {
    routefinderState.textContent = connected ? `Signed in as ${login.user}.` : 'Wayfinder is not signed in.';
  }
  if (account) {
    account.textContent = label;
    account.hidden = false;
  }
  if (name) name.textContent = who;
  if (opener) {
    const accessible = connected ? `Wayfinder, signed in as ${who}` : 'Wayfinder sign-in';
    opener.title = accessible;
    opener.setAttribute('aria-label', accessible);
  }
  if (routefinderSignOut) routefinderSignOut.hidden = !login?.saved;
  if (routefinderUser && login?.user) routefinderUser.value = login.user;
}

async function loadRoutefinder() {
  if (boardSample) return;
  try {
    const response = await fetch('/api/the-board/routefinder');
    const data = await response.json().catch(() => ({}));
    if (response.ok) paintRoutefinder(data);
  } catch {
    paintRoutefinder({ connected: false, unknown: true });
  }
}

document.querySelector('#routefinder-open')?.addEventListener('click', () => {
  openWayfinderSignIn();
});

document.querySelector('#routefinder-cancel')?.addEventListener('click', () => routefinderDialog?.close());

document.querySelector('#routefinder-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!isBoardBack()) return;
  setNamedStatus(routefinderStatus, 'Signing in…');
  try {
    const response = await fetch('/api/the-board/routefinder', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user: routefinderUser?.value || '',
        password: routefinderPassword?.value || '',
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'That Routefinder sign-in was not accepted.');
    if (routefinderPassword) routefinderPassword.value = '';
    paintRoutefinder(data);
    routefinderDialog?.close();
    if (absentDialog?.open && absenceEntryKind() !== 'note') {
      setNamedStatus(absentFormStatus, 'Signed in. Look up the student again.');
    }
    if (document.querySelector('#oos-manager')?.hidden === false) setOosStatus('Signed in.');
    loadBoardTrips();
    loadSubstitutions();
  } catch (error) {
    setNamedStatus(routefinderStatus, error.message || 'That Routefinder sign-in was not accepted.');
  }
});

routefinderSignOut?.addEventListener('click', async () => {
  if (!isBoardBack()) return;
  setNamedStatus(routefinderStatus, 'Signing out…');
  try {
    const response = await fetch('/api/the-board/routefinder', { method: 'DELETE' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Routefinder could not be signed out.');
    if (routefinderPassword) routefinderPassword.value = '';
    paintRoutefinder(data);
    setNamedStatus(
      routefinderStatus,
      data.connected ? `Signed in as ${data.user}.` : 'Signed out.'
    );
  } catch (error) {
    setNamedStatus(routefinderStatus, error.message || 'Routefinder could not be signed out.');
  }
});

function hallwayDisplay() {
  const settings = hallwayDisplaySettings(readJson(HALLWAY_DISPLAY_KEY, null));
  if (!TEXTING_IN_RELEASE) return { ...settings, scan: false };
  return settings;
}

function scanSignupUrl() {
  try {
    return new URL('/sms/signup.html', window.location.origin).href;
  } catch {
    return '/sms/signup.html';
  }
}

let scanPaintSerial = 0;

async function paintScanAnnouncement() {
  if (!TEXTING_IN_RELEASE) return;
  const canvas = absentList?.querySelector('.board-scan-qr');
  if (!(canvas instanceof HTMLCanvasElement)) return;
  const url = canvas.dataset.scanUrl || scanSignupUrl();
  const size = Number(canvas.dataset.scanSize) || 160;
  const serial = ++scanPaintSerial;
  try {
    await QRCode.toCanvas(canvas, url, {
      width: size,
      margin: 1,
      color: { dark: '#1c1814', light: '#ffffff' },
    });
  } catch {
    if (serial !== scanPaintSerial) return;
  }
}

function fillHallwayScanNote() {
  const note = document.querySelector('#hallway-scan-note');
  if (!note) return;
  const url = scanSignupUrl();
  const local = /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
  note.textContent = local
    ? `The code opens ${url}. A phone cannot open localhost. Open Dispatch Dash from the office address, then print the flyer.`
    : `The code opens ${url}.`;
}

function fillHallwayDisplayForm() {
  const settings = hallwayDisplay();
  const fields = [
    ['#hallway-columns', settings.columns],
    ['#hallway-badge', settings.badge],
    ['#hallway-text', settings.text],
    ['#hallway-scan-size', settings.scanSize],
  ];
  for (const [selector, value] of fields) {
    const input = document.querySelector(selector);
    if (input && document.activeElement !== input) input.value = String(value);
  }
  const scan = document.querySelector('#hallway-scan');
  if (scan && document.activeElement !== scan) scan.checked = settings.scan;
  fillHallwayScanNote();
}

function saveHallwayDisplay() {
  if (!isBoardBack()) return;
  const current = hallwayDisplay();
  const next = hallwayDisplaySettings({
    ...current,
    columns: document.querySelector('#hallway-columns')?.value,
    badge: document.querySelector('#hallway-badge')?.value,
    text: document.querySelector('#hallway-text')?.value,
    scan: document.querySelector('#hallway-scan')?.checked,
    scanSize: document.querySelector('#hallway-scan-size')?.value,
  });
  writeJson(HALLWAY_DISPLAY_KEY, next);
  fillHallwayDisplayForm();
  setNamedStatus(document.querySelector('#hallway-display-status'), 'Saved. The hallway screen uses this layout.');
}

function scanFlyerMarkup(url, svg) {
  const safeUrl = escapeText(url);
  const copy = `
    <p class="brand">MeepleUp, LLC</p>
    <h1>Scan to get text notifications</h1>
    <p class="lede">Optional texts for drivers at Bellingham Transportation. A message says a rider on your route is absent, or that your usual bus is out and which spare covers it.</p>
    <p class="fine">Message frequency varies. Msg &amp; data rates may apply. Reply HELP for help, STOP to cancel.</p>
    <p class="url">${safeUrl}</p>`;
  const half = `<section class="flyer"><div class="copy">${copy}</div><div class="code">${svg}</div></section>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Scan to get text notifications</title>
  <style>
    @page { size: letter portrait; margin: 0.4in; }
    * { box-sizing: border-box; }
    html, body { margin: 0; background: #fff; color: #1c1814; }
    body { font-family: "Iowan Old Style", Palatino, Georgia, serif; }
    .flyer {
      display: grid;
      grid-template-columns: 1fr 3.15in;
      gap: 0.28in;
      align-items: center;
      width: 7.7in;
      height: 4.85in;
      padding: 0.28in;
      background: #f6f3ec;
    }
    .flyer + .flyer { border-top: 1px dashed #6d675c; }
    .brand { margin: 0 0 0.08in; color: #1f5c4a; font-size: 12pt; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
    h1 { margin: 0 0 0.12in; font-size: 28pt; line-height: 1.05; }
    .lede, .fine, .url { margin: 0 0 0.1in; font-size: 13pt; line-height: 1.35; }
    .fine { color: #3d3832; font-size: 11pt; }
    .url { font-family: "Avenir Next", "Helvetica Neue", Helvetica, Arial, sans-serif; font-size: 10pt; word-break: break-all; }
    .code svg { display: block; width: 3in; height: 3in; }
  </style>
</head>
<body>${half}${half}</body>
</html>`;
}

async function printScanFlyer() {
  const url = scanSignupUrl();
  const status = document.querySelector('#hallway-display-status');
  let svg = '';
  try {
    svg = await QRCode.toString(url, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#1c1814', light: '#ffffff' },
    });
  } catch {
    setNamedStatus(status, 'The flyer could not be made.');
    return;
  }
  svg = String(svg).replace(/<\?xml[^>]*>\s*/i, '');
  const frame = document.createElement('iframe');
  frame.title = 'Scan to get text notifications';
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.append(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write(scanFlyerMarkup(url, svg));
  doc.close();
  frame.contentWindow?.focus();
  frame.contentWindow?.print();
  window.setTimeout(() => frame.remove(), 1000);
}

document.querySelector('#hallway-display-open')?.addEventListener('click', (event) => {
  if (event.target.closest('a')) return;
  if (!isBoardBack()) return;
  fillHallwayDisplayForm();
  const dialog = document.querySelector('#hallway-display-dialog');
  if (dialog && !dialog.open) dialog.showModal();
});

document.querySelector('#hallway-display-cancel')?.addEventListener('click', () => {
  document.querySelector('#hallway-display-dialog')?.close();
});

document.querySelector('#hallway-display-dialog')?.addEventListener('close', () => {
  if (boardToolName() === 'hallway') clearBoardToolQuery();
});

document.querySelector('#hallway-display-form')?.addEventListener('submit', (event) => {
  event.preventDefault();
});

document.querySelector('#hallway-display-form')?.addEventListener('input', () => {
  saveHallwayDisplay();
});

document.querySelector('#hallway-display-form')?.addEventListener('change', () => {
  saveHallwayDisplay();
});

document.querySelector('#hallway-scan-print')?.addEventListener('click', () => {
  void printScanFlyer();
});

function availableSettings() {
  return normalizeAvailableDrivers(readJson(AVAILABLE_KEY, null));
}

function fillAvailableSettings() {
  if (!availablePostTripInput || document.activeElement === availablePostTripInput) return;
  availablePostTripInput.value = String(availableSettings().postTripMinutes);
}

function saveAvailableSettings() {
  if (!isBoardBack()) return;
  const next = normalizeAvailableDrivers({ postTripMinutes: Number(availablePostTripInput?.value) });
  writeJson(AVAILABLE_KEY, next);
  fillAvailableSettings();
  paintBoard();
}

document.querySelector('#available-settings')?.addEventListener('click', () => {
  if (!isBoardBack()) return;
  fillAvailableSettings();
  if (!availableSettingsDialog?.open) availableSettingsDialog?.showModal();
});

document.querySelector('#available-settings-form')?.addEventListener('input', () => {
  saveAvailableSettings();
});

document.querySelector('#available-settings-cancel')?.addEventListener('click', () => availableSettingsDialog?.close());

document.querySelector('#absent-cancel')?.addEventListener('click', () => absentDialog?.close());

function clearNamedAbsences(list, { name, kind, routes }) {
  const found = routes?.length ? routes : routesFromSchedule(absenceSchedules(list, { name, kind }));
  return found.reduce(
    (next, route) =>
      replaceAbsenceSchedule(next, {
        name,
        route,
        dates: [],
        kind,
        previousName: name,
        previousRoute: route,
        previousKind: kind,
      }),
    list
  );
}

for (const field of document.querySelectorAll('[data-find]')) {
  field.addEventListener('input', scheduleStudentSearch);
  field.addEventListener('keydown', (event) => {
    const list = document.querySelector('#absent-matches');
    if (event.key === 'Escape') {
      clearStudentMatches();
      return;
    }
    if (event.key !== 'Enter' || !list || list.hidden) return;
    const button = list.querySelector('.board-student-match');
    if (!button) return;
    event.preventDefault();
    chooseStudent(matchFromButton(button));
  });
}
document.querySelector('#parent-phone')?.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  saveParentPhone();
});
document.querySelector('#parent-phone-save')?.addEventListener('click', saveParentPhone);
let stopfinderStudentId = 0;

function stopfinderWhen(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function stopfinderThreadMarkup(thread) {
  const messages = (thread?.messages || [])
    .map((message) => {
      const when = stopfinderWhen(message.sentOn);
      return `<article class="stopfinder-message${message.mine ? ' is-office' : ''}"><time>${escapeText(when)}</time><p><strong>${escapeText(message.from || 'Parent')}</strong></p><p>${escapeText(message.body || '')}</p></article>`;
    })
    .join('');
  const status = thread?.status ? ` · ${thread.status}` : '';
  return `<section class="stopfinder-thread" data-stopfinder-thread="${escapeAttr(thread?.id)}"><h3>${escapeText(thread?.with || 'Parent')}${escapeText(status)}</h3><div class="stopfinder-log">${messages || '<p class="board-cal-note">No messages in this conversation yet.</p>'}</div><form class="stopfinder-reply"><label>Reply in Stopfinder<textarea name="body" rows="3" maxlength="2000" placeholder="Write a reply to this parent"></textarea></label><button type="submit">Send reply</button></form></section>`;
}

function paintStopfinderMessages(threads) {
  const list = document.querySelector('#stopfinder-messages-list');
  if (!list) return;
  list.innerHTML = (threads || []).map(stopfinderThreadMarkup).join('');
}

async function openStopfinderMessages(studentId, name) {
  const dialog = document.querySelector('#stopfinder-messages-dialog');
  const who = document.querySelector('#stopfinder-messages-who');
  const status = document.querySelector('#stopfinder-messages-status');
  const id = Number(studentId);
  if (!dialog || !id) return;
  stopfinderStudentId = id;
  if (who) {
    who.textContent = name
      ? `${name}. A reply here is sent to that parent in Stopfinder.`
      : 'A reply here is sent to that parent in Stopfinder.';
  }
  paintStopfinderMessages([]);
  setNamedStatus(status, 'Opening Stopfinder messages…');
  if (!dialog.open) dialog.showModal();
  try {
    const response = await fetch(`/api/the-board/stopfinder-messages?studentId=${encodeURIComponent(id)}`);
    const data = await response.json().catch(() => ({}));
    if (stopfinderStudentId !== id) return;
    if (!response.ok) throw new Error(data.error || 'Stopfinder messages are not available right now.');
    const threads = Array.isArray(data.threads) ? data.threads : [];
    paintStopfinderMessages(threads);
    setNamedStatus(status, threads.length ? '' : 'No Stopfinder messages for this student.');
  } catch (error) {
    if (stopfinderStudentId !== id) return;
    if (needsWayfinderSignIn(error.message)) {
      askForWayfinderLogin('', absentForm);
      setNamedStatus(status, '');
      return;
    }
    setNamedStatus(status, error.message || 'Stopfinder messages are not available right now.');
  }
}

document.querySelector('#absent-matches')?.addEventListener('click', (event) => {
  const link = event.target.closest?.('[data-stopfinder-student]');
  if (!link) return;
  openStopfinderMessages(link.dataset.stopfinderStudent, link.dataset.stopfinderName);
});
document.querySelector('#absent-stopfinder')?.addEventListener('click', () => {
  openStopfinderMessages(
    document.querySelector('#absent-stopfinder')?.dataset.stopfinderStudent,
    document.querySelector('#absent-stopfinder')?.dataset.stopfinderName
  );
});
document.querySelector('#stopfinder-messages-close')?.addEventListener('click', () => {
  document.querySelector('#stopfinder-messages-dialog')?.close();
});
document.querySelector('#stopfinder-messages-list')?.addEventListener('submit', async (event) => {
  const form = event.target;
  if (!form?.classList?.contains('stopfinder-reply')) return;
  event.preventDefault();
  const section = form.closest('[data-stopfinder-thread]');
  const status = document.querySelector('#stopfinder-messages-status');
  const button = form.querySelector('button');
  if (button) button.disabled = true;
  setNamedStatus(status, 'Sending reply…');
  try {
    const response = await fetch('/api/the-board/stopfinder-messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: stopfinderStudentId,
        threadId: section?.dataset.stopfinderThread,
        body: form.querySelector('textarea')?.value || '',
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Stopfinder did not accept that reply.');
    if (data.thread && section) section.outerHTML = stopfinderThreadMarkup(data.thread);
    setNamedStatus(status, 'Reply sent.');
  } catch (error) {
    if (button) button.disabled = false;
    if (needsWayfinderSignIn(error.message)) {
      askForWayfinderLogin('', absentForm);
      setNamedStatus(status, '');
      return;
    }
    setNamedStatus(status, error.message || 'Stopfinder did not accept that reply.');
  }
});
document.querySelector('#absent-matches')?.addEventListener('click', (event) => {
  const button = event.target.closest?.('.board-student-match');
  if (!button) return;
  chooseStudent(matchFromButton(button));
});
document.querySelector('#absent-next')?.addEventListener('click', () => {
  void advanceAbsenceStep();
});
document.querySelector('#absent-back')?.addEventListener('click', () => {
  setNamedStatus(absentFormStatus, '');
  showAbsenceStep(absenceStep === 'finish' ? 'route' : 'find');
});
document.querySelector('.board-absent-steps')?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-absence-step]');
  if (!button) return;
  void goToAbsenceStep(button.dataset.absenceStep);
});
document.querySelector('#absent-picked-clear')?.addEventListener('click', () => {
  revealStudentSearch();
});
absentDialog?.addEventListener('close', () => {
  clearTimeout(studentSearchTimer);
  studentSearchSerial += 1;
  clearStudentMatches();
  hideParentPhone();
  syncWayfinderBanner();
});

function textAssignments() {
  const source = plannedRouteRuns();
  return source
    .map((row) => ({
      route: String(row?.route || '').trim(),
      bus: String(row?.bus || '').trim(),
      run: String(row?.run || '').trim(),
      clockIn: row?.clockIn || '',
      driver: regularDriverName(row?.route) || String(row?.driver || '').trim(),
    }))
    .filter((row) => row.route);
}

function textClockRows() {
  const rows = textAssignments();
  const covered = new Set(
    rows.filter((row) => row.run && row.clockIn).map((row) => `${row.route.toLowerCase()}|${row.run.toUpperCase()}`)
  );
  const extra = [];
  for (const route of new Set(rows.map((row) => row.route))) {
    for (const run of clocksForRoute(route).runs || []) {
      const key = `${route.toLowerCase()}|${String(run.run || '').toUpperCase()}`;
      if (!run.clockIn || covered.has(key)) continue;
      covered.add(key);
      extra.push({ route, run: run.run, clockIn: run.clockIn });
    }
  }
  return [...rows, ...extra];
}

function textOptIns() {
  const rows = readJson(TEXT_OPT_IN_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

function textSentIds() {
  const rows = readJson(TEXT_SENT_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

async function loadTextOptIns() {
  try {
    const response = await fetch('/api/the-board/text-opt-ins');
    if (response.ok) {
      const data = await response.json();
      const rows = Array.isArray(data?.optIns) ? data.optIns : [];
      writeJson(TEXT_OPT_IN_KEY, rows);
      return rows;
    }
  } catch {
    // The board keeps the sign-ups saved on this computer.
  }
  return textOptIns();
}

function queueTextMessages(messages) {
  const fresh = freshAlerts(textSentIds(), messages);
  if (!fresh.length) return fresh;
  writeJson(TEXT_SENT_KEY, rememberAlerts(textSentIds(), fresh));
  const log = readJson(TEXT_LOG_KEY, []);
  writeJson(TEXT_LOG_KEY, [...(Array.isArray(log) ? log : []), ...fresh].slice(-40));
  return fresh;
}

function textResultSentence(fresh, reasons) {
  const sent = fresh.map((row) => `${row.driver}: ${row.body}`);
  const notes = [...sent, ...reasons.filter(Boolean)];
  if (!notes.length) return '';
  return ` ${notes.join(' ')}`;
}

function textAlertSettings() {
  return normalizeTextAlertSettings(readJson(TEXT_SETTINGS_KEY, null));
}

function textPending() {
  const rows = readJson(TEXT_PENDING_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

function reminderStillPosted(item) {
  const rider = normalizeStudentName(item?.rider).toLowerCase();
  const route = String(item?.route || '').trim().toLowerCase();
  const portion = String(item?.portion || '').toUpperCase();
  if (!rider || !route || !portion || !item?.date) return false;
  return absences().some((row) => {
    if (absenceKind(row?.kind) === 'note') return false;
    if (String(row?.date || '') !== item.date) return false;
    if (normalizeStudentName(row?.name).toLowerCase() !== rider) return false;
    if (String(row?.route || '').trim().toLowerCase() !== route) return false;
    return absencePortions(row?.when).includes(portion);
  });
}

function pruneAbsenceReminders() {
  const today = boardDate();
  const next = textPending().filter((item) => String(item?.date || '') >= today && reminderStillPosted(item));
  if (next.length !== textPending().length) writeJson(TEXT_PENDING_KEY, next);
  return next;
}

function forgetAbsenceReminders(rider, routes) {
  const name = normalizeStudentName(rider).toLowerCase();
  const keys = new Set((routes || []).map((route) => String(route || '').trim().toLowerCase()).filter(Boolean));
  if (!name) return;
  const next = textPending().filter((item) => {
    if (normalizeStudentName(item?.rider).toLowerCase() !== name) return true;
    if (!keys.size) return false;
    return !keys.has(String(item?.route || '').trim().toLowerCase());
  });
  writeJson(TEXT_PENDING_KEY, next);
}

async function messagesForReminders(items) {
  const optIns = await loadTextOptIns();
  const assignments = textAssignments();
  const messages = [];
  const reasons = [];
  const sentIds = [];
  for (const item of items || []) {
    const result = alertsForAbsence(
      { rider: item.rider, route: item.route, portions: [item.portion], date: item.date },
      assignments,
      optIns
    );
    messages.push(...result.messages);
    if (result.messages.length) sentIds.push(item.id);
    else if (result.reason) reasons.push(result.reason);
  }
  return { fresh: queueTextMessages(messages), reasons, sentIds };
}

async function queueAbsenceTexts(posts, rider) {
  if (!TEXTING_IN_RELEASE) return '';
  const settings = textAlertSettings();
  if (!settings.absentAtClockIn) {
    const optIns = await loadTextOptIns();
    const assignments = textAssignments();
    const grouped = new Map();
    for (const post of posts || []) {
      const byPortion = grouped.get(post.route) || new Map();
      for (const portion of post.portions || []) {
        const days = byPortion.get(portion) || [];
        const day = String(post.date || '').trim();
        if (day && !days.includes(day)) days.push(day);
        byPortion.set(portion, days);
      }
      grouped.set(post.route, byPortion);
    }
    const messages = [];
    const reasons = [];
    for (const [route, byPortion] of grouped) {
      for (const [portion, dates] of byPortion) {
        const result = alertsForAbsence({ rider, route, portions: [portion], dates }, assignments, optIns);
        messages.push(...result.messages);
        if (result.reason && !reasons.includes(result.reason)) reasons.push(result.reason);
      }
    }
    forgetAbsenceReminders(rider, [...grouped.keys()]);
    return textResultSentence(queueTextMessages(messages), reasons);
  }
  const pending = pruneAbsenceReminders();
  const plan = planAbsenceReminders({
    rider,
    posts,
    assignments: textClockRows(),
    today: boardDate(),
    nowMinutes: minutesNow(),
    pending,
  });
  writeJson(TEXT_PENDING_KEY, plan.pending);
  const ready = [];
  for (const post of plan.sendNow) {
    for (const portion of post.portions) {
      ready.push({ rider, route: post.route, portion, date: post.date });
    }
  }
  const sent = await messagesForReminders(ready);
  if (sent.sentIds.length) {
    const done = new Set(sent.sentIds);
    writeJson(
      TEXT_PENDING_KEY,
      textPending().filter((item) => !done.has(item.id))
    );
  }
  return textResultSentence(sent.fresh, [...plan.notes, ...sent.reasons]);
}

let textReleaseStamp = '';
let textReleaseRunning = false;

async function releaseDueAbsenceTexts(date = new Date()) {
  if (!TEXTING_IN_RELEASE) return;
  if (textReleaseRunning || !textAlertSettings().absentAtClockIn) return;
  const stamp = `${boardDate(date)}:${minutesNow(date)}`;
  if (stamp === textReleaseStamp) return;
  const pending = pruneAbsenceReminders();
  if (!pending.length) {
    textReleaseStamp = stamp;
    return;
  }
  const split = dueAbsenceReminders(pending, {
    today: boardDate(date),
    nowMinutes: minutesNow(date),
    assignments: textClockRows(),
  });
  if (!split.due.length) {
    textReleaseStamp = stamp;
    return;
  }
  textReleaseRunning = true;
  try {
    const sent = await messagesForReminders(split.due);
    const done = new Set(sent.sentIds);
    writeJson(TEXT_PENDING_KEY, [...split.waiting, ...split.due.filter((item) => !done.has(item.id))]);
    textReleaseStamp = stamp;
    if (document.querySelector('#text-alerts')?.open) paintTextAlerts();
  } catch {
    // The next minute tries again.
  } finally {
    textReleaseRunning = false;
  }
}

async function queueOutOfServiceText(bus) {
  if (!TEXTING_IN_RELEASE) return '';
  const optIns = await loadTextOptIns();
  const result = alertsForOutOfService(bus, textAssignments(), optIns, boardDate());
  return textResultSentence(queueTextMessages(result.messages), [result.reason]);
}

function paintTextAlerts() {
  const waiting = document.querySelector('#text-alert-waiting');
  const log = document.querySelector('#text-alert-log');
  if (!waiting || !log) return;
  const today = boardDate();
  const clocks = textClockRows();
  const held = pruneAbsenceReminders();
  waiting.innerHTML = held.length
    ? held
        .map((item) => `<p>${escapeText(absenceReminderLabel(item, clocks, today))}</p>`)
        .join('')
    : '<p class="board-cal-note">No reminders are waiting for a clock-in.</p>';
  const sent = readJson(TEXT_LOG_KEY, []);
  const rows = Array.isArray(sent) ? sent : [];
  log.innerHTML = rows.length
    ? rows
        .slice(-12)
        .reverse()
        .map((row) => `<p>${escapeText(row.driver)} · ${escapeText(row.body)}</p>`)
        .join('')
    : '<p class="board-cal-note">No texts are queued.</p>';
}

function fillTextAlertSettings() {
  const box = document.querySelector('#text-absent-at-clock-in');
  if (box) box.checked = textAlertSettings().absentAtClockIn;
}

document.querySelector('#text-alerts-open')?.addEventListener('click', () => {
  if (!isBoardBack()) return;
  fillTextAlertSettings();
  paintTextAlerts();
  setNamedStatus(document.querySelector('#text-alert-settings-status'), '');
  document.querySelector('#text-alerts')?.showModal();
});

document.querySelector('#text-alerts-close')?.addEventListener('click', () => {
  document.querySelector('#text-alerts')?.close();
});

document.querySelector('#text-alert-settings-form')?.addEventListener('submit', (event) => {
  event.preventDefault();
});

document.querySelector('#text-absent-at-clock-in')?.addEventListener('change', async () => {
  if (!isBoardBack()) return;
  const next = normalizeTextAlertSettings({
    absentAtClockIn: Boolean(document.querySelector('#text-absent-at-clock-in')?.checked),
  });
  writeJson(TEXT_SETTINGS_KEY, next);
  textReleaseStamp = '';
  let note = '';
  if (!next.absentAtClockIn) {
    const pending = pruneAbsenceReminders();
    const sent = await messagesForReminders(pending);
    writeJson(TEXT_PENDING_KEY, []);
    note = textResultSentence(sent.fresh, sent.reasons).trim();
  }
  paintTextAlerts();
  setNamedStatus(document.querySelector('#text-alert-settings-status'), note ? `Saved. ${note}` : 'Saved.');
});

function wayfinderAbsenceIds() {
  const saved = readJson(WAYFINDER_ABSENCE_KEY, {});
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
}

function stampStudentId(list, name, studentId) {
  const id = Number(studentId);
  const student = normalizeStudentName(name).toLowerCase();
  if (!id || !student) return list;
  return (list || []).map((item) => {
    if (absenceKind(item?.kind) === 'note') return item;
    if (normalizeStudentName(item?.name).toLowerCase() !== student) return item;
    return { ...item, studentId: id };
  });
}

function sameStudentName(left, right) {
  const student = normalizeStudentName(left).toLowerCase();
  return Boolean(student) && student === normalizeStudentName(right).toLowerCase();
}

async function pushWayfinderAbsence(studentId) {
  if (boardSample) return '';
  const id = Number(studentId);
  if (!id) return '';
  const saved = wayfinderAbsenceIds();
  const previous = Array.isArray(saved[id]) ? saved[id] : [];
  const days = absences()
    .filter((item) => Number(item?.studentId) === id && absenceKind(item?.kind) !== 'note')
    .map((item) => ({ date: item.date, when: item.when }));
  const response = await fetch('/api/the-board/absences', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ studentId: id, days, requirementIds: previous }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Wayfinder did not take the absence.');
  const ids = Array.isArray(data.requirementIds) ? data.requirementIds : [];
  if (ids.length) saved[id] = ids;
  else delete saved[id];
  writeJson(WAYFINDER_ABSENCE_KEY, saved);
  if (data.pendingRemoval) return 'Wayfinder still has an older absence for this student. Saving the student again tries to remove it.';
  if (days.length) return 'Wayfinder has this student off the route for those days.';
  if (previous.length) return 'Wayfinder has this student back on the route.';
  return '';
}

async function reportWayfinderAbsence(studentIds) {
  const sentences = [];
  const failures = [];
  for (const studentId of [...new Set(studentIds.map((id) => Number(id)).filter((id) => id > 0))]) {
    try {
      const sentence = await pushWayfinderAbsence(studentId);
      if (sentence) sentences.push(sentence);
    } catch (error) {
      if (needsWayfinderSignIn(error.message)) askForWayfinderLogin('Saved on the board.', absentForm);
      else failures.push(error.message || 'Wayfinder did not take the absence.');
    }
  }
  const saved = failures.length ? `Saved on the board. Wayfinder did not take the absence. ${failures[0]}` : '';
  return [saved, ...sentences].filter(Boolean).join(' ');
}

document.querySelector('#absent-name')?.addEventListener('input', () => {
  paintAbsenceSubmit();
});

function adminNotes() {
  return normalizeAdminAbsenceNotes(readJson(ADMIN_NOTES_KEY, []));
}

function paintAdminNotes() {
  const list = document.querySelector('#admin-notes-list');
  if (!list) return;
  list.innerHTML = adminAbsenceNotesMarkup(adminNotes(), {
    query: document.querySelector('#admin-notes-find')?.value || '',
  });
}

function saveAdminAbsenceNote(name, studentId) {
  if (absenceEntryKind() === 'note') return;
  const note = document.querySelector('#absent-admin-note')?.value || '';
  if (!String(note).trim() || !String(name || '').trim()) return;
  const routes = absencePortionFields()
    .filter((row) => row.absent && (row.bus.trim() || row.route.trim()))
    .map((row) => ({ portion: row.portion, bus: row.bus.trim(), route: row.route.trim() }));
  const days = absenceMode === 'today' ? (filledPortionIds().length ? [boardDate()] : []) : absencePlanDays();
  writeJson(
    ADMIN_NOTES_KEY,
    recordAdminAbsenceNote(adminNotes(), {
      name,
      note,
      routes,
      days,
      studentId,
    })
  );
}

document.querySelector('#admin-notes-open')?.addEventListener('click', () => {
  if (!isBoardBack()) return;
  const find = document.querySelector('#admin-notes-find');
  if (find) find.value = '';
  paintAdminNotes();
  document.querySelector('#admin-notes-dialog')?.showModal();
  find?.focus();
});

document.querySelector('#admin-notes-close')?.addEventListener('click', () => {
  document.querySelector('#admin-notes-dialog')?.close();
});

document.querySelector('#admin-notes-find')?.addEventListener('input', () => {
  paintAdminNotes();
});

document.querySelector('#admin-notes-list')?.addEventListener('click', (event) => {
  const button = event.target.closest?.('[data-admin-note-delete]');
  if (!button || !isBoardBack()) return;
  writeJson(ADMIN_NOTES_KEY, removeAdminAbsenceNote(adminNotes(), button.dataset.adminNoteDelete));
  paintAdminNotes();
});

function matchFromButton(button) {
  return {
    id: button?.dataset.studentId,
    name: button?.dataset.studentName,
    school: button?.dataset.studentSchool,
    contactId: button?.dataset.contactId,
    phone: button?.dataset.contactPhone,
    contact: button?.dataset.contactName,
    contactRole: button?.dataset.contactRole,
  };
}

absentForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!isBoardBack()) return;
  if (absenceStep !== 'finish') {
    await advanceAbsenceStep();
    return;
  }
  const name = document.querySelector('#absent-name')?.value || '';
  if (!name.trim()) {
    showAbsenceStep('find');
    setNamedStatus(absentFormStatus, 'Enter a student name, or choose a student from the list.');
    return;
  }
  const kind = absenceEntryKind();
  const rows = absencePortionFields();
  const filled = filledPortionIds();
  const plan = absenceMode === 'today'
    ? (filled.length ? [{ date: boardDate(), when: filled }] : [])
    : absencePlanDays().map((date) => ({ date, when: absencePlan[date] || [] }));
  try {
    let nextAbsences = absences();
    let nextRoster = roster();
    const previousStudentId = Number(absenceEdit?.studentId) || 0;
    const editingSame = absenceEdit && sameStudentName(absenceEdit.name, name);
    const studentId = kind === 'note' ? 0 : studentPickId || (editingSame ? previousStudentId : 0);
    if (!plan.length) {
      if (!absenceEdit) {
        throw new Error(absenceMode === 'today' ? 'Choose at least one part of the day.' : 'Choose at least one day.');
      }
      nextAbsences = clearNamedAbsences(nextAbsences, absenceEdit);
      writeJson(ABSENCE_KEY, nextAbsences);
      writeJson(ROSTER_KEY, nextRoster);
      saveAdminAbsenceNote(name, previousStudentId);
      pruneAbsenceReminders();
      absentForm.reset();
      absentDialog?.close();
      paintBoard();
      const sentence = await reportWayfinderAbsence([previousStudentId]);
      if (sentence) setNamedStatus(document.querySelector('#absent-text-status'), sentence);
      return;
    }
    const portionNotes = {};
    for (const row of rows) {
      const text = row.note.trim();
      if (row.absent && text) portionNotes[row.portion] = text;
    }
    const grouped = new Map();
    for (const item of plan) {
      const posts = absencePortionPosts(routeCatalog(), plannedRouteRuns(), rows, item.when);
      for (const post of posts) {
        const days = grouped.get(post.route) || [];
        days.push({ date: item.date, when: post.when });
        grouped.set(post.route, days);
      }
    }
    if (absenceEdit) nextAbsences = clearNamedAbsences(nextAbsences, absenceEdit);
    for (const [postRoute, days] of grouped) {
      nextAbsences = postAbsenceDays(nextAbsences, { name, route: postRoute, days, kind, portionNotes });
      if (kind !== 'note') nextRoster = rememberStudent(nextRoster, { name, route: postRoute });
    }
    if (kind !== 'note') nextAbsences = carryAbsenceNotices(absences(), nextAbsences);
    if (studentId) nextAbsences = stampStudentId(nextAbsences, name, studentId);
    writeJson(ABSENCE_KEY, nextAbsences);
    writeJson(ROSTER_KEY, nextRoster);
    saveAdminAbsenceNote(name, studentId);
    const textDriver = kind !== 'note' && absentForm.querySelector('input[name="absent-text"]:checked')?.value !== 'no';
    const posts = [...grouped.entries()].flatMap(([route, days]) =>
      days.map((day) => ({
        route,
        date: day.date,
        portions: absencePortions(day.when),
      }))
    );
    if (!textDriver) {
      pruneAbsenceReminders();
      forgetAbsenceReminders(name, [...grouped.keys()]);
    }
    absentForm.reset();
    absentDialog?.close();
    paintBoard();
    const wayfinderIds = kind === 'note' ? [] : [studentId, previousStudentId];
    const wayfinder = await reportWayfinderAbsence(wayfinderIds);
    const text = textDriver ? await queueAbsenceTexts(posts, name) : '';
    const missed = kind !== 'note' && !studentId
      ? 'Saved on the board. Choose the student from the list to take them off the route in Wayfinder.'
      : '';
    const sentence = [wayfinder, missed, text.trim()].filter(Boolean).join(' ');
    if (sentence) setNamedStatus(document.querySelector('#absent-text-status'), sentence);
  } catch (error) {
    setNamedStatus(absentFormStatus, error.message);
  }
});

const SPARE_POOL_KEY = 'the-board-spare-pools';
const OOS_PORTIONS = ['AM', 'MID', 'PM'];
const oosSpareWarning = document.querySelector('#oos-spare-warning');
const spareListsForm = document.querySelector('#spare-lists-form');
const spareListsDialog = document.querySelector('#spare-lists-dialog');
let oosEditId = '';
let oosPresetRoute = '';

function routeWheelchairs() {
  return readJson(ROUTE_WC_KEY, {});
}

function busToken(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^0+(?=\d)/, '');
}

function routesForUsualBus(bus) {
  const key = busToken(bus);
  const names = [];
  if (!key) return names;
  for (const row of plannedRouteRuns()) {
    if (busToken(row?.bus) !== key) continue;
    const route = String(row?.route || '').trim();
    if (route && !names.some((name) => name.toLowerCase() === route.toLowerCase())) names.push(route);
  }
  return names;
}

function postedSparePools() {
  return { sped: [], reg: [] };
}

function sparePools() {
  return normalizeSparePools(readJson(SPARE_POOL_KEY, null), postedSparePools());
}

function writeSparePools(pools) {
  writeJson(SPARE_POOL_KEY, normalizeSparePools(pools, postedSparePools()));
}

function readSpareEditor() {
  const read = (id) =>
    [...document.querySelectorAll(`#${id} .board-spare-edit`)].map((row) => ({
      bus: row.querySelector('[data-spare-field="bus"]')?.value || '',
      kind: row.querySelector('[data-spare-field="kind"]')?.value || '',
    }));
  const sped = document.querySelector('#spare-list-sped');
  if (!sped?.querySelector('.board-spare-edit, [data-spare-add]')) return sparePools();
  return { sped: read('spare-list-sped'), reg: read('spare-list-reg') };
}

function routeIsSped(route) {
  if (isSpedRoute(route)) return true;
  return isSpedRoute(routeProfile(route)?.name || '');
}

function fleetOptionKind(item) {
  return (item?.routes || [])
    .map((job) => {
      const route = String(job?.route || '').trim();
      const portions = OOS_PORTIONS.filter((part) => (job?.portions || []).includes(part));
      if (!route) return portions.join(', ');
      return portions.length ? `Route ${route} · ${portions.join(', ')}` : `Route ${route}`;
    })
    .filter(Boolean)
    .join(' · ');
}

function spareBusChoices() {
  const pools = sparePools();
  const seen = new Set();
  const choices = [];
  const push = (bus, kind, group) => {
    const key = busToken(bus);
    if (!key || seen.has(key)) return;
    seen.add(key);
    choices.push({ bus: String(bus).trim(), kind: String(kind || '').trim(), group });
  };
  for (const row of pools.sped || []) push(row.bus, row.kind, 'Sped spare buses');
  for (const row of pools.reg || []) push(row.bus, row.kind, 'Reg ed spares');
  for (const item of currentMainFleet()) push(item.bus, fleetOptionKind(item), 'Main Fleet');
  return choices;
}

// Standard handicap mark. Public-domain figure from the US accessible-parking sign.
const CHAIR_ICON =
  '<svg class="board-chair-icon" viewBox="0 0 483.22 551.43" aria-hidden="true"><path fill="currentColor" d="M161.99 98.12c24.96-2.3 44.36-23.81 44.36-48.97C206.35 22.08 184.26 0 157.19 0S108.03 22.08 108.03 49.16c0 8.26 2.3 16.71 6.14 23.81l17.52 246.47 180.4.05 73.99 173.37 97.14-38.1-15.04-35.82-54.37 19.63-71.59-165.28-167.73 1.13-2.3-31.21 121.42.05v-46.18l-126.05-.05L161.99 98.12z"/><path fill="currentColor" d="M343.42 451.59c-30.45 60.19-94.17 99.84-162.15 99.84C81.43 551.43 0 470 0 370.16 0 300.06 42.49 234.92 105.88 206.04l4.1 53.54c-37.5 23.63-60.61 66.26-60.61 110.95 0 72.43 59.07 131.5 131.5 131.5 66.26 0 122.76-50.85 130.47-116.09l32.08 65.65z"/></svg>';

const PORTION_WORD = { AM: 'morning', MID: 'midday', PM: 'afternoon' };

function spareKindText(kind) {
  return String(kind || '')
    .replace(/wc\s*\(\s*\d+\s*\)/gi, '')
    .replace(/^[\s·]+|[\s·]+$/g, '')
    .trim();
}

function wheelchairBays(kind) {
  if (!/wc\s*\(/i.test(String(kind || ''))) return null;
  return wheelchairCount(kind);
}

function chairMarkup(kind) {
  const count = wheelchairBays(kind);
  if (!count) return '';
  const shown = Math.min(count, 8);
  const extra = count > shown ? `<span class="board-chair-more">+${count - shown}</span>` : '';
  const label = count === 1 ? '1 wheelchair bay' : `${count} wheelchair bays`;
  return `<span class="board-chair-row" title="${escapeAttr(label)}" aria-label="${escapeAttr(label)}">${CHAIR_ICON.repeat(shown)}${extra}</span>`;
}

function portionPhrase(portions) {
  const words = OOS_PORTIONS.filter((part) => (portions || []).includes(part)).map((part) => PORTION_WORD[part]);
  if (words.length <= 1) return words[0] || '';
  if (words.length === 2) return `${words[0]} and ${words[1]}`;
  return `${words.slice(0, -1).join(', ')}, and ${words.at(-1)}`;
}

function spareMenuContext() {
  return {
    periods: readOosPeriods(),
    outOfService: outOfService(),
    ignoreId: oosEditId,
    usualBus: document.querySelector('#oos-usual')?.value || '',
    fleet: currentMainFleet(),
  };
}

function factsForSpare(bus, portions, context) {
  return spareBusyFacts({ bus, portions, ...context });
}

function busyLine(facts, menuPortions) {
  const covering = (facts.substitutions || []).map((sub) => {
    const all = menuPortions.every((part) => sub.portions.includes(part));
    return all ? `bus ${sub.usualBus}` : `bus ${sub.usualBus} in the ${portionPhrase(sub.portions)}`;
  });
  const routes = (facts.routes || []).map((job) => {
    const all = menuPortions.every((part) => job.portions.includes(part));
    return all ? `route ${job.route}` : `route ${job.route} in the ${portionPhrase(job.portions)}`;
  });
  const parts = [];
  if (covering.length) parts.push(`Covering ${covering.join(', ')}`);
  if (routes.length) parts.push(`On ${routes.join(', ')}`);
  return parts.join(' · ');
}

function spareDetailMarkup(bus, kind, facts) {
  const sections = ['<p class="board-spare-detail-note">You can still assign this bus.</p>'];
  const bays = wheelchairBays(kind);
  if (bays != null) {
    sections.push(`<p>${bays === 0 ? 'No wheelchair bays.' : bays === 1 ? '1 wheelchair bay.' : `${bays} wheelchair bays.`}</p>`);
  }
  const aside = spareKindText(kind);
  if (aside) sections.push(`<p>${escapeText(aside)}</p>`);
  for (const sub of facts.substitutions || []) {
    const people = driversForOutOfService(sub.usualBus, sub.route);
    const driver = people.map((person) => person.driverName).filter(Boolean).join(', ');
    const when = (sub.periods || []).map(outOfServicePeriodLabel).filter(Boolean).join('; ') || 'Until someone takes it down';
    const plan = OOS_PORTIONS.map((part) => `${part} ${sub.spares?.[part] || 'no spare'}`).join(', ');
    const needed = sub.route ? routeWheelchairNeed(routeWheelchairs(), sub.route) : null;
    const chairs = needed ? `<p>Route ${escapeText(sub.route)} needs ${needed === 1 ? '1 wheelchair' : `${needed} wheelchairs`}.</p>` : '';
    const note = sub.note ? `<p>Note: ${escapeText(sub.note)}</p>` : '';
    const dayLines = Object.entries(sub.days || [])
      .map(([day, map]) => {
        const bits = OOS_PORTIONS.filter((part) => map?.[part]).map((part) => `${part} bus ${map[part]}`);
        return bits.length ? `${outOfServiceDateLabel(day)}: ${bits.join(', ')}` : '';
      })
      .filter(Boolean);
    const days = dayLines.length ? `<p>Different on ${escapeText(dayLines.join('; '))}.</p>` : '';
    const route = sub.route ? `Route ${escapeText(sub.route)}` : 'No route listed';
    sections.push(
      `<section><h3>Covering bus ${escapeText(sub.usualBus)}</h3><p>${route}${driver ? ` · ${escapeText(driver)}` : ''}</p><p>${escapeText(portionPhrase(sub.portions) || 'That part of the day')}</p><p>${escapeText(when)}</p><p>Spares on that bus: ${escapeText(plan)}</p>${chairs}${note}${days}</section>`
    );
  }
  for (const job of facts.routes || []) {
    const driver = regularDriverName(job.route);
    const when = portionPhrase(job.portions) || 'that part of the day';
    sections.push(
      `<section><h3>Already on route ${escapeText(job.route)}</h3><p>Runs ${escapeText(when)}.${driver ? ` Driver: ${escapeText(driver)}.` : ''}</p></section>`
    );
  }
  return sections.join('');
}

function spareChoiceFace(choice, facts, menuPortions) {
  const busy = Boolean(facts.substitutions?.length || facts.routes?.length);
  const kind = spareKindText(choice.kind);
  const showKind = kind && !(busy && choice.group === 'Main Fleet');
  const why = busy ? busyLine(facts, menuPortions) : '';
  return `<span class="board-spare-option-bus${busy ? ' is-struck' : ''}">${escapeText(choice.bus)}</span>${chairMarkup(choice.kind)}${showKind ? `<span class="board-spare-option-kind${busy ? ' is-struck' : ''}">${escapeText(kind)}</span>` : ''}${why ? `<span class="board-spare-option-why">${escapeText(why)}</span>` : ''}`;
}

function spareMenuChoices(selected) {
  const choices = spareBusChoices();
  const want = busToken(selected);
  if (want && selected !== '__mixed__' && !choices.some((choice) => busToken(choice.bus) === want)) {
    choices.push({ bus: String(selected).trim(), kind: '', group: 'Other bus' });
  }
  return choices;
}

function spareButtonMarkup(selected, menuPortions, context, { mixed = false } = {}) {
  if (mixed) return '<span class="board-spare-option-bus">Different spares</span>';
  if (!String(selected || '').trim()) return '<span class="board-spare-option-bus">No spare</span>';
  const choice = spareMenuChoices(selected).find((item) => busToken(item.bus) === busToken(selected)) || {
    bus: String(selected).trim(),
    kind: '',
    group: '',
  };
  const facts = factsForSpare(choice.bus, menuPortions, context);
  return spareChoiceFace(choice, facts, menuPortions);
}

function spareMenuPanelMarkup(selected, menuPortions, context, { mixed = false } = {}) {
  const choices = spareMenuChoices(selected);
  const groups = new Map();
  for (const choice of choices) {
    const list = groups.get(choice.group) || [];
    list.push(choice);
    groups.set(choice.group, list);
  }
  const noneSelected = !mixed && !String(selected || '').trim();
  const none = `<button type="button" class="board-spare-pick board-spare-none${noneSelected ? ' is-selected' : ''}" data-spare-pick="" role="option" aria-selected="${noneSelected ? 'true' : 'false'}">No spare</button>`;
  const body = [...groups.entries()]
    .map(([label, list]) => {
      const items = list
        .map((choice) => {
          const facts = factsForSpare(choice.bus, menuPortions, context);
          const busy = Boolean(facts.substitutions.length || facts.routes.length);
          const picked = !mixed && busToken(choice.bus) === busToken(selected);
          const info = busy
            ? `<button type="button" class="board-spare-info" data-spare-info aria-expanded="false" aria-label="More about bus ${escapeAttr(choice.bus)}">i</button>`
            : '';
          const detail = busy ? `<div class="board-spare-detail" hidden>${spareDetailMarkup(choice.bus, choice.kind, facts)}</div>` : '';
          return `<div class="board-spare-option${busy ? ' is-unavailable' : ''}${picked ? ' is-selected' : ''}" role="option" aria-selected="${picked ? 'true' : 'false'}"><div class="board-spare-option-line"><button type="button" class="board-spare-pick" data-spare-pick="${escapeAttr(choice.bus)}">${spareChoiceFace(choice, facts, menuPortions)}</button>${info}</div>${detail}</div>`;
        })
        .join('');
      return `<section class="board-spare-group"><h3>${escapeText(label)}</h3>${items}</section>`;
    })
    .join('');
  return `${none}${body}`;
}

function closeSpareMenus() {
  for (const menu of document.querySelectorAll('.board-spare-menu.is-open')) {
    menu.classList.remove('is-open');
    const panel = menu.querySelector('.board-spare-menu-panel');
    if (panel) panel.hidden = true;
    menu.querySelector('[data-spare-toggle]')?.setAttribute('aria-expanded', 'false');
  }
}

function openSpareMenu(menu) {
  const panel = menu.querySelector('.board-spare-menu-panel');
  const button = menu.querySelector('[data-spare-toggle]');
  if (!panel || !button) return;
  menu.classList.add('is-open');
  panel.hidden = false;
  button.setAttribute('aria-expanded', 'true');
  const rect = button.getBoundingClientRect();
  const room = Math.max(160, window.innerWidth - 16);
  const width = Math.min(Math.max(rect.width, Math.min(320, room)), room);
  const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - width - 8));
  panel.style.position = 'fixed';
  panel.style.width = `${Math.round(width)}px`;
  panel.style.left = `${Math.round(left)}px`;
  let top = rect.bottom + 6;
  panel.style.top = `${Math.round(top)}px`;
  const height = panel.offsetHeight;
  if (top + height > window.innerHeight - 8 && rect.top > height + 12) {
    top = rect.top - height - 6;
    panel.style.top = `${Math.round(top)}px`;
  }
}

function chooseSpare(menu, value) {
  const portion = String(menu || '');
  if (portion === 'all') {
    const input = document.querySelector('#oos-spare-all');
    if (!input) return;
    input.value = value;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
  const input = document.querySelector(`#oos-spare-${portion.toLowerCase()}`);
  if (!input) return;
  input.value = value;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function readOosSpares() {
  return portionSpareMap({
    AM: document.querySelector('#oos-spare-am')?.value || '',
    MID: document.querySelector('#oos-spare-mid')?.value || '',
    PM: document.querySelector('#oos-spare-pm')?.value || '',
  });
}

function readOosOutPortions() {
  return OOS_PORTIONS.filter((part) => document.querySelector(`[data-oos-out="${part}"]`)?.checked);
}

function paintOosWhen(portions) {
  const chosen = new Set(Array.isArray(portions) ? portions : OOS_PORTIONS);
  for (const part of OOS_PORTIONS) {
    const box = document.querySelector(`[data-oos-out="${part}"]`);
    if (box) box.checked = chosen.has(part);
    document.querySelector(`[data-spare-menu="${part}"]`)?.closest('label')?.classList.toggle('is-in-service', !chosen.has(part));
  }
}

function sparesToSave(usualBus) {
  return sparesForOutPortions(usualBus, readOosSpares(), readOosOutPortions());
}

function paintSpareMenu(which, selected, menuPortions, context, { mixed = false } = {}) {
  const root = document.querySelector(`[data-spare-menu="${which}"]`);
  if (!root) return;
  const button = root.querySelector('[data-spare-toggle]');
  const panel = root.querySelector('.board-spare-menu-panel');
  if (button) button.innerHTML = spareButtonMarkup(selected, menuPortions, context, { mixed });
  if (panel && panel.hidden) panel.innerHTML = spareMenuPanelMarkup(selected, menuPortions, context, { mixed });
}

function paintOosPortions(map = readOosSpares()) {
  closeSpareMenus();
  const spares = portionSpareMap(map);
  const context = spareMenuContext();
  for (const portion of OOS_PORTIONS) {
    const input = document.querySelector(`#oos-spare-${portion.toLowerCase()}`);
    if (input) input.value = spares[portion];
    paintSpareMenu(portion, spares[portion], [portion], context);
  }
  const all = document.querySelector('#oos-spare-all');
  if (!all) return;
  const active = readOosOutPortions();
  const compared = active.length ? active : OOS_PORTIONS;
  const first = compared[0];
  const same = compared.every((portion) => busToken(spares[portion]) === busToken(spares[first]));
  all.value = same ? spares[first] : '__mixed__';
  paintSpareMenu('all', same ? spares[first] : '', compared, context, { mixed: !same });
  paintOosEmailPreview();
}

function periodSelectOptions(selected, { indefinite = false } = {}) {
  const choices = outOfServiceDateChoices();
  if (selected && selected !== 'indefinitely' && !choices.some((choice) => choice.value === selected)) {
    choices.push({ value: selected, label: outOfServiceDateLabel(selected) });
    choices.sort((left, right) => left.value.localeCompare(right.value));
  }
  const dates = choices
    .map(
      (choice) =>
        `<option value="${escapeAttr(choice.value)}"${choice.value === selected ? ' selected' : ''}>${escapeText(choice.label)}</option>`
    )
    .join('');
  if (!indefinite) return dates;
  const picked = !selected || selected === 'indefinitely' ? ' selected' : '';
  return `<option value="indefinitely"${picked}>Indefinitely</option>${dates}`;
}

function periodRowMarkup(period, removable) {
  const start = period?.start || boardDate();
  const end = period?.end || 'indefinitely';
  const remove = removable
    ? '<button type="button" class="secondary" data-oos-period-remove>Remove</button>'
    : '';
  return `<div class="board-oos-period"><label>Start <select data-oos-period-start>${periodSelectOptions(start)}</select></label><label>End <select data-oos-period-end>${periodSelectOptions(end, { indefinite: true })}</select></label>${remove}</div>`;
}

function periodsForRow(row) {
  const today = boardDate();
  const stored = normalizeOutOfServicePeriods(row?.periods);
  if (stored.length) return stored;
  if (row?.covers === 'today') return [{ start: today, end: today }];
  const days = Number(row?.covers);
  if (Number.isInteger(days) && days >= 1 && days <= 366) {
    const [year, month, date] = today.split('-').map(Number);
    const end = new Date(year, month - 1, date);
    end.setDate(end.getDate() + days - 1);
    return [{ start: today, end: boardDate(end) }];
  }
  return [{ start: today, end: 'indefinitely' }];
}

function paintOosPeriods(periods) {
  const root = document.querySelector('#oos-period-list');
  if (!root) return;
  const list = periods?.length ? periods : [{ start: boardDate(), end: 'indefinitely' }];
  root.innerHTML = list.map((period) => periodRowMarkup(period, list.length > 1)).join('');
  refreshOosRecordButton();
}

function readOosPeriods() {
  return [...document.querySelectorAll('#oos-period-list .board-oos-period')].map((row) => ({
    start: row.querySelector('[data-oos-period-start]')?.value || '',
    end: row.querySelector('[data-oos-period-end]')?.value || 'indefinitely',
  }));
}

function oosPeriodError(periods) {
  if (!periods.length) return 'Pick a start date.';
  for (const period of periods) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(period.start)) return 'Pick a start date.';
    if (period.end !== 'indefinitely' && !/^\d{4}-\d{2}-\d{2}$/.test(period.end)) return 'Pick an end date.';
    if (period.end !== 'indefinitely' && period.end < period.start) return 'The end date has to be on or after the start date.';
  }
  return '';
}

function paintSpareLists() {
  const pools = sparePools();
  const sped = document.querySelector('#spare-list-sped');
  const reg = document.querySelector('#spare-list-reg');
  if (sped) sped.innerHTML = sparePoolMarkup(pools.sped, 'sped');
  if (reg) reg.innerHTML = sparePoolMarkup(pools.reg, 'reg');
}

let mainFleetCache = null;

function currentMainFleet() {
  if (mainFleetCache) return mainFleetCache;
  const saved = plannedRouteRuns();
  const names = [];
  const seen = new Set();
  const addName = (route) => {
    const label = String(route || '').trim();
    const key = label.toLowerCase();
    if (!label || seen.has(key)) return;
    seen.add(key);
    names.push(label);
  };
  for (const name of routeCatalog()) addName(name);
  for (const row of saved) addName(row.route);
  const portionsByRoute = {};
  for (const route of names) {
    const scheduled = (clocksForRoute(route).runs || []).map((item) => String(item.run || '').toUpperCase());
    const savedRuns = saved
      .filter((row) => String(row?.route || '').trim().toLowerCase() === route.toLowerCase())
      .map((row) => String(row?.run || '').toUpperCase());
    portionsByRoute[route] = OOS_PORTIONS.filter((run) => scheduled.includes(run) || savedRuns.includes(run));
  }
  mainFleetCache = mainFleetFromSheet(routeBusSheet(saved, names), portionsByRoute);
  return mainFleetCache;
}

function fleetWarningsFor(spares, fleet) {
  const grouped = new Map();
  for (const portion of OOS_PORTIONS) {
    const spare = String(spares?.[portion] || '').trim();
    if (!spare) continue;
    const key = busToken(spare);
    if (!grouped.has(key)) grouped.set(key, { bus: spare, portions: [] });
    const item = grouped.get(key);
    if (!item.portions.includes(portion)) item.portions.push(portion);
  }
  const warnings = [];
  for (const item of grouped.values()) warnings.push(...mainFleetWarnings({ bus: item.bus, portions: item.portions, fleet }));
  return warnings;
}

function afterSparePoolChange() {
  paintOosManager(true);
  if (spareListsDialog?.open) paintSpareLists();
  if (!oosDialog?.open) return;
  syncOpenSpareMenus();
}

function syncOpenSpareMenus() {
  paintOosPortions();
  refreshSpareWarning();
}

function paintOosBus(bus, routeName = '') {
  const value = String(bus || '').trim();
  const usual = document.querySelector('#oos-usual');
  if (usual) usual.value = value;
  const entry = document.querySelector('#oos-bus-entry');
  const typing = entry?.dataset.open === 'yes';
  const num = document.querySelector('#oos-bus-num');
  if (num) {
    num.textContent = value;
    num.hidden = Boolean(typing);
  }
  if (entry) entry.hidden = !typing;
  const route = document.querySelector('#oos-bus-route');
  if (!route) return;
  const names = value ? routesForBusNotice(value, routeName) : [];
  route.textContent = names.map((name) => `Route ${name}`).join(' · ');
  route.hidden = names.length === 0;
}

function usualBusContext(bus) {
  const routes = routesForUsualBus(bus);
  const route = routes.length === 1 ? routes[0] : '';
  const chairs = routes.reduce((max, name) => Math.max(max, routeWheelchairNeed(routeWheelchairs(), name) || 0), 0);
  return { route, routes, chairs, sped: routes.some((name) => isSpedRoute(name)) };
}

function refreshOosRecordButton() {
  const button = document.querySelector('#oos-submit');
  if (!button) return;
  button.textContent = outOfServiceRecordLabel(
    document.querySelector('#oos-usual')?.value,
    readOosPeriods(),
    boardDate(),
    readOosOutPortions()
  );
}

function refreshOosConfirm() {
  const line = document.querySelector('#oos-confirm');
  if (!line) return;
  const usual = document.querySelector('#oos-usual')?.value || '';
  line.textContent = spareAssignPrompt(sparesToSave(usual), usual);
  refreshOosRecordButton();
  paintOosEmailPreview();
}

function refreshSpareWarning() {
  const spares = readOosSpares();
  const usual = document.querySelector('#oos-usual')?.value || '';
  const match = usualBusContext(usual);
  const pools = sparePools();
  const fleet = currentMainFleet();
  const fleetBuses = new Set(fleet.map((item) => busToken(item.bus)));
  const warnings = [];
  const seen = new Set();
  const out = new Set(readOosOutPortions());
  for (const portion of OOS_PORTIONS) {
    if (!out.has(portion)) continue;
    const spare = spares[portion];
    if (!spare || seen.has(busToken(spare))) continue;
    seen.add(busToken(spare));
    const lines = spareAssignmentWarnings({
      route: match.route,
      spare,
      assignments: plannedRouteRuns(),
      outOfService: [],
      sped: match.sped,
      spedSpares: pools.sped,
      regSpares: pools.reg,
      wheelchairsNeeded: match.chairs || '',
    });
    const kept = fleetBuses.has(busToken(spare)) ? lines.filter((line) => !line.includes('already assigned to route')) : lines;
    warnings.push(...kept);
  }
  const activeSpares = portionSpareMap(
    Object.fromEntries(OOS_PORTIONS.filter((portion) => out.has(portion)).map((portion) => [portion, spares[portion]]))
  );
  warnings.push(...fleetWarningsFor(activeSpares, fleet));
  warnings.push(
    ...sparePortionWarnings({
      spares: activeSpares,
      days: {},
      outOfService: outOfService(),
      ignoreId: oosEditId,
      usualBus: usual,
    })
  );
  if (!oosSpareWarning) return;
  oosSpareWarning.hidden = warnings.length === 0;
  oosSpareWarning.textContent = warnings.join(' ');
}

let paintedOosManager = '';

function busRoutesByPortion(date = new Date()) {
  const saved = plannedRouteRuns(date);
  const map = {};
  for (const run of ['AM', 'MID', 'PM']) map[run] = routesByBus(saved, run);
  return map;
}

function oosManagerOptions(date = new Date()) {
  const pools = sparePools();
  const portion = darkBusScreen(minutesNow(date), darkScreenSettings());
  const byPortion = busRoutesByPortion(date);
  const today = boardDate(date);
  return {
    sped: pools.sped,
    reg: pools.reg,
    spedRoutes: routeCatalog().filter((name) => routeIsSped(name)),
    wheelchairs: routeWheelchairs(),
    date: today,
    portion,
    screen: darkScreenSettings(),
    busRoutes: busRoutesByPortion(date)[portion] || {},
    busRoutesByPortion: byPortion,
  };
}

let oosChartDate = '';
let oosHooksClock = '';

function noteOosHooksClock(now = new Date()) {
  const options = oosManagerOptions(now);
  oosHooksClock = `${options.date}:${options.portion}`;
}

// The red tags follow the part of the day. Repaint when morning becomes
// midday, or midday becomes afternoon, without waiting for the next poll.
function refreshOosHooksForClock(now = new Date()) {
  const manager = document.querySelector('#oos-manager');
  if (!manager || manager.hidden) return;
  const options = oosManagerOptions(now);
  const key = `${options.date}:${options.portion}`;
  if (key === oosHooksClock) return;
  paintOosManager();
}

function paintOosManager(force = false) {
  const manager = document.querySelector('#oos-manager');
  if (!manager || manager.hidden) return;
  noteOosHooksClock();
  const rows = outOfService();
  const options = oosManagerOptions();
  const view = outOfServiceManagerView(rows, {
    ...options,
    chartDate: oosChartDate || options.date,
  });
  const signature = JSON.stringify(view);
  if (force || signature !== paintedOosManager) {
    paintedOosManager = signature;
    closeKeyPanel();
    const suggestions = document.querySelector('#oos-manager-suggestions');
    const rack = document.querySelector('#oos-manager-rack');
    const reminders = document.querySelector('#oos-tag-reminders');
    const grids = document.querySelector('#oos-logic-grids');
    const chartNav = document.querySelector('#oos-logic-nav');
    const spares = document.querySelector('#oos-manager-spares');
    if (suggestions) suggestions.innerHTML = view.suggestions;
    if (rack) rack.innerHTML = view.rack || keyRackMarkup(rows);
    if (reminders) reminders.innerHTML = view.reminders || '';
    if (chartNav) chartNav.innerHTML = view.logicNav || '';
    if (grids) grids.innerHTML = view.logic || '';
    if (spares) spares.innerHTML = view.spares;
    const rackLive = document.querySelector('#oos-rack-live');
    if (rackLive) {
      rackLive.textContent = 'Click a bus to mark it out. Click a tagged bus to change the part of the day, or put it back in service.';
    }
  }
  paintOosAddButton();
}

function selectedChartDate() {
  return oosChartDate || oosManagerOptions().date || boardDate();
}

function paintOosAddButton() {
  const label = document.querySelector('#oos-chart-add-label');
  if (label) label.textContent = outOfServiceAddLabel(selectedChartDate(), oosManagerOptions().date || boardDate());
}

function showOosScreen(view) {
  const screen = view === 'charts' ? 'charts' : 'hooks';
  const manager = document.querySelector('#oos-manager');
  if (manager) {
    manager.classList.toggle('is-hooks', screen === 'hooks');
    manager.classList.toggle('is-charts', screen === 'charts');
  }
  const hooks = document.querySelector('#oos-hooks-panel');
  const charts = document.querySelector('#oos-logic-stage');
  if (hooks) hooks.hidden = screen !== 'hooks';
  if (charts) charts.hidden = screen !== 'charts';
  const add = document.querySelector('#oos-chart-add');
  const side = document.querySelector('.board-hooks-side');
  const nav = document.querySelector('#oos-logic-nav');
  if (add && side && screen === 'hooks') side.prepend(add);
  else if (add && nav && screen === 'charts') nav.after(add);
  for (const button of document.querySelectorAll('[data-oos-view]')) {
    const selected = button.dataset.oosView === screen;
    button.setAttribute('aria-selected', selected ? 'true' : 'false');
    button.tabIndex = selected ? 0 : -1;
  }
  if (screen !== 'hooks') closeKeyPanel();
}

function openOosManager() {
  if (!isBoardBack()) return;
  const manager = document.querySelector('#oos-manager');
  if (!manager) return;
  const fold = document.querySelector('#oos-spares-fold');
  if (fold) fold.open = false;
  oosChartDate = '';
  closeKeyPanel();
  manager.hidden = false;
  paintOosManager(true);
  guardWayfinderApp();
  document.querySelector('#oos-manager-title')?.focus();
}

function closeOosManager() {
  const manager = document.querySelector('#oos-manager');
  if (manager) manager.hidden = true;
  closeKeyPanel();
  if (boardToolName() === 'oos') clearBoardToolQuery();
  syncWayfinderBanner();
}

function referrerIsThisSite() {
  try {
    return Boolean(document.referrer) && new URL(document.referrer).origin === location.origin;
  } catch {
    return false;
  }
}

document.addEventListener('click', (event) => {
  if (!event.target.closest('.board-back')) return;
  if (!referrerIsThisSite() || history.length < 2) return;
  event.preventDefault();
  const steps = boardHistoryDepth + 1;
  if (steps === 1) history.back();
  else history.go(-steps);
});

document.addEventListener('click', (event) => {
  if (!event.target.closest('[data-board-home]')) return;
  closeDarkPage();
  closeStudentPage();
  closeOosManager();
  const editor = document.querySelector('#absent-editor');
  if (editor) editor.hidden = true;
});

document.querySelector('#oos-open')?.addEventListener('click', openOosManager);
document.querySelector('#oos-logic-nav')?.addEventListener('click', (event) => {
  const step = event.target.closest('[data-logic-step]');
  const day = event.target.closest('[data-logic-date]');
  if (!step && !day) return;
  const today = oosManagerOptions().date;
  const current = oosChartDate || today;
  oosChartDate = step ? shiftBoardDate(current, Number(step.dataset.logicStep)) : day.dataset.logicDate;
  paintOosManager(true);
});
document.querySelector('.board-oos-switch')?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-oos-view]');
  if (!button) return;
  showOosScreen(button.dataset.oosView);
});
document.querySelector('.board-oos-switch')?.addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
  const buttons = [...document.querySelectorAll('[data-oos-view]')];
  const index = buttons.findIndex((button) => button.getAttribute('aria-selected') === 'true');
  const step = event.key === 'ArrowRight' ? 1 : -1;
  const next = buttons[(index + step + buttons.length) % buttons.length];
  if (!next) return;
  showOosScreen(next.dataset.oosView);
  next.focus();
  event.preventDefault();
});

function hideKeyTip() {
  const tip = document.querySelector('#oos-key-tip');
  if (tip) tip.hidden = true;
}

function placeFloating(el, anchor, gap = 8) {
  const rect = anchor.getBoundingClientRect();
  const width = el.offsetWidth;
  const height = el.offsetHeight;
  let left = rect.left + rect.width / 2 - width / 2;
  let top = rect.top - height - gap;
  if (top < 8) top = rect.bottom + gap;
  left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
  if (top + height > window.innerHeight - 8) top = Math.max(8, window.innerHeight - height - 8);
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
}

function closeKeyPanel() {
  const panel = document.querySelector('#oos-key-panel');
  const wasOpen = Boolean(panel && !panel.hidden);
  if (panel) {
    panel.hidden = true;
    panel.innerHTML = '';
    delete panel.dataset.bus;
  }
  hideKeyTip();
  return wasOpen;
}

function showKeyTip(hook) {
  const panel = document.querySelector('#oos-key-panel');
  if (!hook || panel?.dataset.bus === hook.dataset.oosHook) return;
  const text = hook.dataset.oosTip || '';
  const tip = document.querySelector('#oos-key-tip');
  if (!tip || !text) return;
  tip.textContent = text;
  tip.hidden = false;
  placeFloating(tip, hook);
}

function openKeyPanel(hook, rows) {
  const panel = document.querySelector('#oos-key-panel');
  if (!panel) return;
  hideKeyTip();
  panel.innerHTML = keyRackPanelMarkup(rows, hook.dataset.oosHook || '');
  panel.dataset.bus = hook.dataset.oosHook || '';
  panel.hidden = false;
  placeFloating(panel, hook, 10);
  panel.querySelector('button')?.focus();
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  if (closeKeyPanel()) return;
  if (darkPage && !darkPage.hidden) {
    tryCloseDarkPage();
    return;
  }
  if (studentPage && !studentPage.hidden) {
    tryCloseStudentPage();
    return;
  }
  const manager = document.querySelector('#oos-manager');
  if (!manager || manager.hidden) return;
  closeOosManager();
});

document.querySelector('#oos-manager')?.addEventListener('change', (event) => {
  const assign = event.target.closest('[data-oos-assign]');
  const place = event.target.closest('[data-spare-place]');
  if (!assign && !place) return;
  if (place?.value === '__several__') return;
  try {
    const next = assign
      ? assignOutOfServiceSpare(outOfService(), assign.dataset.oosAssign, assign.value, assign.dataset.oosPortion || '')
      : placeOutOfServiceSpare(outOfService(), place.dataset.sparePlace, place.value);
    commitOutOfService(next);
    setOosStatus('');
  } catch (error) {
    setOosStatus(error.message);
    paintOosManager(true);
  }
});

document.querySelector('#oos-manager')?.addEventListener('click', (event) => {
  const edit = event.target.closest('[data-oos-edit]');
  if (edit) {
    const id = edit.dataset.oosEdit;
    closeKeyPanel();
    openOosEditor(id);
    return;
  }
  if (event.target.closest('[data-oos-apply]')) {
    commitOutOfService(applyOutOfServiceSpares(outOfService(), oosManagerOptions()));
    setOosStatus('');
    return;
  }
  const logicAdd = event.target.closest('[data-logic-add]');
  if (logicAdd) {
    openLogicAddition(logicAdd);
    return;
  }
  const hook = event.target.closest('[data-oos-hook]');
  if (hook) {
    const bus = hook.dataset.oosHook || '';
    const markup = keyRackPanelMarkup(outOfService(), bus);
    if (markup) openKeyPanel(hook, outOfService());
    else {
      closeKeyPanel();
      openOosForm({ usualBus: bus });
    }
    return;
  }
  const button = event.target.closest('[data-oos-id]');
  if (!button) return;
  commitOutOfService(removeOutOfService(outOfService(), button.dataset.oosId));
  setOosStatus('Back in service.');
});

document.querySelector('#oos-manager')?.addEventListener('mouseover', (event) => {
  const hook = event.target.closest('.board-key.is-out, .board-key.is-later, .board-key.is-remembered, .board-key.is-assigned');
  if (hook) showKeyTip(hook);
});

document.querySelector('#oos-manager')?.addEventListener('mouseout', (event) => {
  const hook = event.target.closest('.board-key.is-out, .board-key.is-later, .board-key.is-remembered, .board-key.is-assigned');
  if (!hook) return;
  const next = event.relatedTarget?.closest?.('.board-key.is-out, .board-key.is-later, .board-key.is-remembered, .board-key.is-assigned');
  if (next === hook) return;
  hideKeyTip();
});

document.querySelector('#oos-manager')?.addEventListener('focusin', (event) => {
  const hook = event.target.closest('.board-key.is-out, .board-key.is-later, .board-key.is-remembered, .board-key.is-assigned');
  if (hook) showKeyTip(hook);
});

document.querySelector('#oos-manager')?.addEventListener('focusout', (event) => {
  const hook = event.target.closest('.board-key.is-out, .board-key.is-later, .board-key.is-remembered, .board-key.is-assigned');
  if (!hook) return;
  const next = event.relatedTarget?.closest?.('.board-key.is-out, .board-key.is-later, .board-key.is-remembered, .board-key.is-assigned');
  if (next === hook) return;
  hideKeyTip();
});

document.querySelector('.board-key-stage')?.addEventListener('scroll', () => {
  hideKeyTip();
  const panel = document.querySelector('#oos-key-panel');
  if (!panel || panel.hidden || !panel.dataset.bus) return;
  const anchor = document.querySelector(`#oos-manager-rack [data-oos-hook="${CSS.escape(panel.dataset.bus)}"]`);
  if (anchor) placeFloating(panel, anchor, 10);
});

document.addEventListener('click', (event) => {
  const panel = document.querySelector('#oos-key-panel');
  if (!panel || panel.hidden) return;
  if (event.target.closest('#oos-key-panel') || event.target.closest('[data-oos-hook]')) return;
  closeKeyPanel();
});

let oosEmailCaret = { id: 'oos-email-body', start: 0, end: 0 };

function oosEmailDefinitions() {
  return Object.fromEntries(OOS_NOTICE_FIELDS.map((field) => [field.key, field.detail]));
}

function oosNoticeDetails() {
  return {
    usualBus: document.querySelector('#oos-usual')?.value || '',
    spares: readOosSpares(),
    periods: normalizeOutOfServicePeriods(readOosPeriods()),
    note: document.querySelector('#oos-note')?.value || '',
    asOf: localDateString(new Date()),
  };
}

function paintOosEmailPreview() {
  const box = document.querySelector('#oos-email-preview');
  if (!box) return;
  const subject = document.querySelector('#oos-email-subject')?.value || '';
  const body = document.querySelector('#oos-email-body')?.value || '';
  const definitions = oosEmailDefinitions();
  const usualBus = document.querySelector('#oos-usual')?.value || '';
  const match = usualBusContext(usualBus);
  const people = driversForOutOfService(usualBus, match.route);
  const shown = people.length ? people : [{ driverName: '', route: match.route || '' }];
  box.replaceChildren();
  shown.forEach((person, index) => {
    const values = outOfServiceNoticeValues({
      ...oosNoticeDetails(),
      driverName: person.driverName,
      routeName: person.route,
    });
    if (index) box.append(document.createElement('hr'));
    const title = document.createElement('h3');
    title.textContent = person.driverName ? `Example for ${person.driverName}` : 'Example';
    box.append(title);
    appendFilledTemplate(box, subject, values, definitions);
    box.append('\n\n');
    appendFilledTemplate(box, String(body).trimEnd(), values, definitions);
    box.append('\n');
  });
}

function oosEmailSource() {
  const subject = document.querySelector('#oos-email-subject')?.value || '';
  const body = document.querySelector('#oos-email-body')?.value || '';
  return `${subject}\n${body}`;
}

function paintOosPlaceholderEditor() {
  const root = document.querySelector('#oos-email-placeholders');
  if (!root) return;
  if (!root.childElementCount) {
    const title = document.createElement('h3');
    title.textContent = 'Placeholders';
    const list = document.createElement('div');
    list.className = 'template-placeholder-list';
    for (const field of OOS_NOTICE_FIELDS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `template-placeholder-chip template-fill-${field.key}`;
      button.dataset.oosPlaceholder = field.key;
      const mark = document.createElement('mark');
      mark.className = templateFillClass(field.key);
      mark.textContent = `{{${field.key}}}`;
      const detail = document.createElement('span');
      detail.textContent = field.detail;
      button.append(mark, detail);
      list.append(button);
    }
    root.append(title, list);
  }
  const source = oosEmailSource();
  for (const button of root.querySelectorAll('[data-oos-placeholder]')) {
    const key = button.dataset.oosPlaceholder;
    const field = OOS_NOTICE_FIELDS.find((item) => item.key === key);
    const used = Boolean(findTemplateToken(source, key));
    button.classList.toggle('is-used', used);
    button.setAttribute('aria-pressed', used ? 'true' : 'false');
    const detail = field?.detail || '';
    button.setAttribute(
      'aria-label',
      used
        ? `{{${key}}} is in the email. ${detail} Click to jump to it.`
        : `Add {{${key}}}. ${detail}`
    );
  }
}

function rememberOosEmailCaret(control) {
  if (!control) return;
  oosEmailCaret = {
    id: control.id,
    start: control.selectionStart ?? control.value.length,
    end: control.selectionEnd ?? control.value.length,
  };
}

function oosEmailField(id) {
  return document.querySelector(id === 'oos-email-subject' ? '#oos-email-subject' : '#oos-email-body');
}

function placeOosPlaceholder(key) {
  const token = `{{${key}}}`;
  const preferredId = oosEmailCaret.id === 'oos-email-subject' ? 'oos-email-subject' : 'oos-email-body';
  const order = preferredId === 'oos-email-subject'
    ? ['oos-email-subject', 'oos-email-body']
    : ['oos-email-body', 'oos-email-subject'];
  for (const id of order) {
    const control = oosEmailField(id);
    const found = control ? findTemplateToken(control.value, key) : null;
    if (!found) continue;
    control.focus();
    control.setSelectionRange(found.start, found.end);
    rememberOosEmailCaret(control);
    return;
  }
  const control = oosEmailField(preferredId);
  if (!control) return;
  const value = control.value;
  const start = Math.min(oosEmailCaret.start ?? value.length, value.length);
  const end = Math.min(Math.max(oosEmailCaret.end ?? start, start), value.length);
  control.value = `${value.slice(0, start)}${token}${value.slice(end)}`;
  const caret = start + token.length;
  paintTemplateFieldBackdrop(control);
  control.focus();
  control.setSelectionRange(caret, caret);
  rememberOosEmailCaret(control);
  paintOosEmailPreview();
  paintOosPlaceholderEditor();
}

function wireOosEmailTemplate() {
  const subject = document.querySelector('#oos-email-subject');
  const body = document.querySelector('#oos-email-body');
  for (const control of [subject, body]) {
    if (!control || control.dataset.oosEmailWired === 'yes') continue;
    wireTemplateHighlightField(control);
    control.dataset.oosEmailWired = 'yes';
    const refresh = () => {
      paintOosEmailPreview();
      paintOosPlaceholderEditor();
    };
    const remember = () => rememberOosEmailCaret(control);
    control.addEventListener('input', () => {
      remember();
      refresh();
    });
    control.addEventListener('keyup', remember);
    control.addEventListener('click', remember);
    control.addEventListener('mouseup', remember);
    control.addEventListener('focus', remember);
    control.addEventListener('select', remember);
  }
  const hint = document.querySelector('#oos-email-hint');
  if (hint && !hint.textContent) {
    const tokens = OOS_NOTICE_FIELDS.map((field) => `{{${field.key}}}`).join(', ');
    hint.textContent = `You can use ${tokens}. In the example above, each highlighted color is one field—hover a highlight to see which one. The same colors mark {{placeholders}} in the subject and message. Click a placeholder to add it where you are typing, or to jump to it if it is already in the email.`;
  }
  const root = document.querySelector('#oos-email-placeholders');
  if (root && root.dataset.bound !== 'yes') {
    root.dataset.bound = 'yes';
    root.addEventListener('mousedown', (event) => {
      if (event.target.closest('[data-oos-placeholder]')) event.preventDefault();
    });
    root.addEventListener('click', (event) => {
      const button = event.target.closest('[data-oos-placeholder]');
      if (!button) return;
      placeOosPlaceholder(button.dataset.oosPlaceholder);
    });
  }
}

function paintOosEmailTemplate(settings = loadOutOfServiceNotice()) {
  const subject = document.querySelector('#oos-email-subject');
  const body = document.querySelector('#oos-email-body');
  if (subject) subject.value = settings.subject;
  if (body) body.value = settings.body;
  wireOosEmailTemplate();
  if (subject) paintTemplateFieldBackdrop(subject);
  if (body) paintTemplateFieldBackdrop(body);
  paintOosEmailPreview();
  paintOosPlaceholderEditor();
  oosEmailCaret = { id: 'oos-email-body', start: body?.value.length ?? 0, end: body?.value.length ?? 0 };
}

function currentOosEmailTemplate() {
  return {
    subject: document.querySelector('#oos-email-subject')?.value || '',
    body: document.querySelector('#oos-email-body')?.value || '',
  };
}

function routesForBusNotice(usualBus, route) {
  if (boardSample) {
    const key = busToken(usualBus);
    const names = [];
    for (const run of runs()) {
      if (busToken(run.bus) !== key) continue;
      const name = String(run.route || '').trim();
      if (name && !names.some((item) => item.toLowerCase() === name.toLowerCase())) names.push(name);
    }
    return names;
  }
  if (route) return [route];
  return routesForUsualBus(usualBus);
}

function directoryEmailFor(driverName) {
  const listed = listDrivers().find(
    (item) => sameDriver(item.name, driverName) || sameDriver(driverName, item.name)
  );
  return String(listed?.email || '').trim();
}

function sampleDriverEmail(driverName) {
  const slug = String(driverName || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.|\.$/g, '');
  return slug ? `${slug}@example.com` : '';
}

function rememberOutOfServiceDriver(people, { route, driverName }) {
  const name = String(driverName || '').trim();
  if (!name) return;
  const existing = people.find((item) => item.driverName.toLowerCase() === name.toLowerCase());
  if (existing) {
    if (!existing.route && route) existing.route = String(route).trim();
    return;
  }
  const email = boardSample ? sampleDriverEmail(name) : directoryEmailFor(name);
  people.push({ route: String(route || '').trim(), driverName: name, email });
}

function driversForOutOfService(usualBus, route) {
  const people = [];
  const key = busToken(usualBus);
  if (boardSample) {
    for (const run of runs()) {
      if (busToken(run.bus) !== key) continue;
      rememberOutOfServiceDriver(people, { route: run.route, driverName: run.driver });
    }
    return people;
  }
  for (const name of routesForBusNotice(usualBus, route)) {
    rememberOutOfServiceDriver(people, { route: name, driverName: regularDriverName(name) });
  }
  if (key) {
    for (const run of runs()) {
      if (busToken(run.bus) !== key) continue;
      rememberOutOfServiceDriver(people, { route: run.route, driverName: run.driver });
    }
  }
  return people;
}

function openBoardNotice(mail) {
  if (noticeMailFits(mail)) {
    const link = document.createElement('a');
    link.href = noticeMailto(mail);
    link.style.position = 'fixed';
    link.style.left = '-1000px';
    document.body.appendChild(link);
    link.click();
    link.remove();
    return 'mailto';
  }
  const file = new Blob([noticeLetterEml(mail)], { type: 'message/rfc822' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = mail.filename || outOfServiceLetterFilename('');
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return 'eml';
}

function nameList(names) {
  if (names.length <= 1) return names[0] || '';
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`;
}

function emailOutOfServiceDriver({ usualBus, spareBus, spares, periods, route, covers, note }) {
  const people = driversForOutOfService(usualBus, route);
  const bus = String(usualBus || '').trim();
  if (!people.length) {
    return `No driver is assigned to bus ${bus}, so no email was opened.`;
  }
  const template = saveOutOfServiceNotice(currentOosEmailTemplate());
  const mails = outOfServiceDriverMails(people, {
    ...template,
    usualBus: bus,
    spareBus,
    spares,
    periods,
    covers,
    note,
    asOf: localDateString(new Date()),
  });
  const mailed = new Set(mails.map((mail) => mail.driverName.toLowerCase()));
  const missing = people.filter((person) => !mailed.has(person.driverName.toLowerCase()));
  let downloaded = false;
  for (const mail of mails) {
    const filename = outOfServiceLetterFilename(bus, mails.length > 1 ? mail.driverName : '');
    const opened = openBoardNotice({
      to: mail.to,
      subject: mail.subject,
      body: mail.body,
      filename,
    });
    if (opened === 'eml') downloaded = true;
  }
  const parts = [];
  if (mails.length === 1) {
    const how = downloaded ? `Open ${outOfServiceLetterFilename(bus)} and Outlook shows the letter.` : 'Outlook has the letter.';
    parts.push(`Email for ${mails[0].driverName} is ready. ${how}`);
  } else if (mails.length > 1) {
    const how = downloaded
      ? 'Open each downloaded letter and Outlook shows it.'
      : 'Outlook has a letter for each driver.';
    parts.push(`Emails for ${nameList(mails.map((mail) => mail.driverName))} are ready. ${how}`);
  }
  if (missing.length === 1) {
    parts.push(`Add an email for ${missing[0].driverName} on the Driver Name List before sending that notice.`);
  } else if (missing.length > 1) {
    parts.push(`Add emails for ${nameList(missing.map((person) => person.driverName))} on the Driver Name List before sending those notices.`);
  }
  return parts.join(' ') || `No driver is assigned to bus ${bus}, so no email was opened.`;
}

function spareStatusPhrase(spares, usual) {
  const map = portionSpareMap(spares);
  const out = OOS_PORTIONS.filter((portion) => !busToken(usual) || busToken(map[portion]) !== busToken(usual));
  if (!out.length) return 'It stays in service';
  const same = out.every((portion) => busToken(map[portion]) === busToken(map[out[0]]));
  const covered = same ? (map[out[0]] ? `Spare ${map[out[0]]} covers it` : 'No spare is assigned') : '';
  if (out.length === OOS_PORTIONS.length) {
    if (same) return covered;
    return OOS_PORTIONS.map((portion) => (map[portion] ? `${portion} spare ${map[portion]}` : `${portion} has no spare`)).join(', ');
  }
  const bits = out.map((portion) => (map[portion] ? `${portion} spare ${map[portion]}` : `${portion} has no spare`));
  const rest = OOS_PORTIONS.filter((portion) => !out.includes(portion));
  const stay = rest.length === 1 ? `${rest[0]} stays in service` : `${rest.join(' and ')} stay in service`;
  return `${same ? covered : bits.join(', ')}. ${stay}`;
}

function openLogicAddition(button) {
  const usualBus = button?.dataset.logicBus || '';
  const route = button?.dataset.logicRoute || '';
  const portion = String(button?.dataset.logicPortion || '').toUpperCase();
  const existing = usualBus
    ? outOfService().find((row) => busToken(row.usualBus) === busToken(usualBus))
    : null;
  openOosForm({
    row: existing || null,
    usualBus,
    route,
    portion: OOS_PORTIONS.includes(portion) ? portion : '',
    start: selectedChartDate(),
  });
}

function openOosForm({ row = null, usualBus = '', start = '', route = '', portion = '' } = {}) {
  if (!isBoardBack()) return;
  oosEditId = row?.id || '';
  oosPresetRoute = String(route || '').trim();
  oosForm?.reset();
  const note = document.querySelector('#oos-note');
  if (note) note.value = row?.note || '';
  const periods = periodsForRow(row);
  if (!row && /^\d{4}-\d{2}-\d{2}$/.test(start)) periods[0] = { start, end: 'indefinitely' };
  paintOosPeriods(periods);
  const spares = portionSpareMap(row?.spares);
  if (row && !row.spares) {
    const spare = row.spareBus || '';
    spares.AM = !row.run || row.run === 'AM' ? spare : '';
    spares.MID = !row.run || row.run === 'MID' ? spare : '';
    spares.PM = !row.run || row.run === 'PM' ? spare : '';
  }
  mainFleetCache = null;
  const bus = row?.usualBus || usualBus || '';
  const run = OOS_PORTIONS.includes(portion) ? portion : '';
  const out = row ? outPortionsForRow(row) : run ? [run] : [...OOS_PORTIONS];
  if (run && row && (!spares[run] || busToken(spares[run]) === busToken(bus))) spares[run] = '';
  for (const part of OOS_PORTIONS) {
    if (bus && busToken(spares[part]) === busToken(bus)) spares[part] = '';
  }
  const adding = !row && !String(bus).trim();
  const entry = document.querySelector('#oos-bus-entry');
  if (entry) {
    entry.dataset.open = adding ? 'yes' : '';
    entry.value = '';
  }
  paintOosBus(bus, oosPresetRoute || row?.route || '');
  paintOosWhen(out);
  paintOosPortions(spares);
  paintOosEmailTemplate();
  refreshOosConfirm();
  refreshSpareWarning();
  setNamedStatus(oosFormStatus, '');
  setNamedStatus(document.querySelector('#oos-email-status'), '');
  const title = document.querySelector('#oos-dialog-title');
  if (title) title.textContent = row ? 'Update out of service' : 'Out of Service';
  const back = document.querySelector('#oos-return');
  if (back) back.hidden = !row;
  oosDialog?.showModal();
  const portionButton = run ? document.querySelector(`[data-spare-menu="${run}"] [data-spare-toggle]`) : null;
  if (portionButton) portionButton.focus();
  else if (adding) document.querySelector('#oos-bus-entry')?.focus();
  else document.querySelector('#oos-spare-all-button')?.focus();
}

function openOosEditor(id) {
  const row = outOfService().find((item) => item.id === id);
  if (!row) return;
  openOosForm({ row });
}

document.querySelector('#oos-add')?.addEventListener('click', () => openOosForm());
document.querySelector('#oos-chart-add')?.addEventListener('click', () => openOosForm({ start: selectedChartDate() }));

document.querySelector('#oos-bus-entry')?.addEventListener('input', (event) => {
  paintOosBus(event.target.value);
  refreshOosConfirm();
});

document.querySelector('#oos-cancel')?.addEventListener('click', () => oosDialog?.close());
document.querySelector('#oos-return')?.addEventListener('click', () => {
  if (!oosEditId) return;
  const bus = document.querySelector('#oos-usual')?.value.trim() || 'That bus';
  commitOutOfService(removeOutOfService(outOfService(), oosEditId));
  oosEditId = '';
  oosDialog?.close();
  setOosStatus(`${bus} is back in service.`);
});
document.querySelector('#oos-back')?.addEventListener('click', () => oosDialog?.close());

document.querySelector('#oos-period-add')?.addEventListener('click', () => {
  paintOosPeriods([...readOosPeriods(), { start: boardDate(), end: 'indefinitely' }]);
  paintOosPortions();
});

oosForm?.addEventListener('click', (event) => {
  const info = event.target.closest('[data-spare-info]');
  if (info) {
    const option = info.closest('.board-spare-option');
    const detail = option?.querySelector('.board-spare-detail');
    const wasHidden = !detail || detail.hidden;
    for (const other of document.querySelectorAll('.board-spare-detail')) other.hidden = true;
    for (const other of document.querySelectorAll('[data-spare-info]')) other.setAttribute('aria-expanded', 'false');
    if (detail && wasHidden) {
      detail.hidden = false;
      info.setAttribute('aria-expanded', 'true');
      detail.scrollIntoView({ block: 'nearest' });
    }
    return;
  }
  const pick = event.target.closest('[data-spare-pick]');
  if (pick) {
    chooseSpare(pick.closest('[data-spare-menu]')?.dataset.spareMenu, pick.dataset.sparePick || '');
    return;
  }
  const toggle = event.target.closest('[data-spare-toggle]');
  if (toggle) {
    const menu = toggle.closest('.board-spare-menu');
    const willOpen = menu?.querySelector('.board-spare-menu-panel')?.hidden !== false;
    closeSpareMenus();
    if (willOpen && menu) openSpareMenu(menu);
    return;
  }
  const periodRemove = event.target.closest('[data-oos-period-remove]');
  if (periodRemove) {
    const rows = [...document.querySelectorAll('#oos-period-list .board-oos-period')];
    const index = rows.indexOf(periodRemove.closest('.board-oos-period'));
    paintOosPeriods(readOosPeriods().filter((_, item) => item !== index));
    paintOosPortions();
    return;
  }
  if (!event.target.closest('.board-spare-menu')) closeSpareMenus();
});

oosForm?.addEventListener('change', (event) => {
  if (event.target?.dataset?.oosOut) {
    const part = event.target.dataset.oosOut;
    if (event.target.checked) {
      const all = document.querySelector('#oos-spare-all')?.value || '';
      const input = document.querySelector(`#oos-spare-${String(part).toLowerCase()}`);
      if (input && !input.value && all && all !== '__mixed__') input.value = all;
    }
    paintOosWhen(readOosOutPortions());
    paintOosPortions();
    refreshOosConfirm();
    refreshSpareWarning();
    return;
  }
  if (event.target?.dataset?.oosDay) return;
  if (event.target?.closest('#oos-period-list')) {
    paintOosPortions();
    refreshOosRecordButton();
    return;
  }
  if (event.target?.id === 'oos-spare-all') {
    if (event.target.value !== '__mixed__') {
      const value = event.target.value;
      const active = readOosOutPortions();
      const targets = active.length ? active : OOS_PORTIONS;
      for (const part of targets) {
        const input = document.querySelector(`#oos-spare-${part.toLowerCase()}`);
        if (input) input.value = value;
      }
    }
    paintOosPortions();
    refreshOosConfirm();
    refreshSpareWarning();
    return;
  }
  if (!event.target?.dataset?.oosPortion) return;
  paintOosPortions();
  refreshOosConfirm();
  refreshSpareWarning();
});

oosForm?.addEventListener('scroll', () => closeSpareMenus());

oosDialog?.addEventListener('click', (event) => {
  if (event.target.closest('.board-spare-menu')) return;
  closeSpareMenus();
});

oosDialog?.addEventListener('cancel', (event) => {
  if (!document.querySelector('.board-spare-menu.is-open')) return;
  event.preventDefault();
  closeSpareMenus();
});

oosForm?.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  if (event.target.id === 'oos-bus-entry') {
    event.preventDefault();
    document.querySelector('#oos-spare-all-button')?.focus();
    return;
  }
  if (event.target.closest('button, textarea, #oos-email-template')) return;
  event.preventDefault();
  oosForm.requestSubmit();
});

document.querySelector('#oos-note')?.addEventListener('input', () => {
  if (!document.querySelector('#oos-dialog')?.open) return;
  paintOosEmailPreview();
});

document.querySelector('#oos-email-save')?.addEventListener('click', () => {
  saveOutOfServiceNotice(currentOosEmailTemplate());
  setNamedStatus(document.querySelector('#oos-email-status'), 'Out of service email saved.');
});

document.querySelector('#oos-email-reset')?.addEventListener('click', () => {
  paintOosEmailTemplate({ subject: DEFAULT_OOS_NOTICE_SUBJECT, body: DEFAULT_OOS_NOTICE_BODY });
  setNamedStatus(document.querySelector('#oos-email-status'), '');
});

oosForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!isBoardBack()) return;
  const usualBus = document.querySelector('#oos-usual')?.value || '';
  if (!usualBus.trim()) {
    const adding = document.querySelector('#oos-bus-entry')?.dataset.open === 'yes';
    setNamedStatus(oosFormStatus, adding ? 'Enter a bus number.' : 'Choose a bus from the key rack.');
    if (adding) document.querySelector('#oos-bus-entry')?.focus();
    return;
  }
  const out = readOosOutPortions();
  if (!out.length) {
    setNamedStatus(oosFormStatus, 'Choose morning, midday, or afternoon.');
    document.querySelector('[data-oos-out="MID"]')?.focus();
    return;
  }
  const periods = normalizeOutOfServicePeriods(readOosPeriods());
  const periodError = oosPeriodError(readOosPeriods());
  if (periodError || !periods.length) {
    setNamedStatus(oosFormStatus, periodError || 'Pick a start date.');
    return;
  }
  const spares = sparesToSave(usualBus);
  const match = usualBusContext(usualBus);
  const note = document.querySelector('#oos-note')?.value || '';
  const emailDriver = oosForm.querySelector('input[name="oos-email"]:checked')?.value === 'yes';
  const textDriver = oosForm.querySelector('input[name="oos-text"]:checked')?.value !== 'no';
  refreshSpareWarning();
  const warnings = oosSpareWarning && !oosSpareWarning.hidden ? oosSpareWarning.textContent : '';
  try {
    commitOutOfService(
      addOutOfService(outOfService(), {
        route: oosPresetRoute || match.route,
        usualBus,
        spares,
        periods,
        note,
        replaceId: oosEditId,
      })
    );
    const mailed = emailDriver
      ? ` ${emailOutOfServiceDriver({ usualBus, spares, periods, route: oosPresetRoute || match.route, note })}`
      : '';
    const texted = textDriver ? await queueOutOfServiceText(usualBus) : '';
    oosForm.reset();
    oosDialog?.close();
    const length = periods.map(outOfServicePeriodLabel).join(', ');
    const warning = warnings ? ` ${warnings}` : '';
    setOosStatus(`Bus ${usualBus.trim()} is on the board. ${spareStatusPhrase(spares, usualBus)} ${length}.${warning}${texted}${mailed}`);
  } catch (error) {
    setNamedStatus(oosFormStatus, error.message);
  }
});

function openSpareLists() {
  if (!isBoardBack()) return;
  paintSpareLists();
  setNamedStatus(document.querySelector('#spare-lists-status'), '');
  spareListsDialog?.showModal();
  document.querySelector('#spare-lists-title')?.focus();
}

document.querySelector('#spare-lists-open')?.addEventListener('click', openSpareLists);
document.querySelector('#spare-lists-close')?.addEventListener('click', () => spareListsDialog?.close());

spareListsForm?.addEventListener('submit', (event) => event.preventDefault());

spareListsForm?.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && event.target.closest('.board-spare-edit')) event.preventDefault();
});

spareListsForm?.addEventListener('click', (event) => {
  const add = event.target.closest('[data-spare-add]');
  if (add) {
    const pools = readSpareEditor();
    const pool = add.dataset.spareAdd === 'reg' ? 'reg' : 'sped';
    pools[pool] = [...pools[pool], { bus: '', kind: '' }];
    writeSparePools(pools);
    paintSpareLists();
    paintOosManager(true);
    if (oosDialog?.open) syncOpenSpareMenus();
    document.querySelector(`#spare-list-${pool} .board-spare-edit:last-of-type [data-spare-field="bus"]`)?.focus();
    return;
  }
  const remove = event.target.closest('[data-spare-remove]');
  if (!remove) return;
  const row = remove.closest('.board-spare-edit');
  const pool = row?.parentElement?.id === 'spare-list-reg' ? 'reg' : 'sped';
  const pools = readSpareEditor();
  const index = [...(row?.parentElement?.querySelectorAll('.board-spare-edit') || [])].indexOf(row);
  pools[pool] = pools[pool].filter((_, item) => item !== index);
  writeSparePools(pools);
  paintSpareLists();
  paintOosManager(true);
  if (oosDialog?.open) syncOpenSpareMenus();
});

spareListsForm?.addEventListener('input', (event) => {
  if (!event.target?.dataset?.spareField) return;
  writeSparePools(readSpareEditor());
  paintOosManager(true);
  if (oosDialog?.open) syncOpenSpareMenus();
});

function onDriverContacted(event) {
  if (!isBoardBack()) return;
  const box = event.target.closest?.('[data-absence-contacted]');
  if (!box || box.disabled) return;
  writeJson(ABSENCE_KEY, setDriverContacted(absences(), box.dataset.absenceContacted, box.checked));
  paintBoard();
}

function onAbsenceAttempt(event) {
  if (!isBoardBack()) return;
  const button = event.target.closest?.('[data-attempt-step]');
  if (!button || button.disabled) return;
  const id = button.dataset.absenceAttempts;
  const step = Number(button.dataset.attemptStep) || 0;
  const current = absences().find((item) => item.id === id);
  writeJson(ABSENCE_KEY, setAbsenceAttempts(absences(), id, absenceAttempts(current) + step));
  paintBoard();
}

absentList?.addEventListener('change', onDriverContacted);
absentList?.addEventListener('click', onAbsenceAttempt);
document.querySelector('#absent-editor')?.addEventListener('change', onDriverContacted);
document.querySelector('#absent-editor')?.addEventListener('click', onAbsenceAttempt);

document.querySelector('#absent-edit-open')?.addEventListener('click', () => openBoardEditor('student'));
document.querySelector('#note-edit-open')?.addEventListener('click', () => openBoardEditor('note'));

document.querySelector('#absent-editor-close')?.addEventListener('click', () => {
  const editor = document.querySelector('#absent-editor');
  if (editor) editor.hidden = true;
});

document.querySelector('#absent-editor')?.addEventListener('click', async (event) => {
  if (!isBoardBack()) return;
  const edit = event.target.closest('[data-absence-edit]');
  if (edit) {
    openAbsenceEditor(edit.dataset.absenceEdit);
    return;
  }
  const button = event.target.closest('[data-absence-delete]');
  if (!button) return;
  const existing = absences().find((item) => item.id === button.dataset.absenceDelete);
  const studentId = Number(existing?.studentId) || 0;
  if (!button.dataset.absencePortion) {
    writeJson(ABSENCE_KEY, removeAbsence(absences(), button.dataset.absenceDelete));
  } else {
    if (!existing) return;
    writeJson(
      ABSENCE_KEY,
      removeAbsencePortion(absences(), {
        name: existing.name,
        route: existing.route,
        portion: button.dataset.absencePortion,
        kind: existing.kind,
      })
    );
  }
  pruneAbsenceReminders();
  paintBoard();
  if (!studentId || absenceKind(existing?.kind) === 'note') return;
  const sentence = await reportWayfinderAbsence([studentId]);
  if (sentence) setNamedStatus(document.querySelector('#absent-text-status'), sentence);
});

window.addEventListener('storage', (event) => {
  if (event.key === ALERT_KEY && document.activeElement?.closest('#dark-bus-config-form') == null) fillSettingsForm();
  if (event.key === STUDENT_ALERT_KEY && document.activeElement?.closest('#student-check-config-form') == null) fillStudentForm();
  if (event.key === AVAILABLE_KEY && document.activeElement?.closest('#available-settings-form') == null) fillAvailableSettings();
  if (event.key === HALLWAY_DISPLAY_KEY && document.activeElement?.closest('#hallway-display-form') == null) {
    fillHallwayDisplayForm();
  }
  if (event.key === ADMIN_NOTES_KEY && document.querySelector('#admin-notes-dialog')?.open) paintAdminNotes();
  if ([ROSTER_KEY, ABSENCE_KEY, RUNS_KEY, OOS_KEY, PAIRING_KEY, ROUTE_BUS_KEY, USUAL_KEY, ALERT_KEY, ACK_KEY, ALERTED_KEY, POWER_ON_KEY, SCHOOL_VISIT_KEY, YARD_RETURN_KEY, STUDENT_ALERT_KEY, STUDENT_ACK_KEY, STUDENT_DONE_KEY, STUDENT_VISIT_KEY, STUDENT_DEPART_KEY, STUDENT_RETURN_KEY, STORAGE_KEY, HALLWAY_DISPLAY_KEY, ANNOUNCEMENTS_KEY, ANNOUNCEMENT_TYPES_KEY, AVAILABLE_KEY].includes(event.key)) {
    paintBoard();
  }
});

document.addEventListener('pointerdown', () => {
  const ctx = playAlertSound.ctx;
  if (ctx?.state === 'suspended') ctx.resume().catch(() => {});
});

const HALLWAY_EXAMPLE_NAMES = new Set([
  'Owen Price',
  'Lila Nguyen',
  'Samir Patel',
  'Elena Brooks',
  'Nora Blake',
  'Theo Ward',
  'Priya Shah',
  'Caleb Ortiz',
  'June Park',
  'Maya Chen',
  'Jonah Hale',
  'Miles Grant',
  'Aisha Rahman',
  'Ben Cho',
  'Clara Voss',
  'Diego Alvarez',
  'Hannah Brooks',
  'Felix Meyer',
  'Gate code is on the clipboard.',
]);

function previousHallwayExamples(rows, out) {
  const names = (rows || []).map((row) => row?.name);
  return (
    names.length > 0 &&
    names.every((name) => HALLWAY_EXAMPLE_NAMES.has(name)) &&
    (out || []).length === 1 &&
    String(out[0]?.route || '') === '15' &&
    String(out[0]?.note || '').startsWith('Example:')
  );
}

function seedHallwayExamples() {
  const stored = localStorage.getItem(HALLWAY_EXAMPLE_KEY);
  if (stored === HALLWAY_EXAMPLE_VERSION) return;
  const currentAbsences = absences();
  const currentOut = outOfService();
  const empty = !currentAbsences.length && !currentOut.length;
  const replaceExamples = ['1', '2', '3', '4'].includes(stored) && previousHallwayExamples(currentAbsences, currentOut);
  localStorage.setItem(HALLWAY_EXAMPLE_KEY, HALLWAY_EXAMPLE_VERSION);
  if (!empty && !replaceExamples) return;
  const sample = hallwayExamples(boardDate());
  writeJson(ABSENCE_KEY, sample.absences);
  writeJson(OOS_KEY, sample.outOfService);
}

window.addEventListener('popstate', () => {
  boardHistoryDepth = Math.max(0, boardHistoryDepth - 1);
  if (isDarkBusPath()) {
    openDarkPage(false);
  } else if (isStudentCheckPath()) {
    openStudentPage(false);
  } else {
    if (darkPage && !darkPage.hidden) closeDarkPage(false);
    if (studentPage && !studentPage.hidden) closeStudentPage(false);
  }
  refreshDarkBus();
  refreshStudentCheck();
});

function setDriverScreenStatus(message, isError = false) {
  const node = document.querySelector('#board-driver-screen-status');
  if (!node) return;
  node.hidden = !message;
  node.textContent = message || '';
  node.classList.toggle('is-error', Boolean(message) && isError);
}

function placeDriverWindow(win, screen) {
  if (!win || win.closed) return;
  const bounds = timeclockWindowBounds(screen);
  if (bounds) {
    try {
      win.moveTo(bounds.left, bounds.top);
      win.resizeTo(bounds.width, bounds.height);
    } catch {
      // The browser can refuse to move a window until it allows screen placement.
    }
  }
  try {
    win.focus();
  } catch {
    // The window is open. The person can move it from here.
  }
}

function openDriverPopup(screen) {
  if (driverWindowRef && !driverWindowRef.closed) {
    placeDriverWindow(driverWindowRef, screen);
    return driverWindowRef;
  }
  const opened = window.open(BOARD_FRONT_PATH, DRIVER_WINDOW_NAME, timeclockWindowFeatures(screen));
  if (!opened) return null;
  driverWindowRef = opened;
  try {
    const path = cleanPath(opened.location.pathname);
    if (opened.location.href === 'about:blank' || path !== BOARD_FRONT_PATH) {
      opened.location.href = BOARD_FRONT_PATH;
    }
  } catch {
    // The named window is already open. Focusing it is enough.
  }
  placeDriverWindow(opened, screen);
  return opened;
}

function showDriverOnExternal() {
  setDriverScreenStatus('');
  const alreadyOpen = Boolean(driverWindowRef && !driverWindowRef.closed);
  const opened = openDriverPopup(null);
  if (!opened) {
    setDriverScreenStatus('Allow pop-up windows for this site, then try again.', true);
    return;
  }
  void placeBoardDriverOnExternal(opened, alreadyOpen);
}

async function placeBoardDriverOnExternal(opened, alreadyOpen) {
  const keepHere = (message) => {
    setDriverScreenStatus(message);
  };
  const giveUp = (message) => {
    if (!alreadyOpen && opened && !opened.closed) {
      opened.close();
      driverWindowRef = null;
    }
    setDriverScreenStatus(message, true);
  };
  if (window.screen?.isExtended === false) {
    giveUp(
      'This computer is using one screen. Connect the external monitor, set it to extend this desktop, then try again.'
    );
    return;
  }
  if (typeof window.getScreenDetails !== 'function') {
    keepHere('The hallway screen opened in a window. Drag it onto the external monitor.');
    return;
  }
  let details;
  try {
    details = await window.getScreenDetails();
  } catch {
    keepHere('The hallway screen opened in a window. Drag it onto the external monitor.');
    return;
  }
  const screen = externalTimeclockScreens(details)[0] || null;
  if (!screen) {
    giveUp('No external monitor is connected. Connect it, set the desktop to extend, then try again.');
    return;
  }
  placeDriverWindow(opened, screen);
  const where = timeclockScreenLabel(screen);
  setDriverScreenStatus(
    where ? `The hallway screen is open on ${where}.` : 'The hallway screen is open on the external monitor.'
  );
}

function showDriverTab() {
  const opened = window.open(BOARD_FRONT_PATH, 'board-front-tab');
  if (!opened) {
    setDriverScreenStatus('Allow pop-up windows for this site, then try again.', true);
    return;
  }
  opened.focus();
  setDriverScreenStatus('The hallway screen is open in a new tab.');
}

document.querySelector('#board-show-driver')?.addEventListener('click', () => {
  if (!isBoardBack()) return;
  showDriverOnExternal();
});

document.querySelector('#board-show-driver-tab')?.addEventListener('click', () => {
  if (!isBoardBack()) return;
  showDriverTab();
});

if (!isBoardBack()) {
  if (absentList && typeof ResizeObserver !== 'undefined') {
    const notesBox = new ResizeObserver(() => {
      const box = driverNoteBoxSize();
      if (box.width === driverNoteBox.width && box.height === driverNoteBox.height) {
        fitDriverNotes();
        return;
      }
      paintBoard();
    });
    notesBox.observe(absentList);
  }
}

if (!boardSample) {
  migratePairings();
  seedHallwayExamples();
}
fillSettingsForm();
fillStudentForm();
document.title = boardTabTitle();
if (isDarkBusPath()) {
  openDarkPage(false);
} else if (isStudentCheckPath()) {
  openStudentPage(false);
} else {
  openBoardTool(boardToolName());
}
let boardTrips = [];

async function loadBoardTrips() {
  if (boardSample) return;
  try {
    const response = await fetch('/api/the-board/trips');
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !Array.isArray(data.trips)) {
      if (needsWayfinderSignIn(data.error)) noticeWayfinderSignedOut();
      return;
    }
    noteWayfinderReady();
    boardTripsLoaded = true;
    boardTrips = data.trips;
    mainFleetCache = null;
    paintBoard();
  } catch {
    // The Time Changes windows stay in place until Routefinder answers.
  }
}

const OFFICE_LAYOUT_KEY = 'the-board-office-layout';
const OFFICE_PANE_FIELDS = [
  ['absent', '.the-board-absent', 'Absent Students'],
  ['notes', '.the-board-notes', 'Route-specific notes for the Hallway Board'],
  ['announcements', '.the-board-announcements', 'Announcements for the Hallway Board'],
  ['available', '.the-board-clear', 'Available Drivers (Currently available for make-up work)'],
];
const OFFICE_TOOL_FIELDS = [
  ['hallway', '#hallway-display-open'],
  ['oos', '#oos-open'],
  ['dark', '#dark-bus-open'],
  ['student', '#student-check-open'],
];

function addTileGrip(pane, id) {
  if (!pane || pane.querySelector('.board-tile-grip')) return;
  const name = pane.querySelector('.board-tile-name')?.textContent?.trim() || id;
  const handle = document.createElement('span');
  handle.className = 'board-tile-grip';
  handle.dataset.paneDrag = id;
  handle.title = 'Drag to move this tile';
  if (pane.tagName === 'BUTTON') handle.setAttribute('aria-hidden', 'true');
  else handle.setAttribute('aria-label', `Drag the ${name} tile`);
  handle.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></svg><span>Drag</span>';
  pane.appendChild(handle);
}

function mountOfficeWindows() {
  if (!isBoardBack()) return;
  const canvas = document.querySelector('.the-board-columns');
  if (!canvas) return;
  const panes = {};
  for (const [id, selector] of OFFICE_PANE_FIELDS) {
    const pane = document.querySelector(selector);
    if (pane) panes[id] = pane;
  }
  for (const [id, selector] of OFFICE_TOOL_FIELDS) {
    const pane = document.querySelector(selector);
    if (pane) panes[id] = pane;
  }
  if (!OFFICE_TILE_IDS.every((id) => panes[id])) return;

  const popIcon =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M18 13v6a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6"/></svg>';
  for (const [id, , label] of OFFICE_PANE_FIELDS) {
    const pane = panes[id];
    pane.classList.add('board-pane');
    pane.dataset.pane = id;
    const head = pane.querySelector('.board-absent-head');
    if (head && !head.querySelector('[data-pane-pop]')) {
      head.dataset.paneDrag = id;
      const heading = head.querySelector('h2');
      if (heading && !heading.querySelector('.board-pane-grip')) {
        heading.title = 'Drag to move this tile';
        const grip = document.createElement('span');
        grip.className = 'board-pane-grip';
        grip.setAttribute('aria-hidden', 'true');
        grip.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="9" cy="7" r="1.35"/><circle cx="15" cy="7" r="1.35"/><circle cx="9" cy="12" r="1.35"/><circle cx="15" cy="12" r="1.35"/><circle cx="9" cy="17" r="1.35"/><circle cx="15" cy="17" r="1.35"/></svg>';
        heading.prepend(grip);
      }
      const pop = document.createElement('button');
      pop.type = 'button';
      pop.className = 'board-pane-pop';
      pop.dataset.panePop = id;
      pop.title = 'Open in a new tab';
      pop.setAttribute('aria-label', `Open ${label} in a new tab`);
      pop.innerHTML = popIcon;
      head.appendChild(pop);
    }
  }
  for (const [id] of OFFICE_TOOL_FIELDS) {
    const pane = panes[id];
    pane.classList.add('board-pane', 'board-tool-tile');
    pane.dataset.pane = id;
    pane.dataset.tileOpen = id;
  }
  for (const id of OFFICE_TILE_IDS) addTileGrip(panes[id], id);

  canvas.addEventListener('click', (event) => {
    const pop = event.target.closest('[data-pane-pop]');
    if (!pop) return;
    event.preventDefault();
    openTileTab(pop.dataset.panePop);
  });

  const focus = officePaneFocus(location.search);
  if (focus) {
    document.body.classList.add('is-office-pane');
    for (const id of OFFICE_TILE_IDS) {
      if (id !== focus) panes[id].hidden = true;
    }
    document.body.classList.remove('is-board-pending');
    return;
  }

  let order = readOfficeTileOrder();
  let boxes = {};
  let stack = 2;
  let drag = null;

  function readOfficeTileOrder() {
    const saved = readJson(OFFICE_LAYOUT_KEY, null);
    if (!saved || typeof saved !== 'object' || Array.isArray(saved) || 'home' in saved) {
      if (saved) localStorage.removeItem(OFFICE_LAYOUT_KEY);
      return [...OFFICE_TILE_IDS];
    }
    if (Array.isArray(saved.order)) return normalizeOfficeTileOrder(saved.order);
    const layoutReady = OFFICE_TILE_IDS.every((id) => {
      const part = saved[id];
      return part && Number.isFinite(Number(part.x)) && Number.isFinite(Number(part.y));
    });
    if (!layoutReady) {
      localStorage.removeItem(OFFICE_LAYOUT_KEY);
      return [...OFFICE_TILE_IDS];
    }
    return officeTileOrderFromFractions(saved);
  }

  function canvasBox() {
    const rect = canvas.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  }

  function placeAll() {
    const { width, height } = canvasBox();
    if (width < 40 || height < 40) return false;
    boxes = layoutOfficeTiles(order, width, height);
    for (const id of OFFICE_TILE_IDS) {
      const box = boxes[id];
      const pane = panes[id];
      pane.style.left = `${box.x}px`;
      pane.style.top = `${box.y}px`;
      pane.style.width = `${box.w}px`;
      pane.style.height = `${box.h}px`;
    }
    document.body.classList.remove('is-board-pending');
    return true;
  }

  function raise(pane) {
    stack += 1;
    pane.style.zIndex = String(stack);
  }

  function remember() {
    writeJson(OFFICE_LAYOUT_KEY, { order });
  }

  function settleDrag(clientX, clientY) {
    const { width, height } = canvasBox();
    const dx = clientX - drag.x;
    const dy = clientY - drag.y;
    const cx = drag.origin.x + dx + drag.origin.w / 2;
    const cy = drag.origin.y + dy + drag.origin.h / 2;
    const next = moveOfficeTile(order, drag.id, officeTileIndexAt(cx, cy, width, height, order.length));
    if (next.every((id, index) => id === order[index])) return;
    order = next;
    placeAll();
  }

  let swallowClick = false;
  canvas.addEventListener(
    'click',
    (event) => {
      if (swallowClick) {
        swallowClick = false;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (document.body.classList.contains('is-office-pane')) return;
      if (event.target.closest('.board-tile-grip')) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.target.closest('a.board-tile-open')) {
        event.stopPropagation();
        return;
      }
      const tile = event.target.closest('[data-tile-open]');
      if (!tile || !canvas.contains(tile)) return;
      // Stop the tile's own click handler. That handler used to open the tool
      // on this page, and window.open's null return let it run after the new tab.
      event.preventDefault();
      event.stopPropagation();
      openTileTab(tile.dataset.tileOpen);
    },
    true
  );

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const handle = event.target.closest('.board-tile-grip');
    if (!handle || !canvas.contains(handle)) return;
    const id = handle.dataset.paneDrag;
    if (!id || !boxes[id]) return;
    event.preventDefault();
    const pane = panes[id];
    raise(pane);
    drag = {
      id,
      mode: 'arm',
      tool: true,
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      origin: { ...boxes[id] },
    };
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (drag.mode === 'arm') {
      if (Math.hypot(dx, dy) < 6) return;
      drag.mode = 'move';
      panes[drag.id].classList.add('is-dragging');
      canvas.setPointerCapture?.(event.pointerId);
    }
    settleDrag(event.clientX, event.clientY);
  });

  const endDrag = (event) => {
    if (!drag) return;
    if (event && event.pointerId !== drag.pointer && event.type === 'pointermove') return;
    let movedTile = false;
    if (event) {
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (Math.hypot(dx, dy) >= 6) {
        settleDrag(event.clientX, event.clientY);
        movedTile = true;
      }
    }
    const tool = drag.tool;
    panes[drag.id].classList.remove('is-dragging', 'is-resizing');
    drag = null;
    if (!movedTile) return;
    if (tool) swallowClick = true;
    remember();
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  placeAll();
  if (typeof ResizeObserver !== 'undefined') {
    const watcher = new ResizeObserver(() => {
      if (drag) return;
      placeAll();
    });
    watcher.observe(canvas);
  }
}

function installSamplePreview() {
  if (!samplePreview) return;
  busZones = radioPreview ? [...samplePreview.zones, ...radioPreview.zones] : samplePreview.zones;
  studentInspections = samplePreview.inspections;
  for (const run of samplePreview.runs) {
    const key = powerBusKey(run.bus);
    if (key) powerKnownBuses.add(key);
  }
  for (const bus of ['29', '38', '40']) powerKnownBuses.add(bus);
  const banner = document.createElement('p');
  banner.className = 'board-sample-banner';
  banner.textContent = radioSandbox
    ? 'Radio queue sandbox. These students are made up. A row names the last school before this student\'s segment, and moves up when the bus arrives there.'
    : 'Example data. Wayfinder is not signed in.';
  document.querySelector('.the-board-brand div')?.append(banner);
  const opener = document.querySelector('#routefinder-open');
  if (opener) {
    opener.disabled = true;
    opener.title = 'Example preview. Wayfinder stays signed out.';
  }
  const who = document.querySelector('#routefinder-name');
  if (who) who.textContent = 'Examples';
  const hallway = document.querySelector('a.board-tile-open');
  if (hallway) hallway.href = '/the-board?sample=1';
}

installSamplePreview();
mountOfficeWindows();
if (
  !isBoardBack() ||
  document.body.classList.contains('is-office-pane') ||
  document.body.classList.contains('is-dark-open') ||
  document.body.classList.contains('is-student-open') ||
  document.querySelector('#oos-manager')?.hidden === false
) {
  document.body.classList.remove('is-board-pending');
}
paintBoard();
loadBoardTrips();
if (isBoardBack()) loadRoutefinder();
syncSubstitutionsIfDue();
loadBusZones();
loadPowerEvents();
loadInspections();
let zoneTimer = 0;
let zoneWatch = false;
function scheduleZonePoll() {
  const watch = absenceNeedsCloseWatch();
  if (zoneTimer && watch === zoneWatch) return;
  const closingIn = watch && !zoneWatch;
  zoneWatch = watch;
  window.clearInterval(zoneTimer);
  zoneTimer = window.setInterval(() => {
    paintBoard();
    loadBusZones(zoneWatch);
    scheduleZonePoll();
  }, watch ? 5_000 : 30_000);
  if (closingIn) loadBusZones(true);
}
scheduleZonePoll();
setInterval(loadPowerEvents, 60 * 1000);
setInterval(loadInspections, 5 * 60 * 1000);
setInterval(loadBoardTrips, 5 * 60 * 1000);
setInterval(() => {
  paintClock();
  refreshDarkBus();
  refreshStudentCheck();
  syncSubstitutionsIfDue();
  refreshOosHooksForClock();
  releaseDueAbsenceTexts();
  scheduleZonePoll();
}, 1000);

let hallwaySecretCache = '';
let hallwayPublishTimer = 0;

function hallwayPublishKeys() {
  return new Set([
    ABSENCE_KEY,
    OOS_KEY,
    ANNOUNCEMENTS_KEY,
    ANNOUNCEMENT_TYPES_KEY,
    ROUTE_BUS_KEY,
    SPARE_POOL_KEY,
  ]);
}

async function hallwayPublishSecret() {
  if (hallwaySecretCache) return hallwaySecretCache;
  try {
    const response = await fetch('/hallway-config.json', { cache: 'no-store' });
    const data = response.ok ? await response.json() : {};
    const secret = String(data?.secret || '');
    if (secret) hallwaySecretCache = secret;
    return secret;
  } catch {
    return '';
  }
}

function scheduleHallwayPublish() {
  if (sampleMemory) return;
  window.clearTimeout(hallwayPublishTimer);
  hallwayPublishTimer = window.setTimeout(() => {
    void publishHallwaySnapshot();
  }, 1000);
}

async function publishHallwaySnapshot() {
  if (sampleMemory) return;
  try {
    const secret = await hallwayPublishSecret();
    if (!secret) return;
    const today = boardDate(new Date());
    const snapshot = buildHallwaySnapshot({
      date: today,
      absences: absencesForDate(absences(), today),
      outOfService: outOfService(),
      assignments: plannedRouteRuns(),
      announcements: announcementRows(),
      announcementTypes: announcementTypeRows(),
      sparePools: sparePools(),
      routes: routeCatalog(),
    });
    await fetch('/api/the-board/hallway', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-hallway-secret': secret },
      body: JSON.stringify(snapshot),
    });
  } catch {
    // The office board keeps working when the phone link is down.
  }
}

if (!sampleMemory) {
  scheduleHallwayPublish();
  setInterval(() => {
    void publishHallwaySnapshot();
  }, 60 * 1000);
}
