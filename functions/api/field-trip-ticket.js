import { quoteFieldTrip } from '../../office-tracker/src/fieldTripRoutes.js';
import { readFieldTripInput } from '../../office-tracker/src/fieldTripTicket.js';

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
    const input = readFieldTripInput(body);
    const ticket = await quoteFieldTrip(input, {
      apiKey: context.env.GOOGLE_MAPS_API_KEY || '',
    });
    return new Response(JSON.stringify(ticket), { headers });
  } catch (error) {
    const status = Number(error.status) || 500;
    return new Response(
      JSON.stringify({ error: error.message || 'Could not build that field trip ticket.' }),
      { status, headers }
    );
  }
}
