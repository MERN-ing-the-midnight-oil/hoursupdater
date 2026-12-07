import { boardSubstitutions, syncBoardSubstitutions } from '../../../office-tracker/src/routefinderBoard.js';
import { needsWayfinderSignIn } from '../../../office-tracker/src/routefinderLoginStatus.js';
import { authFromRequest } from '../../../office-tracker/src/routefinderSession.js';

function routeFinderError(error) {
  const message = error?.message || 'Routefinder substitutions are not available right now.';
  const status = needsWayfinderSignIn(message) || /in use|not accepted/.test(message) ? 503 : 502;
  return { status, message };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

export async function onRequestGet(context) {
  try {
    return jsonResponse(await boardSubstitutions(authFromRequest(context.request)));
  } catch (error) {
    const { status, message } = routeFinderError(error);
    return jsonResponse({ error: message }, status);
  }
}

export async function onRequestPut(context) {
  try {
    const body = await context.request.json();
    const rows = body?.rows;
    const previousBuses = body?.previousBuses;
    if (!Array.isArray(rows) || (previousBuses != null && !Array.isArray(previousBuses))) {
      return jsonResponse({ error: 'The out of service list is missing.' }, 400);
    }
    return jsonResponse(await syncBoardSubstitutions({ rows, previousBuses }, authFromRequest(context.request)));
  } catch (error) {
    const { status, message } = routeFinderError(error);
    return jsonResponse({ error: message }, status);
  }
}
