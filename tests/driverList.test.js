import assert from 'node:assert/strict';
import test from 'node:test';
import ExcelJS from 'exceljs';
import { buildRouteWorkbook } from '../office-tracker/src/routeWorkbook.js';
import {
  deleteDriver,
  importState,
  listDrivers,
  loadState,
  mergeSharedDriverList,
  normalizeClockNameSize,
  clockRoundingMode,
  bidBumpUseSnappedContractTimesEnabled,
  contractQuarterHourSnapEnabled,
  contractSnapOptions,
  quarterHourClocksEnabled,
  normalizeClockReasonCodes,
  normalizeOfficePunches,
  saveDriver,
  saveProfile,
  saveState,
  STORAGE_KEY,
} from '../office-tracker/web/store.js';

function memoryStorage() {
  /** @type {Record<string, string>} */
  const data = {};
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = String(value);
    },
  };
}

function route(name, driver) {
  return {
    id: `route-${name}`,
    name,
    driver_name: driver,
    start_date: '2026-09-08',
    changeLog: [],
  };
}

test('deleteDriver removes a name and leaves the rest of the list', () => {
  const storage = memoryStorage();
  saveDriver({ firstName: 'Alex', lastName: 'Driver', email: 'alex@example.com' }, storage);
  saveDriver({ firstName: 'Jordan', lastName: 'Lee', email: 'jordan@example.com' }, storage);
  const alex = listDrivers(storage).find((driver) => driver.name === 'Alex Driver');

  const removed = deleteDriver(alex.id, storage);

  assert.equal(removed.name, 'Alex Driver');
  assert.deepEqual(
    listDrivers(storage).map((driver) => driver.name),
    ['Jordan Lee']
  );
});

test('a driver still assigned to a route stays off the list and on the route', () => {
  const storage = memoryStorage();
  saveProfile(route('12', 'Alex Driver'), storage);
  saveDriver({ firstName: 'Alex', lastName: 'Driver', email: 'alex@example.com' }, storage);
  const alex = listDrivers(storage).find((driver) => driver.name === 'Alex Driver');

  deleteDriver(alex.id, storage);

  assert.deepEqual(listDrivers(storage), []);
  assert.equal(loadState(storage).profiles['route-12'].driver_name, 'Alex Driver');
  assert.deepEqual(loadState(storage).omittedDrivers, ['alex driver']);
});

test('a route-only name can be removed without a saved driver row', () => {
  const storage = memoryStorage();
  saveProfile(route('12', 'Alex Driver'), storage);
  const alex = listDrivers(storage).find((driver) => driver.name === 'Alex Driver');

  deleteDriver(alex.id, storage);

  assert.equal(listDrivers(storage).length, 0);
  assert.equal(loadState(storage).profiles['route-12'].driver_name, 'Alex Driver');
});

test('saving the same name puts that driver back on the list', () => {
  const storage = memoryStorage();
  saveProfile(route('12', 'Alex Driver'), storage);
  const alex = listDrivers(storage).find((driver) => driver.name === 'Alex Driver');
  deleteDriver(alex.id, storage);

  saveDriver({ firstName: 'Alex', lastName: 'Driver', email: 'alex@example.com' }, storage);

  assert.deepEqual(
    listDrivers(storage).map((driver) => driver.email),
    ['alex@example.com']
  );
  assert.equal(loadState(storage).omittedDrivers, undefined);
});

test('deleteDriver rejects a name that is not on the list', () => {
  const storage = memoryStorage();
  assert.throws(() => deleteDriver('driver-missing', storage), /not on the list/);
});

test('a backup keeps a removed driver off the list', () => {
  const storage = memoryStorage();
  saveProfile(route('12', 'Alex Driver'), storage);
  saveDriver({ firstName: 'Jordan', lastName: 'Lee' }, storage);
  const alex = listDrivers(storage).find((driver) => driver.name === 'Alex Driver');
  deleteDriver(alex.id, storage);

  const copy = memoryStorage();
  importState(storage.getItem(STORAGE_KEY), copy);

  assert.deepEqual(
    listDrivers(copy).map((driver) => driver.name),
    ['Jordan Lee']
  );
  assert.equal(loadState(copy).profiles['route-12'].driver_name, 'Alex Driver');
});

test('a shared-office clash keeps a driver added on this browser', () => {
  const remote = {
    version: 1,
    currentProfileId: 'route-12',
    profiles: { 'route-12': route('12', 'Alex Driver') },
    drivers: [{ id: 'driver-alex-driver', name: 'Alex Driver', firstName: 'Alex', lastName: 'Driver', phone: '', email: 'alex@example.com' }],
  };
  const local = {
    ...remote,
    drivers: [
      ...remote.drivers,
      { id: 'driver-casey-nguyen', name: 'Casey Nguyen', firstName: 'Casey', lastName: 'Nguyen', phone: '', email: 'casey@example.com' },
    ],
  };

  const merged = mergeSharedDriverList(remote, local);

  assert.deepEqual(
    merged.drivers.map((driver) => driver.name).sort(),
    ['Alex Driver', 'Casey Nguyen']
  );
  assert.equal(merged.profiles['route-12'].driver_name, 'Alex Driver');
});

test('a shared-office clash keeps a driver removed on this browser', () => {
  const remote = {
    version: 1,
    profiles: { 'route-12': route('12', 'Alex Driver') },
    drivers: [
      { id: 'driver-alex-driver', name: 'Alex Driver', firstName: 'Alex', lastName: 'Driver', phone: '', email: '' },
      { id: 'driver-jordan-lee', name: 'Jordan Lee', firstName: 'Jordan', lastName: 'Lee', phone: '', email: '' },
    ],
  };
  const local = {
    ...remote,
    drivers: [remote.drivers[1]],
    omittedDrivers: ['alex driver'],
  };

  const merged = mergeSharedDriverList(remote, local);

  assert.deepEqual(
    merged.drivers.map((driver) => driver.name),
    ['Jordan Lee']
  );
  assert.deepEqual(merged.omittedDrivers, ['alex driver']);
  assert.equal(merged.profiles['route-12'].driver_name, 'Alex Driver');
});

test('a hire date stays on the driver until it is cleared', () => {
  const storage = memoryStorage();
  const saved = saveDriver(
    { firstName: 'Alex', lastName: 'Driver', hire_date: '2014-03-02' },
    storage
  );
  assert.equal(listDrivers(storage).find((driver) => driver.id === saved.id).hire_date, '2014-03-02');
  saveDriver({ id: saved.id, firstName: 'Alex', lastName: 'Driver', phone: '3605550100' }, storage);
  assert.equal(listDrivers(storage).find((driver) => driver.id === saved.id).hire_date, '2014-03-02');
  saveDriver({ id: saved.id, firstName: 'Alex', lastName: 'Driver', hire_date: '' }, storage);
  assert.equal(listDrivers(storage).find((driver) => driver.id === saved.id).hire_date, undefined);
});

test('the route workbook leaves a removed driver off the driver sheet', async () => {
  const storage = memoryStorage();
  saveProfile(route('12', 'Alex Driver'), storage);
  saveDriver({ firstName: 'Jordan', lastName: 'Lee', email: 'jordan@example.com' }, storage);
  const alex = listDrivers(storage).find((driver) => driver.name === 'Alex Driver');
  deleteDriver(alex.id, storage);

  const buffer = await buildRouteWorkbook(loadState(storage));
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  assert.equal(workbook.getWorksheet('12').getRow(2).getCell(2).value, 'Alex Driver');
  const drivers = workbook.getWorksheet('Drivers');
  const names = [];
  drivers.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    names.push(`${row.getCell(1).value || ''} ${row.getCell(2).value || ''}`.trim());
  });
  assert.deepEqual(names, ['Jordan Lee']);
});

test('driver PINs and the timeclock lock code stay with the office', () => {
  const storage = memoryStorage();
  saveDriver({ firstName: 'Alex', lastName: 'Driver' }, storage);
  const alex = listDrivers(storage).find((driver) => driver.name === 'Alex Driver');
  const state = loadState(storage);
  state.clockPins = { [alex.id]: '1234', 'not-a-pin': '12' };
  state.clockLockCode = 'OfficeDoor';
  saveState(state, storage);

  const loaded = loadState(storage);
  assert.deepEqual(loaded.clockPins, { [alex.id]: '1234' });
  assert.equal(loaded.clockLockCode, 'OfficeDoor');

  const merged = mergeSharedDriverList(
    { ...loaded, clockPins: { 'driver-other': '9999' }, clockLockCode: 'RemoteCode' },
    loaded
  );
  assert.equal(merged.clockPins[alex.id], '1234');
  assert.equal(merged.clockPins['driver-other'], '9999');
  assert.equal(merged.clockLockCode, 'OfficeDoor');
});

test('late clock-in flash minutes stay with the office until the office clears them', () => {
  const storage = memoryStorage();
  assert.equal(Object.prototype.hasOwnProperty.call(loadState(storage), 'clockLateMinutes'), false);

  const state = loadState(storage);
  state.profiles = { 'route-12': route('12', 'Alex Driver') };
  state.clockLateMinutes = 5;
  saveState(state, storage);
  assert.equal(loadState(storage).clockLateMinutes, 5);

  const remote = { ...loadState(storage), clockLateMinutes: 12 };
  const localUnset = loadState(storage);
  delete localUnset.clockLateMinutes;
  assert.equal(mergeSharedDriverList(remote, localUnset).clockLateMinutes, 12);

  assert.equal(
    Object.prototype.hasOwnProperty.call(
      mergeSharedDriverList(remote, { ...localUnset, clockLateMinutes: null }),
      'clockLateMinutes'
    ),
    false
  );
  assert.equal(
    mergeSharedDriverList({ ...remote, clockLateMinutes: 9 }, { ...localUnset, clockLateMinutes: 5 })
      .clockLateMinutes,
    5
  );

  state.clockLateMinutes = null;
  saveState(state, storage);
  assert.equal(loadState(storage).clockLateMinutes, null);

  const imported = importState(
    JSON.stringify({ version: 1, profiles: state.profiles, clockLateMinutes: 8 }),
    storage
  );
  assert.equal(imported.clockLateMinutes, 8);
  assert.equal(loadState(storage).clockLateMinutes, 8);
});

test('a clock record keeps its reason codes and a missing list uses the starting codes', () => {
  const starting = normalizeClockReasonCodes(undefined);
  assert.equal(starting.some((code) => code.label === 'Traffic/Construction/Accident'), true);
  assert.equal(starting.some((code) => code.label === 'New Student'), true);
  assert.equal(starting.some((code) => code.label === 'Fueling Bus'), true);
  assert.equal(starting[0].label, 'Trip Ticket Number');
  assert.equal(starting.at(-1).label, 'Food service delivery');
  assert.equal(starting.some((code) => code.label === 'Meeting'), true);
  assert.equal(starting.some((code) => code.label === 'Bus cleaning'), true);
  assert.deepEqual(normalizeClockReasonCodes([]), []);

  const punches = normalizeOfficePunches([
    {
      id: 'punch-1',
      driver_name: 'Alex Driver',
      action: 'in',
      punched_at: '2026-10-09T14:00:00.000Z',
      note: '',
      reason_codes: [{ id: 'reason-traffic', label: 'Traffic' }],
    },
  ]);
  assert.deepEqual(punches[0].reason_codes, [{ id: 'reason-traffic', label: 'Traffic' }]);
  assert.deepEqual(
    normalizeOfficePunches([
      {
        ...punches[0],
        id: 'punch-reason-time',
        reason_codes: [
          { id: 'reason-traffic', label: 'Traffic', minutes: 75 },
          { id: 'reason-bad', label: 'Nope', minutes: -3 },
        ],
      },
    ])[0].reason_codes,
    [
      { id: 'reason-traffic', label: 'Traffic', minutes: 75 },
      { id: 'reason-bad', label: 'Nope' },
    ]
  );
  assert.equal(
    normalizeOfficePunches([{ ...punches[0], id: 'punch-run', run: 'mid day' }])[0].run,
    'MIDDAY'
  );
  assert.equal(
    Object.prototype.hasOwnProperty.call(
      normalizeOfficePunches([{ ...punches[0], id: 'punch-bad', run: 'lunch' }])[0],
      'run'
    ),
    false
  );
  assert.equal(
    normalizeOfficePunches([{ ...punches[0], id: 'punch-status', pay_status: 'ot-trainer' }])[0].pay_status,
    'ot-trainer'
  );
  assert.equal(
    Object.prototype.hasOwnProperty.call(
      normalizeOfficePunches([{ ...punches[0], id: 'punch-status-bad', pay_status: 'lunch' }])[0],
      'pay_status'
    ),
    false
  );
  const withPart = normalizeOfficePunches([
    {
      ...punches[0],
      id: 'punch-part',
      pay_status: 'reg-driver',
      pay_portions: [
        { start: '2026-10-09T14:00:00.000Z', end: '2026-10-09T15:00:00.000Z', pay_status: 'ot-trainer' },
        { start: '2026-10-09T14:30:00.000Z', end: '2026-10-09T16:00:00.000Z', pay_status: 'ex-driver' },
      ],
    },
  ])[0];
  assert.equal(withPart.pay_portions.length, 1);
  assert.equal(withPart.pay_portions[0].pay_status, 'ot-trainer');
  assert.equal(
    Object.prototype.hasOwnProperty.call(
      normalizeOfficePunches([{ ...punches[0], id: 'punch-out-part', action: 'out', pay_portions: withPart.pay_portions }])[0],
      'pay_portions'
    ),
    false
  );
  const withWork = normalizeOfficePunches([
    {
      ...punches[0],
      id: 'punch-work',
      run: 'OTHER',
      work_type: 'middle-school-sports',
    },
  ])[0];
  assert.equal(withWork.work_type, 'middle-school-sports');
  assert.equal(
    normalizeOfficePunches([{ ...punches[0], id: 'punch-extra-2', run: 'OTHER', extra_index: 2 }])[0].extra_index,
    2
  );
  assert.equal(
    Object.prototype.hasOwnProperty.call(
      normalizeOfficePunches([{ ...punches[0], id: 'punch-extra-1', run: 'OTHER', extra_index: 1 }])[0],
      'extra_index'
    ),
    false
  );
  assert.equal(
    normalizeOfficePunches([{ ...punches[0], id: 'punch-ticket', trip_ticket: '  4821 ' }])[0].trip_ticket,
    '4821'
  );
  assert.equal(
    Object.prototype.hasOwnProperty.call(
      normalizeOfficePunches([{ ...punches[0], id: 'punch-ticket-blank', trip_ticket: '   ' }])[0],
      'trip_ticket'
    ),
    false
  );
  assert.equal(
    Object.prototype.hasOwnProperty.call(
      normalizeOfficePunches([{ ...punches[0], id: 'punch-work-bad', run: 'OTHER', work_type: 'lunch' }])[0],
      'work_type'
    ),
    false
  );
  const withChunk = normalizeOfficePunches([
    {
      ...punches[0],
      id: 'punch-chunk',
      run: 'AM',
      work_portions: [
        { start: '2026-10-09T14:15:00.000Z', end: '2026-10-09T15:00:00.000Z', work_type: 'field-trip' },
      ],
    },
  ])[0];
  assert.equal(withChunk.work_portions[0].work_type, 'field-trip');

  const storage = memoryStorage();
  const state = loadState(storage);
  assert.equal(state.clockReasonCodes.some((code) => code.label === 'Meetings / Trainings'), true);
  state.clockReasonCodes = [
    { id: 'reason-fueling-bus', label: 'Fueling Bus' },
    { id: 'reason-traffic', label: 'Traffic' },
    { id: 'reason-delay-at-stop-or-school', label: 'Delay at Stop or School' },
    { id: 'reason-meeting', label: 'Meeting' },
    { id: 'reason-paperwork', label: 'Paperwork' },
  ];
  saveState(state, storage);
  assert.deepEqual(
    loadState(storage).clockReasonCodes.map((code) => code.label),
    starting.map((code) => code.label)
  );
  state.clockReasonCodes = starting.slice(1, 11);
  saveState(state, storage);
  assert.deepEqual(
    loadState(storage).clockReasonCodes.map((code) => code.label),
    starting.map((code) => code.label)
  );
  state.clockReasonCodes = starting.slice(1);
  saveState(state, storage);
  assert.deepEqual(
    loadState(storage).clockReasonCodes.map((code) => code.label),
    starting.map((code) => code.label)
  );
  state.clockReasonCodes = starting.filter((code) => code.id !== 'reason-paperwork' && code.id !== 'reason-trip-ticket');
  saveState(state, storage);
  assert.deepEqual(
    loadState(storage).clockReasonCodes.map((code) => code.label),
    ['Trip Ticket Number', ...starting.filter((code) => code.id !== 'reason-paperwork').slice(1).map((code) => code.label)]
  );
  state.clockReasonCodes = [
    { id: 'reason-traffic', label: 'Traffic' },
    { id: 'reason-weather', label: 'Weather' },
  ];
  saveState(state, storage);
  assert.deepEqual(
    loadState(storage).clockReasonCodes.map((code) => code.label),
    ['Traffic', 'Weather']
  );
  state.clockReasonCodes = [];
  saveState(state, storage);
  assert.deepEqual(loadState(storage).clockReasonCodes, []);
});

test('name badge size stays with the office', () => {
  assert.equal(normalizeClockNameSize('Large'), 'large');
  assert.equal(normalizeClockNameSize('nope'), '');

  const storage = memoryStorage();
  const state = loadState(storage);
  state.profiles = { 'route-12': { id: 'route-12', name: '12' } };
  state.clockNameSize = 'large';
  saveState(state, storage);
  assert.equal(loadState(storage).clockNameSize, 'large');

  const remote = { ...loadState(storage), clockNameSize: 'compact' };
  const localUnset = loadState(storage);
  delete localUnset.clockNameSize;
  assert.equal(mergeSharedDriverList(remote, localUnset).clockNameSize, 'compact');
  assert.equal(
    mergeSharedDriverList(remote, { ...localUnset, clockNameSize: 'regular' }).clockNameSize,
    'regular'
  );
});

test('clock rounding defaults to snapping each clock, and the office picks one choice', () => {
  const storage = memoryStorage();
  const state = loadState(storage);
  assert.equal(clockRoundingMode(state), 'snap');
  assert.equal(quarterHourClocksEnabled(state), true);
  assert.equal(Object.prototype.hasOwnProperty.call(state, 'clockRounding'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(state, 'clockQuarterHourClocks'), false);

  state.profiles = { 'route-12': { id: 'route-12', name: '12' } };
  state.clockQuarterHourClocks = false;
  saveState(state, storage);
  assert.equal(loadState(storage).clockQuarterHourClocks, false);
  assert.equal(clockRoundingMode(loadState(storage)), 'separate');
  assert.equal(quarterHourClocksEnabled(loadState(storage)), false);

  const legacy = loadState(storage);
  legacy.clockRounding = 'daily';
  saveState(legacy, storage);
  assert.equal(loadState(storage).clockRounding, 'daily');
  assert.equal(clockRoundingMode(loadState(storage)), 'daily');
  assert.equal(quarterHourClocksEnabled(loadState(storage)), false);

  const remote = { ...loadState(storage), clockRounding: 'separate', clockQuarterHourClocks: false };
  const localUnset = loadState(storage);
  delete localUnset.clockRounding;
  delete localUnset.clockQuarterHourClocks;
  assert.equal(mergeSharedDriverList(remote, localUnset).clockRounding, 'separate');
  assert.equal(mergeSharedDriverList(remote, localUnset).clockQuarterHourClocks, false);

  assert.equal(
    mergeSharedDriverList(remote, { ...localUnset, clockRounding: 'snap', clockQuarterHourClocks: true }).clockRounding,
    'snap'
  );
});

test('contract quarter-hour snap defaults on, and the office can turn it off', () => {
  const storage = memoryStorage();
  const state = loadState(storage);
  assert.equal(contractQuarterHourSnapEnabled(state), true);
  assert.equal(Object.prototype.hasOwnProperty.call(state, 'contractQuarterHourSnap'), false);

  state.profiles = { 'route-12': { id: 'route-12', name: '12' } };
  state.contractQuarterHourSnap = false;
  saveState(state, storage);
  assert.equal(loadState(storage).contractQuarterHourSnap, false);
  assert.equal(contractQuarterHourSnapEnabled(loadState(storage)), false);

  const remote = { ...loadState(storage), contractQuarterHourSnap: true };
  const localUnset = loadState(storage);
  delete localUnset.contractQuarterHourSnap;
  assert.equal(mergeSharedDriverList(remote, localUnset).contractQuarterHourSnap, true);
  assert.equal(
    mergeSharedDriverList(remote, { ...localUnset, contractQuarterHourSnap: false }).contractQuarterHourSnap,
    false
  );
});

test('bid/bump snapped windows default on with contract snap, and can be turned off', () => {
  const storage = memoryStorage();
  const state = loadState(storage);
  assert.equal(bidBumpUseSnappedContractTimesEnabled(state), true);
  assert.deepEqual(contractSnapOptions(state), {
    snapContractClocks: true,
    bidBumpUseSnappedTimes: true,
    requireAcceptForStable: true,
    contractSnapBreaks: { toHour: 6, toQuarter: 21, toHalf: 36, toNextHour: 52 },
  });

  state.profiles = { 'route-12': { id: 'route-12', name: '12' } };
  state.bidBumpUseSnappedContractTimes = false;
  saveState(state, storage);
  assert.equal(bidBumpUseSnappedContractTimesEnabled(loadState(storage)), false);
  assert.deepEqual(contractSnapOptions(loadState(storage)), {
    snapContractClocks: true,
    bidBumpUseSnappedTimes: false,
    requireAcceptForStable: true,
    contractSnapBreaks: { toHour: 6, toQuarter: 21, toHalf: 36, toNextHour: 52 },
  });

  state.contractQuarterHourSnap = false;
  state.bidBumpUseSnappedContractTimes = true;
  saveState(state, storage);
  assert.deepEqual(contractSnapOptions(loadState(storage)), {
    snapContractClocks: false,
    bidBumpUseSnappedTimes: false,
    requireAcceptForStable: true,
  });
});

test('contract snap minute bands save with the office settings', () => {
  const storage = memoryStorage();
  const state = loadState(storage);
  state.profiles = { 'route-12': { id: 'route-12', name: '12' } };
  state.contractSnapBreaks = { toHour: 7, toQuarter: 22, toHalf: 37, toNextHour: 53 };
  saveState(state, storage);
  assert.deepEqual(loadState(storage).contractSnapBreaks, {
    toHour: 7,
    toQuarter: 22,
    toHalf: 37,
    toNextHour: 53,
  });
  assert.deepEqual(contractSnapOptions(loadState(storage)).contractSnapBreaks, {
    toHour: 7,
    toQuarter: 22,
    toHalf: 37,
    toNextHour: 53,
  });
  state.contractQuarterHourSnap = false;
  state.contractHoursMethodRanges = [
    { from: '2026-09-01', to: '2026-09-30', mode: 'snap' },
    { from: '2026-10-01', to: '', mode: 'round' },
  ];
  saveState(state, storage);
  assert.deepEqual(loadState(storage).contractHoursMethodRanges, [
    { from: '2026-09-01', to: '2026-09-30', mode: 'snap' },
    { from: '2026-10-01', to: '', mode: 'round' },
  ]);
  assert.equal(
    contractSnapOptions(loadState(storage)).contractHoursMethodRanges[0].mode,
    'snap'
  );
});

test('substitute drivers and a substitute clock-in stay with the office', () => {
  const storage = memoryStorage();
  assert.deepEqual(loadState(storage).clockSubstituteDrivers, []);

  const punches = normalizeOfficePunches([
    {
      id: 'punch-sub',
      driver_name: 'Alex Driver',
      action: 'in',
      punched_at: '2026-10-09T14:00:00.000Z',
      note: '',
      substitute_name: '  Pat Lee  ',
    },
    {
      id: 'punch-plain',
      driver_name: 'Alex Driver',
      action: 'out',
      punched_at: '2026-10-09T18:00:00.000Z',
      substitute_name: '',
    },
  ]);
  assert.equal(punches[0].substitute_name, 'Pat Lee');
  assert.equal(Object.prototype.hasOwnProperty.call(punches[1], 'substitute_name'), false);

  const state = loadState(storage);
  state.profiles = { 'route-s10': { id: 'route-s10', name: 'S10' } };
  state.clockSubstituteDrivers = [
    { id: 'sub-1', name: 'Pat Lee' },
    { id: 'sub-2', name: 'pat lee' },
    { id: '', name: 'Nope' },
    { id: 'sub-3', name: 'Jordan Lee' },
  ];
  state.punches = punches;
  saveState(state, storage);
  const loaded = loadState(storage);
  assert.deepEqual(loaded.clockSubstituteDrivers, [
    { id: 'sub-1', name: 'Pat Lee' },
    { id: 'sub-3', name: 'Jordan Lee' },
  ]);
  assert.equal(loaded.punches[0].substitute_name, 'Pat Lee');

  const remote = { ...loaded, clockSubstituteDrivers: [{ id: 'sub-9', name: 'Remote Sub' }] };
  assert.equal(mergeSharedDriverList(remote, loaded).clockSubstituteDrivers[0].name, 'Pat Lee');
  const localUnset = loadState(storage);
  delete localUnset.clockSubstituteDrivers;
  assert.equal(mergeSharedDriverList(remote, localUnset).clockSubstituteDrivers[0].name, 'Remote Sub');
});
