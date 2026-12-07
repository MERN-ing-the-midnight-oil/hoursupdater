import {
  parentForStudent,
  searchByAddress,
  searchByParent,
  searchByPhone,
  searchStudents,
  studentRoutes,
  updateContactPhone,
} from '../../../office-tracker/src/routefinderBoard.js';
import { needsWayfinderSignIn } from '../../../office-tracker/src/routefinderLoginStatus.js';
import { authFromRequest } from '../../../office-tracker/src/routefinderSession.js';

function studentLookupError(error) {
  const message = error?.message || 'Student search is not available right now.';
  const status =
    needsWayfinderSignIn(message) || /in use|too broad|Choose a student|10-digit|not on a student/.test(message)
      ? 503
      : 502;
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
    const auth = authFromRequest(context.request);
    if (url.searchParams.get('id')) {
      const routes = await studentRoutes(url.searchParams.get('id'), auth);
      const contact = await parentForStudent(url.searchParams.get('id'), auth);
      return jsonResponse({ routes, contact });
    }
    const matches = url.searchParams.get('phone')
      ? await searchByPhone(url.searchParams.get('phone'), auth)
      : url.searchParams.get('parent')
        ? await searchByParent(url.searchParams.get('parent'), auth)
        : url.searchParams.get('address')
          ? await searchByAddress(url.searchParams.get('address'), auth)
          : await searchStudents(url.searchParams.get('q') || '', auth);
    return jsonResponse({ matches });
  } catch (error) {
    const { status, message } = studentLookupError(error);
    return jsonResponse({ error: message }, status);
  }
}

export async function onRequestPost(context) {
  try {
    const body = await context.request.json();
    const phone = await updateContactPhone(body?.contactId, body?.phone, authFromRequest(context.request));
    return jsonResponse({ phone });
  } catch (error) {
    const { status, message } = studentLookupError(error);
    return jsonResponse({ error: message }, status);
  }
}
