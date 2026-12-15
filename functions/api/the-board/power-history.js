import { powerHistoryForBus } from '../../../office-tracker/src/zonarBoard.js';

export async function onRequestGet(context) {
  const params = new URL(context.request.url).searchParams;
  const bus = params.get('bus') || '';
  const dates = (params.get('dates') || '')
    .split(',')
    .map((date) => date.trim())
    .filter(Boolean);
  const headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  try {
    const history = await powerHistoryForBus(bus, dates, {
      customer: context.env.ZONAR_CUSTOMER,
      username: context.env.ZONAR_USERNAME,
      password: context.env.ZONAR_PASSWORD,
    });
    if (history.missingBus) {
      return new Response(JSON.stringify({ error: 'That bus is not in the yard list right now.' }), { status: 404, headers });
    }
    return new Response(JSON.stringify({ bus: history.bus, days: history.days }), { headers });
  } catch {
    return new Response(JSON.stringify({ error: 'Power On times are not available right now.' }), { status: 502, headers });
  }
}
