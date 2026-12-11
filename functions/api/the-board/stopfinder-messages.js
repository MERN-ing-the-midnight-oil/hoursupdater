import { replyToStopfinderThread, studentStopfinderMessages } from '../../../office-tracker/src/stopfinderMessages.js';
import { needsWayfinderSignIn } from '../../../office-tracker/src/routefinderLoginStatus.js';
import { authFromRequest } from '../../../office-tracker/src/routefinderSession.js';

function stopfinderError(error) {
  const message = error?.message || 'Stopfinder messages are not available right now.';
  if (/Choose a student|Choose a Stopfinder|Write a reply/.test(message)) return { status: 400, message };
  if (/not for this student/.test(message)) return { status: 404, message };
  const status = needsWayfinderSignIn(message) || /in use/.test(message) ? 503 : 502;
  return { status, message };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  try {
    return jsonResponse(await studentStopfinderMessages(url.searchParams.get('studentId'), authFromRequest(context.request)));
  } catch (error) {
    const { status, message } = stopfinderError(error);
    return jsonResponse({ error: message }, status);
  }
}

export async function onRequestPost(context) {
  try {
    const body = await context.request.json();
    return jsonResponse(
      await replyToStopfinderThread(body?.studentId, body?.threadId, body?.body, authFromRequest(context.request))
    );
  } catch (error) {
    const { status, message } = stopfinderError(error);
    return jsonResponse({ error: message }, status);
  }
}
