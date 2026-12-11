import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { placesFromRawStops } from '../office-tracker/src/driverHabits.js';
import {
  habitTripsFromCache,
  readHabitTripCache,
  writeHabitTripCache,
} from '../office-tracker/src/wayfinderTripCache.js';

describe('saved Wayfinder trips', () => {
  it('reuses the catalog from the same day and leaves yesterday unread', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'wayfinder-trips-'));
    try {
      const trips = [
        {
          name: 'S 10 PM Lowell (WC)',
          disabled: true,
          tripStops: [{ school: 'LOW', scheduled: '14:37:00', lat: 48.76, lon: -122.45, label: 'Lowell' }],
        },
      ];
      await writeHabitTripCache(dir, '2026-12-09', trips);
      const saved = await readHabitTripCache(dir);
      assert.deepEqual(habitTripsFromCache(saved, '2026-12-09'), trips);
      assert.equal(habitTripsFromCache(saved, '2026-12-10'), null);
      assert.equal(habitTripsFromCache({ fetchedOn: '2026-12-09', trips: [] }, '2026-12-09'), null);
      const places = placesFromRawStops(trips[0].tripStops);
      assert.equal(places[0].school, 'LOW');
      assert.equal(places[0].scheduled, 14 * 60 + 37);
      assert.equal(places[0].lat, 48.76);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
