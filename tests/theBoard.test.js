import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  absenceDayLabel,
  absencePortionPosts,
  absenceSchedule,
  absenceSchedules,
  replaceAbsenceSchedule,
  absenceMarkup,
  absenceNeedsRadio,
  absenceStopState,
  radioQueueSandbox,
  schoolFromZone,
  trackAbsenceRoute,
  busIsStopped,
  driverContacted,
  markAbsenceStop,
  rankAbsenceRows,
  setDriverContacted,
  setAbsenceAttempts,
  shouldMarkAbsenceStop,
  absentStudentManagerMarkup,
  officeTableMarkup,
  setAbsenceNotice,
  carryAbsenceNotices,
  absencesForDate,
  absentColumns,
  driverNoteLayout,
  hallwayDisplaySettings,
  hallwayRoutePlacements,
  hallwayScanLayout,
  hallwayLineLayout,
  announcementSpans,
  announcementInk,
  announcementTableMarkup,
  announcementTypeMarkup,
  announcementTypes,
  defaultAnnouncementTypes,
  saveAnnouncementType,
  removeAnnouncementType,
  postAnnouncement,
  removeAnnouncement,
  defaultOfficePanes,
  dispatchTileCopy,
  layoutOfficeTiles,
  moveOfficePane,
  moveOfficeTile,
  officeTileIndexAt,
  officeTileOrderFromFractions,
  outOfServiceBusesOn,
  resizeOfficePane,
  resizeOfficePaneBy,
  officePaneFocus,
  officePaneFractions,
  officePanesFromFractions,
  absentRouteBorder,
  absentRouteColor,
  absentRouteGroups,
  absentRouteNumber,
  calendarCells,
  isSpedRoute,
  pairedAbsenceBus,
  pairedAbsenceRoute,
  postAbsenceDays,
  recordAdminAbsenceNote,
  removeAdminAbsenceNote,
  adminAbsenceNotesMarkup,
  postRouteNote,
  postRouteNotes,
  noteWhenParts,
  hallwayExamples,
  toggleAbsenceDay,
  rememberedNames,
  resolveAbsenceRoute,
  addOutOfService,
  applyOutOfServiceSpares,
  assignOutOfServiceSpare,
  keyRackMarkup,
  keyRackPanelMarkup,
  logicGridMarkup,
  tagReminderMarkup,
  normalizeOutOfServicePeriods,
  outOfServiceDateChoices,
  outOfServiceManagerView,
  shiftBoardDate,
  placeOutOfServiceSpare,
  availableDrivers,
  availableMarkup,
  nextSchoolStop,
  isSchoolZone,
  noteSchoolVisits,
  noteYardReturns,
  darkBuses,
  startupDismissals,
  darkBusKey,
  darkBusLog,
  darkBusSkip,
  adoptScheduleClocks,
  routeGoesToSchools,
  spareAssignmentWarnings,
  spareAssignPrompt,
  outOfServiceDateLabel,
  outOfServiceAddLabel,
  outOfServiceRecordLabel,
  outPortionsForRow,
  sparesForOutPortions,
  spareForPortion,
  spareBusyFacts,
  sparePortionWarnings,
  sparePoolChoiceMarkup,
  sparePoolMarkup,
  mainFleetFromSheet,
  mainFleetMarkup,
  mainFleetWarnings,
  normalizeSparePools,
  wheelchairCount,
  routeWheelchairNeed,
  setRouteWheelchairs,
  darkBusLogMarkup,
  darkBusMarkup,
  darkBusGroups,
  darkBusHasFlash,
  darkBusAlarmStatement,
  darkBusBubbleLines,
  darkBusBubbleRoutes,
  darkBusPillFacts,
  darkBusPageMarkup,
  darkBusPills,
  powerOnActivity,
  darkBusPillTone,
  darkBusScreen,
  darkBusSwitchNote,
  earlyReleaseScreenFromRuns,
  earlyReleaseWatch,
  restoreRegularPmClocks,
  powerOnForRun,
  powerOnHistoryRows,
  typicalPowerOn,
  powerOnHistoryMarkup,
  examplePowerOnHistory,
  indexPowerEvents,
  applyPowerOns,
  busesInService,
  busesStarted,
  busesAwaitingPower,
  rememberPowerOns,
  withRememberedPowerOns,
  rememberAlertTimes,
  withAlertedAt,
  formatBoardClock,
  lookupStudents,
  normalizeDarkBusAlert,
  normalizeStudentCheckAlert,
  normalizeAvailableDrivers,
  studentCheckBubbleLines,
  isStudentCheckConfig,
  countsAsStudentCheck,
  studentCheckDepartures,
  studentCheckRuns,
  studentCheckSchoolVisits,
  studentCheckYardReturns,
  studentChecksByRun,
  studentCheckAlerts,
  studentCheckPills,
  studentCheckPillFacts,
  studentCheckPageMarkup,
  studentCheckScreen,
  outOfServiceMarkup,
  boardRuns,
  pairingsToRuns,
  postAbsence,
  rememberStudent,
  removeAbsence,
  removeAbsencePortion,
  removeOutOfService,
  removePairing,
  routeRunChoices,
  routeSegmentStartMinutes,
  substitutionSyncDue,
  savePairing,
  applyScheduleClocks,
  assignRouteBuses,
  routeBusSheet,
  routeBusSheetMarkup,
  savePostedBus,
  saveRouteBus,
  saveUsualStart,
  sendSpare,
  spareCovers,
  spareReplacementReady,
  watchOutOfService,
} from '../office-tracker/src/theBoard.js';

const am = {
  route: '12',
  bus: '42',
  run: 'AM',
  clockIn: '6:15',
  clockOut: '8:45',
  poweredOnAt: '',
  lastStopVisited: false,
};

describe('dark bus alert', () => {
  it('waits five minutes and plays a sound unless the yard changes that', () => {
    assert.deepEqual(normalizeDarkBusAlert(null), {
      graceMinutes: 5,
      flash: true,
      noise: true,
      popup: true,
      noiseEvery: 2,
      noiseSound: 'beep',
      cover: true,
      midAt: '09:30',
      pmAt: '13:00',
      earlyMidAt: '',
      earlyPmAt: '11:00',
      activityLog: false,
    });
    assert.deepEqual(normalizeDarkBusAlert({ graceMinutes: 0, sound: false, flash: false, cover: false }), {
      graceMinutes: 0,
      flash: true,
      noise: false,
      popup: true,
      noiseEvery: 2,
      noiseSound: 'beep',
      cover: false,
      midAt: '09:30',
      pmAt: '13:00',
      earlyMidAt: '',
      earlyPmAt: '11:00',
      activityLog: false,
    });
    assert.equal(normalizeDarkBusAlert({ activityLog: true }).activityLog, true);
    assert.equal(normalizeDarkBusAlert({ midAt: '10:15', pmAt: '14:05' }).midAt, '10:15');
    assert.equal(normalizeDarkBusAlert({ midAt: '10:15', pmAt: '14:05' }).pmAt, '14:05');
    assert.equal(normalizeDarkBusAlert({ earlyPmAt: '10:45', earlyMidAt: '10:00' }).earlyPmAt, '10:45');
    assert.equal(normalizeDarkBusAlert({ earlyPmAt: '10:45', earlyMidAt: '10:00' }).earlyMidAt, '10:00');
    assert.equal(normalizeDarkBusAlert({ earlyMidAt: 'noon' }).earlyMidAt, '');
    assert.equal(normalizeDarkBusAlert({ earlyPmAt: 'noon' }).earlyPmAt, '11:00');
    assert.equal(normalizeDarkBusAlert({ midAt: 'noon' }).midAt, '09:30');
    assert.equal(normalizeDarkBusAlert({ sound: false }).flash, true);
    assert.equal(normalizeDarkBusAlert({ sound: false }).noise, false);
    assert.equal(normalizeDarkBusAlert({ flash: 'off' }).flash, false);
    assert.equal(normalizeDarkBusAlert({ flash: true }).flash, true);
    assert.equal(normalizeDarkBusAlert({ flash: 'buttons' }).flash, true);
    assert.equal(normalizeDarkBusAlert({ flash: 'pills' }).flash, true);
    assert.equal(normalizeDarkBusAlert({ flash: 'nope' }).flash, true);
    assert.equal(normalizeDarkBusAlert({ flash: false, noise: false, popup: false }).flash, false);
    assert.equal(normalizeDarkBusAlert({ flash: false, noise: true, popup: true }).noise, true);
    assert.equal(normalizeDarkBusAlert({ popup: false }).popup, false);
    assert.equal(normalizeDarkBusAlert({ noiseEvery: 0 }).noiseEvery, 1);
    assert.equal(normalizeDarkBusAlert({ noiseEvery: 90 }).noiseEvery, 30);
    assert.equal(normalizeDarkBusAlert({ noiseEvery: 'soon' }).noiseEvery, 2);
    assert.equal(normalizeDarkBusAlert({ noiseSound: 'SIREN' }).noiseSound, 'siren');
    assert.equal(normalizeDarkBusAlert({ noiseSound: 'nope' }).noiseSound, 'beep');
    assert.equal(normalizeDarkBusAlert({ sound: false }).cover, true);
    assert.equal(normalizeDarkBusAlert({ graceMinutes: 90 }).graceMinutes, 60);
    assert.equal(normalizeDarkBusAlert({ graceMinutes: 'soon' }).graceMinutes, 5);
  });

  it('shows every route bus and saves a run on a different bus', () => {
    const posted = savePostedBus([], { route: '4', bus: '86' });
    const saved = saveRouteBus(posted, { route: '12', bus: '49', run: 'AM', clockIn: '6:15', clockOut: '8:45' });
    const withPm = saveRouteBus(saved, { route: '12', bus: '49', run: 'PM', clockIn: '14:00', clockOut: '16:20' });
    const sheet = routeBusSheet(withPm, ['4', '12']);
    assert.deepEqual(sheet.find((row) => row.route === '4').buses, { AM: '86', MID: '86', PM: '86' });
    assert.equal(sheet.find((row) => row.route === '12').buses.AM, '49');
    assert.equal(sheet.find((row) => row.route === '12').buses.PM, '49');
    assert.equal(sheet.find((row) => row.route === '12').buses.MID, '');
    const markup = routeBusSheetMarkup(sheet);
    assert.match(markup, /data-route="12"/);
    assert.match(markup, /data-run="PM"/);
    assert.match(markup, /value="49"/);

    const next = assignRouteBuses(
      withPm,
      [
        { route: '12', run: 'AM', bus: '49' },
        { route: '12', run: 'MID', bus: '' },
        { route: '12', run: 'PM', bus: '15' },
      ],
      () => []
    );
    assert.equal(next.list.find((row) => row.route === '12' && row.run === 'PM').bus, '15');
    assert.equal(next.list.find((row) => row.route === '12' && row.run === 'PM').clockIn, '14:00');
    assert.equal(next.list.find((row) => row.route === '12' && row.run === 'AM').bus, '49');
    assert.equal(next.skipped.length, 0);

    const moved = assignRouteBuses(
      posted,
      [
        { route: '4', run: 'AM', bus: '86' },
        { route: '4', run: 'MID', bus: '' },
        { route: '4', run: 'PM', bus: '21' },
      ],
      () => [
        { run: 'AM', clockIn: '6:20', clockOut: '8:40' },
        { run: 'PM', clockIn: '14:05', clockOut: '16:10' },
      ]
    );
    assert.equal(moved.list.find((row) => row.run === 'AM').bus, '86');
    assert.equal(moved.list.find((row) => row.run === 'PM').bus, '21');
    assert.equal(moved.list.some((row) => row.route === '4' && !row.run), false);
    assert.equal(moved.list.find((row) => row.run === 'AM').clockIn, '06:20');
    assert.deepEqual(sheet.find((row) => row.route === '4').clocks, { AM: '', MID: '', PM: '' });

    const route10 = savePostedBus([], { route: '10', bus: '61' });
    const route10Sheet = routeBusSheet(route10, ['10']);
    assert.deepEqual(route10Sheet[0].buses, { AM: '61', MID: '61', PM: '61' });
    assert.deepEqual(route10Sheet[0].clocks, { AM: '', MID: '', PM: '' });
    assert.match(routeBusSheetMarkup(route10Sheet), /Route 10 AM clock-in/);
    assert.doesNotMatch(routeBusSheetMarkup(route10Sheet), /data-field="clock"/);

    const corrected = assignRouteBuses(
      route10,
      [
        { route: '10', run: 'AM', bus: '61', clockIn: '6:50' },
        { route: '10', run: 'MID', bus: '61', clockIn: '' },
        { route: '10', run: 'PM', bus: '70', clockIn: '14:05' },
      ],
      () => []
    );
    assert.equal(corrected.skipped.length, 0);
    assert.equal(corrected.list.find((row) => row.route === '10' && row.run === 'AM').bus, '61');
    assert.equal(corrected.list.find((row) => row.route === '10' && row.run === 'AM').clockIn, '06:50');
    assert.equal(corrected.list.find((row) => row.route === '10' && row.run === 'PM').bus, '70');
    assert.equal(corrected.list.find((row) => row.route === '10' && row.run === 'PM').clockIn, '14:05');
    assert.equal(corrected.list.find((row) => row.route === '10' && !row.run).bus, '61');
    assert.match(routeBusSheetMarkup(routeBusSheet(corrected.list, ['10'])), /6:50 AM/);
    const after = routeBusSheet(corrected.list, ['10'])[0];
    assert.equal(after.buses.AM, '61');
    assert.equal(after.clocks.AM, '06:50');
    assert.equal(after.buses.MID, '61');
    assert.equal(after.clocks.MID, '');
    assert.equal(after.buses.PM, '70');
  });

  it('watches a school route with no driver and leaves utility routes alone', () => {
    assert.equal(routeGoesToSchools('LOW, SHS/BHS, LOW'), true);
    assert.equal(routeGoesToSchools('No driver assigned.'), false);
    assert.equal(darkBusSkip({ name: 'S 10', note: 'LOW, SHS/BHS, LOW' }), '');
    assert.equal(darkBusSkip({ name: 'S 22', note: 'No driver assigned.' }).includes('no school stops'), true);
    assert.equal(darkBusSkip({ name: '56', note: 'Driver Trainer. No driver assigned.' }).includes('Driver trainer'), true);
    assert.equal(darkBusSkip({ name: 'Utility — Blakeslee', note: 'Utility day, 7:00 AM–3:00 PM.' }).includes('Utility'), true);
    assert.equal(darkBusSkip({ name: 'S 14', note: 'No driver assigned. ROO, SMS/ROO, WMS' }), '');

    const posted = savePostedBus([], { route: '10', bus: '61' });
    const withUtility = savePostedBus(posted, { route: '88', bus: '24' });
    const adopted = adoptScheduleClocks(withUtility, [
      { route: '10', runs: [{ run: 'AM', clockIn: '6:50', clockOut: '9:20' }, { run: 'PM', clockIn: '14:05', clockOut: '17:10' }] },
      { route: '88', runs: [{ run: 'AM', clockIn: '7:00', clockOut: '15:00' }], skip: 'Utility driver. Dark Bus does not watch this route.' },
    ]);
    assert.equal(adopted.find((row) => row.route === '10' && row.run === 'AM').clockIn, '06:50');
    assert.equal(adopted.find((row) => row.route === '10' && row.run === 'AM').bus, '61');
    assert.equal(adopted.find((row) => row.route === '88' && row.run === 'AM'), undefined);

    const kept = adoptScheduleClocks(adopted, [
      { route: '10', runs: [{ run: 'AM', clockIn: '6:10', clockOut: '9:20' }] },
    ]);
    assert.equal(kept.find((row) => row.route === '10' && row.run === 'AM').clockIn, '06:50');

    const skipped = [{ route: '88', reason: 'Utility driver. Dark Bus does not watch this route.' }];
    const log = darkBusLog(
      [{ route: '88', bus: '24', run: '', clockIn: '' }],
      [],
      {},
      8 * 60,
      1,
      [],
      skipped
    );
    assert.equal(log[0].verdict, 'Not watched');
    assert.match(log[0].detail, /Utility driver/);
    assert.equal(darkBuses([{ route: '88', bus: '24', run: 'AM', clockIn: '7:00', clockOut: '15:00' }], 8 * 60, 1, skipped).length, 0);
  });

  it('warns when a spare is the wrong kind or already on another route', () => {
    const sped = [{ bus: '38', kind: 'WC(2)' }];
    const reg = [{ bus: '9', kind: 'HDX 78P' }, { bus: '66', kind: 'HDX 84P' }];
    const assignments = [{ route: '12', bus: '49', run: 'AM' }];
    const spedRoute = spareAssignmentWarnings({
      route: 'S 10',
      spare: '9',
      assignments,
      sped: true,
      spedSpares: sped,
      regSpares: reg,
    });
    assert.match(spedRoute.join(' '), /regular-ed spare/);
    assert.match(spedRoute.join(' '), /sped route/);
    const regRoute = spareAssignmentWarnings({
      route: '50',
      spare: '38',
      assignments,
      sped: false,
      spedSpares: sped,
      regSpares: reg,
    });
    assert.match(regRoute.join(' '), /sped spare/);
    const taken = spareAssignmentWarnings({
      route: '50',
      spare: '49',
      assignments,
      sped: false,
      spedSpares: sped,
      regSpares: reg,
    });
    assert.match(taken.join(' '), /already assigned to route 12/);
    const same = spareAssignmentWarnings({
      route: '10',
      spare: '61',
      assignments: [{ route: 'S 10', bus: '61', run: 'AM' }],
      sped: true,
      spedSpares: sped,
      regSpares: reg,
    });
    assert.equal(same.length, 0);
    const other = spareAssignmentWarnings({
      route: '50',
      spare: '100',
      assignments,
      sped: false,
      spedSpares: sped,
      regSpares: reg,
    });
    assert.equal(other.length, 0);
    const chairs = [
      { bus: '15', kind: '36P' },
      { bus: '16', kind: 'WC(1)' },
      { bus: '38', kind: 'WC (2)' },
      { bus: '45', kind: 'WC(0)' },
    ];
    const short = spareAssignmentWarnings({
      route: 'S 10',
      spare: '16',
      sped: true,
      spedSpares: chairs,
      wheelchairsNeeded: 2,
    });
    assert.match(short.join(' '), /has 1 wheelchair/);
    assert.match(short.join(' '), /Route S 10 needs 2 wheelchairs/);
    assert.match(
      spareAssignmentWarnings({ route: 'S 10', spare: '15', sped: true, spedSpares: chairs, wheelchairsNeeded: 2 }).join(' '),
      /has no wheelchairs/
    );
    assert.match(
      spareAssignmentWarnings({ route: 'S 10', spare: '45', sped: true, spedSpares: chairs, wheelchairsNeeded: 2 }).join(' '),
      /has no wheelchairs/
    );
    assert.equal(
      spareAssignmentWarnings({ route: 'S 10', spare: '38', sped: true, spedSpares: chairs, wheelchairsNeeded: 2 }).length,
      0
    );
    assert.match(
      spareAssignmentWarnings({ route: 'S 10', spare: '100', sped: true, spedSpares: chairs, wheelchairsNeeded: 2 }).join(' '),
      /no wheelchair count listed/
    );
    assert.equal(
      spareAssignmentWarnings({ route: 'S 10', spare: '15', sped: true, spedSpares: chairs }).length,
      0
    );
    assert.equal(wheelchairCount('WC (2)'), 2);
    assert.equal(wheelchairCount('36P'), 0);
    assert.equal(routeWheelchairNeed(setRouteWheelchairs({}, 'S 10', 2), '10'), 2);
    assert.equal(routeWheelchairNeed(setRouteWheelchairs({ 's 10': 2 }, '10', ''), 's 10'), null);
    const chairSheet = routeBusSheet([{ route: '10', bus: '61' }], ['10'], { 's 10': 2 });
    assert.equal(chairSheet[0].wheelchairs, 2);
    assert.match(routeBusSheetMarkup(chairSheet), /Route 10 wheelchairs/);
    assert.match(routeBusSheetMarkup(chairSheet), /value="2"/);
    assert.match(sparePoolMarkup([{ bus: '38', kind: 'WC(2)' }], 'sped'), /value="38"/);
    assert.match(sparePoolMarkup([{ bus: '38', kind: 'WC(2)' }], 'sped'), /placeholder="WC\(2\)"/);
    assert.match(sparePoolMarkup([{ bus: '9', kind: 'HDX 78P' }], 'reg'), /placeholder="HDX 78P"/);
    assert.match(sparePoolMarkup([{ bus: '66', kind: 'HDX 84P' }], 'reg'), /Add bus/);
    assert.match(sparePoolMarkup([{ bus: '66', kind: 'HDX 84P' }], 'reg'), /value="66"/);
    const fleetSheet = [
      { route: '17', buses: { AM: '12', MID: '12', PM: '12' } },
      { route: '10', buses: { AM: '61', MID: '61', PM: '49' } },
    ];
    const fleet = mainFleetFromSheet(fleetSheet, { 17: ['AM', 'MID', 'PM'], 10: ['AM', 'PM'] });
    assert.deepEqual(
      fleet.find((item) => item.bus === '12').routes,
      [{ route: '17', portions: ['AM', 'MID', 'PM'] }]
    );
    assert.deepEqual(fleet.find((item) => item.bus === '61').routes, [{ route: '10', portions: ['AM'] }]);
    assert.deepEqual(fleet.find((item) => item.bus === '49').routes, [{ route: '10', portions: ['PM'] }]);
    assert.match(mainFleetWarnings({ bus: '12', portions: ['MID'], fleet }).join(' '), /midday route on route 17/);
    assert.equal(mainFleetWarnings({ bus: '61', portions: ['MID'], fleet }).length, 0);
    assert.match(mainFleetWarnings({ bus: '61', portions: ['AM', 'PM'], fleet }).join(' '), /morning route on route 10/);
    assert.doesNotMatch(mainFleetWarnings({ bus: '61', portions: ['AM', 'PM'], fleet }).join(' '), /afternoon/);
    const fleetList = mainFleetMarkup(fleet, '12');
    assert.match(fleetList, /data-spare-use="12"/);
    assert.match(fleetList, /Route 17 · AM, MID, PM/);
    assert.match(fleetList, /is-selected/);
    assert.equal(mainFleetFromSheet([{ route: '4', buses: { AM: '86', MID: '', PM: '' } }], { 4: [] }).find((item) => item.bus === '86').routes[0].portions.length, 0);
    assert.doesNotMatch(sparePoolMarkup([{ bus: '38', kind: 'WC(2)' }], 'sped'), /data-spare-use/);
    const choice = sparePoolChoiceMarkup([{ bus: '38', kind: 'WC(2)' }, { bus: '', kind: '' }], 'sped', '38');
    assert.match(choice, /data-spare-use="38"/);
    assert.match(choice, /is-selected/);
    assert.doesNotMatch(choice, /<input/);
    assert.equal(spareAssignPrompt('45', '11'), 'Assign Spare Bus 45 to replace Bus 11?');
    assert.equal(spareAssignPrompt('', ''), 'Assign Spare Bus __ to replace Bus __?');
    assert.equal(
      spareAssignPrompt({ AM: '45', MID: '45', PM: '45' }, '11'),
      'Assign Spare Bus 45 to replace Bus 11?'
    );
    assert.equal(
      spareAssignPrompt({ AM: '45', MID: '', PM: '9' }, '11'),
      'Assign spare 45 for AM and spare 9 for PM to replace bus 11? MID has no spare.'
    );
    assert.equal(
      spareAssignPrompt({ AM: '11', MID: '7', PM: '11' }, '11'),
      'Mark bus 11 out for midday with spare 7?'
    );
    assert.equal(
      spareAssignPrompt({ AM: '11', MID: '', PM: '11' }, '11'),
      'Mark bus 11 out for midday with no spare?'
    );
    assert.equal(
      outOfServiceRecordLabel('14', [{ start: '2026-12-06', end: 'indefinitely' }], '2026-12-06', ['MID']),
      'Mark Bus 14 as out of service for midday starting now'
    );
    assert.equal(
      outOfServiceRecordLabel('14', [{ start: '2026-12-06', end: 'indefinitely' }], '2026-12-06'),
      'Mark Bus 14 as out of service starting now'
    );
    assert.equal(
      outOfServiceRecordLabel('3', [{ start: '2026-12-01', end: '2026-12-10' }], '2026-12-06'),
      'Mark Bus 3 as out of service starting now'
    );
    assert.equal(
      outOfServiceRecordLabel('14', [{ start: '2026-12-08', end: 'indefinitely' }], '2026-12-06'),
      `Mark Bus 14 as out of service starting on ${outOfServiceDateLabel('2026-12-08')}`
    );
    assert.equal(
      outOfServiceRecordLabel(
        '8',
        [
          { start: '2026-12-10', end: '2026-12-12' },
          { start: '2026-12-08', end: '2026-12-09' },
        ],
        '2026-12-06'
      ),
      `Mark Bus 8 as out of service starting on ${outOfServiceDateLabel('2026-12-08')}`
    );
    assert.equal(outOfServiceRecordLabel('', [], '2026-12-06'), 'Mark Bus __ as out of service starting now');
    assert.equal(outOfServiceAddLabel('2026-12-06', '2026-12-06'), 'Add Out of Service Bus');
    assert.equal(outOfServiceAddLabel('', '2026-12-06'), 'Add Out of Service Bus');
    assert.equal(outOfServiceAddLabel('2026-11-01', '2026-12-06'), 'Add Out of Service Bus on Sunday, Nov 1st');
    assert.equal(outOfServiceAddLabel('2026-11-02', '2026-12-06'), 'Add Out of Service Bus on Monday, Nov 2nd');
    assert.equal(outOfServiceAddLabel('2026-11-03', '2026-12-06'), 'Add Out of Service Bus on Tuesday, Nov 3rd');
    assert.equal(outOfServiceAddLabel('2026-11-04', '2026-12-06'), 'Add Out of Service Bus on Wednesday, Nov 4th');
    assert.equal(outOfServiceAddLabel('2026-11-11', '2026-12-06'), 'Add Out of Service Bus on Wednesday, Nov 11th');
    assert.equal(outOfServiceAddLabel('2026-11-22', '2026-12-06'), 'Add Out of Service Bus on Sunday, Nov 22nd');
    assert.equal(outOfServiceAddLabel('2026-11-23', '2026-12-06'), 'Add Out of Service Bus on Monday, Nov 23rd');
    const defaults = { sped: [{ bus: '38', kind: 'WC(2)' }], reg: [{ bus: '9', kind: 'HDX 78P' }] };
    assert.deepEqual(normalizeSparePools(null, defaults), defaults);
    assert.deepEqual(normalizeSparePools({ sped: [{ route: '15', spare: '36P' }], reg: [{ bus: '22', kind: 'HDX 84P' }] }, defaults), {
      sped: [{ bus: '15', kind: '36P' }],
      reg: [{ bus: '22', kind: 'HDX 84P' }],
    });
  });
});

describe('dark bus screen', () => {
  const view = { midAt: '09:30', pmAt: '13:00' };
  const am = {
    route: '10',
    bus: '61',
    run: 'AM',
    clockIn: '6:50',
    clockOut: '8:30',
    driver: 'Rhys Smoker',
    photo: 'driver-photos/rhys-smoker.jpg',
  };
  const sameStart = {
    route: '12',
    bus: '49',
    run: 'AM',
    clockIn: '6:50',
    clockOut: '8:45',
    driver: 'Masoud Meskinimood',
    photo: '',
  };
  const earlier = { route: '2', bus: '79', run: 'AM', clockIn: '6:15', clockOut: '8:00', driver: 'Karen James' };
  const mid = { route: '17', bus: '12', run: 'MID', clockIn: '9:55', clockOut: '12:30', driver: 'Bonnie Glispy' };

  it('follows the clock from AM to MID to PM', () => {
    assert.equal(darkBusScreen(9 * 60 + 29, view), 'AM');
    assert.equal(darkBusScreen(9 * 60 + 30, view), 'MID');
    assert.equal(darkBusScreen(13 * 60, view), 'PM');
    assert.match(darkBusSwitchNote('AM', 'AM', view), /AM until 9:30 AM/);
    assert.match(darkBusSwitchNote('AM', 'AM', view), /MID until 1:00 PM/);
    assert.match(darkBusSwitchNote('PM', 'AM', view), /Showing PM/);
  });

  it('alerts the afternoon from the early release clock and leaves the morning alone', () => {
    const runs = [
      { route: '10', bus: '61', run: 'AM', clockIn: '06:50', clockOut: '08:30' },
      { route: '10', bus: '61', run: 'MID', clockIn: '10:15', clockOut: '12:00' },
      { route: '10', bus: '61', run: 'PM', clockIn: '14:05', clockOut: '16:30' },
      { route: '53', bus: '83', run: 'PM', clockIn: '14:10', clockOut: '16:40' },
    ];
    const watched = earlyReleaseWatch(runs, { 10: '11:55', 53: '11:50' });
    assert.equal(watched.runs.find((run) => run.run === 'AM').clockIn, '06:50');
    assert.equal(watched.runs.some((run) => run.run === 'MID'), false);
    assert.equal(watched.runs.find((run) => run.route === '10' && run.run === 'PM').clockIn, '11:55');
    assert.equal(watched.runs.find((run) => run.route === '53').clockIn, '11:50');
    const alerts = darkBuses(watched.runs, 11 * 60 + 56, 1);
    assert.deepEqual(
      alerts.map((alert) => alert.route),
      ['53', '10']
    );
    assert.equal(darkBuses(runs, 11 * 60 + 56, 1).some((alert) => alert.run === 'PM'), false);
    const earlyView = { earlyPmAt: '11:00', earlyRelease: true };
    assert.equal(darkBusScreen(10 * 60 + 59, earlyView), 'AM');
    assert.equal(darkBusScreen(11 * 60, earlyView), 'PM');
    assert.equal(darkBusScreen(10 * 60, { earlyRelease: true }), 'AM');
    assert.equal(darkBusScreen(11 * 60, { earlyRelease: true }), 'PM');
    assert.equal(darkBusScreen(12 * 60, { midAt: '09:30', pmAt: '13:00', earlyRelease: true }), 'PM');
    assert.equal(darkBusScreen(11 * 60 + 30, { earlyPmAt: '12:00', earlyRelease: true }), 'AM');
    assert.equal(darkBusScreen(12 * 60, { earlyPmAt: '12:00', earlyRelease: true }), 'PM');
    const earlyWithMid = { earlyMidAt: '10:15', earlyPmAt: '11:30', earlyRelease: true };
    assert.equal(darkBusScreen(10 * 60, earlyWithMid), 'AM');
    assert.equal(darkBusScreen(10 * 60 + 15, earlyWithMid), 'MID');
    assert.equal(darkBusScreen(11 * 60 + 30, earlyWithMid), 'PM');
    assert.match(darkBusSwitchNote('AM', 'AM', earlyView), /AM until 11:00 AM/);
    assert.match(darkBusSwitchNote('AM', 'AM', { earlyRelease: true }), /AM until 11:00 AM/);
    assert.match(darkBusSwitchNote('AM', 'AM', { earlyPmAt: '12:00', earlyRelease: true }), /AM until 12:00 PM/);
    assert.match(darkBusSwitchNote('AM', 'AM', earlyView), /Midday routes are not watched/);
    assert.doesNotMatch(darkBusSwitchNote('AM', 'AM', earlyView), /MID until/);
    const days = { Monday: false, Tuesday: false, Wednesday: false, Thursday: true, Friday: false };
    const week = { Monday: true, Tuesday: true, Wednesday: true, Thursday: true, Friday: true };
    const notThursday = { Monday: true, Tuesday: true, Wednesday: true, Thursday: false, Friday: true };
    const watchedTrips = earlyReleaseWatch(runs, { 10: '11:55', 53: '11:50' }, {
      date: '2026-12-03',
      trips: [
        { name: '10 AM', session: 0, start: '06:50:00', end: '08:30:00', ...week },
        { name: 'MD 10 Cosmo W/Th', session: 2, start: '11:40:00', end: '12:00:00', Wednesday: true, Thursday: true },
        { name: 'MD 10 Cosmo M/T/F', session: 2, start: '12:25:00', end: '12:40:00', ...notThursday, Wednesday: false },
        { name: '10 PM NORTHERN HEIGHTS Early Release', session: 1, start: '12:27:00', end: '13:11:00', ...days },
        { name: '10 PM SHUKSAN Early Release', session: 1, start: '14:07:00', end: '14:37:00', ...days },
        { name: '10 PM NORTHERN HEIGHTS', session: 1, start: '14:37:00', end: '16:30:00', ...notThursday },
        { name: 'TH MD 53', session: 2, start: '12:07:00', end: '13:25:00', disabled: true, ...days },
        { name: '53 PM Early Release', session: 1, start: '12:20:00', end: '13:00:00', ...days },
      ],
    });
    const mid = watchedTrips.runs.filter((run) => run.run === 'MID');
    assert.deepEqual(mid.map((run) => [run.route, run.clockIn, run.clockOut]), [
      ['10', '11:40', '12:00'],
      ['53', '12:07', '13:25'],
    ]);
    const afternoon = watchedTrips.runs.filter((run) => run.route === '10' && run.run === 'PM');
    assert.deepEqual(afternoon.map((run) => [run.clockIn, run.clockOut]), [
      ['11:55', '13:11'],
      ['14:07', '14:37'],
    ]);
    assert.equal(watchedTrips.runs.find((run) => run.route === '53' && run.run === 'PM').clockIn, '11:50');
    assert.deepEqual(
      watchedTrips.runs.filter((run) => run.route === '53' && run.run === 'MID').map((run) => [run.clockIn, run.clockOut]),
      [['12:07', '13:25']]
    );
    const screen = earlyReleaseScreenFromRuns({ earlyPmAt: '11:00', earlyMidAt: '', earlyRelease: true }, watchedTrips.runs);
    assert.equal(screen.earlyMidAt, '11:40');
    assert.equal(screen.earlyPmAt, '11:50');
    assert.equal(darkBusScreen(11 * 60 + 40, screen), 'MID');
    assert.equal(darkBusScreen(11 * 60 + 50, screen), 'PM');
    assert.match(darkBusSwitchNote('AM', 'AM', earlyWithMid), /AM until 10:15 AM/);
    assert.match(darkBusSwitchNote('AM', 'AM', earlyWithMid), /MID until 11:30 AM/);

    const stored = [
      { route: '10', run: 'PM', clockIn: '11:55' },
      { route: '53', run: 'PM', clockIn: '11:55' },
      { route: '65', run: 'PM', clockIn: '12:00' },
      { route: '12', run: 'AM', clockIn: '06:15' },
      { route: '4', run: 'PM', clockIn: '13:40' },
    ];
    const regular = (route) => {
      const clocks = { 10: '14:05', 53: '14:10', 65: '14:20', 4: '14:00' };
      return [{ run: 'PM', clockIn: clocks[route] || '' }];
    };
    const restored = restoreRegularPmClocks(stored, regular, (route) => ({ 10: '11:55', 53: '11:50', 65: '12:00' }[route] || ''));
    assert.equal(restored.find((row) => row.route === '10').clockIn, '14:05');
    assert.equal(restored.find((row) => row.route === '53').clockIn, '14:10');
    assert.equal(restored.find((row) => row.route === '65').clockIn, '14:20');
    assert.equal(restored.find((row) => row.route === '12').clockIn, '06:15');
    assert.equal(restored.find((row) => row.route === '4').clockIn, '13:40');
  });

  it('turns a route pill with the start, the wait, and Power On', () => {
    assert.equal(darkBusPillTone(am, 6 * 60 + 40, 5), 'waiting');
    assert.equal(darkBusPills([am], 6 * 60 + 40, 5).length, 0);
    assert.equal(darkBusPillTone(am, 6 * 60 + 52, 5), 'yellow');
    assert.equal(darkBusPillTone(am, 6 * 60 + 56, 5), 'dark');
    assert.equal(darkBusPillTone({ ...am, poweredOnAt: '6:51' }, 6 * 60 + 52, 5), 'on');
    assert.equal(darkBusPillTone({ ...am, poweredOnAt: '6:51' }, 9 * 60, 5), 'on');
    assert.equal(darkBusPillTone(am, 9 * 60, 5), 'missed');
    assert.deepEqual(busesStarted([am], 9 * 60), ['61']);
    assert.deepEqual(busesInService([am], 9 * 60), []);
    assert.deepEqual(busesStarted([am], 6 * 60 + 40), []);
    assert.deepEqual(busesAwaitingPower([am], [], null, 6 * 60 + 40), []);
    assert.deepEqual(busesAwaitingPower([am], [], null, 6 * 60 + 50), ['61']);
    assert.deepEqual(busesAwaitingPower([am], [], null, 9 * 60), ['61']);
    const remembered = rememberPowerOns(null, [{ ...am, poweredOnAt: '6:51' }], '2026-12-03');
    assert.deepEqual(busesAwaitingPower([am], [], remembered, 9 * 60, '2026-12-03'), []);
    const afternoon = { ...am, run: 'PM', clockIn: '14:00', clockOut: '16:00' };
    assert.deepEqual(busesAwaitingPower([am, afternoon], [], remembered, 14 * 60, '2026-12-03'), ['61']);
    assert.deepEqual(
      busesAwaitingPower([am], [{ route: '10', usualBus: '61', spareBus: '9' }], null, 6 * 60 + 50),
      ['9']
    );
    assert.equal(darkBusHasFlash([am], 6 * 60 + 52, 5), false);
    assert.equal(darkBusHasFlash([am, sameStart, earlier], 6 * 60, 5), false);
    assert.equal(darkBusHasFlash([am], 6 * 60 + 56, 5), true);
    assert.equal(darkBusHasFlash([am], 9 * 60, 5), false);
    assert.equal(darkBusHasFlash([{ ...am, poweredOnAt: 6 * 60 + 51 }], 6 * 60 + 56, 5), false);
    const flashing = darkBusPills([am], 6 * 60 + 56, 5);
    assert.equal(flashing[0].tone, 'dark');
    const held = darkBusPills([am], 6 * 60 + 56, 5, [darkBusKey(flashing[0])]);
    assert.equal(held[0].tone, 'held');
    assert.equal(darkBusHasFlash([am], 6 * 60 + 56, 5, [darkBusKey(flashing[0])]), false);
    const checking = { ...am, powerPending: true };
    assert.equal(darkBusPillTone(checking, 6 * 60 + 56, 5), 'pending');
    assert.equal(darkBuses([checking], 6 * 60 + 56, 5).length, 0);
    const pendingMarkup = darkBusPageMarkup([checking], { nowMinutes: 6 * 60 + 56, graceMinutes: 5, tab: 'AM' });
    assert.match(pendingMarkup, /is-pending/);
    assert.match(pendingMarkup, /board-dark-spinner/);
    assert.match(pendingMarkup, /Checking Power On/);
    assert.doesNotMatch(pendingMarkup, /is-dark/);
    assert.doesNotMatch(pendingMarkup, /Never powered on/);
    const routes = darkBusBubbleRoutes(darkBusPills([am, checking], 6 * 60 + 56, 5));
    assert.deepEqual(
      routes.map((route) => route.route),
      ['10']
    );
    assert.deepEqual(darkBusBubbleLines(routes), ['Route 10 AM, Rhys Smoker, bus 61, has a dark bus.']);
    assert.deepEqual(darkBusBubbleLines([{ route: 'S 13' }, { bus: '40' }]), [
      'Route S 13 has a dark bus.',
      'Bus 40 has a dark bus.',
    ]);
    assert.deepEqual(
      studentCheckBubbleLines([{ route: '12', run: 'PM', driver: 'Ada', bus: '40' }]),
      ['Route 12 PM, Ada, bus 40, needs a Student Check.']
    );
  });

  it('groups route pills that share a start and shows the driver', () => {
    const runs = [sameStart, mid, am, earlier];
    const groups = darkBusGroups(darkBusPills(runs, 6 * 60 + 20, 5), 'AM');
    assert.deepEqual(
      groups.map((group) => group.label),
      ['6:15 AM']
    );
    const before = darkBusPageMarkup(runs, { nowMinutes: 6 * 60 + 14, graceMinutes: 5, tab: 'AM' });
    assert.match(before, /No clock-ins yet/);
    assert.doesNotMatch(before, /6:15 AM/);
    assert.doesNotMatch(before, /Route 2/);
    const atStart = darkBusPageMarkup([earlier], { nowMinutes: 6 * 60 + 15, graceMinutes: 5, tab: 'AM' });
    assert.match(atStart, /6:15 AM/);
    assert.match(atStart, /is-yellow/);
    assert.match(atStart, /board-dark-facts/);
    assert.match(atStart, /0 minutes since clock-in/);
    assert.match(atStart, /Not yet powered on/);
    assert.doesNotMatch(atStart, /Not powered on/);
    assert.doesNotMatch(atStart, /board-dark-info/);
    assert.doesNotMatch(atStart, /data-dark-key/);
    assert.doesNotMatch(atStart, /is-dark/);
    assert.doesNotMatch(atStart, /is-neutral/);
    const poweredAtStart = darkBusPageMarkup([{ ...earlier, poweredOnAt: '6:10' }], {
      nowMinutes: 6 * 60 + 15,
      graceMinutes: 5,
      tab: 'AM',
    });
    assert.match(poweredAtStart, /is-on/);
    assert.doesNotMatch(poweredAtStart, /is-yellow/);
    assert.doesNotMatch(poweredAtStart, /board-dark-info/);
    const started = darkBusGroups(darkBusPills(runs, 6 * 60 + 52, 5), 'AM');
    assert.deepEqual(
      started[1].pills.map((pill) => pill.route),
      ['10', '12']
    );
    const markup = darkBusPageMarkup(runs, { nowMinutes: 6 * 60 + 52, graceMinutes: 5, tab: 'AM' });
    assert.match(markup, /6:15 AM/);
    assert.match(markup, /6:50 AM/);
    assert.match(markup, /Rhys Smoker/);
    assert.match(markup, /driver-photos\/rhys-smoker\.jpg/);
    assert.match(markup, /board-dark-person/);
    assert.match(markup, /Route 10/);
    assert.match(markup, /Bus 61/);
    assert.match(markup, /Bus 49/);
    assert.match(markup, /Route 10, Rhys Smoker, Bus 61, not yet powered on/);
    assert.match(markup, /is-yellow/);
    assert.match(markup, /<article class="board-dark-pill is-yellow"/);
    assert.match(markup, /data-dark-key="79\|2\|am\|375"/);
    assert.match(markup, /Click to stop this route's alarm/);
    assert.match(markup, /board-dark-facts/);
    assert.doesNotMatch(markup, /board-dark-info/);
    assert.doesNotMatch(markup, /board-dark-pop/);
    assert.doesNotMatch(markup, /board-dark-activity-log/);
    assert.equal(darkBusAlarmStatement(earlier, 5), 'Route 2, Karen James, Bus 79, clock-in 6:15 AM, wait 5 minutes.');
    assert.equal(
      darkBusAlarmStatement({ ...am, clockIn: 6 * 60 + 50 }, 1),
      'Route 10, Rhys Smoker, Bus 61, clock-in 6:50 AM, wait 1 minute.'
    );
    assert.deepEqual(darkBusPillFacts({ ...earlier, clockIn: 6 * 60 + 15 }, 6 * 60 + 15), [
      '0 minutes since clock-in',
      'Not yet powered on',
    ]);
    assert.deepEqual(darkBusPillFacts({ clockIn: '6:50', poweredOnAt: '6:51' }, 6 * 60 + 51), [
      '1 minute since clock-in',
      'Powered on at 6:51 AM',
    ]);
    assert.match(markup, /37 minutes since clock-in/);
    assert.match(markup, /2 minutes since clock-in/);
    assert.match(markup, /Never powered on/);
    assert.match(markup, /Not yet powered on/);
    assert.doesNotMatch(markup, /Not powered on/);
    assert.doesNotMatch(markup, /Clock-in 6:15 AM/);
    assert.doesNotMatch(markup, /Wait 5 minutes/);
    const poweredLate = darkBusPageMarkup([{ ...earlier, lastPowerOnAt: '6:20' }], {
      nowMinutes: 6 * 60 + 30,
      graceMinutes: 5,
      tab: 'AM',
    });
    assert.match(poweredLate, /is-dark/);
    assert.match(poweredLate, /15 minutes since clock-in/);
    assert.match(poweredLate, /Never powered on/);
    assert.match(poweredLate, /data-dark-history/);
    assert.match(poweredLate, /data-history-bus="79"/);
    assert.match(poweredLate, /Power On times for Route 2 AM/);
    assert.match(poweredLate, /<\/button><button type="button" class="board-dark-history"/);
    assert.doesNotMatch(poweredLate, /Powered on at/);
    assert.doesNotMatch(markup, /Route 17/);
    const on = darkBusPageMarkup([{ ...am, poweredOnAt: '6:51' }], {
      nowMinutes: 6 * 60 + 56,
      graceMinutes: 5,
      tab: 'AM',
    });
    assert.match(on, /is-on/);
    assert.doesNotMatch(on, /is-dark/);
    assert.doesNotMatch(on, /data-dark-history/);
    assert.doesNotMatch(on, /board-dark-info/);
    assert.doesNotMatch(on, /minutes since clock-in/);
    const dismissed = darkBusPageMarkup([am], {
      nowMinutes: 6 * 60 + 56,
      graceMinutes: 5,
      tab: 'AM',
      acknowledged: [darkBusKey({ bus: am.bus, route: am.route, run: 'AM', clockIn: 6 * 60 + 50 })],
    });
    assert.match(dismissed, /is-held/);
    assert.match(dismissed, /data-dark-history/);
    assert.match(dismissed, /6 minutes since clock-in/);
    assert.match(dismissed, /Never powered on/);
    assert.doesNotMatch(dismissed, /board-dark-info/);
    assert.doesNotMatch(dismissed, /is-dark/);
    assert.doesNotMatch(dismissed, /data-dark-key/);
    const finished = darkBusPageMarkup([am], { nowMinutes: 9 * 60, graceMinutes: 5, tab: 'AM' });
    assert.match(finished, /is-missed/);
    assert.match(finished, /data-dark-history/);
    assert.match(finished, /Never powered on/);
    assert.doesNotMatch(finished, /Not powered on/);
    assert.doesNotMatch(finished, /Not yet powered on/);
    assert.doesNotMatch(finished, /is-neutral/);
    assert.doesNotMatch(finished, /is-dark/);
    assert.doesNotMatch(finished, /is-yellow/);
    const stayedGreen = darkBusPageMarkup([{ ...am, poweredOnAt: '6:51' }], {
      nowMinutes: 9 * 60,
      graceMinutes: 5,
      tab: 'AM',
    });
    assert.match(stayedGreen, /is-on/);
    assert.match(stayedGreen, /powered on/);
    assert.doesNotMatch(stayedGreen, /is-missed/);
    assert.doesNotMatch(stayedGreen, /is-neutral/);
    const remembered = rememberPowerOns(null, [{ ...am, poweredOnAt: '6:51' }], '2026-11-23');
    assert.equal(withRememberedPowerOns([{ ...am, poweredOnAt: '' }], remembered, '2026-11-23')[0].poweredOnAt, 6 * 60 + 51);
    assert.equal(withRememberedPowerOns([{ ...am, poweredOnAt: '' }], remembered, '2026-11-24')[0].poweredOnAt, '');
    assert.equal(
      rememberPowerOns(remembered, [{ ...am, poweredOnAt: '' }], '2026-11-23').ons[
        darkBusKey({ bus: am.bus, route: am.route, run: 'AM', clockIn: 6 * 60 + 50 })
      ],
      6 * 60 + 51
    );
    assert.deepEqual(
      powerOnActivity([
        { ...am, driver: 'Angela Smith', clockIn: '6:50', poweredOnAt: '6:52' },
        { route: '12', bus: '49', run: 'AM', driver: 'Masoud', clockIn: '6:15', poweredOnAt: '' },
      ]).map((line) => line.text),
      ['Angela powered on at 6:52 AM for the 6:50 AM clock-in']
    );
  });
});

describe('power on history', () => {
  const clockIn = 6 * 60 + 50;

  it('keeps the Power On that belongs to this clock-in, even when the key was turned earlier', () => {
    const rows = powerOnHistoryRows({
      dates: ['2026-12-08', '2026-12-09', '2026-12-10'],
      clockIn,
      siblings: [{ clockIn: 11 * 60 }],
      days: [
        {
          date: '2026-12-08',
          events: [
            { at: 6 * 60 + 22, on: true, off: false },
            { at: 8 * 60, on: false, off: true },
            { at: 11 * 60 + 5, on: true, off: false },
          ],
        },
        {
          date: '2026-12-09',
          events: [{ at: 7 * 60 + 2, on: true, off: false }],
        },
        { date: '2026-12-10', events: [], error: true },
      ],
    });
    assert.equal(rows[0].at, 6 * 60 + 22);
    assert.equal(rows[1].at, 7 * 60 + 2);
    assert.equal(rows[2].missing, true);
    assert.equal(typicalPowerOn(rows), 6 * 60 + 22);
    const markup = powerOnHistoryMarkup({ clockIn, rows });
    assert.match(markup, /Typical Power On is 6:22 AM, 28 minutes before the clock-in/);
    assert.match(markup, /Official clock-in is 6:50 AM/);
    assert.match(markup, /Tue, Dec 8/);
    assert.match(markup, /7:02 AM/);
    assert.match(markup, /12 minutes after the clock-in/);
    assert.match(markup, /Zonar did not answer/);
    assert.doesNotMatch(markup, /Power On was before the clock-in on/);
  });

  it('says when the usual Power On is after the official start', () => {
    const rows = powerOnHistoryRows({
      dates: ['2026-12-08', '2026-12-09'],
      clockIn,
      days: [
        { date: '2026-12-08', events: [{ at: 7 * 60 + 5, on: true, off: false }] },
        { date: '2026-12-09', events: [] },
      ],
    });
    assert.equal(rows[1].at, null);
    assert.equal(rows[1].missing, false);
    const markup = powerOnHistoryMarkup({ clockIn, rows });
    assert.match(markup, /Typical Power On is 7:05 AM, 15 minutes after the clock-in/);
    assert.match(markup, /Power On was after the clock-in on 1 of 2 school days/);
    assert.match(markup, /No Power On/);
  });

  it('shows example times from the last school days, with one day dark', () => {
    const dates = ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16'];
    const rows = examplePowerOnHistory(dates, clockIn);
    assert.equal(rows[0].at, clockIn - 28);
    assert.equal(rows[3].at, null);
    const markup = powerOnHistoryMarkup({ clockIn, rows, example: true });
    assert.match(markup, /Example times/);
    assert.match(markup, /before the clock-in/);
    assert.match(markup, /No Power On/);
    assert.match(markup, /Official clock-in is 6:50 AM/);
  });
});

describe('dark buses', () => {
  it('alerts when clock-in has passed and the bus has not powered on', () => {
    const alerts = darkBuses([am], 6 * 60 + 20);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].bus, '42');
    assert.equal(alerts[0].route, '12');
    assert.match(darkBusMarkup(alerts), /Bus 42/);
    assert.match(darkBusMarkup(alerts), /Route 12/);
    assert.match(darkBusMarkup(alerts), /Clock-in 6:15 AM/);
    assert.doesNotMatch(darkBusMarkup(alerts), /Power On/);
  });

  it('closes the alert when the bus powers on after the deadline and logs the start', () => {
    const late = darkBuses([{ ...am, poweredOnAt: '6:28' }], 6 * 60 + 40);
    assert.equal(late.length, 0);
    const log = darkBusLog([{ ...am, poweredOnAt: '6:28' }], [], {}, 6 * 60 + 40);
    assert.equal(log[0].verdict, 'Powered on');
    assert.match(log[0].detail, /Power On 6:28 AM was after the 6:15 AM deadline, so the alert closed/);
    assert.deepEqual(startupDismissals([{ ...am, poweredOnAt: '6:28' }], 6 * 60 + 40), ['42|12|am|375']);
    assert.deepEqual(startupDismissals([am], 6 * 60 + 40), []);
  });

  it('uses the Power On for this run and keeps the minute the alert first appeared', () => {
    const events = indexPowerEvents([
      { bus: '12', at: 9 * 60 + 34, on: true, off: false },
      { bus: '12', at: 9 * 60 + 41, on: false, off: true },
      { bus: '12', at: 10 * 60 + 2, on: true, off: false },
      { bus: '86', at: 10 * 60 + 40, on: true, off: false },
    ]);
    const mid = { route: '17', bus: '12', run: 'MID', clockIn: '9:55', clockOut: '12:30' };
    const powered = applyPowerOns(
      [mid, { route: '4', bus: '86', run: 'MID', clockIn: '10:40', clockOut: '12:30' }],
      events,
      11 * 60
    );
    assert.equal(powerOnForRun(events.get('12'), 9 * 60 + 55, 11 * 60), 10 * 60 + 2);
    assert.equal(powered[0].poweredOnAt, 10 * 60 + 2);
    assert.equal(powered[1].poweredOnAt, 10 * 60 + 40);
    const morningOnly = indexPowerEvents([{ bus: '61', at: 6 * 60 + 27, on: true, off: false }]);
    const angelaRuns = [
      { route: '10', bus: '61', run: 'AM', driver: 'Angela', clockIn: '6:25', clockOut: '8:30' },
      { route: '10', bus: '61', run: 'PM', driver: 'Angela', clockIn: '14:00', clockOut: '16:20' },
    ];
    const beforeClockIn = applyPowerOns(angelaRuns, morningOnly, 6 * 60 + 24);
    assert.equal(beforeClockIn[0].poweredOnAt, '');
    assert.equal(beforeClockIn[1].poweredOnAt, '');
    const angela = applyPowerOns(angelaRuns, morningOnly, 6 * 60 + 30);
    assert.equal(angela[0].poweredOnAt, 6 * 60 + 27);
    assert.equal(angela[1].poweredOnAt, '');
    assert.deepEqual(
      powerOnActivity(angela).map((line) => line.text),
      ['Angela powered on at 6:27 AM for the 6:25 AM clock-in']
    );
    const stillOn = applyPowerOns(angelaRuns, morningOnly, 14 * 60);
    assert.equal(stillOn[1].poweredOnAt, 6 * 60 + 27);
    const parked = indexPowerEvents([
      { bus: '61', at: 6 * 60 + 27, on: true, off: false },
      { bus: '61', at: 8 * 60 + 30, on: false, off: true },
    ]);
    const afternoonOff = applyPowerOns(angelaRuns, parked, 14 * 60);
    assert.equal(afternoonOff[1].poweredOnAt, '');
    assert.equal(darkBuses([afternoonOff[1]], 14 * 60 + 4, 5).length, 0);
    assert.equal(darkBuses([afternoonOff[1]], 14 * 60 + 5, 5).length, 1);
    const duringWait = applyPowerOns(
      angelaRuns,
      indexPowerEvents([
        { bus: '61', at: 6 * 60 + 27, on: true, off: false },
        { bus: '61', at: 8 * 60 + 30, on: false, off: true },
        { bus: '61', at: 14 * 60 + 3, on: true, off: false },
      ]),
      14 * 60 + 3
    );
    assert.equal(duringWait[1].poweredOnAt, 14 * 60 + 3);
    assert.equal(darkBuses([duringWait[1]], 14 * 60 + 3, 5).length, 0);
    const darcie = applyPowerOns(
      [
        { route: '18', bus: '80', run: 'AM', driver: 'Darcie', clockIn: '6:20', clockOut: '8:40' },
        { route: '18', bus: '80', run: 'PM', driver: 'Darcie', clockIn: '14:05', clockOut: '16:30' },
      ],
      indexPowerEvents([
        { bus: '80', at: 6 * 60 + 26, on: true, off: false },
        { bus: '80', at: 8 * 60 + 40, on: false, off: true },
        { bus: '80', at: 13 * 60 + 58, on: true, off: false },
      ]),
      14 * 60 + 10
    );
    assert.equal(darcie[0].poweredOnAt, 6 * 60 + 26);
    assert.equal(darcie[1].poweredOnAt, 13 * 60 + 58);
    const earlyKey = indexPowerEvents([{ bus: '61', at: 6 * 60 + 22, on: true, off: false }]);
    assert.equal(powerOnForRun(earlyKey.get('61'), 6 * 60 + 25, 6 * 60 + 24), null);
    assert.equal(powerOnForRun(earlyKey.get('61'), 6 * 60 + 25, 6 * 60 + 25), 6 * 60 + 22);
    const afterClockOut = applyPowerOns(
      [
        { route: '10', bus: '61', run: 'AM', clockIn: '6:25', clockOut: '8:30' },
        { route: '10', bus: '61', run: 'PM', clockIn: '14:00', clockOut: '14:10' },
      ],
      indexPowerEvents([
        { bus: '61', at: 6 * 60 + 20, on: true, off: false },
        { bus: '61', at: 8 * 60 + 30, on: false, off: true },
        { bus: '61', at: 14 * 60 + 20, on: true, off: false },
        { bus: '61', at: 14 * 60 + 25, on: false, off: true },
      ]),
      15 * 60
    );
    assert.equal(afterClockOut[0].poweredOnAt, 6 * 60 + 20);
    assert.equal(afterClockOut[1].poweredOnAt, 14 * 60 + 20);
    const afternoonOnly = applyPowerOns(
      [
        { route: '10', bus: '61', run: 'AM', clockIn: '6:25', clockOut: '8:30' },
        { route: '10', bus: '61', run: 'PM', clockIn: '14:00', clockOut: '4:20' },
      ],
      indexPowerEvents([{ bus: '61', at: 14 * 60 + 5, on: true, off: false }]),
      15 * 60
    );
    assert.equal(afternoonOnly[0].poweredOnAt, '');
    assert.equal(afternoonOnly[1].poweredOnAt, 14 * 60 + 5);
    const late = darkBuses([powered[0]], 11 * 60, 1);
    assert.equal(late.length, 0);
    const started = darkBusLog([powered[0]], [], {}, 11 * 60, 1);
    assert.equal(started[0].verdict, 'Powered on');
    assert.match(started[0].detail, /Power On 10:02 AM was after the 9:56 AM deadline, so the alert closed/);
    const missed = darkBuses([{ ...powered[0], poweredOnAt: '' }], 11 * 60, 1);
    assert.equal(missed.length, 1);
    const first = rememberAlertTimes(null, missed, 11 * 60, '2026-11-19');
    assert.equal(first.times[darkBusKey(missed[0])], 9 * 60 + 56);
    const again = rememberAlertTimes(first, missed, 11 * 60 + 20, '2026-11-19');
    assert.equal(again.times[darkBusKey(missed[0])], 9 * 60 + 56);
    const shown = withAlertedAt(missed, again);
    assert.match(darkBusMarkup(shown), /Alerted 9:56 AM/);
    assert.doesNotMatch(darkBusMarkup(shown), /Power On/);
    assert.equal(darkBuses([powered[1]], 11 * 60, 1).length, 0);
  });

  it('explains bus 61 at a 6:50 clock-in with a one minute wait', () => {
    const bus61 = {
      route: '10',
      bus: '61',
      run: 'AM',
      clockIn: '6:50',
      clockOut: '9:05',
      poweredOnAt: '',
    };
    const atSixFifty = darkBusLog([bus61], [], {}, 6 * 60 + 50, 1);
    assert.equal(atSixFifty[0].verdict, 'Waiting');
    assert.match(atSixFifty[0].detail, /Due at 6:51 AM/);

    const missed = darkBusLog([bus61], [], {}, 6 * 60 + 51, 1);
    assert.equal(missed[0].verdict, 'Dark');
    assert.match(darkBusLogMarkup(missed, { nowMinutes: 6 * 60 + 51, graceMinutes: 1 }), /Bus 61/);
    assert.match(darkBusLogMarkup(missed, { nowMinutes: 6 * 60 + 51, graceMinutes: 1 }), /1 minute/);

    const onTime = darkBusLog([{ ...bus61, poweredOnAt: '6:50' }], [], {}, 6 * 60 + 51, 1);
    assert.equal(onTime[0].verdict, 'Powered on');

    const noStart = darkBusLog([{ ...bus61, clockIn: '' }], [], {}, 6 * 60 + 51, 1);
    assert.equal(noStart[0].verdict, 'No clock-in');

    const badStart = darkBusLog([{ ...bus61, clockIn: '6:50 AM' }], [], {}, 6 * 60 + 51, 1);
    assert.equal(badStart[0].verdict, 'No clock-in');
    assert.match(badStart[0].detail, /6:50 AM/);

    const key = darkBusKey({ bus: '61', route: '10', run: 'AM', clockIn: 6 * 60 + 50 });
    const dismissed = darkBusLog([bus61], [], {}, 6 * 60 + 51, 1, [key]);
    assert.equal(dismissed[0].verdict, 'Dismissed');

    const shop = darkBusLog(
      [bus61],
      [{ route: '10', run: '', usualBus: '61', spareBus: '7' }],
      { '7|am': { poweredOnAt: '6:48' } },
      6 * 60 + 51,
      1
    );
    assert.equal(shop[0].bus, '7');
    assert.match(shop[0].detail, /Usual bus 61 is out/);
    assert.equal(shop[0].verdict, 'Powered on');
  });

  it('stays quiet before clock-in and after a Power On by the deadline', () => {
    assert.equal(darkBuses([am], 6 * 60 + 10).length, 0);
    assert.equal(darkBuses([{ ...am, poweredOnAt: '6:14' }], 7 * 60).length, 0);
  });

  it('stops the alert once the run is over', () => {
    assert.equal(darkBuses([am], 10 * 60).length, 0);
    const open = { ...am, clockOut: '' };
    assert.equal(darkBuses([open], 7 * 60).length, 1);
    assert.equal(darkBuses([open], 6 * 60 + 15 + 180).length, 0);
  });

  it('honors a grace period and names the route when the bus number is missing', () => {
    assert.equal(darkBuses([am], 6 * 60 + 18, 5).length, 0);
    const alerts = darkBuses([{ ...am, bus: '' }], 6 * 60 + 30);
    assert.match(darkBusMarkup(alerts), /Route 12/);
    assert.doesNotMatch(darkBusMarkup(alerts), /Bus /);
  });
});

describe('out of service Routefinder sync', () => {
  const at = (hour, minute, second = 0) => new Date(2026, 10, 20, hour, minute, second);
  const seven = [7 * 60];

  it('collects each route segment clock-in once', () => {
    assert.deepEqual(
      routeSegmentStartMinutes([
        { route: '12', run: 'AM', clockIn: '6:15' },
        { route: '4', run: 'AM', clockIn: '6:15' },
        { route: '12', run: 'PM', clockIn: '14:00' },
        { route: '', bus: '9', clockIn: '6:40' },
        { route: '8', run: 'MID', clockIn: '' },
      ]),
      [6 * 60 + 15, 14 * 60]
    );
  });

  it('asks Routefinder every ten minutes, and every minute in the ten minutes before a segment starts', () => {
    assert.equal(substitutionSyncDue({ now: at(6, 0), lastCheckAt: null, starts: seven }), true);
    assert.equal(substitutionSyncDue({ now: at(6, 9), lastCheckAt: at(6, 0), starts: seven }), false);
    assert.equal(substitutionSyncDue({ now: at(6, 10), lastCheckAt: at(6, 0), starts: seven }), true);
    assert.equal(substitutionSyncDue({ now: at(6, 49), lastCheckAt: at(6, 40), starts: seven }), false);
    assert.equal(substitutionSyncDue({ now: at(6, 50), lastCheckAt: at(6, 40), starts: seven }), true);
    assert.equal(substitutionSyncDue({ now: at(6, 50, 30), lastCheckAt: at(6, 50), starts: seven }), false);
    assert.equal(substitutionSyncDue({ now: at(6, 51), lastCheckAt: at(6, 50), starts: seven }), true);
    assert.equal(substitutionSyncDue({ now: at(6, 59), lastCheckAt: at(6, 58), starts: seven }), true);
    assert.equal(substitutionSyncDue({ now: at(7, 0), lastCheckAt: at(6, 59), starts: seven }), false);
    assert.equal(substitutionSyncDue({ now: at(7, 9), lastCheckAt: at(7, 0), starts: seven }), false);
    assert.equal(substitutionSyncDue({ now: at(7, 10), lastCheckAt: at(7, 0), starts: seven }), true);
    assert.equal(
      substitutionSyncDue({ now: at(6, 16), lastCheckAt: at(6, 15), starts: [6 * 60 + 15, 6 * 60 + 20] }),
      true
    );
  });
});

describe('out of service', () => {
  it('keeps one spare assignment per route and names the usual bus', () => {
    const once = addOutOfService([], { route: '12', usualBus: '42', spareBus: '7', note: 'In the shop' });
    const replaced = addOutOfService(once, { route: ' 12 ', usualBus: '42', spareBus: '9', note: '' });
    const both = addOutOfService(replaced, { route: '4', usualBus: '15', spareBus: '3', note: 'Flat' });
    assert.deepEqual(
      both.map((row) => [row.route, row.spareBus]),
      [
        ['4', '3'],
        ['12', '9'],
      ]
    );
    const markup = outOfServiceMarkup(both);
    assert.match(markup, /42-9/);
    assert.match(markup, /15-3/);
    assert.equal(markup.match(/42-9/g).length, 3);
    assert.doesNotMatch(markup, /Take down/);
    assert.equal(removeOutOfService(both, '12').length, 1);
    assert.match(outOfServiceMarkup([]), /No buses are out of service/);
    assert.throws(() => addOutOfService([], { route: '12', usualBus: '42', spareBus: '' }), /spare/);
    assert.match(outOfServiceMarkup([{ route: '12', usualBus: '42', spareBus: '', note: '' }]), /42-/);
    const morning = outOfServiceMarkup([
      { route: '6', usualBus: '11', spareBus: '45', run: 'AM' },
      { route: '12', usualBus: '49', spareBus: '9', run: 'PM' },
    ]);
    const am = morning.match(/aria-label="AM"[\s\S]*?<\/section>/)?.[0] || '';
    const mid = morning.match(/aria-label="MID"[\s\S]*?<\/section>/)?.[0] || '';
    const pm = morning.match(/aria-label="PM"[\s\S]*?<\/section>/)?.[0] || '';
    assert.match(am, /11-45/);
    assert.doesNotMatch(am, /49-9/);
    assert.match(mid, /board-oos-none/);
    assert.doesNotMatch(mid, /11-45|49-9/);
    assert.match(pm, /49-9/);
    assert.doesNotMatch(pm, /11-45/);
  });

  it('draws the transportation key rack by bus number and marks buses that are out', () => {
    const markup = keyRackMarkup([
      { usualBus: '14' },
      { usualBus: 'A41' },
    ]);
    assert.equal(markup.match(/data-oos-hook=/g).length, 89);
    assert.match(markup, /data-oos-hook="1"/);
    assert.match(markup, /data-oos-hook="13"/);
    assert.match(markup, /data-oos-hook="28"/);
    assert.match(markup, /data-oos-hook="29"/);
    assert.match(markup, /data-oos-hook="53"/);
    assert.match(markup, /data-oos-hook="88"/);
    assert.match(markup, /data-oos-hook="A41"[^>]*aria-pressed="true"/);
    assert.match(markup, /data-oos-hook="14"[^>]*aria-pressed="true"/);
    assert.match(markup, /data-oos-hook="18"[^>]*aria-pressed="false"/);
    assert.equal(markup.match(/board-key-tag/g).length, 2);
    assert.equal(markup.match(/board-key-icon/g).length, 87);
    assert.match(markup, /data-oos-hook="14"[^>]*data-oos-tip="No spare"/);
    assert.equal(markup.match(/board-key-gap/g).length, 1);
    assert.doesNotMatch(markup, /data-oos-hook="89"|data-oos-hook="90"|data-oos-hook="A3"|data-oos-hook="A7"/);
    const saved = [{ id: '14', route: '12', usualBus: '14', spareBus: '9', note: 'Shop', covers: 'today' }];
    const view = outOfServiceManagerView(saved);
    assert.match(view.rack, /data-oos-hook="14"[^>]*aria-pressed="true"/);
    assert.match(view.rack, /data-oos-tip="Route 12&#10;Spare 9&#10;Today only&#10;Shop"/);
    const panel = keyRackPanelMarkup(saved, '14');
    assert.equal(panel.match(/Route 12/g).length, 1);
    assert.match(panel, /Spare 9/);
    assert.match(panel, /Today only/);
    assert.match(panel, /Shop/);
    assert.match(panel, /data-oos-edit="14"/);
    assert.match(panel, /Back in service/);
    assert.equal(keyRackPanelMarkup(saved, '15'), '');
    const row = {
      route: '12',
      usualBus: '14',
      spares: { AM: '9', MID: '9', PM: '45' },
      periods: [{ start: '2026-12-03', end: '2026-12-03' }],
    };
    const cell = (markup, bus) => {
      const at = markup.indexOf(`data-oos-hook="${bus}"`);
      return markup.slice(markup.lastIndexOf('<button', at), markup.indexOf('</button>', at));
    };
    const covering = keyRackMarkup([row], '2026-12-03', 'AM');
    assert.match(cell(covering, '9'), /board-key-icon/);
    assert.match(cell(covering, '9'), /class="board-key is-assigned"/);
    assert.match(cell(covering, '9'), /Spare for route 12/);
    assert.doesNotMatch(covering, /board-key-route/);
    assert.match(cell(covering, '14'), /board-key-tag/);
    const afternoon = keyRackMarkup([row], '2026-12-03', 'PM');
    assert.match(cell(afternoon, '45'), /board-key-icon/);
    assert.match(cell(afternoon, '45'), /Spare for route 12/);
    assert.doesNotMatch(cell(afternoon, '9'), /Spare for route/);
    assert.doesNotMatch(afternoon, /board-key-route/);
    const unnamed = {
      usualBus: '14',
      spares: { AM: '9', MID: '9', PM: '9' },
      periods: [{ start: '2026-12-03', end: '2026-12-03' }],
    };
    const lookedUp = keyRackMarkup([unnamed], '2026-12-03', 'AM', { '14': '12' });
    assert.match(cell(lookedUp, '9'), /Spare for route 12/);
    assert.match(cell(lookedUp, '9'), /board-key-icon/);
    assert.doesNotMatch(lookedUp, /board-key-route/);
    const morningOnly = {
      route: '6',
      usualBus: '11',
      spareBus: '38',
      run: 'AM',
      periods: [{ start: '2026-12-03', end: '2026-12-03' }],
    };
    const duringMorning = keyRackMarkup([morningOnly], '2026-12-03', 'AM');
    assert.match(cell(duringMorning, '11'), /<span class="board-key-tag"/);
    assert.doesNotMatch(cell(duringMorning, '11'), /is-remembered/);
    const afterMorning = keyRackMarkup([morningOnly], '2026-12-03', 'MID');
    assert.match(cell(afterMorning, '11'), /is-remembered/);
    assert.doesNotMatch(cell(afterMorning, '11'), /aria-haspopup/);
    assert.match(cell(afterMorning, '11'), /Take the tag off/);
    assert.match(cell(afterMorning, '11'), /Tag was up for AM/);
    assert.match(cell(afterMorning, '11'), /aria-pressed="false"/);
    const afterDay = keyRackMarkup([morningOnly], '2026-12-03', 'PM');
    assert.match(cell(afterDay, '11'), /is-remembered/);
    assert.match(cell(afterDay, '11'), /Take the tag off/);
    assert.match(cell(afterDay, '11'), /Tag was up for AM/);
    const nextMorning = keyRackMarkup([morningOnly], '2026-12-04', 'AM');
    assert.match(cell(nextMorning, '11'), /board-key-icon/);
    assert.doesNotMatch(cell(nextMorning, '11'), /board-key-tag/);
    const afternoonOnly = keyRackMarkup(
      [{ usualBus: '40', spareBus: '69', run: 'PM', periods: [{ start: '2026-12-03', end: '2026-12-03' }] }],
      '2026-12-03',
      'AM'
    );
    assert.match(cell(afternoonOnly, '40'), /board-key-icon/);
    assert.match(cell(afternoonOnly, '40'), /Tag goes up for PM/);
    assert.doesNotMatch(cell(afternoonOnly, '40'), /board-key-tag/);
    const returns = {
      usualBus: '19',
      spares: { AM: '62', MID: '19', PM: '62' },
      periods: [{ start: '2026-12-03', end: '2026-12-03' }],
    };
    const midReturn = keyRackMarkup([returns], '2026-12-03', 'MID');
    assert.match(cell(midReturn, '19'), /is-remembered/);
    assert.match(cell(midReturn, '19'), /Tag was up for AM/);
    assert.match(cell(midReturn, '19'), /Tag goes up for PM/);
    const backOn = {
      usualBus: '10',
      spares: { AM: '38', MID: '10', PM: '10' },
      periods: [{ start: '2026-12-03', end: '2026-12-03' }],
    };
    const backMorning = keyRackMarkup([backOn], '2026-12-03', 'AM');
    assert.match(cell(backMorning, '10'), /<span class="board-key-tag"/);
    assert.doesNotMatch(cell(backMorning, '10'), /is-remembered/);
    assert.match(cell(backMorning, '10'), /AM spare 38/);
    assert.match(cell(backMorning, '10'), /MID no spare marked/);
    assert.match(cell(backMorning, '10'), /PM no spare marked/);
    assert.doesNotMatch(cell(backMorning, '10'), /stays on/);
    const backAfternoon = keyRackMarkup([backOn], '2026-12-03', 'PM');
    assert.match(cell(backAfternoon, '10'), /is-remembered/);
    assert.match(cell(backAfternoon, '10'), /Take the tag off/);
    assert.match(cell(backAfternoon, '10'), /Tag was up for AM/);
    const backNextDay = keyRackMarkup([backOn], '2026-12-04', 'PM');
    assert.match(cell(backNextDay, '10'), /board-key-icon/);
    assert.doesNotMatch(cell(backNextDay, '10'), /board-key-tag/);
  });

  it('lists when a red tag goes on a hook and when it comes off', () => {
    const rows = [
      { usualBus: '10', spares: { AM: '38', MID: '10', PM: '10' }, periods: [{ start: '2026-12-03', end: '2026-12-03' }] },
      { usualBus: '19', spares: { AM: '62', MID: '19', PM: '62' }, periods: [{ start: '2026-12-03', end: '2026-12-03' }] },
      { usualBus: '37', spares: { AM: '37', MID: '52', PM: '52' }, periods: [{ start: '2026-12-03', end: '2026-12-03' }] },
      { usualBus: '40', spares: { AM: '40', MID: '40', PM: '69' }, periods: [{ start: '2026-12-03', end: '2026-12-03' }] },
    ];
    const morning = tagReminderMarkup(rows, { date: '2026-12-03', portion: 'AM' });
    assert.match(morning, />AM</);
    assert.match(morning, /Put a tag on 10 and 19/);
    assert.doesNotMatch(morning, /9:30 AM/);
    assert.doesNotMatch(morning, /1:00 PM/);
    assert.doesNotMatch(morning, /Tomorrow/);
    assert.doesNotMatch(morning, /37/);
    assert.doesNotMatch(morning, /40/);
    const duringMid = tagReminderMarkup(rows, { date: '2026-12-03', portion: 'MID' });
    assert.match(duringMid, /9:30 AM/);
    assert.match(duringMid, /Put a tag on 37/);
    assert.match(duringMid, /Take the tag off 10 and 19/);
    assert.doesNotMatch(duringMid, /1:00 PM/);
    assert.doesNotMatch(duringMid, /Tomorrow/);
    assert.doesNotMatch(duringMid, /40/);
    const evening = tagReminderMarkup(rows, { date: '2026-12-03', portion: 'PM' });
    assert.match(evening, /1:00 PM/);
    assert.match(evening, /Put a tag on 19 and 40/);
    assert.match(evening, /9:30 AM/);
    assert.match(evening, /Take the tag off 10/);
    assert.doesNotMatch(evening, /Take the tag off 10 and 19/);
    assert.doesNotMatch(evening, /Tomorrow/);
    const nextDay = tagReminderMarkup(rows, { date: '2026-12-04', portion: 'PM' });
    assert.match(nextDay, /Take the tag off 19, 37, and 40/);
    assert.doesNotMatch(nextDay, /Take the tag off 10/);
    const dayAfter = tagReminderMarkup(rows, { date: '2026-12-05', portion: 'AM' });
    assert.match(dayAfter, /No tag changes for this part of the day/);
    const steady = tagReminderMarkup(
      [{ usualBus: '14', spares: { AM: '9', MID: '9', PM: '9' }, periods: [{ start: '2026-12-03', end: 'indefinitely' }] }],
      { date: '2026-12-03', portion: 'AM' }
    );
    assert.match(steady, /Put a tag on 14/);
    assert.doesNotMatch(steady, /9:30 AM/);
    const steadyMid = tagReminderMarkup(
      [{ usualBus: '14', spares: { AM: '9', MID: '9', PM: '9' }, periods: [{ start: '2026-12-03', end: 'indefinitely' }] }],
      { date: '2026-12-03', portion: 'MID' }
    );
    assert.match(steadyMid, /No tag changes for this part of the day/);
    const swapped = tagReminderMarkup(
      [{ usualBus: '14', spares: { AM: '9', MID: '9', PM: '45' }, periods: [{ start: '2026-12-03', end: 'indefinitely' }] }],
      { date: '2026-12-03', portion: 'PM' }
    );
    assert.match(swapped, /No tag changes for this part of the day/);
    const later = tagReminderMarkup(
      [{ usualBus: '22', spareBus: '45', run: 'PM', periods: [{ start: '2026-12-04', end: '2026-12-04' }] }],
      { date: '2026-12-03', portion: 'PM' }
    );
    assert.match(later, /No tag changes for this part of the day/);
    assert.doesNotMatch(later, /Tomorrow/);
    assert.doesNotMatch(later, /22/);
    const early = tagReminderMarkup(
      [{ usualBus: '11', spareBus: '38', run: 'AM', periods: [{ start: '2026-12-03', end: '2026-12-03' }] }],
      { date: '2026-12-03', portion: 'AM', screen: { earlyRelease: true, earlyPmAt: '11:00', earlyMidAt: '' } }
    );
    assert.match(early, /Put a tag on 11/);
    assert.doesNotMatch(early, /11:00 AM/);
    assert.doesNotMatch(early, /9:30 AM/);
    const earlyAfternoon = tagReminderMarkup(
      [{ usualBus: '11', spareBus: '38', run: 'AM', periods: [{ start: '2026-12-03', end: '2026-12-03' }] }],
      { date: '2026-12-03', portion: 'PM', screen: { earlyRelease: true, earlyPmAt: '11:00', earlyMidAt: '' } }
    );
    assert.match(earlyAfternoon, /11:00 AM/);
    assert.match(earlyAfternoon, /Take the tag off 11/);
    const view = outOfServiceManagerView(rows, { date: '2026-12-03', portion: 'PM' });
    assert.match(view.reminders, /1:00 PM/);
    assert.match(view.reminders, /Put a tag on 19 and 40/);
    assert.match(view.rack, /class="board-key is-remembered" data-oos-hook="10"/);
    assert.doesNotMatch(view.reminders, /Tomorrow/);
  });

  it('checks each out-of-service bus against the bus assigned to it', () => {
    const rows = [
      {
        usualBus: '14',
        spares: { AM: '9', MID: '9', PM: '45' },
        days: { '2026-12-04': { AM: '22', MID: '22', PM: '22' } },
        periods: [{ start: '2026-12-03', end: '2026-12-04' }],
      },
      {
        route: '6',
        usualBus: '11',
        spareBus: '38',
        run: 'AM',
        periods: [{ start: '2026-12-03', end: '2026-12-03' }],
      },
      {
        usualBus: '10',
        spares: { AM: '38', MID: '10', PM: '10' },
        periods: [{ start: '2026-12-03', end: '2026-12-03' }],
      },
    ];
    const options = {
      date: '2026-12-03',
      portion: 'PM',
      busRoutes: { '14': '12' },
      busRoutesByPortion: {
        AM: { '14': '12' },
        MID: { '14': '12' },
        PM: { '14': '19' },
      },
      reg: [{ bus: '11', kind: 'HDX 78P' }],
      wheelchairs: { '12': 2 },
    };
    const view = outOfServiceManagerView(rows, options);
    const cell = (markup, bus) => {
      const at = markup.indexOf(`data-oos-hook="${bus}"`);
      return markup.slice(markup.lastIndexOf('<button', at), markup.indexOf('</button>', at));
    };
    const grid = (markup, portion) => {
      const at = markup.indexOf(`data-logic-portion="${portion}"`);
      const start = markup.lastIndexOf('<section', at);
      return markup.slice(start, markup.indexOf('</section>', at));
    };
    const mark = (chart, bus, spare) => {
      const rowAt = chart.indexOf(`data-logic-bus="${bus}"`);
      const row = chart.slice(chart.lastIndexOf('<tr', rowAt), chart.indexOf('</tr>', rowAt));
      const at = row.indexOf(`data-logic-spare="${spare}"`);
      return row.slice(row.lastIndexOf('<td', at), row.indexOf('>', at));
    };
    assert.equal(view.currentPortion, 'PM');
    assert.match(cell(view.rack, '45'), /board-key-icon/);
    assert.match(cell(view.rack, '45'), /Spare for route 12/);
    assert.doesNotMatch(view.rack, /board-key-route/);
    const morning = grid(view.logic, 'AM');
    const midday = grid(view.logic, 'MID');
    const afternoon = grid(view.logic, 'PM');
    assert.match(morning, /data-logic-column="9"/);
    assert.match(morning, /data-logic-column="38"/);
    assert.match(morning, /--logic-rows:3/);
    assert.match(morning, /--logic-cols:2/);
    assert.match(morning, /data-logic-bus="14"[^>]*>[\s\S]*?board-oos-mark is-crossed[\s\S]*?board-oos-x/);
    assert.match(morning, /data-logic-column="9"[^>]*>[\s\S]*?<span class="board-spare-badge">9<\/span>/);
    assert.match(morning, /data-logic-column="38"[^>]*>[\s\S]*?<span class="board-spare-badge">38<\/span>/);
    assert.doesNotMatch(morning.match(/data-logic-column="9"[\s\S]*?<\/th>/)[0], /board-oos-x/);
    assert.deepEqual(
      [...morning.matchAll(/data-logic-bus="([^"]+)"/g)].map((match) => match[1]),
      ['11', '14', '10']
    );
    assert.deepEqual(
      [...morning.matchAll(/data-logic-route="([^"]*)"/g)].map((match) => match[1]),
      ['6', '12', '']
    );
    assert.match(midday, /data-logic-column="9"/);
    assert.doesNotMatch(midday, /data-logic-column="\?"/);
    assert.match(morning, /Route 12/);
    assert.match(morning, /Needs 2 wheelchairs/);
    assert.match(morning, /HDX 78P/);
    assert.match(morning, /Route 6/);
    assert.match(mark(morning, '14', '9'), /is-match/);
    assert.doesNotMatch(mark(morning, '14', '38'), /is-match/);
    assert.match(mark(morning, '11', '38'), /is-match/);
    assert.match(mark(morning, '10', '38'), /is-match/);
    assert.doesNotMatch(midday, /data-logic-bus="11"/);
    assert.doesNotMatch(midday, /data-logic-bus="10"/);
    assert.match(mark(midday, '14', '9'), /is-match/);
    assert.doesNotMatch(midday, /data-logic-column="10"/);
    assert.match(afternoon, /is-now/);
    assert.match(afternoon, /Route 19/);
    assert.match(mark(afternoon, '14', '45'), /is-match/);
    assert.match(afternoon, /data-logic-portion="PM"/);
    assert.doesNotMatch(afternoon, /data-logic-bus="10"/);
    const unknowns = logicGridMarkup(
      [
        { id: 'ten', usualBus: '10', route: '15', spares: { AM: '', MID: '10', PM: '10' }, periods: [{ start: '2026-12-03', end: '2026-12-03' }] },
        { id: 'nineteen', usualBus: '19', route: '75', spares: { AM: '19', MID: '', PM: '19' }, periods: [{ start: '2026-12-03', end: '2026-12-03' }] },
      ],
      { date: '2026-12-03' }
    );
    const unknownMorning = grid(unknowns, 'AM');
    const unknownMid = grid(unknowns, 'MID');
    assert.match(unknownMorning, /data-logic-bus="10"/);
    assert.match(unknownMorning, /data-oos-edit="ten"/);
    assert.match(unknownMorning, /put this bus back in service/);
    assert.match(unknownMorning, /board-logic-plus/);
    assert.doesNotMatch(unknownMorning, /data-logic-bus="19"/);
    assert.match(unknownMid, /data-logic-bus="19"/);
    assert.match(unknownMid, /data-logic-route="75"[^>]*data-logic-portion="MID"/);
    assert.doesNotMatch(unknownMid, /data-logic-bus="10"/);
    assert.match(grid(unknowns, 'PM'), /None/);
    assert.doesNotMatch(afternoon, /data-logic-bus="11"/);
    const nextDay = outOfServiceManagerView(rows, { ...options, date: '2026-12-04', portion: '' });
    assert.match(mark(grid(nextDay.logic, 'AM'), '14', '22'), /is-match/);
    assert.doesNotMatch(grid(nextDay.logic, 'AM'), /data-logic-bus="11"/);
    assert.match(grid(outOfServiceManagerView(rows, { ...options, date: '2026-12-05' }).logic, 'AM'), /None/);
    assert.equal(outOfServiceManagerView([]).logic.match(/None/g).length, 3);
  });

  it('steps the out-of-service charts across past and future dates', () => {
    const rows = [
      { usualBus: '12', spareBus: '29', periods: [{ start: '2026-12-03', end: '2026-12-03' }] },
      { usualBus: '14', spareBus: '42', periods: [{ start: '2026-12-05', end: '2026-12-05' }] },
    ];
    const earlier = outOfServiceManagerView(rows, { date: '2026-12-04', portion: 'AM', chartDate: '2026-12-03' });
    assert.match(earlier.logicNav, /data-logic-step="-1"/);
    assert.match(earlier.logicNav, /aria-label="Forward to the next chart date"/);
    assert.match(earlier.logicNav, /data-logic-date="2026-12-03"[^>]*aria-current="date"/);
    assert.match(earlier.logic, /data-logic-bus="12"/);
    assert.doesNotMatch(earlier.logic, /data-logic-bus="14"/);
    assert.doesNotMatch(earlier.logic, /board-logic-now/);
    const later = outOfServiceManagerView(rows, { date: '2026-12-04', portion: 'AM', chartDate: '2026-12-05' });
    assert.match(later.logic, /data-logic-bus="14"/);
    assert.doesNotMatch(later.logic, /data-logic-bus="12"/);
    const live = outOfServiceManagerView(rows, { date: '2026-12-04', portion: 'AM' });
    assert.match(live.logic, /board-logic-now/);
    assert.match(live.logicNav, /data-logic-date="2026-12-04"[^>]*aria-current="date"/);
    const pending = keyRackMarkup(
      [{ usualBus: '14', spareBus: '42', periods: [{ start: '2026-12-05', end: '2026-12-05' }] }],
      '2026-12-04',
      'AM'
    );
    assert.doesNotMatch(pending, /is-later/);
    assert.match(pending, /Tag goes up/);
    assert.equal(shiftBoardDate('2026-12-06', -1), '2026-12-05');
    assert.equal(shiftBoardDate('2026-12-06', 1), '2026-12-07');
  });

  it('keeps a bus out between a start date and an end date, including more than one period', () => {
    const saved = addOutOfService([], {
      usualBus: '14',
      spares: { AM: '9', MID: '9', PM: '9' },
      periods: [
        { start: '2026-11-25', end: '2026-11-27' },
        { start: '2026-12-08', end: 'indefinitely' },
        { start: '2026-12-01', end: '2026-11-01' },
      ],
    });
    assert.deepEqual(saved[0].periods, [
      { start: '2026-11-25', end: '2026-11-27' },
      { start: '2026-12-08', end: 'indefinitely' },
    ]);
    assert.match(outOfServiceMarkup(saved, '2026-11-26'), /14-9/);
    assert.match(outOfServiceMarkup(saved, '2026-12-01'), /No buses are out of service/);
    assert.match(outOfServiceMarkup(saved, '2026-12-09'), /14-9/);
    const waiting = keyRackMarkup(saved, '2026-11-20');
    assert.match(waiting, /data-oos-hook="14"[^>]*aria-pressed="true"/);
    assert.match(waiting, /Nov 25/);
    assert.match(waiting, /Indefinitely/);
    const finished = keyRackMarkup(
      [{ usualBus: '14', periods: [{ start: '2026-11-01', end: '2026-11-02' }] }],
      '2026-11-20'
    );
    assert.match(finished, /data-oos-hook="14"[^>]*aria-pressed="false"/);
    assert.deepEqual(
      outOfServiceDateChoices(new Date(2026, 10, 25), 3).map((choice) => choice.value),
      ['2026-11-25', '2026-11-26', '2026-11-27']
    );
    assert.deepEqual(normalizeOutOfServicePeriods([{ start: '2026-11-25', end: '' }]), []);
  });

  it('switches spare assignments so each out-of-service bus can get an appropriate bus', () => {
    const sped = [
      { bus: '38', kind: 'WC(2)' },
      { bus: '45', kind: 'WC(0)' },
    ];
    const reg = [{ bus: '9', kind: 'HDX 78P' }];
    const crossed = [
      { id: 's4', route: 'S 4', usualBus: '13', spareBus: '9', note: '', covers: 'indefinitely' },
      { id: '12', route: '12', usualBus: '49', spareBus: '38', note: 'Shop', covers: 2 },
    ];
    const swapped = applyOutOfServiceSpares(crossed, { sped: [{ bus: '38', kind: 'WC(2)' }], reg });
    assert.equal(swapped.find((row) => row.id === 's4').spareBus, '38');
    assert.equal(swapped.find((row) => row.id === '12').spareBus, '9');
    const switched = applyOutOfServiceSpares(crossed, { sped, reg });
    assert.equal(switched.find((row) => row.id === 's4').spareBus, '45');
    assert.equal(switched.find((row) => row.id === '12').spareBus, '9');
    const view = outOfServiceManagerView(crossed, { sped, reg });
    assert.match(view.summary, /2 buses are out of service/);
    assert.match(view.summary, /2 still need an appropriate spare/);
    assert.match(view.buses, /Route S 4/);
    assert.match(view.buses, /switch with route 12/);
    assert.match(view.spares, /Covering route S 4/);
    assert.match(view.spares, />Open</);
    assert.match(view.suggestions, /Switch assignments/);
    assert.match(view.suggestions, /bus 45, a sped spare \(WC\(0\)\)/);

    const openChair = applyOutOfServiceSpares(
      [
        { id: 's4', route: 'S 4', usualBus: '13', spareBus: '45', covers: '' },
        { id: '12', route: '12', usualBus: '49', spareBus: '9', covers: '' },
      ],
      { sped, reg, wheelchairs: { 's 4': 2 } }
    );
    assert.equal(openChair.find((row) => row.id === 's4').spareBus, '38');
    assert.equal(openChair.find((row) => row.id === '12').spareBus, '9');

    const kept = applyOutOfServiceSpares(
      [
        { id: 's4', route: 'S 4', usualBus: '13', spareBus: '', covers: '' },
        { id: '12', route: '12', usualBus: '49', spareBus: '38', covers: '' },
      ],
      { sped: [{ bus: '38', kind: 'WC(2)' }], reg: [] }
    );
    assert.equal(kept.find((row) => row.id === '12').spareBus, '38');
    assert.equal(kept.find((row) => row.id === 's4').spareBus, '');
    const short = outOfServiceManagerView(kept, { sped: [{ bus: '38', kind: 'WC(2)' }], reg: [] });
    assert.match(short.suggestions, /No open sped spare is left for route S 4/);
    assert.doesNotMatch(short.suggestions, /data-oos-apply/);

    const traded = assignOutOfServiceSpare(crossed, 's4', '38');
    assert.equal(traded.find((row) => row.id === 's4').spareBus, '38');
    assert.equal(traded.find((row) => row.id === '12').spareBus, '9');
    const cleared = placeOutOfServiceSpare(traded, '9', '');
    assert.equal(cleared.find((row) => row.id === '12').spareBus, '');
    const moved = placeOutOfServiceSpare(cleared, '9', '12');
    assert.equal(moved.find((row) => row.id === '12').spareBus, '9');
    assert.throws(() => assignOutOfServiceSpare(crossed, '12', '49'), /already out/);
    assert.throws(() => assignOutOfServiceSpare(crossed, 'missing', '9'), /no longer out of service/);
  });

  it('does not call an out-of-service bus dark, and watches the spare instead', () => {
    const routes = saveRouteBus([], { route: '12', bus: '42', run: 'AM', clockIn: '6:15', clockOut: '8:45' });
    const afternoon = saveRouteBus(routes, { route: '12', bus: '42', run: 'PM', clockIn: '14:00', clockOut: '16:20' });
    const elsewhere = saveRouteBus(afternoon, { route: '4', bus: '42', run: 'AM', clockIn: '6:15', clockOut: '8:45' });
    const out = addOutOfService([], { route: '12', usualBus: '42', spareBus: '7', note: 'In the shop' });
    const runs = boardRuns(elsewhere, []);

    const powered = watchOutOfService(runs, out, { '7|am': { poweredOnAt: '6:10' }, '7|pm': { poweredOnAt: '13:50' } });
    assert.equal(powered.find((run) => run.route === '12' && run.run === 'AM').bus, '7');
    assert.equal(darkBuses(powered, 7 * 60).length, 0);
    assert.equal(darkBuses(powered, 15 * 60).some((alert) => alert.bus === '42'), false);

    const dark = watchOutOfService(runs, out, {});
    const morning = darkBuses(dark, 7 * 60);
    assert.deepEqual(
      morning.map((alert) => [alert.bus, alert.route]),
      [['7', '12']]
    );
    assert.equal(dark.some((run) => run.route === '4'), false);

    const untouched = darkBuses(boardRuns(routes, []), 7 * 60);
    assert.equal(untouched[0].bus, '42');

    const byBus = addOutOfService([], { usualBus: '42', spareBus: '7' });
    const covered = watchOutOfService(runs, byBus, {});
    assert.equal(covered.find((run) => run.route === '12' && run.run === 'AM').bus, '7');
    assert.equal(covered.find((run) => run.route === '4' && run.run === 'AM').bus, '7');
    assert.equal(covered.some((run) => run.bus === '42'), false);
  });

  it('gives each part of the day its own spare, including a different spare on one day', () => {
    const saved = addOutOfService([], {
      usualBus: '11',
      spares: { AM: '45', MID: '', PM: '9' },
      days: { '2026-11-21': { AM: '12', MID: '', PM: '9' } },
      covers: 'indefinitely',
    });
    assert.equal(saved.length, 1);
    assert.equal(saved[0].spareBus, '');
    assert.equal(spareForPortion(saved[0], 'AM', '2026-11-20'), '45');
    assert.equal(spareForPortion(saved[0], 'MID', '2026-11-20'), '');
    assert.equal(spareForPortion(saved[0], 'AM', '2026-11-21'), '12');
    const usual = outOfServiceMarkup(saved, '2026-11-20');
    const am = usual.match(/aria-label="AM"[\s\S]*?<\/section>/)?.[0] || '';
    const mid = usual.match(/aria-label="MID"[\s\S]*?<\/section>/)?.[0] || '';
    const pm = usual.match(/aria-label="PM"[\s\S]*?<\/section>/)?.[0] || '';
    assert.match(am, /aria-label="Bus 11 out, spare 45"/);
    assert.match(am, /11-45/);
    assert.match(mid, /aria-label="Bus 11 out, no spare"/);
    assert.match(mid, />11</);
    assert.doesNotMatch(mid, /11-/);
    assert.match(pm, /11-9/);
    const later = outOfServiceMarkup(saved, '2026-11-21');
    assert.match(later.match(/aria-label="AM"[\s\S]*?<\/section>/)?.[0] || '', /11-12/);
    assert.match(outOfServiceMarkup(saved, '2026-11-22'), /11-45/);

    const other = addOutOfService(saved, { usualBus: '49', spares: { AM: '', MID: '', PM: '45' } });
    const clear = sparePortionWarnings({
      spares: { AM: '', MID: '', PM: '45' },
      outOfService: saved,
      usualBus: '49',
    });
    assert.equal(clear.length, 0);
    const taken = sparePortionWarnings({
      spares: { AM: '45', MID: '', PM: '' },
      outOfService: saved,
      usualBus: '49',
    });
    assert.match(taken.join(' '), /Bus 45 is already the AM spare for bus 11/);
    const day = sparePortionWarnings({
      spares: { AM: '', MID: '', PM: '' },
      days: { '2026-11-21': { AM: '12', MID: '', PM: '' } },
      outOfService: saved,
      usualBus: '49',
    });
    assert.match(day.join(' '), /Bus 12 is already the AM spare for bus 11 on Nov 21/);

    const routes = saveRouteBus([], { route: '12', bus: '11', run: 'AM', clockIn: '6:15', clockOut: '8:45' });
    const afternoon = saveRouteBus(routes, { route: '12', bus: '11', run: 'PM', clockIn: '14:00', clockOut: '16:20' });
    const watched = watchOutOfService(boardRuns(afternoon, []), saved, {}, '2026-11-20');
    assert.equal(watched.find((run) => run.run === 'AM').bus, '45');
    assert.equal(watched.find((run) => run.run === 'PM').bus, '9');
    const moved = assignOutOfServiceSpare(saved, saved[0].id, '7', 'PM');
    assert.equal(moved[0].spares.AM, '45');
    assert.equal(moved[0].spares.PM, '7');
    assert.equal(moved[0].spares.MID, '');
    const middayOnly = addOutOfService([], {
      usualBus: '11',
      spares: sparesForOutPortions('11', { AM: '', MID: '45', PM: '' }, ['MID']),
      periods: [{ start: '2026-11-20', end: '2026-11-20' }],
    });
    assert.deepEqual(middayOnly[0].spares, { AM: '11', MID: '45', PM: '11' });
    assert.deepEqual(outPortionsForRow(middayOnly[0]), ['MID']);
    const middayBoard = outOfServiceMarkup(middayOnly, '2026-11-20');
    assert.match(middayBoard.match(/aria-label="MID"[\s\S]*?<\/section>/)?.[0] || '', /11-45/);
    assert.match(middayBoard.match(/aria-label="AM"[\s\S]*?<\/section>/)?.[0] || '', /board-oos-none/);
    assert.match(middayBoard.match(/aria-label="PM"[\s\S]*?<\/section>/)?.[0] || '', /board-oos-none/);
    const middayRuns = boardRuns(
      saveRouteBus(saveRouteBus(afternoon, { route: '12', bus: '11', run: 'MID', clockIn: '10:00', clockOut: '12:00' }), {
        route: '12',
        bus: '11',
        run: 'PM',
        clockIn: '14:00',
        clockOut: '16:20',
      }),
      []
    );
    const middayWatch = watchOutOfService(middayRuns, middayOnly, {}, '2026-11-20');
    assert.equal(middayWatch.find((run) => run.run === 'AM').bus, '11');
    assert.equal(middayWatch.find((run) => run.run === 'MID').bus, '45');
    assert.equal(middayWatch.find((run) => run.run === 'PM').bus, '11');
    const view = outOfServiceManagerView(saved, { reg: [{ bus: '9', kind: '' }, { bus: '45', kind: '' }] });
    assert.match(view.buses, /data-oos-portion="AM"/);
    assert.match(view.buses, /data-oos-portion="PM"/);
    assert.match(view.buses, /Edit days/);
    assert.equal(other.length, 2);
  });

  it('tells which spare is already covering another bus for the part of the day being chosen', () => {
    const rows = [
      {
        id: 'a',
        usualBus: '11',
        route: '6',
        note: 'Shop',
        spares: { AM: '9', MID: '', PM: '9' },
        periods: [{ start: '2026-11-30', end: 'indefinitely' }],
        days: { '2026-12-02': { AM: '12', MID: '9', PM: '9' } },
      },
    ];
    const morning = spareBusyFacts({
      bus: '9',
      portions: ['AM'],
      periods: [{ start: '2026-11-30', end: '2026-12-04' }],
      outOfService: rows,
    });
    assert.equal(morning.substitutions[0].usualBus, '11');
    assert.equal(morning.substitutions[0].route, '6');
    assert.equal(morning.substitutions[0].note, 'Shop');
    assert.deepEqual(morning.substitutions[0].portions, ['AM']);
    assert.equal(morning.substitutions[0].spares.PM, '9');
    const midday = spareBusyFacts({
      bus: '9',
      portions: ['MID'],
      periods: [{ start: '2026-12-01', end: '2026-12-05' }],
      outOfService: rows,
    });
    assert.deepEqual(midday.substitutions[0].portions, ['MID']);
    const before = spareBusyFacts({
      bus: '9',
      portions: ['AM'],
      periods: [{ start: '2026-10-01', end: '2026-10-02' }],
      outOfService: rows,
    });
    assert.equal(before.substitutions.length, 0);
    const editing = spareBusyFacts({
      bus: '9',
      portions: ['AM'],
      periods: [{ start: '2026-11-30', end: 'indefinitely' }],
      outOfService: rows,
      ignoreId: 'a',
    });
    assert.equal(editing.substitutions.length, 0);
    const sameBus = spareBusyFacts({
      bus: '9',
      portions: ['AM'],
      periods: [{ start: '2026-11-30', end: 'indefinitely' }],
      outOfService: rows,
      usualBus: '11',
    });
    assert.equal(sameBus.substitutions.length, 0);
    const routeBus = spareBusyFacts({
      bus: '61',
      portions: ['AM', 'PM'],
      fleet: [{ bus: '61', routes: [{ route: '10', portions: ['AM', 'PM'] }] }],
    });
    assert.deepEqual(routeBus.routes, [{ route: '10', portions: ['AM', 'PM'] }]);
    const middayRoute = spareBusyFacts({
      bus: '61',
      portions: ['MID'],
      fleet: [{ bus: '61', routes: [{ route: '10', portions: ['AM', 'PM'] }] }],
    });
    assert.equal(middayRoute.routes.length, 0);
    const unscheduled = spareBusyFacts({
      bus: '86',
      portions: ['AM'],
      fleet: [{ bus: '86', routes: [{ route: '4', portions: [] }] }],
    });
    assert.equal(unscheduled.routes.length, 0);
  });
});

describe('bus assignments', () => {
  it('watches a bus by the time it usually starts, with or without a route', () => {
    const busOnly = savePairing([], { bus: '01', run: 'AM', clockIn: '6:15' });
    assert.equal(busOnly[0].route, '');
    assert.equal(busOnly[0].clockIn, '06:15');
    const withRoute = savePairing(busOnly, { bus: '01', route: '12', run: 'am', clockIn: '6:15', clockOut: '8:45' });
    assert.equal(withRoute.length, 1);
    const oneStart = savePairing([], { bus: '04', clockIn: '6:40' });
    const named = savePairing(oneStart, { id: oneStart[0].id, bus: '04', route: '8', run: 'AM', clockIn: '6:40' });
    assert.equal(named.length, 1);
    assert.equal(named[0].route, '8');
    assert.equal(withRoute[0].route, '12');
    assert.equal(withRoute[0].run, 'AM');
    assert.equal(withRoute[0].clockOut, '08:45');

    const afternoon = savePairing(withRoute, { bus: '01', route: '12', run: 'PM', clockIn: '14:00', clockOut: '16:20' });
    assert.equal(afternoon.length, 2);
    const moved = savePairing(afternoon, { bus: '07', route: '12', run: 'AM', clockIn: '6:20' });
    assert.equal(moved.find((row) => row.run === 'AM').bus, '07');
    assert.equal(removePairing(moved, moved.find((row) => row.run === 'PM').id).length, 1);
  });

  it('keeps a morning Power On from clearing the afternoon start', () => {
    const pairings = savePairing([], { bus: '01', run: 'PM', clockIn: '14:00' });
    const runs = pairingsToRuns(pairings, { '01|am': { poweredOnAt: '6:10' } });
    assert.equal(darkBuses(runs, 14 * 60 + 10).length, 1);
    const started = pairingsToRuns(pairings, { '01|pm': { poweredOnAt: '13:58' } });
    assert.equal(darkBuses(started, 14 * 60 + 10).length, 0);
  });

  it('rejects a pairing with no bus or no start time', () => {
    assert.throws(() => savePairing([], { bus: '', clockIn: '6:15' }), /bus number/);
    assert.throws(() => savePairing([], { bus: '01', clockIn: '' }), /start time/);
    assert.throws(() => savePairing([], { bus: '01', clockIn: '6:15', clockOut: 'later' }), /Clock-out/);
  });

  it('reads a route clock and a usual start, and lets the route win the same window', () => {
    assert.deepEqual(
      routeRunChoices({
        AM: { clock_in: '6:15', clock_out: '8:45' },
        MIDDAY: { clock_in: '11:00', clock_out: '12:10' },
        PM: { clock_in: '' },
      }).map((choice) => choice.run),
      ['AM', 'MID']
    );
    const routes = saveRouteBus([], { route: '12', bus: '11', run: 'AM', clockIn: '6:15', clockOut: '8:45' });
    const afternoon = saveUsualStart([], { bus: '11', run: 'PM', clockIn: '14:00' });
    const usual = saveUsualStart(afternoon, { bus: '11', clockIn: '6:20' });
    const watched = boardRuns(routes, usual);
    assert.deepEqual(
      watched.map((run) => [run.source, run.bus, run.route, run.run]),
      [
        ['route', '11', '12', 'AM'],
        ['usual', '11', '', 'PM'],
      ]
    );
    const alerts = darkBuses(watched, 14 * 60 + 10);
    const form = darkBusMarkup(alerts, { editable: true });
    assert.doesNotMatch(form, /data-spare-for/);
    assert.doesNotMatch(form, /Replace/);
    assert.match(form, /data-dark-dismiss="/);
    assert.match(form, />Dismiss</);
    const closed = darkBusMarkup(alerts, { acknowledged: alerts.map(darkBusKey) });
    assert.match(closed, /No dark buses right now/);
    assert.doesNotMatch(closed, /data-dark-dismiss/);
    assert.doesNotMatch(closed, /Usual start/);
    assert.doesNotMatch(darkBusMarkup(alerts), /Replace/);
    assert.match(darkBusMarkup(alerts), /Usual start/);
    assert.equal(spareReplacementReady('4', { days: 2 }), true);
    assert.equal(spareReplacementReady('4', 'indefinitely'), true);
    assert.equal(spareCovers('today'), 'today');
    assert.equal(spareCovers({ covers: 'today' }), 'today');
    assert.equal(spareReplacementReady('4', 'today'), true);
    assert.match(
      outOfServiceManagerView([{ id: 't', route: '4', usualBus: '11', spareBus: '9', note: '', covers: 'today' }]).buses,
      /Today only/
    );
    assert.equal(spareReplacementReady('  ', { days: 2 }), false);
    assert.equal(spareReplacementReady('4', null), false);
    assert.equal(spareReplacementReady('4', { days: 0 }), false);
    assert.throws(() => saveUsualStart([], { bus: '11', route: '12', clockIn: '6:15' }), /no route/);
  });

  it('replaces a dark bus with a spare and keeps the original bus if the spare is replaced again', () => {
    const routes = saveRouteBus([], { route: '12', bus: '11', run: 'AM', clockIn: '6:15', clockOut: '8:45' });
    const alert = darkBuses(boardRuns(routes, []), 7 * 60)[0];
    const once = sendSpare(routes, [], [], alert, '4', { days: 3 });
    assert.equal(once.routeBuses[0].bus, '4');
    assert.equal(once.outOfService[0].usualBus, '11');
    assert.equal(once.outOfService[0].spareBus, '4');
    assert.equal(once.outOfService[0].covers, 3);
    const morningBoard = outOfServiceMarkup(once.outOfService);
    assert.match(morningBoard.match(/aria-label="AM"[\s\S]*?<\/section>/)?.[0] || '', /11-4/);
    assert.doesNotMatch(morningBoard.match(/aria-label="PM"[\s\S]*?<\/section>/)?.[0] || '', /11-4/);
    const againAlert = darkBuses(boardRuns(once.routeBuses, []), 7 * 60)[0];
    const twice = sendSpare(once.routeBuses, [], once.outOfService, againAlert, '9', 'indefinitely');
    assert.equal(twice.routeBuses[0].bus, '9');
    assert.equal(twice.outOfService.length, 1);
    assert.equal(twice.outOfService[0].usualBus, '11');
    assert.equal(twice.outOfService[0].spareBus, '9');
    assert.equal(twice.outOfService[0].covers, 'indefinitely');
    assert.match(outOfServiceMarkup(twice.outOfService), /11-9/);
    assert.throws(() => sendSpare(routes, [], [], alert, '4'), /number of days/);
    assert.throws(() => sendSpare(routes, [], [], alert, '11', { days: 1 }), /different bus/);
    assert.throws(() => sendSpare(routes, [], [], { id: 'missing' }, '4', { days: 1 }), /no longer being watched/);
  });
});

describe('available drivers', () => {
  const routeNote = 'LOW, SHS/BHS, LOW';
  const rhys = [
    { route: '10', driver: 'Rhys', bus: '61', run: 'AM', clockIn: '6:20', clockOut: '9:00', note: routeNote },
    { route: '10', driver: 'Rhys', bus: '61', run: 'PM', clockIn: '14:00', clockOut: '16:30', note: routeNote },
  ];
  const angela = {
    route: '68',
    driver: 'Angela',
    bus: '1',
    run: 'AM',
    clockIn: '6:25',
    clockOut: '9:20',
    note: 'AW, BHS/LOW, BHS',
  };

  it('lists a driver who is done with schools until clock-out', () => {
    const drivers = availableDrivers([...rhys, angela, { ...am, driver: '' }], 8 * 60, [
      { fleet: '61', zone: 'Sehome' },
    ]);
    assert.deepEqual(
      drivers.map((driver) => [driver.route, driver.driver, driver.commitment, driver.minutes]),
      [['10', 'Rhys', 'Clock-out 9:00 AM', 60]]
    );
    assert.equal(drivers[0].location, 'Sehome');
    assert.equal(drivers[0].timeAvailable, '1 hr');
    const markup = availableMarkup(drivers);
    assert.match(markup, /Rhys/);
    assert.match(markup, /Route number/);
    assert.match(markup, /Usual driver name/);
    assert.match(markup, /Current location/);
    assert.match(markup, /Time available/);
    assert.match(markup, /Next commitment/);
    assert.match(markup, /Sehome/);
    assert.match(markup, /1 hr/);
    assert.match(markup, /Clock-out 9:00 AM/);
    assert.doesNotMatch(markup, /Angela/);
    assert.doesNotMatch(markup, /Next School/);
  });

  it('uses clock-out once the route is done, and ignores a school departure', () => {
    const yard = [{ fleet: '01', zone: 'Transportation' }];
    assert.equal(availableDrivers([angela], 8 * 60, yard).length, 0);
    assert.equal(isSchoolZone('Lowell'), true);
    assert.equal(isSchoolZone('Sehome High School'), true);
    assert.equal(isSchoolZone('Columbia'), true);
    assert.equal(isSchoolZone('Bellingham High (South)'), true);
    assert.equal(isSchoolZone('Fraser St'), false);
    assert.equal(isSchoolZone('propane'), false);
    assert.equal(isSchoolZone('Warehouse / Kitchen'), false);
    assert.equal(isSchoolZone('AldrichNW-COR'), false);
    for (const zone of ['Fraser St', 'propane', 'Warehouse / Kitchen', 'AldrichNW-COR']) {
      assert.deepEqual(noteSchoolVisits([angela], 8 * 60, [{ fleet: '01', zone }]), []);
    }
    const school = [{ fleet: '01', zone: 'Bellingham High (South)' }];
    assert.deepEqual(noteSchoolVisits([angela], 8 * 60, [{ fleet: '01', zone: 'Alderwood' }]), []);
    const left = noteSchoolVisits([angela], 8 * 60, school);
    assert.deepEqual(left, ['68|am|1']);
    const atBhs = availableDrivers([angela], 8 * 60, school, left);
    assert.equal(atBhs[0].commitment, 'Clock-out 9:20 AM');
    assert.equal(atBhs[0].minutes, 80);
    assert.equal(atBhs[0].timeAvailable, '1 hr 20 min');
    assert.equal(atBhs[0].location, 'Bellingham High (South)');
    const withStops = availableDrivers(
      [{ ...angela, stops: [{ school: 'AW', depart: '7:40' }, { school: 'BHS', depart: '8:50' }] }],
      8 * 60,
      school,
      left
    );
    assert.equal(withStops[0].commitment, 'Clock-out 9:20 AM');
    assert.equal(withStops[0].minutes, 80);
    assert.match(availableMarkup(withStops), /Clock-out 9:20 AM/);
    assert.doesNotMatch(availableMarkup(withStops), /8:50 AM/);
    assert.equal(
      availableDrivers(
        [{ ...angela, stops: [{ school: 'BHS', depart: '8:05' }] }],
        8 * 60 + 10,
        school,
        left
      )[0].commitment,
      'Clock-out 9:20 AM'
    );
    assert.equal(
      availableDrivers(
        [{ ...angela, stops: [{ school: 'BHS', depart: '8:05' }] }],
        8 * 60 + 10,
        school,
        left
      )[0].minutes,
      70
    );
    const stillAtLowell = availableDrivers(
      [{ ...rhys[0], stops: [{ school: 'LOW', depart: '7:30' }, { school: 'SHS', depart: '8:40' }] }],
      8 * 60,
      [{ fleet: '61', zone: 'Lowell' }],
      ['10|am|61']
    );
    assert.equal(stillAtLowell[0].location, 'Lowell');
    assert.equal(stillAtLowell[0].commitment, 'Clock-out 9:00 AM');
    assert.equal(stillAtLowell[0].minutes, 60);
    assert.equal(nextSchoolStop(rhys[0], 'Sehome', 8 * 60).school, 'SHS');
    assert.deepEqual(noteYardReturns([angela], 8 * 60, school, left), []);
    const returned = noteYardReturns([angela], 8 * 60, yard, left);
    assert.deepEqual(returned, [{ key: '68|am|1', at: 8 * 60 }]);
    const back = availableDrivers([angela], 8 * 60, yard, left, returned);
    assert.equal(back[0].commitment, 'Clock-out 9:20 AM');
    assert.equal(back[0].location, 'Transportation');
    assert.equal(back[0].minutes, 80);
    const late = availableDrivers([angela], 9 * 60 + 10, yard, left, [{ key: '68|am|1', at: 9 * 60 + 10 }]);
    assert.equal(late[0].commitment, 'Clock-out 9:20 AM');
    assert.equal(late[0].minutes, 10);
    const stillEarly = availableDrivers([angela], 9 * 60 + 10, yard, left, returned);
    assert.equal(stillEarly[0].commitment, 'Clock-out 9:20 AM');
    assert.equal(stillEarly[0].timeAvailable, '10 min');
    const pmRun = {
      route: '68',
      driver: 'Angela',
      bus: '1',
      run: 'PM',
      clockIn: '14:00',
      clockOut: '16:30',
      note: 'AW, BHS/LOW, BHS',
    };
    assert.deepEqual(noteSchoolVisits([pmRun], 15 * 60, [{ fleet: '01', zone: 'Lowell' }]), []);
    const pmLeft = noteSchoolVisits([pmRun], 15 * 60, school);
    assert.deepEqual(pmLeft, ['68|pm|1']);
    assert.equal(availableDrivers([pmRun], 15 * 60, school, pmLeft)[0].commitment, 'Clock-out 4:30 PM');
    assert.equal(availableDrivers([pmRun], 15 * 60, school, pmLeft)[0].minutes, 90);
    const pmBack = noteYardReturns([pmRun], 15 * 60 + 40, yard, pmLeft);
    assert.equal(availableDrivers([pmRun], 15 * 60 + 40, yard, pmLeft, pmBack)[0].commitment, 'Clock-out 4:30 PM');
    assert.equal(availableDrivers([pmRun], 15 * 60 + 40, yard, pmLeft, pmBack)[0].minutes, 50);
    assert.equal(availableDrivers([angela, pmRun], 15 * 60, yard, left).length, 0);
    const finished = availableDrivers([{ ...angela, inYard: true }], 9 * 60 + 19, yard, left, [
      { key: '68|am|1', at: 9 * 60 + 19 },
    ]);
    assert.equal(finished[0].commitment, 'Clock-out 9:20 AM');
    assert.equal(finished[0].timeAvailable, '1 min');
    const afternoon = availableDrivers(rhys, 15 * 60, [{ fleet: '61', zone: 'Bellingham High (South)' }]);
    assert.equal(afternoon.length, 0);
    const done = availableDrivers([rhys[1]], 15 * 60, [{ fleet: '61', zone: 'Lowell' }]);
    assert.equal(done[0].commitment, 'Clock-out 4:30 PM');
    assert.equal(done[0].minutes, 90);
    assert.equal(done[0].timeAvailable, '1 hr 30 min');
    const midday = {
      route: '50',
      driver: 'Angela',
      bus: '1',
      run: 'MID',
      clockIn: '11:00',
      clockOut: '12:30',
      note: 'NH, SMS/NH, SMS, MD BW',
    };
    assert.deepEqual(noteSchoolVisits([midday], 11 * 60 + 30, [{ fleet: '01', zone: 'Shuksan' }]), []);
    assert.deepEqual(noteSchoolVisits([midday], 11 * 60 + 30, [{ fleet: '01', zone: 'Birchwood' }]), ['50|mid|1']);
    assert.match(availableMarkup([]), /No drivers are available/);
  });

  it('pulls a clock-out commitment earlier for the post-trip inspection', () => {
    assert.deepEqual(normalizeAvailableDrivers(null), { postTripMinutes: 5 });
    assert.equal(normalizeAvailableDrivers({ postTripMinutes: 0 }).postTripMinutes, 0);
    assert.equal(normalizeAvailableDrivers({ postTripMinutes: 90 }).postTripMinutes, 60);
    assert.equal(normalizeAvailableDrivers({ postTripMinutes: -4 }).postTripMinutes, 0);
    assert.equal(normalizeAvailableDrivers({ postTripMinutes: 'soon' }).postTripMinutes, 5);

    const school = [{ fleet: '01', zone: 'Bellingham High (South)' }];
    const left = ['68|am|1'];
    const atSchool = availableDrivers([angela], 8 * 60, school, left, 5);
    assert.equal(atSchool.length, 1);
    assert.equal(atSchool[0].location, 'Bellingham High (South)');
    assert.equal(atSchool[0].commitment, '9:15 AM post-trip and 9:20 AM clock-out');
    assert.equal(atSchool[0].minutes, 75);
    assert.equal(atSchool[0].timeAvailable, '1 hr 15 min');
    assert.equal(availableDrivers([angela], 9 * 60 + 16, school, left, 5).length, 0);
    const still = availableDrivers([angela], 9 * 60 + 14, school, left, 5);
    assert.equal(still[0].commitment, '9:15 AM post-trip and 9:20 AM clock-out');
    assert.equal(still[0].minutes, 1);

    const split = [
      { route: '61', driver: 'Ada', bus: '12', run: 'AM', clockIn: '6:20', clockOut: '7:40', note: 'WMS' },
      { route: '61', driver: 'Ada', bus: '12', run: 'AM', clockIn: '8:24', clockOut: '9:00', note: 'WMS' },
    ];
    const between = availableDrivers(split, 7 * 60 + 50, [{ fleet: '12', zone: 'Transportation' }], [], 5);
    assert.equal(between[0].commitment, 'AM begin 8:24 AM');
    assert.equal(between[0].minutes, 34);
  });

  it('watches the spare from out of service and keeps the Time Changes clock-out', () => {
    const saved = saveRouteBus([], { route: '10', bus: '61', run: 'AM', clockIn: '6:20', clockOut: '9:00' });
    const withPm = saveRouteBus(saved, { route: '10', bus: '61', run: 'PM', clockIn: '14:00', clockOut: '16:30' });
    const clocks = (route) =>
      route === '10'
        ? [
            { run: 'AM', clockIn: '6:25', clockOut: '9:05' },
            { run: 'PM', clockIn: '14:10', clockOut: '16:40' },
          ]
        : [];
    assert.equal(applyScheduleClocks(withPm, () => []), withPm);
    const synced = applyScheduleClocks(withPm, clocks);
    assert.equal(synced.find((row) => row.run === 'AM').bus, '61');
    assert.equal(synced.find((row) => row.run === 'AM').clockIn, '06:20');
    assert.equal(synced.find((row) => row.run === 'AM').clockOut, '09:05');
    assert.equal(synced.find((row) => row.run === 'PM').clockOut, '16:40');

    const runs = pairingsToRuns(synced).map((run) => ({ ...run, driver: 'Rhys', note: 'SHS, LOW/BHS' }));
    const out = addOutOfService([], { route: '10', usualBus: '61', spareBus: '70', note: 'In the shop' });
    const covered = watchOutOfService(runs, out, {}, '2026-11-20');
    const drivers = availableDrivers(covered, 8 * 60, [{ fleet: '70', zone: 'Lowell' }]);
    assert.equal(drivers.length, 1);
    assert.equal(drivers[0].route, '10');
    assert.equal(drivers[0].bus, '70');
    assert.equal(drivers[0].commitment, 'Clock-out 9:05 AM');
    assert.equal(drivers[0].minutes, 65);
    assert.equal(drivers[0].timeAvailable, '1 hr 5 min');
    assert.equal(drivers[0].location, 'Lowell');
    assert.equal(availableDrivers(covered, 8 * 60, [{ fleet: '61', zone: 'Lowell' }]).length, 0);
    assert.equal(availableDrivers(runs, 8 * 60, [{ fleet: '61', zone: 'Lowell' }])[0].bus, '61');

    const split = addOutOfService([], {
      route: '10',
      usualBus: '61',
      spares: { AM: '70', MID: '', PM: '45' },
    });
    const portions = watchOutOfService(runs, split, {}, '2026-11-20');
    assert.equal(portions.find((run) => run.run === 'AM').bus, '70');
    assert.equal(portions.find((run) => run.run === 'PM').bus, '45');
    const day = addOutOfService([], {
      route: '10',
      usualBus: '61',
      spares: { AM: '70', MID: '', PM: '45' },
      days: { '2026-11-21': { AM: '12', MID: '', PM: '45' } },
    });
    const later = watchOutOfService(runs, day, {}, '2026-11-21');
    assert.equal(later.find((run) => run.run === 'AM').bus, '12');
    assert.equal(availableDrivers(later, 8 * 60, [{ fleet: '12', zone: 'Lowell' }])[0].commitment, 'Clock-out 9:05 AM');
    const parked = addOutOfService([], {
      route: '10',
      usualBus: '61',
      spares: { AM: '', MID: '', PM: '' },
    });
    assert.equal(watchOutOfService(runs, parked, {}, '2026-11-20').length, 0);
  });

  it('orders makeup time from clock-out, and keeps a gap inside the same run', () => {
    const yard = [{ fleet: '61', zone: 'Transportation' }];
    assert.equal(availableDrivers(rhys, 6 * 60, yard).length, 0);
    assert.equal(availableDrivers(rhys, 10 * 60, yard).length, 0);
    assert.equal(availableDrivers(rhys, 10 * 60, [{ fleet: '61', zone: 'Fraser St' }]).length, 0);
    assert.equal(availableDrivers([rhys[1]], 17 * 60, yard).length, 0);
    const during = availableDrivers(rhys, 8 * 60, [{ fleet: '61', zone: 'Sehome' }]);
    assert.equal(during[0].commitment, 'Clock-out 9:00 AM');
    assert.equal(during[0].minutes, 60);
    const overlaps = [
      rhys[0],
      { ...rhys[1], clockIn: '8:30' },
    ];
    const stillIn = availableDrivers(overlaps, 8 * 60, [{ fleet: '61', zone: 'Sehome' }]);
    assert.equal(stillIn[0].commitment, 'Clock-out 9:00 AM');
    assert.equal(stillIn[0].minutes, 60);
    assert.equal(availableDrivers(overlaps, 9 * 60, [{ fleet: '61', zone: 'Sehome' }]).length, 0);

    const morning = (route, driver, bus, clockIn, clockOut, note) => ({
      route,
      driver,
      bus,
      run: 'AM',
      clockIn,
      clockOut,
      note,
    });
    const afternoon = (route, driver, bus, clockIn, clockOut, note) => ({
      ...morning(route, driver, bus, clockIn, clockOut, note),
      run: 'PM',
    });
    const route54 = [
      morning('54', 'Cody', '13', '6:55', '7:30', 'WK, SHS/WK, SHS'),
      morning('54', 'Cody', '13', '7:45', '8:20', 'WK, SHS/WK, SHS'),
      afternoon('54', 'Cody', '13', '14:37', '15:10', 'WK, SHS/WK, SHS'),
    ];
    assert.equal(
      availableDrivers(route54, 8 * 60, [{ fleet: '13', zone: 'Sehome' }])[0].commitment,
      'Clock-out 8:20 AM'
    );
    assert.equal(availableDrivers(route54, 8 * 60 + 33, [{ fleet: '13', zone: 'Sehome' }]).length, 0);
    assert.equal(
      availableDrivers(route54, 7 * 60 + 35, [{ fleet: '13', zone: 'Transportation' }])[0].commitment,
      'AM begin 7:45 AM'
    );
    const stillPaid = [
      morning('55', 'Athena', '4', '7:01', '15:00', 'SB, SQHS/SB, SQHS'),
      afternoon('55', 'Athena', '4', '14:37', '16:14', 'SB, SQHS/SB, SQHS'),
    ];
    assert.equal(
      availableDrivers(stillPaid, 8 * 60 + 33, [{ fleet: '4', zone: 'Squalicum' }])[0].commitment,
      'Clock-out 3:00 PM'
    );

    const split = [
      { route: '61', driver: 'Ada', bus: '12', run: 'AM', clockIn: '6:20', clockOut: '7:40', note: 'WMS' },
      { route: '61', driver: 'Ada', bus: '12', run: 'AM', clockIn: '8:24', clockOut: '9:00', note: 'WMS' },
    ];
    const between = availableDrivers(split, 7 * 60 + 50, [{ fleet: '12', zone: 'Transportation' }]);
    assert.equal(between.length, 1);
    assert.equal(between[0].driver, 'Ada');
    assert.equal(between[0].location, 'Transportation');
    assert.equal(between[0].commitment, 'AM begin 8:24 AM');
    assert.equal(between[0].minutes, 34);
    assert.equal(between[0].timeAvailable, '34 min');
    const atSchool = availableDrivers(split, 7 * 60 + 20, [{ fleet: '12', zone: 'Whatcom Middle School' }]);
    assert.equal(atSchool[0].commitment, 'Clock-out 7:40 AM');
    assert.equal(atSchool[0].minutes, 20);
    assert.equal(atSchool[0].location, 'Whatcom Middle School');

    const open = { route: '12', driver: 'Ada', bus: '12', run: 'AM', clockIn: '6:20', clockOut: '9:00', note: 'WMS' };
    const soon = { ...rhys[0], stops: [{ school: 'SHS', depart: '8:20' }] };
    const oneMinute = { route: '3', driver: 'Ada', bus: '3', run: 'AM', clockIn: '6:20', clockOut: '8:01', note: 'WMS' };
    const ordered = availableDrivers([oneMinute, soon, open], 8 * 60, [
      { fleet: '61', zone: 'Sehome' },
      { fleet: '12', zone: 'Fraser St' },
      { fleet: '3', zone: 'Transportation' },
    ], ['12|am|12', '3|am|3']);
    assert.deepEqual(
      ordered.map((driver) => [driver.route, driver.commitment, driver.minutes]),
      [
        ['10', 'Clock-out 9:00 AM', 60],
        ['12', 'Clock-out 9:00 AM', 60],
        ['3', 'Clock-out 8:01 AM', 1],
      ]
    );
    assert.equal(ordered[2].timeAvailable, '1 min');
    assert.equal(ordered[2].driver, 'Ada');

    const afternoonTake = [
      { route: '81', driver: 'Jaycob', bus: '28', run: 'AM', clockIn: '7:53', clockOut: '8:56', note: 'KMS' },
      { route: '81', driver: 'Jaycob', bus: '28', run: 'AM', clockIn: '14:00', clockOut: '15:15', note: 'KMS' },
    ];
    const take = availableDrivers(afternoonTake, 13 * 60 + 54, [{ fleet: '28', zone: 'B&amp;G Club' }]);
    assert.equal(take[0].commitment, 'Begin 2:00 PM');
    assert.equal(take[0].location, 'B&G Club');
    assert.match(availableMarkup(take), /B&amp;G Club/);
    assert.doesNotMatch(availableMarkup(take), /B&amp;amp;G/);
  });
});

describe('absent students', () => {
  const roster = [
    { name: 'Maya Chen', route: '12' },
    { name: 'Maya Lopez', route: '7' },
    { name: 'Jonah Hale', route: '12' },
  ];

  it('looks a name up across routes', () => {
    assert.deepEqual(lookupStudents(roster, 'maya').map((student) => student.route), ['12', '7']);
    assert.equal(lookupStudents(roster, '   ').length, 0);
  });

  it('posts the name with the route and keeps a second call from duplicating it', () => {
    const once = postAbsence([], { name: 'Maya Chen', route: '12', date: '2026-11-16', when: 'AM' });
    const twice = postAbsence(once, { name: '  maya chen ', route: '12', date: '2026-11-16', when: 'PM' });
    assert.equal(twice.length, 1);
    assert.equal(twice[0].when, 'PM');
    assert.equal(absencesForDate(twice, '2026-11-17').length, 0);
    const markup = absenceMarkup(absencesForDate(twice, '2026-11-16'));
    assert.match(markup, /Maya Chen/);
    assert.match(markup, /board-route-name">12/);
    assert.doesNotMatch(markup, /Take down|Update|Both|Edit|Delete/);
    assert.equal(removeAbsence(twice, twice[0].id).length, 0);
    const bothDays = postAbsenceDays([], {
      name: 'Maya Chen',
      route: 'S 05',
      dates: ['2026-11-16', '2026-11-17'],
      when: 'BOTH',
    });
    const morningsGone = removeAbsencePortion(bothDays, { name: 'Maya Chen', route: 'S 05', portion: 'AM' });
    assert.deepEqual(
      morningsGone.map((row) => row.when),
      ['PM', 'PM']
    );
    assert.deepEqual(removeAbsencePortion(morningsGone, { name: 'Maya Chen', route: 'S 05', portion: 'PM' }), []);
    assert.match(absenceMarkup([]), /No route notes/);
    const midday = postAbsence([], { name: 'Luis Ortiz', route: '12', date: '2026-11-16', when: 'MID' });
    assert.equal(midday[0].when, 'MID');
    const allDay = postAbsence(midday, { name: 'Luis Ortiz', route: '12', date: '2026-11-16', when: ['AM', 'MID', 'PM'] });
    assert.equal(allDay[0].when, 'AM,MID,PM');
    assert.equal(removeAbsencePortion(allDay, { name: 'Luis Ortiz', route: '12', portion: 'MID' })[0].when, 'BOTH');
    assert.throws(() => postAbsence([], { name: 'Maya', route: '12', date: '2026-11-16', when: 'noon' }), /AM, mid day, or PM/);
  });

  it('shows only routes that have an absent student, in numerical order', () => {
    const routes = ['12', 'S 10', 's 02', 'SHS', 'S-04', 'S1', '50', 'S 02'];
    assert.equal(isSpedRoute('S-04'), true);
    assert.equal(isSpedRoute('s-12'), true);
    assert.equal(isSpedRoute('S 02'), true);
    assert.equal(isSpedRoute('S1'), true);
    assert.equal(isSpedRoute('12'), false);
    assert.equal(isSpedRoute('SHS'), false);
    assert.equal(isSpedRoute('SB'), false);

    assert.deepEqual(absentRouteGroups([], routes), []);
    const clear = absenceMarkup([], { routes });
    assert.match(clear, /No route notes/);
    assert.doesNotMatch(clear, /None|board-route-name/);
    assert.equal(absentRouteNumber('S 01'), '01');
    assert.equal(absentRouteNumber('S-04'), '04');
    assert.equal(absentRouteNumber('S1'), '1');

    const posted = absentRouteGroups(
      [
        { id: 'maya', name: 'Maya Chen', route: 'S 10' },
        { id: 'jonah', name: 'Jonah Hale', route: '12' },
        { id: 'ava', name: 'Ava Singh', route: 'S 03' },
      ],
      routes
    );
    assert.deepEqual(
      posted.map((group) => [group.route, group.students.map((student) => student.name)]),
      [
        ['S 03', ['Ava Singh']],
        ['S 10', ['Maya Chen']],
        ['12', ['Jonah Hale']],
      ]
    );
    const markup = absenceMarkup(
      [
        { id: 'maya', name: 'Maya Chen', route: 'S 10' },
        { id: 'jonah', name: 'Jonah Hale', route: '12' },
      ],
      { routes }
    );
    assert.match(markup, /Maya Chen/);
    assert.match(markup, /Jonah Hale/);
    assert.doesNotMatch(markup, /None|data-absence-edit|Both|Edit|Delete|board-route-name">02/);
    assert.ok(markup.indexOf('board-route-name">10') < markup.indexOf('board-route-name">12'));
    const editing = absenceMarkup(
      [{ id: 'maya', name: 'Maya Chen', route: 'S 10', when: 'BOTH' }],
      { routes, controls: true }
    );
    assert.match(editing, /data-absence-edit="maya"/);
    assert.match(editing, /data-absence-portion="AM"/);
    assert.match(editing, /data-absence-portion="PM"/);
    assert.doesNotMatch(editing, /data-absence-portion="MID"/);
    assert.match(editing, />Edit</);
    assert.match(editing, />Delete</);
    assert.doesNotMatch(editing, /Both/);
  });

  it('lists the routes that have absences from lowest number to highest', () => {
    const routes = ['S 01', 'S 02', 'S 03', 'S 04', 'S 05', 'S 06'];
    const board = absentColumns(
      [
        { id: 'a', name: 'Jonah Hale', route: '57' },
        { id: 'b', name: 'Maya Chen', route: '12' },
        { id: 'c', name: 'Ava Singh', route: '50' },
        { id: 'd', name: 'Luis Ortiz', route: '14' },
        { id: 'e', name: 'Riley Cho', route: 'S 05' },
      ],
      routes
    );
    assert.equal(board.lines, 3);
    assert.deepEqual(
      board.columns.map((column) => column.routes.map((group) => group.route)),
      [
        ['S 05', '14', '57'],
        ['12', '50'],
      ]
    );
    const markup = absenceMarkup(
      [
        { id: 'b', name: 'Maya Chen', route: 'S 02' },
        { id: 'a', name: 'Jonah Hale', route: 'S 01' },
      ],
      { routes }
    );
    assert.match(markup, /--board-lines:1/);
    assert.ok(markup.indexOf('board-route-name">01') < markup.indexOf('board-route-name">02'));
    assert.doesNotMatch(markup, /None|board-route-name">03|board-route-name">04/);
    assert.equal(absentRouteColor('S 01'), absentRouteColor('S-01'));
    assert.equal(absentRouteColor('S 01'), absentRouteColor('1'));
    assert.notEqual(absentRouteColor('S 01'), absentRouteColor('S 02'));
    assert.equal(absentRouteBorder('S 05'), absentRouteBorder('S 05'));
    assert.match(markup, new RegExp(`background-color:${absentRouteColor('S 01').replace(/[()]/g, '\\$&')}`));
    assert.match(markup, new RegExp(`background-color:${absentRouteColor('S 02').replace(/[()]/g, '\\$&')}`));
  });

  it('keeps AM, mid day, and PM on one board, separated inside each route', () => {
    const rows = [
      { id: 'am', name: 'Maya Chen', route: 'S 05', when: 'AM' },
      { id: 'mid', name: 'Luis Ortiz', route: 'S 05', when: 'MID' },
      { id: 'pm', name: 'Jonah Hale', route: 'S 05', when: 'PM' },
      { id: 'both', name: 'Ava Singh', route: 'S 01', when: 'BOTH' },
    ];
    const markup = absenceMarkup(rows, { routes: ['S 01', 'S 05'] });
    const cards = markup.split('<article').slice(1);
    const first = cards.find((card) => card.includes('board-route-name">01'));
    const fifth = cards.find((card) => card.includes('board-route-name">05'));
    assert.match(first, /board-period-am[\s\S]*Ava Singh/);
    assert.match(first, /board-period-pm[\s\S]*Ava Singh/);
    assert.doesNotMatch(first, /Mid day/);
    assert.match(fifth, /board-period-am[\s\S]*Maya Chen/);
    assert.match(fifth, /board-period-mid[\s\S]*Luis Ortiz/);
    assert.match(fifth, /board-period-pm[\s\S]*Jonah Hale/);
    assert.ok(fifth.indexOf('board-period-am') < fifth.indexOf('board-period-mid'));
    assert.ok(fifth.indexOf('board-period-mid') < fifth.indexOf('board-period-pm'));
    assert.doesNotMatch(markup, /Absent students AM|Absent students PM|Both/);
  });

  it('keeps each chosen day on its own date', () => {
    const days = toggleAbsenceDay(['2026-11-17'], '2026-11-19');
    assert.deepEqual(days, ['2026-11-17', '2026-11-19']);
    assert.deepEqual(toggleAbsenceDay(days, '2026-11-17'), ['2026-11-19']);
    assert.equal(absenceDayLabel(1), '1 day');
    assert.equal(absenceDayLabel(3), '3 days');
    const posted = postAbsenceDays([], {
      name: 'Casey Ng',
      route: 'S 05',
      dates: ['2026-11-17', '2026-11-19', 'nope'],
      when: 'AM',
    });
    assert.deepEqual(
      posted.map((row) => row.date),
      ['2026-11-17', '2026-11-19']
    );
    assert.equal(absencesForDate(posted, '2026-11-19')[0].name, 'Casey Ng');
    assert.equal(absencesForDate(posted, '2026-11-18').length, 0);
    const byDay = postAbsenceDays([], {
      name: 'Casey Ng',
      route: 'S 05',
      days: [
        { date: '2026-11-18', when: ['AM', 'MID', 'PM'] },
        { date: '2026-11-17', when: 'AM' },
      ],
    });
    assert.deepEqual(
      byDay.map((row) => [row.date, row.when]),
      [
        ['2026-11-17', 'AM'],
        ['2026-11-18', 'AM,MID,PM'],
      ]
    );
    assert.throws(() => postAbsenceDays([], { name: 'Casey Ng', route: 'S 05', dates: [], when: 'AM' }), /at least one day/);
    const changed = replaceAbsenceSchedule(posted, {
      name: 'Casey Ng',
      route: 'S 05',
      dates: ['2026-11-18', '2026-11-19'],
      when: 'PM',
      previousName: 'Casey Ng',
      previousRoute: 'S 05',
    });
    assert.deepEqual(
      absenceSchedule(changed, { name: 'Casey Ng', route: 'S 05' }).map((row) => [row.date, row.when]),
      [
        ['2026-11-18', 'PM'],
        ['2026-11-19', 'PM'],
      ]
    );
    assert.equal(absenceSchedule(changed, { name: 'Casey Ng', route: 'S 05' }).some((row) => row.date === '2026-11-17'), false);
    const cleared = replaceAbsenceSchedule(changed, {
      name: 'Casey Ng',
      route: 'S 05',
      dates: [],
      when: 'PM',
      previousName: 'Casey Ng',
      previousRoute: 'S 05',
    });
    assert.deepEqual(absenceSchedule(cleared, { name: 'Casey Ng', route: 'S 05' }), []);
  });

  it('posts a note on a route without replacing a student of the same words', () => {
    const note = postAbsence([], {
      name: 'Wheelchair pickup',
      route: '12',
      date: '2026-11-20',
      when: 'AM',
      kind: 'note',
    });
    const both = postAbsence(note, {
      name: 'Wheelchair pickup',
      route: '12',
      date: '2026-11-20',
      when: 'PM',
    });
    assert.equal(both.length, 2);
    assert.equal(both.find((row) => row.kind === 'note').when, 'AM');
    assert.equal(both.find((row) => row.kind !== 'note').when, 'PM');
    const markup = absenceMarkup(both);
    const absentBlock = markup.split('board-route-notes')[0];
    const notesBlock = markup.split('board-route-notes')[1] || '';
    assert.match(absentBlock, /board-route-kind is-absent/);
    assert.match(absentBlock, /Wheelchair pickup/);
    assert.doesNotMatch(absentBlock, /is-note/);
    assert.match(notesBlock, /class="board-student is-note"/);
    assert.match(notesBlock, /board-note-tag">Note</);
    assert.match(notesBlock, /Wheelchair pickup/);
    const noteGone = removeAbsencePortion(both, {
      name: 'Wheelchair pickup',
      route: '12',
      portion: 'AM',
      kind: 'note',
    });
    assert.equal(noteGone.length, 1);
    assert.equal(noteGone[0].kind, undefined);
    const studentKept = replaceAbsenceSchedule(both, {
      name: 'Meet the driver',
      route: '12',
      dates: ['2026-11-21'],
      when: 'PM',
      kind: 'note',
      previousName: 'Wheelchair pickup',
      previousRoute: '12',
      previousKind: 'note',
    });
    assert.equal(studentKept.filter((row) => row.kind !== 'note').length, 1);
    assert.equal(absenceSchedule(studentKept, { name: 'Meet the driver', route: '12', kind: 'note' })[0].date, '2026-11-21');
    const staying = postRouteNote([], {
      name: 'Gate code 1942',
      route: '12',
      when: ['AM', 'PM'],
      span: 'indefinitely',
      start: '2026-11-20',
    });
    assert.equal(absencesForDate(staying, '2026-11-19').length, 0);
    assert.equal(absencesForDate(staying, '2026-11-20')[0].until, 'indefinitely');
    assert.equal(absencesForDate(staying, '2026-12-01')[0].name, 'Gate code 1942');
    assert.match(absenceMarkup(absencesForDate(staying, '2026-12-01')), /Every day/);
    const todayOnly = postRouteNote([], {
      name: 'Sub at the yard',
      route: '55',
      when: 'AM',
      span: 'today',
      start: '2026-11-20',
    });
    assert.equal(absencesForDate(todayOnly, '2026-11-21').length, 0);
    const picked = postRouteNote([], {
      name: 'Field trip',
      route: '70',
      when: 'MID',
      span: 'calendar',
      dates: ['2026-11-20', '2026-11-24'],
    });
    assert.equal(absencesForDate(picked, '2026-11-20')[0].when, 'MID');
    assert.equal(absencesForDate(picked, '2026-11-21').length, 0);
    assert.equal(absencesForDate(picked, '2026-11-24').length, 1);
    assert.equal(absenceSchedule(studentKept, { name: 'Wheelchair pickup', route: '12' }).length, 1);
    const cells = calendarCells(2026, 10, ['2026-11-17']);
    assert.equal(cells.length, 42);
    assert.equal(cells.find((cell) => cell.date === '2026-11-17').selected, true);
    assert.equal(cells.find((cell) => cell.date === '2026-11-17').inMonth, true);
  });

  it('finds a route from its number or from the bus, and remembers the name', () => {
    const routes = ['S 05', 'S 07', '12'];
    const buses = [
      { bus: '42', route: 'S 05', run: 'AM' },
      { bus: '42', route: 'S 07', run: 'PM' },
      { bus: '18', route: 'S 05', run: 'PM' },
    ];
    assert.deepEqual(resolveAbsenceRoute(routes, buses, { route: '05' }, 'AM'), [{ route: 'S 05', when: 'AM' }]);
    assert.deepEqual(resolveAbsenceRoute(routes, buses, { route: 'S 05' }, 'BOTH'), [{ route: 'S 05', when: 'BOTH' }]);
    assert.deepEqual(resolveAbsenceRoute(routes, buses, { bus: '18' }, 'PM'), [{ route: 'S 05', when: 'PM' }]);
    assert.deepEqual(
      resolveAbsenceRoute(routes, [{ bus: '85', route: '5', run: 'AM' }], { bus: '85' }, 'AM'),
      [{ route: 'S 05', when: 'AM' }]
    );
    assert.deepEqual(
      resolveAbsenceRoute(['85', 'S 05'], [{ bus: '85', route: '5', run: 'AM' }], { route: '85' }, 'AM'),
      [{ route: '85', when: 'AM' }]
    );
    assert.deepEqual(resolveAbsenceRoute(routes, buses, { bus: '42' }, 'BOTH'), [
      { route: 'S 05', when: 'AM' },
      { route: 'S 07', when: 'PM' },
    ]);
    assert.deepEqual(
      resolveAbsenceRoute(
        routes,
        [
          { bus: '42', route: 'S 05', run: 'AM' },
          { bus: '42', route: 'S 05', run: 'MID' },
          { bus: '42', route: 'S 07', run: 'PM' },
        ],
        { bus: '42' },
        ['AM', 'MID', 'PM']
      ),
      [
        { route: 'S 05', when: 'AM,MID' },
        { route: 'S 07', when: 'PM' },
      ]
    );
    assert.deepEqual(resolveAbsenceRoute(routes, buses, { route: 'S 05' }, 'MID'), [{ route: 'S 05', when: 'MID' }]);
    assert.throws(() => resolveAbsenceRoute(routes, buses, { route: '12', bus: '18' }, 'PM'), /not on that route/);
    assert.throws(() => resolveAbsenceRoute(routes, buses, {}, 'AM'), /route number or a bus/);
    assert.throws(() => resolveAbsenceRoute(routes, buses, { bus: '99' }, 'AM'), /not on a route/);
    assert.throws(() => resolveAbsenceRoute(routes, buses, { route: '99' }, 'AM'), /not on the board/);
    assert.equal(pairedAbsenceBus(routes, buses, 'S 05'), '');
    assert.equal(pairedAbsenceBus(routes, [{ bus: '42', route: 'S 05', run: 'AM' }, { bus: '42', route: 'S 05', run: 'PM' }], '05'), '42');
    assert.equal(pairedAbsenceBus(routes, [{ bus: '70', route: '12', run: 'AM' }, { bus: '71', route: '12', run: 'PM' }], '12'), '');
    assert.equal(pairedAbsenceRoute(routes, buses, '18'), 'S 05');
    assert.equal(pairedAbsenceRoute(routes, buses, '42'), '');
    assert.equal(pairedAbsenceRoute(routes, buses, '99'), '');
    const regularAndSped = ['S 01', '1'];
    const routeOne = [{ bus: '60', route: '1', run: 'AM' }];
    assert.equal(pairedAbsenceBus(regularAndSped, routeOne, '1'), '60');
    assert.equal(pairedAbsenceBus(regularAndSped, routeOne, 'S 01'), '');
    assert.equal(pairedAbsenceRoute(regularAndSped, routeOne, '60'), '1');
    assert.deepEqual(resolveAbsenceRoute(regularAndSped, routeOne, { route: '1', bus: '60' }, 'AM'), [{ route: '1', when: 'AM' }]);
    assert.deepEqual(resolveAbsenceRoute(regularAndSped, routeOne, { route: '1' }, 'AM'), [{ route: '1', when: 'AM' }]);
    assert.deepEqual(
      absencePortionPosts(
        routes,
        buses,
        [
          { portion: 'AM', route: '12' },
          { portion: 'MID', route: '', bus: '' },
          { portion: 'PM', bus: '18' },
        ],
        ['AM', 'PM']
      ),
      [
        { route: '12', when: 'AM' },
        { route: 'S 05', when: 'PM' },
      ]
    );
    assert.deepEqual(
      absencePortionPosts(routes, buses, [
        { portion: 'AM', route: '12' },
        { portion: 'PM', route: '12' },
      ], ['AM', 'PM']),
      [{ route: '12', when: 'BOTH' }]
    );
    assert.throws(
      () => absencePortionPosts(routes, buses, [{ portion: 'AM', route: '12' }], ['AM', 'MID']),
      /bus or route for mid day/
    );
    const split = postAbsence([], { name: 'Maya Chen', route: '12', date: '2026-11-20', when: 'AM' });
    const bothRoutes = postAbsence(split, { name: 'Maya Chen', route: 'S 05', date: '2026-11-20', when: 'PM' });
    assert.deepEqual(
      absenceSchedules(bothRoutes, { name: 'Maya Chen' }).map((row) => [row.route, row.when]),
      [
        ['12', 'AM'],
        ['S 05', 'PM'],
      ]
    );
    const remembered = rememberStudent([], { name: 'Ava Singh', route: 'S 05' });
    assert.deepEqual(rememberedNames(remembered), ['Ava Singh']);
    assert.deepEqual(rememberedNames(rememberStudent(remembered, { name: 'Ava Singh', route: 'S 07' })), ['Ava Singh']);
  });

  it('remembers a new student for the next phone call', () => {
    const next = rememberStudent(roster, { name: 'Ava Singh', route: '18' });
    assert.equal(lookupStudents(next, 'ava')[0].route, '18');
    assert.throws(() => rememberStudent(roster, { name: 'Ava', route: '' }), /route/);
    assert.equal(formatBoardClock(16 * 60 + 5), '4:05 PM');
  });

  it('puts an out-of-service alert on the route pill instead of an absent student', () => {
    const assignments = [
      { route: '12', bus: '42', run: 'AM' },
      { route: '12', bus: '42', run: 'PM' },
      { route: '4', bus: '15', run: 'AM' },
      { route: 'S 05', bus: '11', run: 'AM' },
      { route: 'S 05', bus: '11', run: 'MID' },
      { route: 'S 05', bus: '11', run: 'PM' },
    ];
    const out = addOutOfService([], { route: '12', usualBus: '42', spareBus: '7', note: 'In the shop' });
    const alone = absenceMarkup([], {
      outOfService: out,
      assignments,
    });
    assert.match(alone, /board-route-name">12/);
    assert.match(alone, /aria-label="Bus 42 is out of service"><s>42<\/s>/);
    assert.match(alone, /Out of service/);
    assert.match(alone, /board-oos-note">In the shop/);
    assert.doesNotMatch(alone, /Use spare|board-student|No route notes|board-kind-label">Absent/);
    assert.equal(alone.match(/board-route-name/g).length, 1);
    assert.equal(alone.match(/<s>42<\/s>/g).length, 1);

    const posted = [{ id: 'maya', name: 'Maya Chen', route: '12', when: 'AM' }];
    const shared = absenceMarkup(posted, { outOfService: out, assignments, controls: true });
    assert.equal(shared.match(/<article/g).length, 1);
    assert.match(shared, /Maya Chen/);
    assert.match(shared, /board-kind-label">Absent/);
    assert.match(shared, /board-oos-note">In the shop/);
    assert.match(shared, /<s>42<\/s>/);
    assert.doesNotMatch(shared, /data-absence-delete="[^"]*out|Use spare/i);
    assert.match(shared, /data-absence-edit="maya"/);

    const morning = addOutOfService([], { route: '4', usualBus: '15', spareBus: '3', run: 'AM' });
    const partial = absenceMarkup([], { outOfService: morning, assignments });
    assert.match(partial, /<s>15<\/s>/);
    assert.doesNotMatch(partial, /for AM|Use spare/);
    const morningOnTwelve = addOutOfService([], { route: '12', usualBus: '42', spareBus: '7', run: 'AM' });
    const limited = absenceMarkup([], { outOfService: morningOnTwelve, assignments });
    assert.match(limited, /<s>42<\/s>/);

    const byBus = addOutOfService([], { usualBus: '42', spareBus: '9' });
    const found = absenceMarkup([], { outOfService: byBus, assignments });
    assert.match(found, /board-route-name">12/);
    assert.match(found, /<s>42<\/s>/);
    assert.doesNotMatch(found, /board-route-name">4/);

    const split = addOutOfService([], {
      usualBus: '11',
      spares: { AM: '45', MID: '', PM: '9' },
      days: { '2026-11-21': { AM: '12', MID: '', PM: '9' } },
    });
    const usualDay = absenceMarkup([], { outOfService: split, assignments, date: '2026-11-20' });
    const laterDay = absenceMarkup([], { outOfService: split, assignments, date: '2026-11-21' });
    assert.match(usualDay, /<s>11<\/s>/);
    assert.match(laterDay, /<s>11<\/s>/);
    assert.doesNotMatch(`${usualDay}${laterDay}`, /spare 45|spare 12|Use spare/);

    const elsewhere = absenceMarkup([{ id: 'jonah', name: 'Jonah Hale', route: '50', when: 'PM' }], {
      outOfService: out,
      assignments,
    });
    assert.match(elsewhere, /Jonah Hale/);
    assert.match(elsewhere, /board-route-name">12/);
    assert.ok(elsewhere.indexOf('board-route-name">12') < elsewhere.indexOf('board-route-name">50'));
  });
});

describe('driver route notes', () => {
  it('puts the driver, the absence, the note, and the spare bus on each route line', () => {
    const assignments = [
      { route: '10', bus: '61', run: 'AM' },
      { route: '12', bus: '49', run: 'AM' },
      { route: '12', bus: '49', run: 'PM' },
    ];
    const out = addOutOfService([], { route: '12', usualBus: '49', spareBus: '7', note: 'In the shop' });
    const markup = absenceMarkup(
      [
        { id: 'maya', name: 'Maya Chen', route: '10', when: 'AM' },
        { id: 'gate', name: 'Gate code 1942', route: '12', when: 'PM', kind: 'note' },
      ],
      {
        driverView: true,
        drivers: [
          { route: '10', name: 'Rhys Smoker', photo: 'driver-photos/rhys-smoker.jpg' },
          { route: '12', name: 'Masoud Meskinimood', photo: '' },
        ],
        outOfService: out,
        assignments,
        width: 1600,
        height: 900,
        sparePools: { sped: [{ bus: '7', kind: 'WC(2)' }] },
      }
    );
    assert.match(markup, /board-driver-line/);
    assert.match(markup, /board-route-badge board-route-name">10/);
    assert.match(markup, /Maya Chen/);
    assert.match(markup, /Gate code 1942/);
    assert.match(markup, /--board-cols:3/);
    const routeTwelve = markup.slice(markup.indexOf('board-route-name">12'));
    const morning = routeTwelve.slice(routeTwelve.indexOf('board-period-am'), routeTwelve.indexOf('board-period-pm'));
    assert.match(morning, /board-oos-number">49[\s\S]*board-spare-pill[\s\S]*board-spare-badge">7[\s\S]*board-chair-icon/);
    assert.equal(morning.match(/board-chair-icon/g).length, 2);
    assert.match(morning, /aria-label="2 wheelchair bays"/);
    assert.match(routeTwelve, /board-period-pm[\s\S]*board-oos-number">49[\s\S]*board-spare-badge">7/);
    assert.doesNotMatch(routeTwelve, /board-oos-label|<s>|board-oos-note|In the shop/);
    assert.doesNotMatch(markup, /Rhys Smoker|Masoud|board-driver-face|board-driver-photo|Radio communicated|Driver told/);
  });

  it('fills an empty hallway with example drivers, students, one note, and one spare', () => {
    const sample = hallwayExamples('2026-12-03');
    assert.equal(sample.absences.filter((item) => item.kind === 'note').length, 1);
    assert.equal(sample.outOfService.length, 1);
    const markup = absenceMarkup(sample.absences, {
      driverView: true,
      date: '2026-12-03',
      outOfService: sample.outOfService,
      drivers: [
        { route: '4', name: 'Loriena Bobb' },
        { route: '10', name: 'Rhys Smoker' },
        { route: '11', name: 'Sheila McAuley' },
        { route: '12', name: 'Masoud Meskinimood' },
        { route: '15', name: 'Ricardo Broberg' },
      ],
      width: 1600,
      height: 900,
      sparePools: { sped: [{ bus: '38', kind: 'WC(2)' }] },
    });
    const routes = [...markup.matchAll(/board-route-name">([^<]+)/g)].map((match) => match[1]);
    assert.equal(routes.length, 18);
    assert.deepEqual(routes.slice(0, 4), ['1', '2', '3', '4']);
    assert.deepEqual(routes.slice(-2), ['17', '18']);
    assert.match(markup, /--board-cols:3/);
    assert.match(markup, /--board-row:77px/);
    assert.match(markup, /Elena Brooks/);
    assert.match(markup, /Maya Chen/);
    assert.match(markup, /Jonah Hale/);
    assert.match(markup, /Owen Price/);
    assert.match(markup, /Diego Alvarez/);
    assert.match(markup, /Gate code is on the clipboard/);
    const routeFifteen = markup.slice(markup.indexOf('board-route-name">15'), markup.indexOf('board-route-name">16'));
    const morning = routeFifteen.slice(routeFifteen.indexOf('board-period-am'), routeFifteen.indexOf('board-period-pm'));
    assert.match(morning, /board-oos-number">47[\s\S]*board-spare-pill[\s\S]*board-spare-badge">38[\s\S]*board-chair-icon/);
    assert.equal(morning.match(/board-chair-icon/g).length, 2);
    assert.match(morning, /aria-label="2 wheelchair bays"/);
    assert.match(routeFifteen, /board-period-pm[\s\S]*board-oos-number">47[\s\S]*board-spare-badge">38/);
    assert.doesNotMatch(routeFifteen, /board-oos-label|<s>|board-oos-note|in the shop/);
    assert.doesNotMatch(markup, /Rhys Smoker|Loriena|Sheila|Masoud|Ricardo|board-driver-photo/);
    assert.deepEqual(
      absencesForDate(sample.absences, '2026-12-04').map((item) => item.name),
      []
    );
  });

  it('keeps AM and PM on every hallway line, and MID only when the route has one', () => {
    const rows = [
      { id: 'maya', name: 'Maya Chen', route: '10', when: 'AM' },
      { id: 'gate', name: 'Gate code is on the clipboard.', route: '11', when: 'PM', kind: 'note' },
      { id: 'luis', name: 'Luis Ortiz', route: '12', when: 'MID' },
    ];
    const markup = absenceMarkup(rows, {
      driverView: true,
      assignments: [
        { route: '10', bus: '61', run: 'AM' },
        { route: '10', bus: '61', run: 'PM' },
        { route: '12', bus: '49', run: 'AM' },
        { route: '12', bus: '49', run: 'MID' },
        { route: '12', bus: '49', run: 'PM' },
      ],
      outOfService: addOutOfService([], {
        route: '12',
        usualBus: '49',
        spares: { AM: '7', MID: '', PM: '3' },
      }),
      width: 1600,
      height: 900,
    });
    const routeTen = markup.slice(markup.indexOf('board-route-name">10'), markup.indexOf('board-route-name">11'));
    assert.match(routeTen, /board-period-am[\s\S]*board-absent-no">No<\/span><span class="board-student-name">Maya Chen/);
    assert.match(routeTen, /board-period board-period-pm is-empty/);
    assert.doesNotMatch(routeTen.slice(routeTen.indexOf('board-period-pm')), /board-route-students|board-student-name|board-spare-badge/);
    assert.doesNotMatch(routeTen, /board-period-mid|board-kind-label">Absent/);
    const routeEleven = markup.slice(markup.indexOf('board-route-name">11'), markup.indexOf('board-route-name">12'));
    assert.match(routeEleven, /board-period board-period-am is-empty/);
    assert.doesNotMatch(
      routeEleven.slice(routeEleven.indexOf('board-period-am'), routeEleven.indexOf('board-period-pm')),
      /board-route-students|board-spare-badge/
    );
    assert.match(routeEleven, /board-period-pm[\s\S]*Gate code is on the clipboard/);
    assert.doesNotMatch(routeEleven, /board-absent-no|board-period-mid|board-note-tag|Every day/);
    const lasting = absenceMarkup(
      [{ id: 'stay', name: 'Gate code is on the clipboard.', route: '11', when: 'PM,OTHER', kind: 'note', until: 'indefinitely' }],
      { driverView: true, width: 1200, height: 800 }
    );
    assert.match(lasting, /Gate code is on the clipboard/);
    assert.doesNotMatch(lasting, /board-note-tag|Every day/);
    const outside = absenceMarkup(
      [{ id: 'yard', name: 'Yard gate is open', route: '4', when: 'OTHER', kind: 'note' }],
      { driverView: true, width: 1200, height: 800 }
    );
    const routeFour = outside.slice(outside.indexOf('board-route-name">4'));
    const pills = routeFour.slice(routeFour.indexOf('board-route-periods'), routeFour.indexOf('board-route-other'));
    assert.match(routeFour, /board-route-other[\s\S]*Yard gate is open/);
    assert.doesNotMatch(pills, /Yard gate is open/);
    assert.match(pills, /board-period-am/);
    assert.match(pills, /board-period-pm/);
    const mixed = absenceMarkup(
      [{ id: 'mix', name: 'Late start', route: '8', when: 'AM,OTHER', kind: 'note' }],
      { driverView: true, width: 1200, height: 800 }
    );
    const routeEight = mixed.slice(mixed.indexOf('board-route-name">8'));
    const morning = routeEight.slice(routeEight.indexOf('board-period-am'), routeEight.indexOf('board-period-pm'));
    assert.match(morning, /Late start/);
    assert.match(routeEight.slice(routeEight.indexOf('board-route-other')), /Late start/);
    const routeTwelve = markup.slice(markup.indexOf('board-route-name">12'));
    assert.match(routeTwelve, /board-period-am[\s\S]*board-spare-badge">7/);
    assert.doesNotMatch(routeTwelve.slice(routeTwelve.indexOf('board-period-mid'), routeTwelve.indexOf('board-period-pm')), /board-spare-badge/);
    assert.match(routeTwelve, /board-period-pm[\s\S]*board-spare-badge">3/);
    assert.match(routeTwelve, /board-period-mid[\s\S]*MID[\s\S]*board-absent-no">No<\/span><span class="board-student-name">Luis Ortiz/);
    assert.ok(routeTwelve.indexOf('board-period-am') < routeTwelve.indexOf('board-period-mid'));
    assert.ok(routeTwelve.indexOf('board-period-mid') < routeTwelve.indexOf('board-period-pm'));
  });

  it('shows a part-of-day note in that route cell on the absent days', () => {
    const posted = postAbsenceDays([], {
      name: 'Maya Chen',
      route: '12',
      dates: ['2026-12-05', '2026-12-08'],
      when: ['AM', 'PM'],
      portionNotes: { AM: 'Grandma picks up', PM: '   ' },
    });
    assert.equal(posted.length, 2);
    assert.deepEqual(posted[0].portionNotes, { AM: 'Grandma picks up' });
    const kept = postAbsence(posted, { name: 'Maya Chen', route: '12', date: '2026-12-05', when: 'AM,PM' });
    assert.equal(kept.find((item) => item.date === '2026-12-05').portionNotes.AM, 'Grandma picks up');
    const cleared = postAbsence(kept, {
      name: 'Maya Chen',
      route: '12',
      date: '2026-12-05',
      when: 'PM',
      portionNotes: { AM: 'Grandma picks up' },
    });
    assert.equal(cleared.find((item) => item.date === '2026-12-05').portionNotes, undefined);
    const markup = absenceMarkup(absencesForDate(posted, '2026-12-05'), { driverView: true, width: 1400, height: 800 });
    const route = markup.slice(markup.indexOf('board-route-name">12'));
    const morning = route.slice(route.indexOf('board-period-am'), route.indexOf('board-period-pm'));
    const afternoon = route.slice(route.indexOf('board-period-pm'));
    assert.match(morning, /Maya Chen/);
    assert.match(morning, /class="board-student-note">Grandma picks up/);
    assert.match(afternoon, /Maya Chen/);
    assert.doesNotMatch(afternoon, /Grandma picks up/);
    assert.match(absenceMarkup(absencesForDate(posted, '2026-12-08'), { driverView: true, width: 1400, height: 800 }), /Grandma picks up/);
    assert.doesNotMatch(
      absenceMarkup(absencesForDate(posted, '2026-12-06'), { driverView: true, width: 1400, height: 800 }),
      /Grandma picks up|Maya Chen/
    );
  });

  it('opens a line when the only news is the spare bus', () => {
    const markup = absenceMarkup([], {
      driverView: true,
      outOfService: addOutOfService([], { route: '12', usualBus: '42', spareBus: '7' }),
      assignments: [{ route: '12', bus: '42', run: 'AM' }],
      drivers: [{ route: '12', name: 'Masoud Meskinimood', photo: 'driver-photos/masoud-meskinimood.jpg' }],
    });
    assert.match(markup, /board-route-name">12/);
    assert.match(markup, /board-oos-number">42[\s\S]*board-spare-badge">7/);
    assert.doesNotMatch(markup, /<s>/);
    assert.doesNotMatch(markup, /Masoud|board-driver-photo/);
    assert.doesNotMatch(markup, /No route notes/);
  });

  it('keeps the chosen columns and shortens rows so every route stays on the glass', () => {
    assert.equal(driverNoteLayout({ count: 0 }).columns, 1);
    assert.deepEqual(hallwayDisplaySettings(null), {
      columns: 3,
      maxRow: 77,
      minRow: 38,
      gap: 8,
      badge: 90,
      text: 100,
      scan: false,
      scanSize: 160,
    });
    assert.equal(hallwayDisplaySettings({ scan: 'true', scanSize: 12 }).scan, true);
    assert.equal(hallwayDisplaySettings({ scan: 'true', scanSize: 12 }).scanSize, 80);
    assert.equal(hallwayDisplaySettings({ scan: true, scanSize: 900 }).scanSize, 280);
    const few = driverNoteLayout({ count: 6, width: 1600, height: 900 });
    assert.equal(few.columns, 3);
    assert.equal(few.rows, 6);
    assert.equal(few.rowHeight, 77);
    const down = driverNoteLayout({ count: 10, height: 900, columns: 3, maxRow: 96, minRow: 48, gap: 8 });
    assert.equal(down.columns, 3);
    assert.equal(down.rows, 8);
    assert.equal(down.rowHeight, 96);
    const squeezed = driverNoteLayout({ count: 25, height: 900, columns: 3, maxRow: 96, minRow: 48, gap: 8 });
    assert.equal(squeezed.columns, 3);
    assert.equal(squeezed.rows, 9);
    assert.ok(squeezed.rowHeight < 96);
    const crowded = driverNoteLayout({ count: 30, width: 1600, height: 812 });
    assert.equal(crowded.columns, 3);
    assert.equal(crowded.rows, 10);
    assert.ok(crowded.rowHeight < 77);
    assert.ok(crowded.rowHeight >= 38);
    const tight = driverNoteLayout({ count: 40, height: 400, columns: 3, maxRow: 96, minRow: 80, gap: 8 });
    assert.equal(tight.columns, 3);
    assert.ok(tight.rowHeight < 80);
    const custom = absenceMarkup(
      [{ id: 'a', name: 'Ada', route: '1', when: 'AM' }],
      { driverView: true, width: 1600, height: 900, display: { columns: 1, maxRow: 120, minRow: 60, gap: 4, badge: 80, text: 110 } }
    );
    assert.match(custom, /--board-cols:1/);
    assert.match(custom, /--board-row:120px/);
    assert.match(custom, /--board-gap:4px/);
    assert.match(custom, /--route-badge-pct:80/);
    assert.match(custom, /--note-size:1.1/);
    const markup = absenceMarkup(
      Array.from({ length: 8 }, (_, index) => ({
        id: `n${index}`,
        name: `Note ${index}`,
        route: String(index + 1),
        when: 'AM',
        kind: 'note',
      })),
      { driverView: true, width: 0, height: 0 }
    );
    assert.match(markup, /--board-cols:3/);
    assert.match(markup, /--board-row:77px/);
    assert.doesNotMatch(markup, /board-driver-name|board-driver-photo/);
    const scrambled = [10, 2, 1, 8, 3, 7, 4, 6].map((route) => ({
      id: `r${route}`,
      name: `Note ${route}`,
      route: String(route),
      when: 'AM',
      kind: 'note',
    }));
    const ordered = absenceMarkup(scrambled, { driverView: true, width: 0, height: 0 });
    const names = [...ordered.matchAll(/board-route-name">([^<]+)/g)].map((match) => match[1]);
    assert.deepEqual(names, ['1', '2', '3', '4', '6', '7', '8', '10']);
    assert.match(ordered, /is-route-order/);
    const wrapped = hallwayRoutePlacements([1, 1, 2, 1], { columns: 3, rows: 3 });
    assert.deepEqual(wrapped.placements, [
      { column: 1, row: 1, span: 1 },
      { column: 1, row: 2, span: 1 },
      { column: 2, row: 1, span: 2 },
      { column: 2, row: 3, span: 1 },
    ]);
    assert.equal(wrapped.rows, 3);
    const moved = hallwayRoutePlacements([1, 1, 2], { columns: 2, rows: 3 });
    assert.deepEqual(moved.placements[2], { column: 2, row: 1, span: 2 });
    assert.equal(moved.placements[0].column, 1);
    assert.equal(moved.placements[1].row, 2);
    const across = hallwayRoutePlacements([1, 2], { columns: 1, rows: 6, scanRow: 3 });
    assert.deepEqual(across.placements, [
      { column: 1, row: 1, span: 1 },
      { column: 1, row: 4, span: 2 },
    ]);
    const stacked = hallwayRoutePlacements([1, 1, 1, 1], { columns: 3, rows: 10 });
    assert.deepEqual(
      stacked.placements.map((item) => item.column),
      [1, 1, 1, 1]
    );
    const overflow = hallwayRoutePlacements([1, 1, 2], { columns: 1, rows: 3 });
    assert.equal(overflow.rows, 2);
    assert.deepEqual(overflow.placements[2], { column: 2, row: 1, span: 2 });
    const reserved = hallwayRoutePlacements([1, 1, 1], { columns: [1, 2], rows: 1, skipColumns: [3] });
    assert.deepEqual(
      reserved.placements.map((item) => item.column),
      [1, 2, 4]
    );
    assert.equal(reserved.rows, 1);
  });
});

describe('office board panes', () => {
  it('keeps absent students and driver notes in separate lists', () => {
    const rows = [
      { id: 'maya', name: 'Maya Chen', route: '12', when: 'AM' },
      { id: 'gate', name: 'Gate code 1942', route: '12', when: 'PM', kind: 'note' },
    ];
    const out = addOutOfService([], { route: '4', usualBus: '15', spareBus: '3', note: 'In the shop' });
    const assignments = [{ route: '4', bus: '15', run: 'AM' }];
    const students = absenceMarkup(rows, { only: 'student', outOfService: out, assignments });
    assert.match(students, /Maya Chen/);
    assert.match(students, /board-route-name">12/);
    assert.doesNotMatch(students, /board-route-badge|Gate code|Out of service|board-note-tag|board-kind-label/);
    const notes = absenceMarkup(rows, { only: 'note', outOfService: out, assignments });
    assert.match(notes, /Gate code 1942/);
    assert.doesNotMatch(notes, /Maya Chen|Out of service|board-kind-label">Absent|board-note-tag">Note/);
    assert.match(absenceMarkup([], { only: 'student' }), /No absent students/);
    assert.match(absenceMarkup([], { only: 'note' }), /No route-specific notes/);
  });

  it('lists office notes newest first in a plain table', () => {
    const rows = [
      { id: 'old', name: 'Check the mirrors', route: '11', when: 'PM', kind: 'note', until: 'indefinitely', addedAt: '2026-11-16T14:00:00' },
      { id: 'new', name: 'Phasers to friendly', route: '2', when: 'AM', kind: 'note', addedAt: '2026-11-16T18:30:00' },
    ];
    const markup = officeTableMarkup(rows, { only: 'note' });
    assert.match(markup, /<table class="board-office-table"/);
    assert.match(markup, /Every day/);
    assert.doesNotMatch(markup, /background-color|board-driver-photo|board-period|board-note-tag/);
    assert.ok(markup.indexOf('Phasers to friendly') < markup.indexOf('Check the mirrors'));
    const posted = postRouteNote([], {
      name: 'Sub at the yard',
      route: '55',
      when: 'AM',
      span: 'today',
      start: '2026-11-20',
    });
    assert.ok(Date.parse(posted[0].addedAt));
    const again = postRouteNote(posted, {
      name: 'Sub at the yard',
      route: '55',
      when: 'PM',
      span: 'today',
      start: '2026-11-20',
    });
    assert.equal(again[0].addedAt, posted[0].addedAt);
    const other = postRouteNote([], {
      name: 'Yard gate is open',
      route: '4',
      when: 'OTHER',
      span: 'today',
      start: '2026-11-20',
    });
    assert.equal(other[0].when, 'OTHER');
    assert.equal(absencesForDate(other, '2026-11-20')[0].when, 'OTHER');
    assert.deepEqual(noteWhenParts('AM,OTHER'), ['AM', 'OTHER']);
    assert.deepEqual(absentRouteGroups(other)[0].students[0].when, 'OTHER');
    const table = officeTableMarkup(other, { only: 'note' });
    assert.match(table, /Other/);
    assert.doesNotMatch(table, /AM, PM|Mid day/);
    const many = postRouteNotes([], {
      name: 'Ice on the hill',
      routes: ['12', '2', '12'],
      when: ['OTHER'],
      span: 'today',
      start: '2026-11-20',
    });
    assert.deepEqual(
      many.map((row) => row.route),
      ['12', '2']
    );
    assert.equal(many.every((row) => row.when === 'OTHER' && row.kind === 'note'), true);
    const trimmed = removeAbsencePortion(
      postRouteNote([], {
        name: 'Late start',
        route: '8',
        when: ['AM', 'OTHER'],
        span: 'today',
        start: '2026-11-20',
      }),
      { name: 'Late start', route: '8', portion: 'AM', kind: 'note' }
    );
    assert.equal(trimmed[0].when, 'OTHER');
    assert.deepEqual(removeAbsencePortion(trimmed, { name: 'Late start', route: '8', portion: 'OTHER', kind: 'note' }), []);
    const office = absenceMarkup(other, { only: 'note' });
    assert.match(office, /board-route-other[\s\S]*Yard gate is open/);
    assert.doesNotMatch(office, /board-period/);
    assert.throws(
      () => postRouteNote([], { name: 'Yard gate', route: '4', when: '', span: 'today', start: '2026-11-20' }),
      /AM, PM, mid day, or other/
    );
  });
});

describe('admin absence notes', () => {
  it('keeps a private note with the student, routes, and days, newest first', () => {
    const first = recordAdminAbsenceNote([], {
      name: '  Maya   Chen ',
      note: '  Mom called. Pickup at grandma. ',
      routes: [
        { portion: 'AM', route: 'S 01', bus: '8' },
        { portion: 'PM', route: '12', bus: '' },
        { portion: 'MID', route: '', bus: '' },
      ],
      days: ['2026-12-05', '2026-12-04', 'nope'],
      studentId: 42,
      now: new Date(2026, 11, 4, 14, 15),
    });
    assert.equal(first.length, 1);
    assert.equal(first[0].name, 'Maya Chen');
    assert.equal(first[0].note, 'Mom called. Pickup at grandma.');
    assert.deepEqual(first[0].routes, [
      { portion: 'AM', route: 'S 01', bus: '8' },
      { portion: 'PM', route: '12', bus: '' },
    ]);
    assert.deepEqual(first[0].days, ['2026-12-04', '2026-12-05']);
    assert.equal(first[0].studentId, 42);
    const second = recordAdminAbsenceNote(first, {
      name: 'Jonah Hale',
      note: 'Nurse sent him home.',
      routes: [{ portion: 'am', route: '4', bus: '19' }],
      days: ['2026-12-04'],
      now: new Date(2026, 11, 4, 15, 5),
    });
    assert.equal(second[0].name, 'Jonah Hale');
    assert.equal(second[1].name, 'Maya Chen');
    assert.equal(recordAdminAbsenceNote(second, { name: 'Maya Chen', note: '   ' }).length, 2);
    assert.throws(() => recordAdminAbsenceNote([], { name: ' ', note: 'Remember this.' }), /student/);
  });

  it('groups notes by the day they were written so they can be read later', () => {
    const notes = recordAdminAbsenceNote(
      recordAdminAbsenceNote([], {
        name: 'Maya Chen',
        note: 'Called Friday.',
        routes: [{ portion: 'AM', route: 'S 01', bus: '8' }],
        days: ['2026-12-04'],
        now: new Date(2026, 11, 4, 9, 0),
      }),
      {
        name: 'Jonah Hale',
        note: 'Will return Monday.',
        routes: [{ portion: 'PM', route: '12' }],
        days: ['2026-12-07'],
        now: new Date(2026, 11, 5, 8, 30),
      }
    );
    const markup = adminAbsenceNotesMarkup(notes);
    const saturday = markup.indexOf('Saturday, December 5, 2026');
    const friday = markup.indexOf('Friday, December 4, 2026');
    assert.ok(saturday >= 0 && friday > saturday);
    assert.match(markup, /Jonah Hale/);
    assert.match(markup, /AM route S 01 \(bus 8\)/);
    assert.match(markup, /Absent December 4, 2026/);
    assert.match(markup, /Absent December 7, 2026/);
    assert.match(markup, /8:30 AM/);
    const missed = adminAbsenceNotesMarkup(notes, { query: 'grandma' });
    assert.match(missed, /No notes match that search/);
    const maya = adminAbsenceNotesMarkup(notes, { query: 'maya' });
    assert.match(maya, /Maya Chen/);
    assert.doesNotMatch(maya, /Jonah Hale/);
    const safe = adminAbsenceNotesMarkup(
      recordAdminAbsenceNote([], {
        name: 'Ava & Sam',
        note: 'Use <door>',
        now: new Date(2026, 11, 4, 10, 0),
      })
    );
    assert.match(safe, /Ava &amp; Sam/);
    assert.match(safe, /Use &lt;door&gt;/);
    assert.equal(adminAbsenceNotesMarkup([]), '<p class="board-empty">No admin notes yet.</p>');
    const gone = removeAdminAbsenceNote(notes, notes[0].id);
    assert.equal(gone.length, 1);
    assert.equal(gone[0].name, 'Maya Chen');
  });
});

describe('absent student radio', () => {
  const clocks = { AM: '6:30', MID: '11:00', PM: '14:00' };
  const on = (hour, minute) => new Date(2026, 10, 16, hour, minute).toISOString();

  it('calls for a radio at five minutes before the shift, and not before that', () => {
    const early = { name: 'Maya Chen', route: '12', date: '2026-11-16', when: 'AM', addedAt: on(5, 40) };
    const edge = { ...early, addedAt: on(6, 25) };
    const after = { ...early, addedAt: on(6, 40) };
    const yesterday = { ...early, addedAt: new Date(2026, 10, 15, 18, 0).toISOString() };
    const afternoon = { ...early, when: 'PM', addedAt: on(8, 0) };
    const lateAfternoon = { ...early, when: 'PM', addedAt: on(13, 56) };
    assert.equal(absenceNeedsRadio(early, clocks), false);
    assert.equal(absenceNeedsRadio(edge, clocks), true);
    assert.equal(absenceNeedsRadio(after, clocks), true);
    assert.equal(absenceNeedsRadio(yesterday, clocks), false);
    assert.equal(absenceNeedsRadio(afternoon, clocks), false);
    assert.equal(absenceNeedsRadio(lateAfternoon, clocks), true);
    assert.equal(absenceNeedsRadio({ ...early, addedAt: '' }, clocks), false);
    assert.equal(absenceNeedsRadio({ ...after, kind: 'note' }, clocks), false);
    assert.equal(absenceNeedsRadio({ ...early, when: 'BOTH', addedAt: on(6, 26) }, clocks), true);
    const posted = postAbsence([], { name: 'Maya Chen', route: '12', date: '2026-11-16', when: 'AM', now: new Date(2026, 10, 16, 5, 40) });
    const changed = postAbsence(posted, { name: 'Maya Chen', route: '12', date: '2026-11-16', when: 'PM', now: new Date(2026, 10, 16, 13, 56) });
    assert.equal(changed[0].addedAt, posted[0].addedAt);
    const checked = setAbsenceNotice(changed, changed[0].id, 'radio', true, new Date(2026, 10, 16, 14, 1));
    assert.equal(checked[0].radioAt, new Date(2026, 10, 16, 14, 1).toISOString());
    assert.equal(setAbsenceNotice(checked, checked[0].id, 'radio', false)[0].radioAt, undefined);
    const legacy = [{ id: '2026-11-16|maya chen|12', name: 'Maya Chen', route: '12', date: '2026-11-16', when: 'AM' }];
    const rebuilt = postAbsence([], { name: 'Maya Chen', route: '12', date: '2026-11-16', when: 'PM', now: new Date(2026, 10, 16, 13, 56) });
    assert.equal(carryAbsenceNotices(legacy, rebuilt)[0].addedAt, undefined);
  });

  it('lists the office table newest first, without route colors or photos', () => {
    const rows = [
      { id: 'early', name: 'Jonah Hale', route: '4', date: '2026-11-16', when: 'AM', addedAt: on(5, 0) },
      { id: 'late', name: 'Maya Chen', route: '20', date: '2026-11-16', when: 'AM', addedAt: on(6, 28) },
      { id: 'note', name: 'Gate code', route: '4', date: '2026-11-16', when: 'AM', kind: 'note', addedAt: on(6, 28) },
    ];
    const open = absentStudentManagerMarkup(rows, {
      clocksFor: () => clocks,
      driverFor: (route) => (route === '20' ? 'Ada Lovelace' : 'Jonah Driver'),
    });
    assert.match(open, /<table class="board-office-table"/);
    assert.match(open, /Student Name/);
    assert.match(open, /Route Number/);
    assert.match(open, /AM or Midday or PM/);
    assert.match(open, /Driver Name/);
    assert.match(open, /Driver contacted/);
    assert.match(open, /Ada Lovelace/);
    assert.match(open, /board-knows-check/);
    assert.match(open, /board-bus-mark/);
    assert.match(open, /data-absence-contacted="late"/);
    assert.match(open, /data-absence-contacted="early" checked disabled/);
    assert.doesNotMatch(open, /data-absence-contacted="late" checked/);
    assert.doesNotMatch(open, /Gate code|background-color|board-driver-photo|board-period-am|is-late/);
    assert.doesNotMatch(open, /Radio communicated|Driver told|>Told<|>Added</);
    assert.ok(open.indexOf('Jonah Hale') < open.indexOf('Maya Chen'));
    const told = setDriverContacted(rows, 'late', true, new Date(2026, 10, 16, 6, 40));
    const closed = absentStudentManagerMarkup(told, { clocksFor: () => clocks });
    assert.match(closed, /data-absence-contacted="late" checked/);
    assert.doesNotMatch(closed, /Radio communicated|Driver told/);
    assert.ok(closed.indexOf('Jonah Hale') < closed.indexOf('Maya Chen'));
    const portions = absentStudentManagerMarkup(
      [{ id: 'mid', name: 'Sam <Lee>', route: '7', date: '2026-11-16', when: 'ALL' }],
      { driverFor: () => '' }
    );
    assert.match(portions, /board-portion">AM</);
    assert.match(portions, /board-portion">Midday</);
    assert.match(portions, /board-portion">PM</);
    assert.match(portions, /board-attempt-count">0</);
    const tallied = setAbsenceAttempts(
      [{ id: 'mid', name: 'Sam <Lee>', route: '7', date: '2026-11-16', when: 'ALL', attempts: 2 }],
      'mid',
      3
    );
    assert.equal(tallied[0].attempts, 3);
    assert.match(absentStudentManagerMarkup(tallied), /board-attempt-count">3</);
    assert.equal(setAbsenceAttempts(tallied, 'mid', 0)[0].attempts, undefined);
    assert.match(portions, /Sam &lt;Lee&gt;/);
    assert.match(portions, /<td>—<\/td>/);
    const hallway = absenceMarkup(rows, { driverView: true, width: 1200, height: 800 });
    assert.match(hallway, /Gate code/);
    assert.match(hallway, /board-route-badge/);
    assert.doesNotMatch(hallway, /board-driver-photo/);
    assert.doesNotMatch(hallway, /Radio communicated|Driver told|board-office-table/);
    const names = [...hallway.matchAll(/board-route-name">([^<]+)/g)].map((match) => match[1]);
    assert.deepEqual(names, ['4', '20']);
  });
});

describe('absent student priority', () => {
  const clocks = { AM: '6:30', MID: '11:00', PM: '14:00' };
  const maya = { id: 'maya', name: 'Maya Chen', route: '12', date: '2026-12-04', when: 'AM', addedAt: new Date(2026, 11, 4, 6, 40).toISOString() };
  const jonah = { id: 'jonah', name: 'Jonah Hale', route: '4', date: '2026-12-04', when: 'PM', addedAt: '2026-12-04T13:00:00.000Z' };

  it('checks the box when the name was posted five minutes before the route', () => {
    const early = { name: 'Jonah Hale', route: '4', date: '2026-11-16', when: 'AM,PM', addedAt: new Date(2026, 10, 16, 6, 0).toISOString() };
    const late = { ...early, when: 'AM', addedAt: new Date(2026, 10, 16, 6, 28).toISOString() };
    const mixed = { ...early, when: 'AM,PM', addedAt: new Date(2026, 10, 16, 8, 0).toISOString() };
    assert.equal(driverContacted(early, clocks), true);
    assert.equal(driverContacted(late, clocks), false);
    assert.equal(driverContacted(mixed, clocks), false);
    const clicked = setDriverContacted([late], undefined, true);
    assert.equal(driverContacted({ ...late, contactedAt: '2026-11-16T14:40:00.000Z' }, clocks), true);
    assert.equal(clicked.length, 1);
  });

  it('puts the soonest stop first, and a caught morning stop last', () => {
    const rows = rankAbsenceRows([maya, jonah], (item) => ({
      nowMinutes: 14 * 60 + 19,
      clocks,
      stops: [
        { portion: 'AM', minutes: 7 * 60 + 45 },
        { portion: 'PM', minutes: 14 * 60 + 20 },
      ],
      clockOuts: { AM: 9 * 60, PM: 16 * 60 },
    }));
    assert.deepEqual(rows.map((row) => row.item.name), ['Jonah Hale', 'Maya Chen']);
    assert.equal(rows[0].state.watch, true);
    assert.equal(rows[0].state.mark, false);
    const morning = absenceStopState(maya, {
      nowMinutes: 7 * 60 + 46,
      clocks,
      stops: [{ portion: 'AM', minutes: 7 * 60 + 45 }],
      clockOuts: { AM: 9 * 60 },
    });
    assert.equal(morning.mark, true);
    assert.equal(shouldMarkAbsenceStop(morning, 0), true);
    assert.equal(shouldMarkAbsenceStop(morning, 12), false);
    assert.equal(busIsStopped(0), true);
    assert.equal(busIsStopped(8), false);
    const met = markAbsenceStop([maya], 'maya', 'AM');
    const after = rankAbsenceRows(met, {
      nowMinutes: 8 * 60,
      clocks,
      stops: [{ portion: 'AM', minutes: 7 * 60 + 45 }],
      clockOuts: { AM: 9 * 60 },
    });
    assert.equal(after[0].state.settled, true);
    const listed = absentStudentManagerMarkup(met, {
      nowMinutes: 8 * 60,
      clocksFor: () => clocks,
      stopsFor: () => [{ portion: 'AM', minutes: 7 * 60 + 45 }],
      clockOutsFor: () => ({ AM: 9 * 60 }),
      speedFor: () => 0,
    });
    assert.match(listed, /is-settled/);
    assert.doesNotMatch(listed, /board-paddle/);
  });

  it('flashes the paddle when the bus is stopped and the driver still needs a call', () => {
    const listed = absentStudentManagerMarkup([maya], {
      nowMinutes: 7 * 60 + 20,
      clocksFor: () => clocks,
      stopsFor: () => [{ portion: 'AM', minutes: 7 * 60 + 45 }],
      clockOutsFor: () => ({ AM: 9 * 60 }),
      busFor: () => '49',
      speedFor: () => 0,
    });
    assert.match(listed, /board-paddle/);
    assert.match(listed, /is-stopped/);
    assert.match(listed, /Bus 49 is stopped/);
    assert.match(listed, /board-stop-time">7:45 AM</);
    assert.match(listed, /board-portion">AM</);
    assert.doesNotMatch(listed, /board-portion">AM /);
  });

  it('moves a student up when the bus arrives at the last school of the previous segment', () => {
    assert.equal(schoolFromZone('Lowell'), 'Lowell');
    assert.equal(schoolFromZone('Bellingham High (South)'), 'Bellingham High');
    assert.equal(schoolFromZone('Transportation'), '');
    const note = 'AW, LOW/BHS';
    const open = {
      nowMinutes: 8 * 60,
      clocks,
      note,
      stops: [{ portion: 'PM', minutes: 15 * 60 }],
      clockOuts: { AM: 9 * 60, PM: 16 * 60 },
    };
    const before = absenceStopState(jonah, { ...open, zones: { AM: 'Alderwood' } });
    assert.equal(before.waiting, true);
    assert.equal(before.callAfter, 'Lowell');
    assert.equal(before.previousSchool, 'Lowell');
    const arrived = absenceStopState(jonah, { ...open, zones: { AM: 'Lowell' } });
    assert.equal(arrived.waiting, false);
    const remembered = absenceStopState(
      { ...jonah, routeSchool: 'Lowell', routeArrived: true },
      { ...open, zones: { AM: 'Transportation' } }
    );
    assert.equal(remembered.waiting, false);
    const stillThere = absenceStopState(jonah, {
      ...open,
      nowMinutes: 10 * 60,
      clockOuts: { AM: 9 * 60, PM: 16 * 60 },
      zones: { AM: 'Alderwood' },
    });
    assert.equal(stillThere.waiting, true);
    const over = absenceStopState(jonah, {
      ...open,
      nowMinutes: 10 * 60,
      zones: { AM: 'Transportation' },
    });
    assert.equal(over.waiting, false);
    const morning = absenceStopState(
      { ...jonah, when: 'AM' },
      { ...open, stops: [{ portion: 'AM', minutes: 7 * 60 }], clockOuts: { AM: 9 * 60 }, zones: { AM: 'Alderwood' } }
    );
    assert.equal(morning.waiting, false);
    const held = absentStudentManagerMarkup([jonah], {
      nowMinutes: 8 * 60,
      clocksFor: () => clocks,
      stopsFor: () => [{ portion: 'PM', minutes: 15 * 60 }],
      clockOutsFor: () => ({ AM: 9 * 60, PM: 16 * 60 }),
      zonesFor: () => ({ AM: 'Alderwood' }),
      noteFor: () => note,
      speedFor: () => 0,
    });
    assert.match(held, /is-waiting/);
    assert.match(held, /Call after Lowell Route/);
    assert.doesNotMatch(held, /board-paddle|Call at /);
    const seen = trackAbsenceRoute(jonah, { zone: 'Lowell', previousSchool: 'Lowell' });
    assert.equal(seen.routeArrived, true);
    const left = trackAbsenceRoute(seen, { zone: 'Transportation', previousSchool: 'Lowell' });
    assert.equal(left.routeArrived, true);
    const due = { id: 'due', name: 'Imani Brooks', route: '31', when: 'PM', routeSchool: 'Lowell', routeArrived: true };
    const later = { id: 'later', name: 'June Alvarez', route: '35', when: 'PM' };
    const rows = rankAbsenceRows([jonah, maya, due, later], (item) => ({
      nowMinutes: 10 * 60,
      clocks,
      note: item.id === 'later' ? 'GEN, KMS/BHS' : note,
      stops: [
        { portion: 'AM', minutes: 7 * 60 + 45 },
        { portion: 'PM', minutes: 15 * 60 },
      ],
      clockOuts: { AM: 9 * 60, PM: 16 * 60 },
      zones: item.id === 'later' ? { AM: 'Geneva' } : { AM: 'Alderwood' },
    }));
    assert.deepEqual(
      rows.map((row) => row.item.name),
      ['Imani Brooks', 'Jonah Hale', 'June Alvarez', 'Maya Chen']
    );
    assert.equal(rows[0].state.waiting, false);
    assert.equal(rows[1].state.callAfter, 'Lowell');
    assert.equal(rows[2].state.callAfter, 'Kulshan');
    assert.equal(rows[3].state.settled, true);
  });

  it('stacks the radio sandbox as call now, then waiting, then finished', () => {
    const date = new Date(2026, 11, 8, 9, 39);
    const now = 9 * 60 + 39;
    const box = radioQueueSandbox(date);
    const rows = rankAbsenceRows(box.absences, (item) => {
      const runs = box.runs.filter((run) => run.route === item.route);
      const clockOuts = {};
      const stops = [];
      for (const run of runs) {
        clockOuts[run.run] = run.clockOut;
        for (const stop of run.stops || []) stops.push({ portion: run.run, minutes: stop.depart });
      }
      const zone = box.zones.find((item) => item.fleet === runs[0]?.bus);
      const zones = {};
      for (const run of runs) zones[run.run] = zone?.zone || '';
      return { nowMinutes: now, clocks: runs, stops, clockOuts, zones, note: runs[0]?.note || '' };
    });
    assert.deepEqual(
      rows.map((row) => row.item.name),
      ['Imani Brooks', 'Nora Diaz', 'Leo Park', 'Samir Cole', 'June Alvarez', 'Owen Price']
    );
    assert.equal(rows[0].state.waiting, false);
    assert.equal(rows[2].state.waiting, true);
    assert.equal(rows[2].state.callAfter, 'Lowell');
    assert.equal(rows[3].state.callAfter, 'Kulshan');
    assert.equal(rows[4].state.callAfter, 'Sehome');
    assert.equal(rows[5].state.settled, true);
    const listed = absentStudentManagerMarkup(box.absences, {
      nowMinutes: now,
      clocksFor: (route) => box.runs.filter((run) => run.route === route),
      stopsFor: (item) =>
        box.runs
          .filter((run) => run.route === item.route)
          .flatMap((run) => (run.stops || []).map((stop) => ({ portion: run.run, minutes: stop.depart }))),
      clockOutsFor: (item) =>
        Object.fromEntries(box.runs.filter((run) => run.route === item.route).map((run) => [run.run, run.clockOut])),
      zonesFor: (item) => {
        const runs = box.runs.filter((run) => run.route === item.route);
        const zone = box.zones.find((entry) => entry.fleet === runs[0]?.bus);
        return Object.fromEntries(runs.map((run) => [run.run, zone?.zone || '']));
      },
      noteFor: (item) => box.runs.find((run) => run.route === item.route)?.note || '',
      speedFor: (item) => box.zones.find((zone) => zone.fleet === box.runs.find((run) => run.route === item.route)?.bus)?.speed,
    });
    assert.match(listed, /Imani Brooks/);
    assert.match(listed, /is-stopped/);
    assert.match(listed, /is-waiting/);
    assert.match(listed, /Call after Lowell Route/);
    assert.match(listed, /Call after Kulshan Route/);
    assert.match(listed, /Call after Sehome Route/);
    assert.doesNotMatch(listed, /Call at /);
    assert.match(listed, /is-settled/);
    assert.ok(listed.indexOf('Imani Brooks') < listed.indexOf('Leo Park'));
    assert.ok(listed.indexOf('Leo Park') < listed.indexOf('Owen Price'));
  });
});

describe('hallway announcements', () => {
  const types = [{ id: 'weather', name: 'Weather', background: '#123456', border: '#abcdef' }];

  it('saves a type by its colors, and keeps an edited announcement', () => {
    assert.throws(() => saveAnnouncementType([], { name: '  ', background: '#fff4d6', border: '#8a6a2f' }), /Name the announcement type/);
    assert.throws(() => saveAnnouncementType([], { name: 'Weather', background: 'red', border: '#8a6a2f' }), /background color/);
    const saved = saveAnnouncementType([], { name: 'Weather', background: '#123456', border: '#abc' });
    assert.equal(saved[0].background, '#123456');
    assert.equal(saved[0].border, '#aabbcc');
    assert.equal(announcementInk('#123456'), '#fffaf2');
    assert.equal(announcementInk('#fff4d6'), '#1c1814');
    const renamed = saveAnnouncementType(saved, { id: saved[0].id, name: 'Delay', background: '#fff4d6', border: '#8a6a2f' });
    assert.equal(renamed.length, 1);
    assert.equal(renamed[0].id, saved[0].id);
    assert.equal(renamed[0].name, 'Delay');
    assert.throws(
      () => saveAnnouncementType(renamed, { name: 'delay', background: '#fff4d6', border: '#8a6a2f' }),
      /already exists/
    );
    const posted = postAnnouncement([], { text: 'Roads are icy', typeId: saved[0].id }, new Date('2026-12-03T15:00:00Z'));
    assert.equal(posted[0].addedAt, '2026-12-03T15:00:00.000Z');
    const edited = postAnnouncement(posted, { id: posted[0].id, text: 'Two hour delay', typeId: saved[0].id }, new Date('2026-12-03T18:00:00Z'));
    assert.equal(edited[0].addedAt, posted[0].addedAt);
    assert.equal(edited[0].text, 'Two hour delay');
    assert.equal(removeAnnouncement(edited, edited[0].id).length, 0);
    assert.equal(removeAnnouncementType(renamed, renamed[0].id).length, 0);
    const starters = defaultAnnouncementTypes();
    assert.deepEqual(
      starters.map((item) => item.name),
      ['Traffic', 'Weather', 'Yard']
    );
    assert.match(announcementTypeMarkup([]), /No announcement types/);
    assert.match(announcementTableMarkup([], []), /No announcements/);
  });

  it('lists announcements newest first and escapes the text', () => {
    const rows = [
      { id: 'old', text: 'Check the gate', typeId: 'weather', addedAt: '2026-12-03T14:00:00Z' },
      { id: 'new', text: '<script>alert(1)</script>', typeId: 'weather', addedAt: '2026-12-03T18:00:00Z' },
    ];
    const markup = announcementTableMarkup(rows, types);
    assert.match(markup, /board-type-swatch/);
    assert.match(markup, /background-color:#123456/);
    assert.match(markup, /&lt;script&gt;/);
    assert.doesNotMatch(markup, /<script>/);
    assert.ok(markup.indexOf('&lt;script&gt;') < markup.indexOf('Check the gate'));
    assert.match(markup, /data-announcement-edit="new"/);
  });

  it('stacks every announcement at the top of the first column and shortens rows when the board is crowded', () => {
    const routes = Array.from({ length: 4 }, (_, index) => ({
      id: `student-${index}`,
      name: `Student ${index}`,
      route: String(index + 1),
      when: 'AM',
    }));
    const announcements = Array.from({ length: 6 }, (_, index) => ({
      id: `note-${index}`,
      text: `Notice ${index}`,
      typeId: 'weather',
      addedAt: `2026-12-03T1${index}:00:00.000Z`,
    }));
    const layout = hallwayLineLayout({ routes: 4, announcements: 6, height: 500, columns: 3, maxRow: 96, minRow: 48, gap: 8 });
    assert.equal(layout.columns, 3);
    assert.equal(layout.announcementColumn, 1);
    assert.deepEqual(layout.routeColumns, [1, 2, 3]);
    assert.equal(layout.rows, 6);
    assert.ok(layout.rowHeight < 96);
    assert.ok(layout.rowHeight >= 48);
    const tight = hallwayLineLayout({ routes: 2, announcements: 40, height: 400, columns: 3, maxRow: 96, minRow: 80, gap: 8 });
    assert.ok(tight.rowHeight < 80);
    assert.deepEqual(hallwayLineLayout({ routes: 3, announcements: 1, columns: 5 }).routeColumns, [1, 2, 3, 4, 5]);
    assert.equal(hallwayLineLayout({ routes: 4, announcements: 1, columns: 1 }).columns, 1);
    assert.equal(hallwayLineLayout({ routes: 2, announcements: 0, columns: 3 }).columns, 2);

    const markup = absenceMarkup(routes, {
      driverView: true,
      width: 1600,
      height: 500,
      announcements,
      announcementTypes: types,
    });
    assert.match(markup, new RegExp(`--board-cols:3;--board-lines:6;--board-row:${layout.rowHeight}px`));
    assert.equal(markup.match(/grid-column:1/g).length, 6);
    assert.match(markup, /board-announcement[\s\S]*background-color:#123456;border-color:#abcdef;color:#fffaf2/);
    assert.match(markup, /board-announcement-type">Weather/);
    assert.match(markup, /Notice 5/);
    const routeCards = [...markup.matchAll(/<article class="board-route board-driver-line has-absent/g)];
    assert.equal(routeCards.length, 4);
    assert.doesNotMatch(markup, /board-driver-line has-absent[^"]*" style="[^"]*grid-column:1/);
    assert.match(markup, /grid-column:2;grid-row:1/);
    assert.match(markup, /grid-column:2;grid-row:4/);

    const plain = absenceMarkup([], {
      driverView: true,
      announcements: [{ id: 'solo', text: 'Gym is closed', typeId: 'missing', addedAt: '2026-12-03T12:00:00Z' }],
      announcementTypes: [],
    });
    assert.match(plain, /grid-column:1;grid-row:1/);
    assert.doesNotMatch(plain, /grid-column:3/);
    assert.match(plain, /background-color:#fff4d6;border-color:#8a6a2f;color:#1c1814/);
    assert.match(plain, /Gym is closed/);
    assert.doesNotMatch(plain, /No route notes|board-announcement-type/);
    assert.equal(announcementTypes([{ id: 'weather', name: 'Weather' }])[0].background, '#fff4d6');
  });

  it('keeps a chosen size, color, and font on the announcement', () => {
    const posted = postAnnouncement([], {
      text: 'Roads are icy',
      typeId: 'weather',
      size: 160,
      color: '#ff00aa',
      font: 'marker',
      bold: true,
      italic: true,
    }, new Date('2026-12-03T15:00:00Z'));
    assert.equal(posted[0].size, 160);
    assert.equal(posted[0].color, '#ff00aa');
    assert.equal(posted[0].font, 'marker');
    assert.equal(posted[0].bold, true);
    assert.equal(posted[0].italic, true);
    const kept = postAnnouncement(posted, { id: posted[0].id, text: 'Still icy', typeId: 'weather' }, new Date('2026-12-03T16:00:00Z'));
    assert.equal(kept[0].size, 160);
    assert.equal(kept[0].font, 'marker');
    const weird = postAnnouncement([], { text: 'Ok', typeId: 'weather', size: 9999, color: 'red', font: 'comic sans', bold: 'no' });
    assert.equal(weird[0].size, 240);
    assert.equal(weird[0].color, '');
    assert.equal(weird[0].font, 'board');
    assert.equal(weird[0].bold, false);
    const markup = absenceMarkup([], {
      driverView: true,
      announcements: posted,
      announcementTypes: types,
    });
    assert.match(markup, /class="board-announcement-text is-font-marker is-bold is-italic" style="font-size:160%;color:#ff00aa"/);
    assert.match(markup, /Roads are icy/);
  });

  it('fills a column from the top before the next column, lowest route number first', () => {
    const routes = [10, 2, 1, 4, 3].map((number) => ({
      id: `student-${number}`,
      name: `Student ${number}`,
      route: String(number),
      when: 'AM',
    }));
    const markup = absenceMarkup(routes, {
      driverView: true,
      display: { columns: 5 },
      announcements: [{ id: 'a', text: 'One', typeId: 'weather', addedAt: '2026-12-03T12:00:00Z' }],
      announcementTypes: types,
    });
    const names = [...markup.matchAll(/board-route-name">([^<]+)/g)].map((match) => match[1]);
    assert.deepEqual(names, ['1', '2', '3', '4', '10']);
    const places = [...markup.matchAll(/board-driver-line has-absent[^"]*" style="([^"]*)"/g)].map((match) => {
      const column = match[1].match(/grid-column:(\d+)/)[1];
      const row = match[1].match(/grid-row:(\d+)/)[1];
      return `${column},${row}`;
    });
    assert.deepEqual(places, ['1,2', '2,1', '2,2', '3,1', '3,2']);
    const open = absenceMarkup(routes.slice(0, 4), {
      driverView: true,
      height: 900,
      display: { columns: 3, scan: true, scanSize: 160, maxRow: 96, minRow: 48, gap: 8 },
    });
    const scanned = [...open.matchAll(/board-driver-line has-absent[^"]*" style="([^"]*)"/g)].map((match) => {
      const column = match[1].match(/grid-column:(\d+)/)[1];
      const row = match[1].match(/grid-row:(\d+)/)[1];
      return `${column},${row}`;
    });
    assert.deepEqual(scanned, ['1,1', '1,2', '1,4', '1,5']);
  });

  it('keeps announcements one row tall at the top of the first column', () => {
    assert.deepEqual(announcementSpans({ rows: 5, count: 2 }), [
      { start: 1, end: 1 },
      { start: 2, end: 2 },
    ]);
    assert.deepEqual(announcementSpans({ rows: 6, count: 6 }).map((span) => span.start), [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(announcementSpans({ rows: 5, count: 2, scanRow: 3 }), [
      { start: 1, end: 1 },
      { start: 2, end: 2 },
    ]);
    assert.deepEqual(announcementSpans({ rows: 5, count: 1, scanRow: 3 }), [{ start: 1, end: 1 }]);

    const routes = Array.from({ length: 4 }, (_, index) => ({
      id: `student-${index}`,
      name: `Student ${index}`,
      route: String(index + 1),
      when: 'AM',
    }));
    const one = absenceMarkup(routes, {
      driverView: true,
      height: 800,
      announcements: [{ id: 'only', text: 'Gym is closed', typeId: 'weather', addedAt: '2026-12-03T12:00:00Z' }],
      announcementTypes: types,
    });
    assert.match(one, /--board-lines:2/);
    assert.match(one, /grid-column:1;grid-row:1;/);
    assert.doesNotMatch(one, /grid-column:1;grid-row:1 \//);
    assert.equal(one.match(/class="board-route board-driver-line board-announcement"/g).length, 1);

    const shared = absenceMarkup(
      Array.from({ length: 6 }, (_, index) => ({
        id: `student-${index}`,
        name: `Student ${index}`,
        route: String(index + 1),
        when: 'AM',
      })),
      {
        driverView: true,
        height: 800,
        announcements: [
          { id: 'a', text: 'One', typeId: 'weather', addedAt: '2026-12-03T12:00:00Z' },
          { id: 'b', text: 'Two', typeId: 'weather', addedAt: '2026-12-03T13:00:00Z' },
        ],
        announcementTypes: types,
      }
    );
    assert.match(shared, /--board-lines:3/);
    assert.match(shared, /grid-column:1;grid-row:1;/);
    assert.match(shared, /grid-column:1;grid-row:2;/);
    assert.doesNotMatch(shared, /grid-column:1;grid-row:1 \//);

    const display = { scan: true, scanSize: 160, columns: 3, maxRow: 96, minRow: 48, gap: 8 };
    const scanned = absenceMarkup(
      Array.from({ length: 6 }, (_, index) => ({
        id: `student-${index}`,
        name: `Student ${index}`,
        route: String(index + 1),
        when: 'AM',
      })),
      {
        driverView: true,
        height: 900,
        display,
        announcements: [
          { id: 'a', text: 'One', typeId: 'weather', addedAt: '2026-12-03T12:00:00Z' },
          { id: 'b', text: 'Two', typeId: 'weather', addedAt: '2026-12-03T13:00:00Z' },
        ],
        announcementTypes: types,
      }
    );
    assert.match(scanned, /class="board-scan-row"/);
    assert.match(scanned, /grid-column:1;grid-row:1;/);
    assert.match(scanned, /grid-column:1;grid-row:2;/);
    assert.doesNotMatch(scanned, /board-announcement" style="[^"]*grid-row:3/);
  });

  it('puts the scan line on row 3 and leaves it off before a route line gets shorter', () => {
    const display = { scan: true, scanSize: 160, columns: 3, maxRow: 96, minRow: 48, gap: 8 };
    const notes = (count) =>
      Array.from({ length: count }, (_, index) => ({
        id: `n${index}`,
        name: `Note ${index}`,
        route: String(index + 1),
        when: 'AM',
        kind: 'note',
      }));
    const roomy = absenceMarkup(notes(6), {
      driverView: true,
      height: 900,
      display,
      scanUrl: 'https://yard.example/sms/signup.html',
    });
    assert.match(roomy, /is-scan-line/);
    assert.match(roomy, /class="board-scan-row"/);
    assert.match(roomy, /grid-column:1 \/ -1;grid-row:3/);
    assert.match(roomy, /Scan to get text notifications/);
    assert.match(roomy, /data-scan-url="https:\/\/yard\.example\/sms\/signup\.html"/);
    assert.match(roomy, /--scan-size:160px/);
    assert.match(roomy, /--board-row:96px/);
    assert.match(roomy, /--board-rows:96px 96px 188px 96px 96px 96px 96px/);
    assert.doesNotMatch(roomy, /grid-column:2;/);
    assert.match(roomy, /grid-column:1;grid-row:1/);
    assert.match(roomy, /grid-column:1;grid-row:2/);
    assert.doesNotMatch(roomy, /grid-column:\d;grid-row:3/);
    const tight = absenceMarkup(notes(6), { driverView: true, height: 380, display });
    assert.doesNotMatch(tight, /board-scan-row/);
    assert.match(tight, /--board-row:96px/);
    const crowded = absenceMarkup(notes(30), { driverView: true, height: 812, display });
    const plain = absenceMarkup(notes(30), { driverView: true, height: 812, display: { ...display, scan: false } });
    const row = (markup) => markup.match(/--board-row:(\d+)px/)[1];
    assert.doesNotMatch(crowded, /board-scan-row/);
    assert.equal(row(crowded), row(plain));
    assert.ok(Number(row(crowded)) < 96);
    const held = hallwayScanLayout({ routes: 6, height: 900, ...display });
    assert.equal(held.scan, true);
    assert.equal(held.scanRow, 3);
    assert.equal(hallwayScanLayout({ routes: 6, height: 380, ...display }).scan, false);
    const withNotes = absenceMarkup(notes(4), {
      driverView: true,
      height: 900,
      display,
      announcements: [
        { id: 'a', text: 'One', typeId: 'weather', addedAt: '2026-12-03T12:00:00Z' },
        { id: 'b', text: 'Two', typeId: 'weather', addedAt: '2026-12-03T13:00:00Z' },
        { id: 'c', text: 'Three', typeId: 'weather', addedAt: '2026-12-03T14:00:00Z' },
      ],
      announcementTypes: [{ id: 'weather', name: 'Weather', background: '#123456', border: '#abcdef' }],
    });
    assert.match(withNotes, /grid-column:1;grid-row:4/);
    assert.doesNotMatch(withNotes, /board-announcement" style="[^"]*grid-row:3/);
    assert.match(withNotes, /class="board-scan-row"/);
  });
});

describe('office window layout', () => {
  it('starts as equal square tiles and keeps a drag inside the board', () => {
    const panes = defaultOfficePanes(1000, 800, 10);
    const ids = ['hallway', 'absent', 'oos', 'announcements', 'notes', 'dark', 'student', 'available'];
    const size = panes.hallway.w;
    assert.equal(size, Math.floor((800 - 40) / 3));
    assert.equal(panes.hallway.h, size);
    for (const id of ids) {
      assert.equal(panes[id].w, size);
      assert.equal(panes[id].h, size);
    }
    assert.equal(panes.hallway.x, 10);
    assert.equal(panes.hallway.y, 10);
    assert.equal(panes.absent.x, 10 + size + 10);
    assert.equal(panes.absent.y, 10);
    assert.equal(panes.oos.y, 10);
    assert.equal(panes.announcements.x, 10);
    assert.equal(panes.announcements.y, 10 + size + 10);
    assert.equal(panes.student.x, 10);
    assert.equal(panes.student.y, 10 + (size + 10) * 2);
    assert.equal(panes.available.x, 10 + size + 10);
    assert.equal(panes.available.y, 10 + (size + 10) * 2);
    assert.equal(panes.home, undefined);
    assert.ok(panes.student.y + size <= 800);
    assert.ok(panes.announcements.x + size <= 1000);
    const shoved = moveOfficePane(panes.absent, -40, 900, 1000, 800);
    assert.equal(shoved.x, 0);
    assert.equal(shoved.y, 800 - size);
    assert.equal(shoved.w, size);
    assert.equal(shoved.h, size);
    assert.equal(officePaneFocus('?pane=notes'), 'notes');
    assert.equal(officePaneFocus('?pane=announcements'), 'announcements');
    assert.equal(officePaneFocus('?pane=oos'), '');
    assert.equal(officePaneFocus('?pane=dark'), '');
    assert.equal(officePaneFocus('?pane=student'), '');
    const fractions = officePaneFractions(panes, 1000, 800);
    const { announcements: dropped, ...kept } = fractions;
    assert.ok(dropped);
    assert.equal(fractions.absent.w, undefined);
    const restored = officePanesFromFractions(
      { ...kept, available: { x: 'nope' }, absent: { ...fractions.absent, w: 0.9, h: 0.2 } },
      1000,
      800,
      10
    );
    assert.equal(restored.absent.w, size);
    assert.equal(restored.absent.h, size);
    assert.equal(restored.available.x, panes.available.x);
    assert.equal(restored.announcements.x, panes.announcements.x);
    const smaller = officePanesFromFractions(fractions, 500, 400, 10);
    assert.equal(smaller.absent.w, smaller.absent.h);
    assert.ok(smaller.absent.w < size);
  });

  it('snaps a dropped tile onto the grid and shifts the others out of that cell', () => {
    const ids = ['hallway', 'absent', 'oos', 'announcements', 'notes', 'dark', 'student', 'available'];
    const panes = defaultOfficePanes(1000, 800, 10);
    const overlaps = (left, right) =>
      left.x < right.x + right.w &&
      right.x < left.x + left.w &&
      left.y < right.y + right.h &&
      right.y < left.y + left.h;
    const packed = Object.values(panes);
    for (let i = 0; i < packed.length; i += 1) {
      for (let j = i + 1; j < packed.length; j += 1) assert.equal(overlaps(packed[i], packed[j]), false);
    }
    const target = panes.student;
    const index = officeTileIndexAt(target.x + target.w / 2, target.y + target.h / 2, 1000, 800, ids.length, 10);
    assert.equal(index, ids.indexOf('student'));
    assert.equal(officeTileIndexAt(panes.hallway.x + 4, panes.hallway.y + 4, 1000, 800, ids.length, 10), 0);
    assert.equal(officeTileIndexAt(panes.absent.x + 4, panes.absent.y + 4, 1000, 800, ids.length, 10), 1);
    const order = moveOfficeTile(ids, 'absent', index);
    assert.deepEqual(order, ['hallway', 'oos', 'announcements', 'notes', 'dark', 'student', 'absent', 'available']);
    const laid = layoutOfficeTiles(order, 1000, 800, 10);
    assert.equal(laid.absent.x, panes.student.x);
    assert.equal(laid.absent.y, panes.student.y);
    assert.equal(laid.oos.x, panes.absent.x);
    assert.equal(laid.oos.y, panes.absent.y);
    const spots = Object.values(laid);
    for (let i = 0; i < spots.length; i += 1) {
      for (let j = i + 1; j < spots.length; j += 1) assert.equal(overlaps(spots[i], spots[j]), false);
    }
    assert.deepEqual(moveOfficeTile(order, 'absent', index), order);
    const piled = officeTileOrderFromFractions({
      absent: { x: 0.2, y: 0.2 },
      notes: { x: 0.2, y: 0.2 },
      announcements: { x: 0.5, y: 0.2 },
      student: { x: 0.1, y: 0.8 },
    });
    assert.deepEqual(piled.slice(0, 4), ['absent', 'notes', 'announcements', 'student']);
    const repaired = Object.values(layoutOfficeTiles(piled, 1000, 800, 10));
    assert.equal(repaired.length, ids.length);
    for (let i = 0; i < repaired.length; i += 1) {
      for (let j = i + 1; j < repaired.length; j += 1) assert.equal(overlaps(repaired[i], repaired[j]), false);
    }
  });

  it('lists the preview each dispatch tile can show', () => {
    const copy = dispatchTileCopy({
      students: [
        { name: 'Maya Chen', route: '12' },
        { name: 'Jonah Hale', route: '4' },
        { name: 'Maya Chen', route: '9' },
      ],
      notes: [
        { name: 'Field trip leaves at 9', route: '12', addedAt: '2026-12-04T15:00:00.000Z' },
        { name: 'Older note', route: '4', addedAt: '2026-12-04T14:00:00.000Z' },
      ],
      announcements: [{ text: 'Early release Friday', addedAt: '2026-12-04T16:00:00.000Z' }],
      drivers: [
        { driver: 'Sam Ortiz', route: '7', timeAvailable: '45 min' },
        { driver: 'OPEN', route: '2', timeAvailable: '1 hr' },
        { driver: 'Sam Ortiz', route: '8', timeAvailable: '20 min' },
      ],
      buses: ['61', '45', '61'],
      darkRoutes: ['12', '4'],
      studentRoutes: [],
    });
    assert.deepEqual(copy.absent.lines, ['Maya Chen', 'Jonah Hale']);
    assert.deepEqual(copy.notes.lines, ['Field trip leaves at 9', 'Older note']);
    assert.deepEqual(copy.announcements.lines, ['Early release Friday']);
    assert.deepEqual(copy.available.lines, ['Sam Ortiz', 'Open · 2']);
    assert.deepEqual(copy.oos.lines, ['61', '45']);
    assert.deepEqual(copy.dark.lines, ['12', '4']);
    assert.deepEqual(copy.student, { lines: [], empty: 'None waiting' });
    const empty = dispatchTileCopy();
    assert.equal(empty.absent.empty, 'No one is out');
    assert.deepEqual(empty.absent.lines, []);
    assert.equal(empty.available.empty, 'No one is free');
    assert.equal(empty.oos.empty, 'Every bus is in');
    assert.equal(empty.dark.empty, 'All powered on');
    const checking = dispatchTileCopy({ darkChecking: true });
    assert.equal(checking.dark.empty, 'Checking Power On');
    assert.deepEqual(checking.dark.lines, []);
    assert.deepEqual(
      outOfServiceBusesOn(
        [
          { usualBus: '61', periods: [] },
          { usualBus: '61', periods: [] },
          { usualBus: '45', periods: [{ start: '2026-12-01', end: '2026-12-03' }] },
        ],
        '2026-12-04'
      ),
      ['61']
    );
  });

  it('keeps a resize inside the board', () => {
    const notes = { x: 340, y: 10, w: 320, h: 320 };
    const available = { x: 10, y: 400, w: 980, h: 380 };
    const absent = { x: 10, y: 10, w: 320, h: 320 };
    const grown = resizeOfficePane(notes, 5000, 80, 1000, 800);
    assert.equal(grown.x, notes.x);
    assert.equal(grown.y, notes.y);
    assert.equal(grown.w, 1000 - notes.x);
    assert.equal(grown.h, 160);
    const fromLeft = resizeOfficePaneBy(available, 'w', 40, 0, 1000, 800);
    assert.equal(fromLeft.x, available.x + 40);
    assert.equal(fromLeft.w, available.w - 40);
    assert.equal(fromLeft.y, available.y);
    const fromTop = resizeOfficePaneBy(available, 'n', 0, -30, 1000, 800);
    assert.equal(fromTop.y, available.y - 30);
    assert.equal(fromTop.h, available.h + 30);
    assert.equal(fromTop.x, available.x);
    const pinched = resizeOfficePaneBy(absent, 'se', -5000, -5000, 1000, 800);
    assert.equal(pinched.w, 240);
    assert.equal(pinched.h, 160);
  });
});

describe('student check alerts', () => {
  const pm = { route: '12', bus: '40', run: 'PM', clockIn: 14 * 60, clockOut: 17 * 60, driver: 'Ada' };
  const school = [{ fleet: '40', zone: 'Bellingham High' }];
  const yard = [{ fleet: '40', zone: 'Transportation' }];
  const visits = ['12|pm|40'];
  const returns = [{ key: '12|pm|40', at: 16 * 60, firm: true }];

  it('starts the wait at 10 minutes', () => {
    assert.equal(normalizeStudentCheckAlert(null).graceMinutes, 10);
    assert.equal(normalizeStudentCheckAlert(null).flash, true);
    assert.equal(normalizeStudentCheckAlert(null).noise, true);
    assert.equal(normalizeStudentCheckAlert(null).popup, true);
    assert.equal(normalizeStudentCheckAlert(null).noiseSound, 'chime');
    assert.equal(normalizeStudentCheckAlert(null).noiseEvery, 2);
    assert.equal(normalizeStudentCheckAlert({ graceMinutes: 90 }).graceMinutes, 60);
    assert.equal(normalizeStudentCheckAlert({ graceMinutes: -4 }).graceMinutes, 0);
    assert.equal(normalizeStudentCheckAlert({ flash: false, sound: false }).flash, true);
    assert.equal(normalizeStudentCheckAlert({ flash: 'off' }).flash, false);
    assert.equal(normalizeStudentCheckAlert({ flash: false, noise: false }).flash, false);
    assert.equal(normalizeStudentCheckAlert({ flash: false, noise: false }).noise, false);
    assert.equal(normalizeStudentCheckAlert({ flash: 'pills', sound: false }).flash, true);
    assert.equal(normalizeStudentCheckAlert({ noiseSound: 'buzz' }).noiseSound, 'buzz');
    assert.equal(normalizeStudentCheckAlert({ popup: false }).popup, false);
    assert.equal(studentCheckScreen(8 * 60, { midAt: '09:30', pmAt: '13:00' }), 'AM');
    assert.equal(studentCheckScreen(10 * 60, { midAt: '09:30', pmAt: '13:00' }), 'MID');
    assert.equal(studentCheckScreen(14 * 60, { midAt: '09:30', pmAt: '13:00' }), 'PM');
  });

  it('keeps an out-of-service bus and also watches its spare', () => {
    const run = { route: '10', bus: '61', run: 'AM', clockIn: '06:50', clockOut: '09:20' };
    const parked = addOutOfService([], {
      route: '10',
      usualBus: '61',
      spares: { AM: '', MID: '', PM: '' },
    });
    assert.deepEqual(
      studentCheckRuns([run], parked, '2026-11-25').map((item) => item.bus),
      ['61']
    );
    const spared = addOutOfService([], {
      route: '10',
      usualBus: '61',
      spares: { AM: '70', MID: '', PM: '45' },
    });
    assert.deepEqual(
      studentCheckRuns([run], spared, '2026-11-25').map((item) => item.bus),
      ['61', '70']
    );
    assert.equal(watchOutOfService([run], parked, {}, '2026-11-25').length, 0);
  });

  it('counts a bus as gone once it is outside the yard', () => {
    const am = { route: '10', bus: '61', run: 'AM', clockIn: 6 * 60 + 50, clockOut: 9 * 60 + 20 };
    const now = 8 * 60;
    assert.deepEqual(studentCheckDepartures([am], now, [{ fleet: '61', zone: 'Transportation' }], []), []);
    assert.deepEqual(studentCheckDepartures([am], now, [{ fleet: '61', zone: '' }], []), []);
    assert.deepEqual(studentCheckDepartures([am], now, [{ fleet: '61', zone: 'I-5MeridianMerge' }], []), ['10|am|61']);
    assert.deepEqual(studentCheckDepartures([am], now, [{ fleet: '61', zone: 'Lowell' }], []), ['10|am|61']);
    const pills = studentCheckPills([am], now, 10, { inspectionsKnown: true });
    assert.equal(pills[0].left, false);
    assert.deepEqual(studentCheckPillFacts(pills[0], now), ['Has not left the yard']);
    const gone = studentCheckPills([am], now, 10, { departures: ['10|am|61'], inspectionsKnown: true });
    assert.deepEqual(studentCheckPillFacts(gone[0], now), ['Left the yard', 'No school visit yet']);
  });

  it('remembers a school visit on AM, Mid Day, or PM, and the yard return after clock-out', () => {
    const am = { ...pm, run: 'AM', clockIn: 6 * 60 + 20, clockOut: 9 * 60 };
    assert.deepEqual(studentCheckSchoolVisits([pm], 15 * 60, school, []), visits);
    assert.deepEqual(studentCheckSchoolVisits([am], 7 * 60, school, []), ['12|am|40']);
    assert.deepEqual(studentCheckSchoolVisits([pm], 15 * 60, [{ fleet: '40', zone: 'Transportation' }], []), []);
    const back = studentCheckYardReturns([pm], 17 * 60 + 5, yard, visits, []);
    assert.equal(back[0].at, 17 * 60 + 5);
    assert.equal(back[0].firm, false);
    const held = studentCheckYardReturns([pm], 17 * 60 + 8, yard, visits, back);
    assert.equal(held[0].firm, true);
    assert.equal(held[0].at, 17 * 60 + 5);
    const morning = studentCheckYardReturns([am], 8 * 60 + 40, yard, ['12|am|40'], []);
    assert.equal(morning[0].at, 8 * 60 + 40);
    const stamped = [{ key: '12|pm|40', at: 14 * 60 + 34, firm: true }];
    const leftAgain = studentCheckYardReturns([pm], 15 * 60 + 40, school, visits, stamped);
    assert.deepEqual(leftAgain, []);
    const waiting = studentCheckPills([pm], 15 * 60 + 46, 10, {
      visits,
      returns: [{ key: '12|pm|40', at: 14 * 60 + 34 }],
      inspectionsKnown: true,
    });
    assert.equal(waiting[0].returnedAt, null);
    assert.deepEqual(studentCheckPillFacts(waiting[0], 15 * 60 + 46), ['Visited a school', 'Not back at the yard']);
  });

  it('counts a standalone Student Check and a Post Trip that includes the zone', () => {
    assert.equal(isStudentCheckConfig('STUDENT CHECK'), true);
    assert.equal(isStudentCheckConfig('Child Check'), true);
    assert.equal(isStudentCheckConfig('BUS POST-TRIP'), false);
    assert.equal(isStudentCheckConfig('BUS C-2 PRE-TRIP'), false);
    const postTrip = {
      fleet: '40',
      label: 'BUS POST-TRIP',
      verified: true,
      endAt: 16 * 60 + 20,
      studentZone: { name: 'INSIDE BUS/STUDENT CHECK', endAt: 16 * 60 + 8 },
    };
    assert.equal(countsAsStudentCheck(postTrip), true);
    assert.equal(countsAsStudentCheck({ fleet: '40', label: 'BUS POST-TRIP', verified: true, endAt: 16 * 60 + 4 }), false);
    const am = { ...pm, run: 'AM', clockIn: 6 * 60 + 20, clockOut: 9 * 60 };
    const runs = [am, pm, { ...pm, run: 'MID', clockIn: 11 * 60, clockOut: 13 * 60 }];
    const checks = studentChecksByRun(runs, [
      { fleet: '040', label: 'BUS POST-TRIP', verified: true, endAt: 16 * 60 + 4 },
      { fleet: '40', label: 'STUDENT CHECK', verified: false, endAt: 16 * 60 + 5 },
      { fleet: '40', label: 'STUDENT CHECK', verified: true, endAt: 8 * 60 },
      { fleet: '40', label: 'STUDENT CHECK', verified: true, endAt: 12 * 60 },
      postTrip,
    ]);
    assert.equal(checks.get('12|am|40').endAt, 8 * 60);
    assert.equal(checks.get('12|mid|40').endAt, 12 * 60);
    assert.equal(checks.get('12|pm|40').endAt, 16 * 60 + 8);
  });

  it('alerts after the wait and clears when the check is in', () => {
    const context = { visits, returns, checks: new Map(), inspectionsKnown: true };
    assert.equal(studentCheckAlerts([pm], 16 * 60 + 9, 10, context).length, 0);
    const late = studentCheckAlerts([pm], 16 * 60 + 10, 10, context);
    assert.equal(late.length, 1);
    assert.equal(late[0].route, '12');
    assert.equal(studentCheckAlerts([pm], 16 * 60 + 10, 10, { ...context, inspectionsKnown: false }).length, 0);
    const done = new Map([['12|pm|40', { endAt: 16 * 60 + 12 }]]);
    assert.equal(studentCheckAlerts([pm], 16 * 60 + 20, 10, { ...context, checks: done }).length, 0);
    const pills = studentCheckPills([pm], 16 * 60 + 20, 10, { ...context, checks: done });
    assert.equal(pills[0].tone, 'on');
    const waiting = studentCheckPills([pm], 16 * 60 + 4, 10, context);
    assert.equal(waiting[0].tone, 'yellow');
    const markup = studentCheckPageMarkup([pm], {
      nowMinutes: 16 * 60 + 10,
      graceMinutes: 10,
      tab: 'PM',
      ...context,
    });
    assert.match(markup, /Route 12/);
    assert.match(markup, /data-student-key="40\|12\|pm\|840"/);
    assert.match(markup, /No Student Check/);
    assert.match(markup, /data-student-done="40\|12\|pm\|840"/);
    assert.match(markup, /Student check done/);
    assert.match(markup, /<\/button><button type="button" class="board-student-done"/);
    const marked = studentCheckPageMarkup([pm], {
      nowMinutes: 16 * 60 + 10,
      graceMinutes: 10,
      tab: 'PM',
      ...context,
      done: ['40|12|pm|840'],
    });
    assert.match(marked, /is-on/);
    assert.match(marked, /Student Check done/);
    assert.doesNotMatch(marked, /data-student-done/);
    assert.doesNotMatch(marked, /No Student Check/);
    assert.equal(studentCheckAlerts([pm], 16 * 60 + 10, 10, { ...context, done: ['40|12|pm|840'] }).length, 0);
    const heldMarkup = studentCheckPageMarkup([pm], {
      nowMinutes: 16 * 60 + 10,
      graceMinutes: 10,
      tab: 'PM',
      ...context,
      acknowledged: ['40|12|pm|840'],
    });
    assert.match(heldMarkup, /is-held/);
    assert.match(heldMarkup, /data-student-done="40\|12\|pm\|840"/);
    const waitingMarkup = studentCheckPageMarkup([pm], {
      nowMinutes: 16 * 60 + 4,
      graceMinutes: 10,
      tab: 'PM',
      ...context,
    });
    assert.doesNotMatch(waitingMarkup, /data-student-done/);
    const am = { ...pm, run: 'AM', clockIn: 6 * 60 + 20, clockOut: 9 * 60 };
    const morning = { visits: ['12|am|40'], returns: [{ key: '12|am|40', at: 8 * 60 + 10, firm: true }], checks: new Map(), inspectionsKnown: true };
    const amAlert = studentCheckAlerts([am], 8 * 60 + 20, 10, morning);
    assert.equal(amAlert.length, 1);
    assert.equal(amAlert[0].run, 'AM');
    const amMarkup = studentCheckPageMarkup([am, pm], { nowMinutes: 8 * 60 + 20, graceMinutes: 10, tab: 'AM', ...morning });
    assert.match(amMarkup, /data-student-key="40\|12\|am\|380"/);
    assert.doesNotMatch(amMarkup, /pm/);
  });
});
