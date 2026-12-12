import {
  BUS_YARD,
  DEFAULT_CLOCK_IN_LEAD_MINUTES,
  DEFAULT_LOAD_MINUTES,
  DEFAULT_POST_TRIP_MINUTES,
  DEFAULT_ROUND_CLOCK_IN,
  DEFAULT_ROUND_CLOCK_OUT,
  DEFAULT_UNLOAD_MINUTES,
  fieldTripSchools,
} from '../../../office-tracker/src/fieldTripTicket.js';

export async function onRequestGet() {
  return new Response(
    JSON.stringify({
      yard: BUS_YARD,
      schools: fieldTripSchools(),
      defaults: {
        clockInLeadMinutes: DEFAULT_CLOCK_IN_LEAD_MINUTES,
        loadMinutes: DEFAULT_LOAD_MINUTES,
        unloadMinutes: DEFAULT_UNLOAD_MINUTES,
        postTripMinutes: DEFAULT_POST_TRIP_MINUTES,
        roundClockIn: DEFAULT_ROUND_CLOCK_IN,
        roundClockOut: DEFAULT_ROUND_CLOCK_OUT,
      },
    }),
    { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }
  );
}
