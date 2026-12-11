import { pacificDate } from './routefinderSubstitutions.js';
import { fileHabitStore } from './driverHabitsStore.js';
import { habitCalendar } from './driverHabits.js';
import { collectHabitDate } from './driverHabitsCollect.js';
import { activeLogin } from './routefinderLogin.js';
import { WAYFINDER_SIGN_IN } from './routefinderLoginStatus.js';
import { isLateEvening, lateRoutesReport, shouldDownloadLateStops } from './lateRoutes.js';
import { readLateDownload, writeLateDownload } from './lateRoutesDownload.js';

const downloads = new Map();

async function downloadEveningStops({ today, store, collect, calendar, writeMark }) {
  let job = downloads.get(store);
  if (!job) {
    job = (async () => {
      await collect(store, today, { calendar });
      await writeMark(today);
      return today;
    })().finally(() => {
      downloads.delete(store);
    });
    downloads.set(store, job);
  }
  return job;
}

export async function prepareLateRoutes({
  store,
  today,
  now = new Date(),
  collect = collectHabitDate,
  readMark,
  writeMark,
  signedIn = false,
} = {}) {
  const calendar = habitCalendar(today);
  const schoolDay = calendar.schoolDays.includes(today);
  const mark = typeof readMark === 'function' ? await readMark() : { date: '' };
  let downloaded = '';
  let downloadError = '';
  if (shouldDownloadLateStops({ schoolDay, evening: isLateEvening(now), downloadedOn: mark?.date || '', today })) {
    if (!signedIn) {
      downloadError = WAYFINDER_SIGN_IN;
    } else {
      try {
        downloaded = await downloadEveningStops({ today, store, collect, calendar, writeMark });
      } catch (error) {
        downloadError = error?.message || 'Stop data could not be downloaded.';
      }
    }
  }
  const saved = await store.read();
  const report = lateRoutesReport({
    savedDays: saved.days,
    schoolDays: calendar.schoolDays,
    today: calendar.today,
    earlyRelease: calendar.earlyRelease,
  });
  if (downloaded) report.downloaded = downloaded;
  if (downloadError) report.downloadError = downloadError;
  return report;
}

export function registerLateRoutes(app, { dataDir, pagePath, collect, now, signedIn } = {}) {
  const store = fileHabitStore(dataDir);
  const clock = typeof now === 'function' ? now : () => new Date();
  const hasLogin = typeof signedIn === 'function' ? signedIn : () => Boolean(activeLogin());

  app.get(['/late-routes', '/late-routes/'], (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(pagePath);
  });

  app.get('/api/late-routes', async (_req, res) => {
    try {
      const moment = clock();
      const report = await prepareLateRoutes({
        store,
        today: pacificDate(moment),
        now: moment,
        collect,
        readMark: () => readLateDownload(dataDir),
        writeMark: (date) => writeLateDownload(dataDir, date),
        signedIn: hasLogin(),
      });
      res.json(report);
    } catch (error) {
      res.status(500).json({ error: error.message || 'Late to School could not be opened.' });
    }
  });
}
