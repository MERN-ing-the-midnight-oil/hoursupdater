export const DRIVER_HABITS_PASSCODE = 'TimeChanges2026';

export function driverHabitsPassOk(value) {
  const given = String(value ?? '');
  const expected = DRIVER_HABITS_PASSCODE;
  let mismatch = given.length === expected.length ? 0 : 1;
  const length = Math.max(given.length, expected.length);
  for (let index = 0; index < length; index += 1) {
    mismatch |= (given.charCodeAt(index) || 0) ^ (expected.charCodeAt(index) || 0);
  }
  return mismatch === 0;
}
