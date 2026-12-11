import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pacificDate } from './routefinderSubstitutions.js';
import { fileHabitStore } from './driverHabitsStore.js';
import { collectNextHabitDay, driverHabitsSnapshot } from './driverHabitsCollect.js';
import { habitLetter } from './driverHabits.js';
import { isEmailAddress, mailDraftScript, openMailDraft } from './guideMail.js';
import { directoryEmail } from './staffDirectory.js';

const execFileAsync = promisify(execFile);

function yardSinceFromBody(value) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [key, date] of Object.entries(value)) {
    const match = String(key).match(/^(.{1,40})\|(AM|MID|PM)$/);
    const iso = String(date || '').slice(0, 10);
    if (!match || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
    out[`${match[1]}|${match[2]}`] = iso;
  }
  return out;
}

function profilesFromBody(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 400).map((profile) => ({
    name: String(profile?.name || '').slice(0, 40),
    driver_name: String(profile?.driver_name || '').slice(0, 80),
    assignments: (Array.isArray(profile?.assignments) ? profile.assignments : []).slice(0, 40).map((item) => ({
      driver_name: String(item?.driver_name || '').slice(0, 80),
      from: String(item?.from || '').slice(0, 10),
      until: item?.until ? String(item.until).slice(0, 10) : null,
    })),
  }));
}

function reportContext(body) {
  return {
    yardSince: yardSinceFromBody(body?.yardSince),
    profiles: profilesFromBody(body?.profiles),
  };
}

function routeList(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((route) => String(route || '').trim()).filter(Boolean))].slice(0, 40);
}

export function registerDriverHabits(app, { dataDir, pagePath, openDraft }) {
  const store = fileHabitStore(dataDir);
  const openMail = openDraft || ((script) => openMailDraft(script, execFileAsync));

  app.get(['/driver-habits', '/driver-habits/'], (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(pagePath);
  });

  app.get('/api/driver-habits', async (req, res) => {
    try {
      res.json({ report: await driverHabitsSnapshot(store, pacificDate()) });
    } catch (error) {
      res.status(500).json({ error: error.message || 'Driver Habits could not be opened.' });
    }
  });

  app.post('/api/driver-habits/report', async (req, res) => {
    try {
      const context = reportContext(req.body);
      res.json({ report: await driverHabitsSnapshot(store, pacificDate(), context.yardSince, context.profiles) });
    } catch (error) {
      res.status(500).json({ error: error.message || 'Driver Habits could not be opened.' });
    }
  });

  app.put('/api/driver-habits/settings', async (req, res) => {
    try {
      const saved = await store.saveSettings({ periodDays: req.body?.periodDays, mail: req.body?.mail });
      const context = reportContext(req.body);
      const report = await driverHabitsSnapshot(store, pacificDate(), context.yardSince, context.profiles);
      res.json({ periodDays: saved.periodDays, mail: saved.mail, report });
    } catch (error) {
      res.status(500).json({ error: error.message || 'The setting could not be saved.' });
    }
  });

  app.post('/api/driver-habits/email', async (req, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      const routes = routeList(req.body?.routes);
      if (!name) {
        res.status(400).json({ error: 'Choose a driver.' });
        return;
      }
      if (!routes.length) {
        res.status(400).json({ error: 'That driver has no route to include.' });
        return;
      }
      const to = directoryEmail(name);
      if (!isEmailAddress(to)) {
        res.status(400).json({ error: 'That driver has no email in the staff directory.' });
        return;
      }
      const saved = await store.read();
      const context = reportContext(req.body);
      const report = await driverHabitsSnapshot(store, pacificDate(), context.yardSince, context.profiles);
      const letter = habitLetter({
        driverName: name,
        summary: report.year?.summary,
        include: saved.mail,
        schoolYear: report.schoolYear,
        through: report.through,
        routes,
      });
      await openMail(mailDraftScript({ to, name, subject: letter.subject, body: letter.body }));
      res.json({ to, subject: letter.subject, opened: true });
    } catch (error) {
      res.status(500).json({ error: error.message || 'The draft could not be opened in Mail.' });
    }
  });

  app.post('/api/driver-habits/collect', async (req, res) => {
    try {
      const context = reportContext(req.body);
      res.json(
        await collectNextHabitDay(store, {
          today: pacificDate(),
          force: Boolean(req.body?.force),
          yardSince: context.yardSince,
          profiles: context.profiles,
        })
      );
    } catch (error) {
      res.status(502).json({ error: error.message || 'That school day could not be read.' });
    }
  });
}
