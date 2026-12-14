/**
 * Office seniority list transcribed from the posted Date of Hire sheet.
 * A lower seniority number is more senior. Same-day hires keep the order
 * already drawn on that sheet (tie_break 1, 2, 3).
 * bidding: false is the printed asterisk, a non-bidding driver.
 */

const RAW = [
  [1, 'Blakeslee', 'Bob', '1998-11-23', true, ['Robert Blakeslee']],
  [2, 'Vanderyacht', 'Becky', '2001-09-26', true, ['Rebecca Vanderyacht']],
  [3, 'Variava', 'Aspi', '2002-10-04', true, []],
  [4, 'Lane', 'Tina', '2005-05-18', false, []],
  [5, 'Glispy', 'Bonnie', '2011-01-03', true, []],
  [6, 'Bobb', 'Loriena', '2011-11-22', true, []],
  [7, 'Fleming', 'Joy', '2011-11-23', true, []],
  [8, 'McAuley', 'Sheila', '2012-04-25', true, []],
  [9, 'West', 'Jessica', '2012-10-19', false, ['Jessika West']],
  [10, 'DeGraaff', 'Lisa', '2014-01-31', true, ['Lisa Degraff', 'Lisa DeGraff']],
  [11, 'Smithson', 'Moana', '2014-05-22', true, []],
  [12, 'Kuhlman', 'James', '2014-11-19', true, []],
  [13, 'Danielson', 'Christian', '2016-09-12', false, []],
  [14, 'de Vries', 'Johanna', '2016-10-27', true, ['Johanna deVries']],
  [15, 'Meskinimood', 'Masoud', '2016-10-31', true, []],
  [16, 'Tanner', 'Cydney', '2017-02-15', true, []],
  [17, 'Garcia', 'Connie', '2017-02-16', true, ['Constance Garcia']],
  [18, 'Martin', 'Ford', '2017-10-03', false, []],
  [19, 'Frost', 'Stacy', '2017-11-13', true, []],
  [20, 'Wright', 'Scott', '2017-11-14', true, []],
  [21, 'Larsen', 'Jeremy', '2018-05-04', true, []],
  [22, 'Jensen', 'Dennis', '2018-10-08', true, []],
  [23, 'Powell', 'Jaycob', '2019-04-16', true, []],
  [24, 'Balle', 'David', '2019-09-06', true, []],
  [25, 'Graham', 'Drew', '2021-01-08', true, []],
  [26, 'Krenz', 'Paul', '2021-11-08', true, []],
  [27, 'Cruikshank', 'Terri', '2022-01-25', true, []],
  [28, 'Hundal', 'Charanjit', '2022-03-01', true, []],
  [29, 'Triplett', 'Josh', '2022-05-09', true, ['Joshua Triplett']],
  [30, 'Ortega', 'Marjorie', '2022-08-30', true, []],
  [31, 'Singh', 'Mukhtiar', '2022-12-02', true, []],
  [32, 'Boatman', 'Brian', '2022-12-05', true, []],
  [33, 'Smith', 'David', '2023-02-01', true, []],
  [34, 'Banuelos', 'Juan', '2023-02-02', true, []],
  [35, 'Kakar', 'Khaled', '2023-03-21', true, ['Ahmed Kaker', 'Ahmad Kakar']],
  [36, 'Azizi', 'Sami', '2023-03-22', true, ['Samiullah Azizi']],
  [37, 'Hakeman', 'Aaron', '2023-08-31', true, []],
  [38, 'Rose', 'Darryl', '2023-08-31', true, []],
  [39, 'Kaur', 'Iqbal', '2023-08-31', true, []],
  [40, 'Thon', 'Rae Anne', '2023-09-01', true, []],
  [41, 'Inderjit', 'Inderjit', '2023-09-19', true, ['Billa Inderjit']],
  [42, 'Adcox', 'Lauren', '2023-09-20', true, []],
  [43, 'Panagos', 'Athena', '2023-11-06', true, []],
  [44, 'Daily', 'Danna', '2023-11-06', true, []],
  [45, 'Persson', 'Rickard', '2023-12-05', true, []],
  [46, 'Trapp', 'Tammy', '2024-08-30', true, []],
  [47, 'Smoker', 'Rhys', '2024-08-30', true, []],
  [48, 'Woodfrinch', 'Shemeca', '2024-08-30', true, []],
  [49, 'Garcia', 'Eduardo', '2024-09-23', true, []],
  [50, 'Rodriguez-Aranzasti', 'Natalia', '2024-10-22', true, ['Natalia Rodriguez Aranzasti']],
  [51, 'Tulk', 'Scott', '2024-10-22', true, []],
  [52, 'Miller', 'Toni', '2025-01-06', true, []],
  [53, 'Smalley', 'Zach', '2025-01-06', true, ['Zachariah Smalley']],
  [54, 'Occhipinti', 'Angela', '2025-01-06', true, []],
  [55, 'Broberg', 'Ricardo', '2025-03-04', true, []],
  [56, 'Peterson', 'Matthew', '2025-09-02', true, ['Matt Peterson', 'Matthew A Peterson']],
  [57, 'Poth', 'Darcie', '2025-09-02', true, []],
  [58, 'McDermott', 'Heather', '2025-10-06', true, []],
  [59, 'Thomas', 'Graham', '2026-03-18', true, []],
  [60, 'Wallace', 'Mark', '2026-03-18', true, []],
  [61, 'Mark', 'Tonia', '2026-03-19', true, []],
  [62, 'Shurtz', 'Cody', '2026-08-31', true, []],
  [63, 'Lane', 'Charlie', '2026-08-31', true, ['Charles Lane']],
  [64, 'James', 'Karen', '2026-08-31', true, []],
  [65, 'Levin', 'Nick', '2026-08-31', true, ['Nicholas Levin']],
];

/** Seniority numbers marked M on the posted signup sheet. */
const MOUNTAIN_QUALIFIED = new Set([
  1, 2, 3, 4, 5, 6, 9, 11, 12, 14, 15, 18, 19, 20, 22, 23, 25, 26, 28, 29, 31, 32, 33, 34, 35, 36,
  37, 38, 39, 40, 41, 44, 45, 48, 49, 50,
]);

/** Seniority numbers marked O, had an overnight, on that sheet. */
const HAD_OVERNIGHT = new Set([1]);

function nameKey(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function withTieBreaks(rows) {
  const groups = new Map();
  for (const row of rows) {
    const group = groups.get(row.hireDate) || [];
    group.push(row);
    groups.set(row.hireDate, group);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => a.seniority - b.seniority);
    group.forEach((row, index) => {
      row.tieBreak = index + 1;
    });
  }
  return rows;
}

export const SENIORITY_ROSTER = withTieBreaks(
  RAW.map(([seniority, last, first, hireDate, bidding, aliases]) => ({
    seniority,
    last,
    first,
    hireDate,
    bidding,
    tieBreak: null,
    mountain: MOUNTAIN_QUALIFIED.has(seniority),
    overnight: HAD_OVERNIGHT.has(seniority),
    sheetName: `${last}, ${first}`,
    names: [`${first} ${last}`, ...aliases],
  }))
);

const BY_NAME = new Map();
for (const row of SENIORITY_ROSTER) {
  for (const name of row.names) BY_NAME.set(nameKey(name), row);
  BY_NAME.set(nameKey(`${row.last} ${row.first}`), row);
}

export function rosterForName(name) {
  return BY_NAME.get(nameKey(name)) || null;
}

export function rosterForDriver(driver) {
  const names = [
    driver?.name,
    [driver?.firstName, driver?.lastName].filter(Boolean).join(' '),
    [driver?.lastName, driver?.firstName].filter(Boolean).join(' '),
  ];
  for (const name of names) {
    const row = rosterForName(name);
    if (row) return row;
  }
  return null;
}

/**
 * Fill a missing hire date from the posted list. A date the office already
 * saved is left as they saved it.
 * @param {object} state
 */
export function stampHireDates(state) {
  if (!state || !Array.isArray(state.drivers)) return false;
  let changed = false;
  for (const driver of state.drivers) {
    const row = rosterForDriver(driver);
    if (!row) continue;
    if (!String(driver.hire_date || '').trim()) {
      driver.hire_date = row.hireDate;
      changed = true;
    }
    const sameDate = String(driver.hire_date || '') === row.hireDate;
    if (sameDate && row.tieBreak && Number(driver.tie_break) !== row.tieBreak) {
      driver.tie_break = row.tieBreak;
      changed = true;
    }
    if (
      sameDate &&
      driver.seniority_number != null &&
      String(driver.seniority_number).trim() !== '' &&
      Number(driver.seniority_number) !== row.seniority
    ) {
      delete driver.seniority_number;
      changed = true;
    }
  }
  return changed;
}

/**
 * Signup order: posted seniority, then any other driver who has a hire date.
 * @param {Array<object>} [drivers]
 */
export function signupRoster(drivers = []) {
  const rows = SENIORITY_ROSTER.map((row) => ({
    id: `s${row.seniority}`,
    seniority: row.seniority,
    first: row.first,
    last: row.last,
    sheetName: row.sheetName,
    hireDate: row.hireDate,
    tieBreak: row.tieBreak || 0,
    bidding: row.bidding,
    mountain: row.mountain,
    overnight: row.overnight,
  }));
  for (const driver of drivers) {
    if (rosterForDriver(driver)) continue;
    const hireDate = String(driver?.hire_date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(hireDate)) continue;
    const name = String(driver.name || [driver.firstName, driver.lastName].filter(Boolean).join(' ')).trim();
    if (!name) continue;
    rows.push({
      id: `d${driver.id || nameKey(name)}`,
      seniority: 0,
      sheetName: name,
      hireDate,
      tieBreak: Number(driver.tie_break) || 0,
      bidding: true,
      mountain: false,
      overnight: false,
    });
  }
  rows.sort((a, b) => {
    const byDate = a.hireDate.localeCompare(b.hireDate);
    if (byDate !== 0) return byDate;
    if (a.tieBreak !== b.tieBreak) return a.tieBreak - b.tieBreak;
    return a.sheetName.localeCompare(b.sheetName);
  });
  return rows.map((row, index) => ({
    ...row,
    seniority: index + 1,
  }));
}
