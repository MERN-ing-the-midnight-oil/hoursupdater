import fs from 'node:fs/promises';
import path from 'node:path';
import { lateRoutesReport } from './lateRoutes.js';

export const LATE_ROUTES_DATA_FILE = 'late-routes-data.json';

// The published site cannot read the office habit file. The build writes the
// scored report next to the page, and the Pages function serves that file.
export async function writeLateRoutesSnapshot(distDir, reportInput) {
  const report = lateRoutesReport(reportInput);
  const scored = report.days.filter((day) =>
    (day.schools || []).some((school) => school.am.length || school.pm.length)
  );
  if (!scored.length) {
    throw new Error('Late to School has no saved school days to publish.');
  }
  const file = path.join(distDir, LATE_ROUTES_DATA_FILE);
  await fs.writeFile(file, JSON.stringify(report));
  return {
    file,
    days: report.days.length,
    scored: scored.length,
    newest: report.days[0]?.date || '',
  };
}
