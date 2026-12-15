import dotenv from 'dotenv';
import express from 'express';
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { buildDriverPacket, packetPdfBasename } from './driverPacket.js';
import { summaryPdfBasename } from './monthlyTimeSummary.js';
import { mathPdfBasename } from './summaryMath.js';
import {
  chromeExecutable,
  isEmailAddress,
  mailBatchScript,
  mailDraftScript,
  openMailDraft,
  writeGuidePdf,
} from './guideMail.js';
import {
  normalizeOutlookMeetings,
  outlookAutomationSupported,
  outlookPayrollMeetingScript,
  runOutlookPowerShell,
} from './outlookMeetings.js';
import {
  ROUTE_DATA_FILE_BASE,
  payrollWorkbookFilename,
  stampedWorkbookFilename,
  workbookTitleFromFilename,
} from './downloadName.js';
import { buildPayrollWorkbook, rowsFromPayrollWorkbook } from './payrollTimes.js';
import { buildRouteWorkbook, stateFromRouteWorkbook } from './routeWorkbook.js';
import { handleTimesheetAudit, handleTimesheetExtract } from './timesheetExtract.js';
import { clockShareOrigin } from './clockShare.js';
import { createNoteShare } from './noteShare.js';
import {
  createTimesheetCaptureShare,
  normalizeCaptureSide,
} from './timesheetCaptureShare.js';
import { parseMultipartPhoto } from './multipartPhoto.js';
import extraWorkRouter from '../../src/routes/extraWorkRouter.js';
import { startDailyAwardClock } from '../../src/logic/dailyWorkClock.js';
import { currentBusZones, inspectionsToday, powerEventsForBuses, powerHistoryForBus } from './zonarBoard.js';
import {
  boardSubstitutions,
  boardTrips,
  checkLogin,
  clearTripCache,
  endSession,
  parentForStudent,
  searchByAddress,
  searchByParent,
  searchByPhone,
  searchStudents,
  studentRoutes,
  syncAbsenceRequirements,
  syncBoardSubstitutions,
  updateContactPhone,
  useRoutefinderLogin,
} from './routefinderBoard.js';
import { replyToStopfinderThread, studentStopfinderMessages } from './stopfinderMessages.js';
import { activeLogin, clearLogin, publicLogin, saveLogin } from './routefinderLogin.js';
import { needsWayfinderSignIn } from './routefinderLoginStatus.js';
import { routefinderAccount } from './routefinderSession.js';
import { TRANSPORTATION_STAFF } from './staffDirectory.js';
import { readRouteTextOptIns, saveRouteTextOptIn } from './routeTextStore.js';
import { hallwayCors, hallwayRead, hallwayRemoveAlert, hallwaySaveAlert, hallwayWrite } from './hallwayApi.js';
import { fileHallwayStore } from './hallwayFileStore.js';
import { sendWebPush } from './webPush.js';
import { getAppDataDir } from '../../src/config.js';
import { registerDriverHabits } from './driverHabitsHttp.js';
import { registerLateRoutes } from './lateRoutesHttp.js';
import { registerFieldTrip } from './fieldTripHttp.js';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '../dist');
const publicDir = path.resolve(__dirname, '../../public');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
useRoutefinderLogin(activeLogin);

const PORT = Number(process.env.OFFICE_PORT || process.env.PORT) || 3847;

/**
 * @param {string} body
 */
function mentionGuide(body) {
  const text = String(body ?? '');
  if (/bus driver's guide/i.test(text)) return text;
  return `${text.replace(/\s*$/, '')}\n\nThe bus driver's guide to clock hours is also attached.\n`;
}

const app = express();
const timesheetCapture = createTimesheetCaptureShare();

app.post('/api/timesheet-extract', express.json({ limit: '32mb' }), (req, res) => {
  handleTimesheetExtract(req, res).catch((error) => {
    if (res.headersSent) return;
    res.status(500).json({ error: error.message || 'Could not read that time card.' });
  });
});
app.post('/api/timesheet-audit', express.json({ limit: '32mb' }), (req, res) => {
  handleTimesheetAudit(req, res).catch((error) => {
    if (res.headersSent) return;
    res.status(500).json({ error: error.message || 'Could not audit that time card.' });
  });
});

// Phone capture photos are larger than the default JSON limit.
app.post('/api/timesheet-capture', (_req, res) => {
  res.json(timesheetCapture.open());
});
app.get('/api/timesheet-capture/:token', (req, res) => {
  const session = timesheetCapture.read(req.params.token);
  if (!session) {
    res.status(404).json({ error: 'This photo link is not valid. Scan the QR code on the desk again.' });
    return;
  }
  res.json(session);
});
app.put('/api/timesheet-capture/:token/cards', express.json({ limit: '256kb' }), (req, res) => {
  try {
    const updated = timesheetCapture.putCards(req.params.token, req.body?.cards);
    if (!updated) {
      res.status(404).json({ error: 'This photo link is not valid. Scan the QR code on the desk again.' });
      return;
    }
    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: error.message || 'Could not update the scanned cards.' });
  }
});
app.post('/api/timesheet-capture/:token/skip', express.json({ limit: '16kb' }), (req, res) => {
  try {
    const updated = timesheetCapture.skipSide(req.params.token, req.body?.side);
    if (!updated) {
      res.status(404).json({ error: 'This photo link is not valid. Scan the QR code on the desk again.' });
      return;
    }
    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: error.message || 'Could not skip that side.' });
  }
});
app.post('/api/timesheet-capture/:token/same-driver', express.json({ limit: '16kb' }), (req, res) => {
  try {
    const updated = timesheetCapture.setSameDriver(req.params.token, req.body?.sameDriver === true);
    if (!updated) {
      res.status(404).json({ error: 'This photo link is not valid. Scan the QR code on the desk again.' });
      return;
    }
    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: error.message || 'Could not mark that card.' });
  }
});
app.post('/api/timesheet-capture/:token/retake', express.json({ limit: '64kb' }), (req, res) => {
  try {
    const updated = timesheetCapture.putRetake(req.params.token, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: 'This photo link is not valid. Scan the QR code on the desk again.' });
      return;
    }
    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: error.message || 'Could not start that rescan.' });
  }
});
app.put(
  '/api/timesheet-capture/:token/:side',
  express.json({ limit: '16mb' }),
  (req, res) => {
    try {
      const saved = timesheetCapture.putPhoto(req.params.token, req.params.side, req.body ?? {});
      if (!saved) {
        res.status(404).json({ error: 'This photo link is not valid. Scan the QR code on the desk again.' });
        return;
      }
      res.json(saved);
    } catch (error) {
      res.status(400).json({ error: error.message || 'That photo could not be saved.' });
    }
  }
);

// iPhone Safari often tears down the page when Camera opens, so JS fetch never
// runs. A real form POST survives that round trip and redirects back.
function readRequestBuffer(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('That photo is too large. Try again a little farther from the card.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function captureRedirect(res, token, query) {
  const params = new URLSearchParams({ t: String(token || '') });
  for (const [key, value] of Object.entries(query || {})) {
    if (value != null && value !== '') params.set(key, String(value));
  }
  res.redirect(303, `/timesheet-capture.html?${params.toString()}`);
}

app.post('/api/timesheet-capture-upload/:token/:side', async (req, res) => {
  const token = String(req.params.token || '').trim();
  const side = normalizeCaptureSide(req.params.side);
  try {
    if (!side) {
      captureRedirect(res, token, { err: 'Choose front or back.' });
      return;
    }
    const contentType = String(req.headers['content-type'] || '');
    const raw = await readRequestBuffer(req, 16 * 1024 * 1024);
    const parsed = parseMultipartPhoto(raw, contentType);
    if (!parsed?.bytes?.length) {
      captureRedirect(res, token, { err: 'That photo did not arrive. Try Take photo again.' });
      return;
    }
    const saved = timesheetCapture.putPhotoFile(token, side, parsed);
    if (!saved) {
      captureRedirect(res, token, { err: 'This photo link is not valid. Scan the QR code on the desk again.' });
      return;
    }
    captureRedirect(res, token, { saved: side });
  } catch (error) {
    captureRedirect(res, token, {
      err: error?.message || 'That photo could not be saved.',
    });
  }
});

app.get('/api/timesheet-capture/:token/:side', (req, res) => {
  const photo = timesheetCapture.getPhoto(req.params.token, req.params.side);
  if (!photo) {
    res.status(404).json({ error: 'That photo is not ready yet.' });
    return;
  }
  res.setHeader('Content-Type', photo.mime);
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${String(photo.name).replace(/"/g, '')}"`
  );
  res.send(photo.bytes);
});
app.delete('/api/timesheet-capture/:token', (req, res) => {
  timesheetCapture.close(req.params.token);
  res.status(204).end();
});
app.post('/api/timesheet-capture/:token/restart', (req, res) => {
  const restarted = timesheetCapture.restart(req.params.token);
  if (!restarted) {
    res.status(404).json({ error: 'This photo link is not valid. Scan the QR code on the desk again.' });
    return;
  }
  res.json(restarted);
});

let busZoneCache = { at: 0, buses: [] };

function studentLookupError(error) {
  const message = error?.message || 'Student search is not available right now.';
  const status =
    needsWayfinderSignIn(message) || /in use|too broad|Choose a student|10-digit|not on a student/.test(message)
      ? 503
      : 502;
  return { status, message };
}

app.get('/api/the-board/text-opt-ins', async (_req, res) => {
  try {
    const optIns = await readRouteTextOptIns(getAppDataDir());
    res.json({ optIns });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Sign-ups could not be read.' });
  }
});

app.post('/api/the-board/text-opt-ins', express.json({ limit: '8kb' }), async (req, res) => {
  try {
    const optIns = await saveRouteTextOptIn(
      getAppDataDir(),
      req.body || {},
      TRANSPORTATION_STAFF.map((person) => ({ driver: person.name }))
    );
    res.json({ optIns });
  } catch (error) {
    const status = /staff list|10-digit/.test(error.message || '') ? 400 : 500;
    res.status(status).json({ error: error.message || 'That sign-up could not be saved.' });
  }
});

app.get('/api/the-board/routefinder', (_req, res) => {
  res.json(publicLogin());
});

app.put('/api/the-board/routefinder', express.json({ limit: '8kb' }), async (req, res) => {
  const login = routefinderAccount(req.body?.user, req.body?.password);
  if (!login) {
    res.status(400).json({ error: 'Enter the Routefinder user and password.' });
    return;
  }
  try {
    await endSession();
    clearTripCache();
    await checkLogin(login);
    res.json(saveLogin(login));
  } catch (error) {
    const message = error?.message || 'That Routefinder sign-in was not accepted.';
    const status = /not accepted|in use/.test(message) || needsWayfinderSignIn(message) ? 401 : 502;
    res.status(status).json({ error: message });
  }
});

app.delete('/api/the-board/routefinder', async (_req, res) => {
  await endSession();
  clearTripCache();
  res.json(clearLogin());
});

app.get('/api/the-board/students', async (req, res) => {
  try {
    if (req.query.id) {
      const routes = await studentRoutes(req.query.id);
      const contact = await parentForStudent(req.query.id);
      res.json({ routes, contact });
      return;
    }
    const matches = req.query.phone
      ? await searchByPhone(req.query.phone)
      : req.query.parent
        ? await searchByParent(req.query.parent)
        : req.query.address
          ? await searchByAddress(req.query.address)
          : await searchStudents(req.query.q || '');
    res.json({ matches });
  } catch (error) {
    const { status, message } = studentLookupError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/the-board/students', express.json({ limit: '16kb' }), async (req, res) => {
  try {
    const phone = await updateContactPhone(req.body?.contactId, req.body?.phone);
    res.json({ phone });
  } catch (error) {
    const { status, message } = studentLookupError(error);
    res.status(status).json({ error: message });
  }
});

function stopfinderError(error) {
  const message = error?.message || 'Stopfinder messages are not available right now.';
  if (/Choose a student|Choose a Stopfinder|Write a reply/.test(message)) return { status: 400, message };
  if (/not for this student/.test(message)) return { status: 404, message };
  return studentLookupError(error);
}

app.get('/api/the-board/stopfinder-messages', async (req, res) => {
  try {
    res.json(await studentStopfinderMessages(req.query.studentId));
  } catch (error) {
    const { status, message } = stopfinderError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/the-board/stopfinder-messages', express.json({ limit: '16kb' }), async (req, res) => {
  try {
    res.json(await replyToStopfinderThread(req.body?.studentId, req.body?.threadId, req.body?.body));
  } catch (error) {
    const { status, message } = stopfinderError(error);
    res.status(status).json({ error: message });
  }
});

app.get('/api/the-board/trips', async (_req, res) => {
  try {
    const trips = await boardTrips();
    res.json({ trips });
  } catch (error) {
    const { status, message } = studentLookupError(error);
    res.status(status).json({ error: message });
  }
});

app.get('/api/the-board/substitutions', async (_req, res) => {
  try {
    res.json(await boardSubstitutions());
  } catch (error) {
    const { status, message } = studentLookupError(error);
    res.status(status).json({ error: message });
  }
});

app.put('/api/the-board/absences', express.json({ limit: '64kb' }), async (req, res) => {
  const studentId = Number(req.body?.studentId);
  const days = req.body?.days;
  const requirementIds = req.body?.requirementIds;
  if (!Number.isInteger(studentId) || studentId <= 0 || !Array.isArray(days)) {
    res.status(400).json({ error: 'Choose a student.' });
    return;
  }
  if (requirementIds != null && !Array.isArray(requirementIds)) {
    res.status(400).json({ error: 'Choose a student.' });
    return;
  }
  try {
    res.json(await syncAbsenceRequirements({ studentId, days, requirementIds }));
  } catch (error) {
    const message = error?.message || 'Wayfinder did not take the absence.';
    const status = /Choose a student|60 days/.test(message)
      ? 400
      : /in use|not accepted/.test(message) || needsWayfinderSignIn(message)
        ? 503
        : 502;
    res.status(status).json({ error: message });
  }
});

app.put('/api/the-board/substitutions', express.json({ limit: '256kb' }), async (req, res) => {
  const rows = req.body?.rows;
  const previousBuses = req.body?.previousBuses;
  if (!Array.isArray(rows) || (previousBuses != null && !Array.isArray(previousBuses))) {
    res.status(400).json({ error: 'The out of service list is missing.' });
    return;
  }
  try {
    res.json(await syncBoardSubstitutions({ rows, previousBuses }));
  } catch (error) {
    const { status, message } = studentLookupError(error);
    res.status(status).json({ error: message });
  }
});

app.get('/api/the-board/availability', async (req, res) => {
  try {
    const watch = req.query.watch === '1';
    const maxAge = watch ? 4_000 : 20_000;
    if (Date.now() - busZoneCache.at < maxAge && Array.isArray(busZoneCache.buses)) {
      res.json({ buses: busZoneCache.buses });
      return;
    }
    const buses = await currentBusZones(undefined, watch ? { maxAge: 4_000 } : {});
    busZoneCache = { at: Date.now(), buses };
    res.json({ buses });
  } catch {
    res.status(502).json({ error: 'Yard status is not available right now.' });
  }
});

app.get('/api/the-board/inspections', async (_req, res) => {
  try {
    const inspections = await inspectionsToday();
    res.json({ inspections });
  } catch {
    res.status(502).json({ error: 'Student Checks are not available right now.' });
  }
});

const hallwayBoard = fileHallwayStore(getAppDataDir());

function applyHallwayCors(req, res) {
  const headers = hallwayCors(req.headers.origin || '');
  for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
}

function sendHallway(req, res, result) {
  applyHallwayCors(req, res);
  res.status(result.status).json(result.body);
}

function sendHallwayNotice(notice) {
  return sendWebPush({
    subscription: notice.subscription,
    payload: { title: notice.title, body: notice.body, strength: notice.strength || 'normal' },
    urgency: notice.urgency || 'normal',
    publicKey: process.env.HALLWAY_VAPID_PUBLIC_KEY || '',
    privateKey: process.env.HALLWAY_VAPID_PRIVATE_KEY || '',
  });
}

app.options('/api/the-board/hallway', (req, res) => {
  applyHallwayCors(req, res);
  res.status(204).end();
});

app.get('/api/the-board/hallway', async (req, res) => {
  try {
    sendHallway(req, res, hallwayRead(await hallwayBoard.readSnapshot(), req.get('x-teamster-pass')));
  } catch (error) {
    sendHallway(req, res, { status: 500, body: { error: error.message || 'The hallway board could not be read.' } });
  }
});

app.post('/api/the-board/hallway', express.json({ limit: '256kb' }), async (req, res) => {
  try {
    sendHallway(
      req,
      res,
      await hallwayWrite(hallwayBoard, {
        secret: req.get('x-hallway-secret'),
        expected: process.env.HALLWAY_PUBLISH_SECRET || '',
        payload: req.body || {},
        send: sendHallwayNotice,
      })
    );
  } catch (error) {
    sendHallway(req, res, { status: 500, body: { error: error.message || 'The hallway board could not be published.' } });
  }
});

app.options('/api/the-board/hallway-alerts', (req, res) => {
  applyHallwayCors(req, res);
  res.status(204).end();
});

app.post('/api/the-board/hallway-alerts', express.json({ limit: '8kb' }), async (req, res) => {
  try {
    sendHallway(req, res, await hallwaySaveAlert(hallwayBoard, req.get('x-teamster-pass'), req.body || {}));
  } catch (error) {
    sendHallway(req, res, { status: 500, body: { error: error.message || 'That alert could not be saved.' } });
  }
});

app.delete('/api/the-board/hallway-alerts', express.json({ limit: '8kb' }), async (req, res) => {
  try {
    sendHallway(req, res, await hallwayRemoveAlert(hallwayBoard, req.get('x-teamster-pass'), req.body || {}));
  } catch (error) {
    sendHallway(req, res, { status: 500, body: { error: error.message || 'That alert could not be removed.' } });
  }
});

app.get('/hallway-config.json', (_req, res) => {
  res.setHeader('cache-control', 'no-store');
  res.json({ secret: process.env.HALLWAY_PUBLISH_SECRET || '' });
});

app.get('/api/the-board/power', async (req, res) => {
  const buses = String(req.query.buses || '')
    .split(',')
    .map((bus) => bus.trim())
    .filter(Boolean);
  try {
    const events = await powerEventsForBuses(buses);
    res.json({ events });
  } catch {
    res.status(502).json({ error: 'Power On times are not available right now.' });
  }
});

app.get('/api/the-board/power-history', async (req, res) => {
  const bus = String(req.query.bus || '').trim();
  const dates = String(req.query.dates || '')
    .split(',')
    .map((date) => date.trim())
    .filter(Boolean);
  res.setHeader('cache-control', 'no-store');
  try {
    const history = await powerHistoryForBus(bus, dates);
    if (history.missingBus) {
      res.status(404).json({ error: 'That bus is not in the yard list right now.' });
      return;
    }
    res.json({ bus: history.bus, days: history.days });
  } catch {
    res.status(502).json({ error: 'Power On times are not available right now.' });
  }
});

app.use(express.json({ limit: '2mb' }));
app.get(
  [
    '/the-board',
    '/the-board/',
    '/the-board/darkbus',
    '/the-board/darkbus/',
    '/the-board/studentcheck',
    '/the-board/studentcheck/',
    '/the-board/admin',
    '/the-board/admin/',
    '/the-board/admin/darkbus',
    '/the-board/admin/darkbus/',
    '/the-board/admin/studentcheck',
    '/the-board/admin/studentcheck/',
    '/the-board.html',
  ],
  (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(distDir, 'the-board', 'index.html'));
});
app.get(
  [
    '/the-board/back',
    '/the-board/back/',
    '/the-board/back/darkbus',
    '/the-board/back/darkbus/',
    '/the-board/back/studentcheck',
    '/the-board/back/studentcheck/',
  ],
  (req, res) => {
    const path = String(req.path || '').replace(/\/+$/, '') || '/';
    const next = path.replace(/^\/the-board\/back(?=\/|$)/, '/the-board/admin');
    const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    res.redirect(308, `${next}${query}`);
  }
);
registerDriverHabits(app, {
  dataDir: getAppDataDir(),
  pagePath: path.join(distDir, 'driver-habits.html'),
});
registerLateRoutes(app, {
  dataDir: getAppDataDir(),
  pagePath: path.join(distDir, 'late-routes.html'),
});
registerFieldTrip(app, {
  pagePath: path.join(distDir, 'field-trip.html'),
});
app.use(express.static(distDir, {
  setHeaders(res, filePath) {
    if (/\.(?:html|js|css)$/.test(filePath)) {
      res.setHeader('Cache-Control', 'no-store');
    }
  },
}));
app.get('/board', (_req, res) => {
  res.sendFile(path.join(publicDir, 'board', 'index.html'));
});
app.get(['/driver', '/driver/'], (_req, res) => {
  res.sendFile(path.join(publicDir, 'driver', 'index.html'));
});
app.use('/driver', express.static(path.join(publicDir, 'driver')));
app.use('/board', express.static(path.join(publicDir, 'board')));
app.use('/sms', express.static(path.resolve(__dirname, '../../docs/sms')));
app.use('/shared', express.static(path.join(publicDir, 'shared')));
app.use('/contract', express.static(path.join(publicDir, 'contract')));
app.use('/api', extraWorkRouter);

function packetStylesheetHrefs() {
  return ['styles.css', 'office.css'].map((name) =>
    pathToFileURL(path.join(distDir, name)).href
  );
}

/** @type {Promise<string> | null} */
let guidePdf = null;

function guidePdfPath() {
  if (!guidePdf) {
    guidePdf = (async () => {
      const chromePath = chromeExecutable();
      if (!chromePath) {
        throw new Error('Chrome is needed to make the guide PDF, and it was not found.');
      }
      const pdfPath = path.join(os.tmpdir(), 'bus-drivers-guide-to-clock-hours.pdf');
      await writeGuidePdf({
        htmlUrl: pathToFileURL(path.join(distDir, 'clock-hours-guide.html')).href,
        pdfPath,
        chromePath,
        execFile: execFileAsync,
      });
      return pdfPath;
    })().catch((error) => {
      guidePdf = null;
      throw error;
    });
  }
  return guidePdf;
}

app.post('/api/email-driver-packet', async (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  const email = String(req.body?.email ?? '').trim();
  const profiles = Array.isArray(req.body?.profiles) ? req.body.profiles : [];
  const attachGuide = req.body?.attachGuide === true;
  if (!name) {
    res.status(400).json({ error: 'Choose a driver.' });
    return;
  }
  if (!isEmailAddress(email)) {
    res.status(400).json({ error: `${name} has no email on the Driver Name List.` });
    return;
  }
  const packet = buildDriverPacket({
    driverName: name,
    profiles,
    stylesheets: packetStylesheetHrefs(),
  });
  if (!packet) {
    res.status(400).json({ error: `${name} has no route history to send.` });
    return;
  }
  const chromePath = chromeExecutable();
  if (!chromePath) {
    res.status(500).json({
      error: 'Chrome is needed to make the history PDF, and it was not found.',
    });
    return;
  }
  const id = randomBytes(4).toString('hex');
  const base = packetPdfBasename(name);
  const htmlPath = path.join(os.tmpdir(), `${base}-${id}.html`);
  const pdfPath = path.join(os.tmpdir(), `${base}-${id}.pdf`);
  try {
    await writeFile(htmlPath, packet.html);
    await writeGuidePdf({
      htmlUrl: pathToFileURL(htmlPath).href,
      pdfPath,
      chromePath,
      execFile: execFileAsync,
    });
    const guidePath = attachGuide ? await guidePdfPath() : null;
    await openMailDraft(
      mailDraftScript({
        to: email,
        name,
        pdfPath,
        extraPdfPaths: guidePath ? [guidePath] : [],
        subject: packet.mail.subject,
        body: guidePath ? mentionGuide(packet.mail.body) : packet.mail.body,
      }),
      execFileAsync
    );
    res.json({ ok: true, routes: packet.routeNames });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Could not open the email.' });
  }
});

app.post('/api/email-notice-batch', async (req, res) => {
  const messages = Array.isArray(req.body?.messages) ? req.body.messages : [];
  const profiles = Array.isArray(req.body?.profiles) ? req.body.profiles : [];
  const asOf = String(req.body?.asOf ?? '').trim();
  const include = {
    summary: true,
    narrative: true,
    history: true,
    calendar: true,
    guide: true,
  };
  if (!messages.length) {
    res.status(400).json({ error: 'Choose a clock-time change to send.' });
    return;
  }
  if (messages.length > 40) {
    res.status(400).json({
      error: 'That is more than 40 drafts. Narrow the dates or notice types, then generate again.',
    });
    return;
  }
  const chromePath = chromeExecutable();
  if (!chromePath) {
    res.status(500).json({
      error: 'Chrome is needed to make the history PDF, and it was not found.',
    });
    return;
  }
  /** @type {Array<{ to: string, name: string, pdfPath: string, subject: string, body: string }>} */
  const drafts = [];
  try {
    for (const message of messages) {
      const name = String(message?.name ?? '').trim();
      const email = String(message?.email ?? '').trim();
      const routes = Array.isArray(message?.routes) ? message.routes : [];
      if (!name) {
        res.status(400).json({ error: 'Choose a driver.' });
        return;
      }
      if (!isEmailAddress(email)) {
        res.status(400).json({ error: `${name} has no email on the Driver Name List.` });
        return;
      }
      const packet = buildDriverPacket({
        driverName: name,
        profiles,
        stylesheets: packetStylesheetHrefs(),
        asOf: asOf || undefined,
        include,
        onlyRouteNames: routes,
        mail: {
          subject: message?.subject,
          body: message?.body,
        },
      });
      if (!packet) {
        res.status(400).json({ error: `${name} has no route history to send.` });
        return;
      }
      const id = randomBytes(4).toString('hex');
      const base = packetPdfBasename(name);
      const htmlPath = path.join(os.tmpdir(), `${base}-${id}.html`);
      const pdfPath = path.join(os.tmpdir(), `${base}-${id}.pdf`);
      await writeFile(htmlPath, packet.html);
      await writeGuidePdf({
        htmlUrl: pathToFileURL(htmlPath).href,
        pdfPath,
        chromePath,
        execFile: execFileAsync,
      });
      const guidePath = include.guide ? await guidePdfPath() : null;
      drafts.push({
        to: email,
        name,
        pdfPath,
        extraPdfPaths: guidePath ? [guidePath] : [],
        subject: packet.mail.subject,
        body: guidePath ? mentionGuide(packet.mail.body) : packet.mail.body,
      });
    }
    await openMailDraft(mailBatchScript(drafts), execFileAsync);
    res.json({ ok: true, count: drafts.length });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Could not open the emails.' });
  }
});

app.post('/api/email-time-summary', async (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  const email = String(req.body?.email ?? '').trim();
  const period = String(req.body?.period ?? '').trim();
  const html = String(req.body?.html ?? '');
  if (!name) {
    res.status(400).json({ error: 'Choose a driver.' });
    return;
  }
  if (!isEmailAddress(email)) {
    res.status(400).json({ error: `${name} has no email on the Driver Name List.` });
    return;
  }
  if (!html.includes('MONTHLY TIME SUMMARY') || !html.includes('letter landscape') || html.length > 500000) {
    res.status(400).json({ error: 'That summary could not be prepared.' });
    return;
  }
  const chromePath = chromeExecutable();
  if (!chromePath) {
    res.status(500).json({
      error: 'Chrome is needed to make the summary PDF, and it was not found.',
    });
    return;
  }
  const safe = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  const id = randomBytes(4).toString('hex');
  const base = summaryPdfBasename(name);
  const htmlPath = path.join(os.tmpdir(), `${base}-${id}.html`);
  const pdfPath = path.join(os.tmpdir(), `${base}-${id}.pdf`);
  const subject = period
    ? `Monthly Time Summary — ${name} — ${period}`
    : `Monthly Time Summary — ${name}`;
  const body = period
    ? `${name}'s Monthly Time Summary for ${period} is attached.`
    : `${name}'s Monthly Time Summary is attached.`;
  try {
    await writeFile(htmlPath, safe);
    await writeGuidePdf({
      htmlUrl: pathToFileURL(htmlPath).href,
      pdfPath,
      chromePath,
      execFile: execFileAsync,
    });
    await openMailDraft(
      mailDraftScript({
        to: email,
        name,
        pdfPath,
        subject,
        body,
      }),
      execFileAsync
    );
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Could not open the email.' });
  }
});

app.post('/api/email-time-summary-math', async (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  const email = String(req.body?.email ?? '').trim();
  const period = String(req.body?.period ?? '').trim();
  const html = String(req.body?.html ?? '');
  if (!name) {
    res.status(400).json({ error: 'Choose a driver.' });
    return;
  }
  if (!isEmailAddress(email)) {
    res.status(400).json({ error: `${name} has no email on the Driver Name List.` });
    return;
  }
  if (!html.includes('Driver Pay period info') || !html.includes('letter landscape') || html.length > 500000) {
    res.status(400).json({ error: 'That summary could not be prepared.' });
    return;
  }
  const chromePath = chromeExecutable();
  if (!chromePath) {
    res.status(500).json({
      error: 'Chrome is needed to make the summary PDF, and it was not found.',
    });
    return;
  }
  const safe = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  const id = randomBytes(4).toString('hex');
  const base = mathPdfBasename(name);
  const htmlPath = path.join(os.tmpdir(), `${base}-${id}.html`);
  const pdfPath = path.join(os.tmpdir(), `${base}-${id}.pdf`);
  const subject = period
    ? `Driver Pay period info — ${name} — ${period}`
    : `Driver Pay period info — ${name}`;
  const body = period
    ? `${name}'s Driver Pay period info for ${period} is attached.`
    : `${name}'s Driver Pay period info is attached.`;
  try {
    await writeFile(htmlPath, safe);
    await writeGuidePdf({
      htmlUrl: pathToFileURL(htmlPath).href,
      pdfPath,
      chromePath,
      execFile: execFileAsync,
    });
    await openMailDraft(
      mailDraftScript({
        to: email,
        name,
        pdfPath,
        subject,
        body,
      }),
      execFileAsync
    );
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Could not open the email.' });
  }
});

/**
 * @param {import('express').Response} res
 * @param {Buffer} buffer
 * @param {string} filename
 */
function sendWorkbook(res, buffer, filename) {
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buffer);
}

app.post('/api/payroll-workbook', async (req, res) => {
  try {
    const body = req.body ?? {};
    const previousPayroll = body.previousPayroll;
    const state = { ...body };
    delete state.previousPayroll;
    /** @type {object[] | null} */
    let previousRows = null;
    if (previousPayroll) {
      previousRows = await rowsFromPayrollWorkbook(
        Buffer.from(String(previousPayroll), 'base64')
      );
    }
    const createdAt = new Date();
    const filename = payrollWorkbookFilename(createdAt);
    /** @type {{ changedCount?: number }} */
    const result = {};
    const buffer = await buildPayrollWorkbook(state, {
      title: workbookTitleFromFilename(filename),
      createdAt,
      previousRows,
      result,
    });
    if (previousRows) {
      res.setHeader('X-Payroll-Changed-Count', String(result.changedCount ?? 0));
    }
    sendWorkbook(res, buffer, filename);
  } catch (error) {
    res.status(400).json({ error: error.message || 'Could not create the payroll spreadsheet.' });
  }
});

app.post('/api/route-workbook', async (req, res) => {
  try {
    const createdAt = new Date();
    const filename = stampedWorkbookFilename(ROUTE_DATA_FILE_BASE, createdAt);
    const buffer = await buildRouteWorkbook(req.body ?? {}, {
      title: workbookTitleFromFilename(filename),
      createdAt,
    });
    sendWorkbook(res, buffer, filename);
  } catch (error) {
    res.status(400).json({ error: error.message || 'Could not create the Excel file.' });
  }
});

app.post(
  '/api/route-workbook/read',
  express.raw({ type: '*/*', limit: '12mb' }),
  async (req, res) => {
    try {
      const state = await stateFromRouteWorkbook(req.body, {
        currentRoute: String(req.query.route ?? ''),
      });
      res.json(state);
    } catch (error) {
      res.status(400).json({ error: error.message || 'Could not read that Excel file.' });
    }
  }
);

function lanAddresses() {
  /** @type {string[]} */
  const found = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) {
      const v4 = net.family === 'IPv4' || net.family === 4;
      if (v4 && !net.internal && net.address) found.push(net.address);
    }
  }
  return found;
}

const noteShare = createNoteShare();

app.post('/api/clock-note', express.json({ limit: '64kb' }), (req, res) => {
  try {
    res.json(noteShare.open(req.body ?? {}));
  } catch (error) {
    res.status(400).json({ error: error.message || 'That notes link is not valid.' });
  }
});

app.get('/api/clock-note/:token', (req, res) => {
  const slot = noteShare.read(req.params.token);
  if (!slot) {
    res.status(404).json({ error: 'This notes link is not valid.' });
    return;
  }
  res.json(slot);
});

app.put('/api/clock-note/:token', express.json({ limit: '64kb' }), (req, res) => {
  try {
    const saved = noteShare.save(req.params.token, req.body ?? {});
    if (!saved) {
      res.status(404).json({ error: 'This notes link is not valid.' });
      return;
    }
    if (saved.conflict) {
      res.status(409).json(saved.slot);
      return;
    }
    res.json(saved.slot);
  } catch (error) {
    res.status(400).json({ error: error.message || 'That note could not be saved.' });
  }
});

app.post('/api/clock-note-day', express.json({ limit: '64kb' }), (req, res) => {
  try {
    res.json(noteShare.openDay(req.body ?? {}));
  } catch (error) {
    res.status(400).json({ error: error.message || 'That notes link is not valid.' });
  }
});

app.get('/api/clock-note-day/:token', (req, res) => {
  const day = noteShare.readDay(req.params.token);
  if (!day) {
    res.status(404).json({ error: 'This notes link is not valid.' });
    return;
  }
  res.json(day);
});

app.get('/api/clock-share-origin', (req, res) => {
  res.json({
    origin: clockShareOrigin({
      protocol: req.protocol,
      host: req.headers.host,
      port: PORT,
      addresses: lanAddresses(),
    }),
  });
});

app.get('/api/supabase-config', (_req, res) => {
  const url = String(process.env.SUPABASE_URL ?? '').trim();
  const anonKey = String(process.env.SUPABASE_ANON_KEY ?? '').trim();
  if (!url || !anonKey) {
    res.json({ enabled: false });
    return;
  }
  res.json({ enabled: true, url, anonKey });
});

app.get('/api/outlook-payroll-reminders', (_req, res) => {
  res.json({
    supported: outlookAutomationSupported(),
    platform: process.platform,
  });
});

// Classic desktop Outlook on Windows: open free Payroll reminder meetings for review/Send.
app.post('/api/outlook-payroll-reminders', async (req, res) => {
  if (!outlookAutomationSupported()) {
    res.status(400).json({
      error: 'Outlook calendar automation needs classic desktop Outlook on a Windows PC.',
      fallback: 'ics',
    });
    return;
  }
  const meetings = normalizeOutlookMeetings(req.body?.meetings);
  if (!meetings.length) {
    res.status(400).json({ error: 'There are no Payroll reminder meetings to open in Outlook.' });
    return;
  }
  if (meetings.length > 40) {
    res.status(400).json({
      error: 'That is more than 40 reminder days. Narrow the queue, then try again.',
    });
    return;
  }
  try {
    await runOutlookPowerShell(outlookPayrollMeetingScript(meetings), {
      execFile: execFileAsync,
    });
    res.json({ ok: true, count: meetings.length });
  } catch (error) {
    res.status(500).json({
      error:
        error?.message ||
        'Could not open Outlook. Use classic desktop Outlook signed in on this PC, then try again.',
      fallback: 'ics',
    });
  }
});

app.get('/', (_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(PORT, () => {
  startDailyAwardClock();
  console.log(`Teamster Time Changes Dashboard listening on http://localhost:${PORT}`);
  console.log('Each route is a tab. Signed-in changes are saved to the shared account.');
  console.log('Leave this window open while you use the app.');
});
