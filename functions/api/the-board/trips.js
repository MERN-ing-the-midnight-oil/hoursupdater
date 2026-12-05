import { boardTrips } from '../../../office-tracker/src/routefinderBoard.js';

function routeFinderAuth(env = {}) {
  return {
    client: env.TRANSFINDER_CLIENT,
    user: env.TRANSFINDER_USER,
    password: env.TRANSFINDER_PASSWORD,
    dbid: env.TRANSFINDER_DBID,
  };
}

export async function onRequestGet(context) {
  try {
    const trips = await boardTrips(routeFinderAuth(context.env));
    return new Response(JSON.stringify({ trips }), {
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    });
  } catch (error) {
    const message = error?.message || 'Routefinder trips are not available right now.';
    const status = /not connected|in use|too broad/.test(message) ? 503 : 502;
    return new Response(JSON.stringify({ error: message }), {
      status,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    });
  }
}
