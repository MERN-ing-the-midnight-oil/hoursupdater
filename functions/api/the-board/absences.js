import { syncAbsenceRequirements } from '../../../office-tracker/src/routefinderBoard.js';
import { needsWayfinderSignIn } from '../../../office-tracker/src/routefinderLoginStatus.js';
import { authFromRequest } from '../../../office-tracker/src/routefinderSession.js';

function routeFinderError(error) {
  const message = error?.message || 'Wayfinder did not take the absence.';
  const status = needsWayfinderSignIn(message) || /in use|not accepted|Choose a student|60 days/.test(message) ? 503 : 502;
  if (/Choose a student|60 days/.test(message)) return { status: 400, message };
  return { status, message };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

export async function onRequestPut(context) {
  try {
    const body = await context.request.json();
    const studentId = Number(body?.studentId);
    const days = body?.days;
    const requirementIds = body?.requirementIds;
    if (!Number.isInteger(studentId) || studentId <= 0 || !Array.isArray(days)) {
      return jsonResponse({ error: 'Choose a student.' }, 400);
    }
    if (requirementIds != null && !Array.isArray(requirementIds)) {
      return jsonResponse({ error: 'Choose a student.' }, 400);
    }
    const result = await syncAbsenceRequirements(
      { studentId, days, requirementIds },
      authFromRequest(context.request)
    );
    return jsonResponse(result);
  } catch (error) {
    const { status, message } = routeFinderError(error);
    return jsonResponse({ error: message }, status);
  }
}
