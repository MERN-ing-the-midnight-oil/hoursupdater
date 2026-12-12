import { cachingFetch, previewFieldTrip } from '../../office-tracker/src/fieldTripRoutes.js';
import { readFlowInput } from '../../office-tracker/src/fieldTripTicket.js';

const headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };

export async function onRequestPost(context) {
  let body;
  try {
    body = await context.request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'That field trip could not be read.' }), {
      status: 400,
      headers,
    });
  }

  try {
    const input = readFlowInput(body);
    const preview = await previewFieldTrip(input, {
      apiKey: context.env.GOOGLE_MAPS_API_KEY || '',
      fetchImpl: cachingFetch(fetch),
    });
    return new Response(JSON.stringify(preview), { headers });
  } catch (error) {
    const status = Number(error.status) || 500;
    return new Response(JSON.stringify({ error: error.message || 'Could not check that drive.' }), {
      status,
      headers,
    });
  }
}
