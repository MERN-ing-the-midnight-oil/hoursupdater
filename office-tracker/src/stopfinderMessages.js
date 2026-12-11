import { tokenFor } from './routefinderBoard.js';

const STOPFINDER_API = 'https://stopfinderapi.transfinder.com/StopfinderAPI';
const INDEX_MS = 5 * 60 * 1000;
const RIDER_BATCH = 40;

let stopfinderAuth = null;
let riderIndex = { at: 0, byLocalId: new Map(), key: '' };

function clean(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

// Stopfinder stores some office replies as HTML. The board shows the words.
function messageText(value) {
  return clean(
    String(value ?? '')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/p>/gi, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
  );
}

function studentIdOf(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : 0;
}

function sameName(left, right) {
  const a = clean(left).toLowerCase();
  const b = clean(right).toLowerCase();
  return Boolean(a) && a === b;
}

// A parent message is sent as the subscriber. An office reply has another sender.
export function stopfinderMessageView(thread) {
  const subscriber = clean(thread?.subscriberName) || 'Parent';
  const messages = (Array.isArray(thread?.message) ? thread.message : [])
    .map((row) => {
      const name = clean(row?.sentByName);
      const fromParent = Number(row?.sentBy) === 0 || sameName(name, subscriber);
      return {
        id: Number(row?.id) || 0,
        sentOn: row?.sentOn || '',
        body: messageText(row?.body),
        from: fromParent ? subscriber : name || 'Office',
        mine: !fromParent,
      };
    })
    .filter((row) => row.body)
    .sort((a, b) => String(a.sentOn).localeCompare(String(b.sentOn)));
  return {
    id: Number(thread?.id || thread?.Id) || 0,
    with: subscriber,
    status: clean(thread?.statusDescription),
    messages,
  };
}

// Riders are how Stopfinder names a student. Message threads point at a rider.
export function ridersByLocalId(riders, threads) {
  const threadIds = new Map();
  for (const thread of threads || []) {
    const riderId = Number(thread?.riderId);
    const threadId = Number(thread?.id || thread?.Id);
    if (!riderId || !threadId) continue;
    const list = threadIds.get(riderId) || [];
    if (!list.includes(threadId)) list.push(threadId);
    threadIds.set(riderId, list);
  }
  const byLocalId = new Map();
  for (const rider of riders || []) {
    const localId = clean(rider?.localId);
    const riderId = Number(rider?.id);
    if (!localId || !riderId || !threadIds.has(riderId)) continue;
    const existing = byLocalId.get(localId) || { riderIds: [], threadIds: [] };
    if (!existing.riderIds.includes(riderId)) existing.riderIds.push(riderId);
    for (const threadId of threadIds.get(riderId)) {
      if (!existing.threadIds.includes(threadId)) existing.threadIds.push(threadId);
    }
    byLocalId.set(localId, existing);
  }
  return byLocalId;
}

export function threadsForLocalId(index, localId) {
  return index?.get?.(clean(localId))?.threadIds || [];
}

function apiBase(session) {
  return `https://${session.client}.transfinder.com/routefinderapi/v2/${session.client}`;
}

async function readJson(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function routeFinderGet(session, path) {
  const response = await fetch(`${apiBase(session)}${path}`, {
    headers: { Accept: 'application/json', Token: session.token },
  });
  const json = await readJson(response);
  if (!response.ok) {
    throw new Error(json?.Message || json?.message || 'Student search is not available right now.');
  }
  return json;
}

function stopfinderHeaders(session, token) {
  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    Token: token,
    Transfinder: `https://${session.client}.transfinder.com/routefinderapi`,
    DBId: String(session.dbid),
    Admin: 'true',
    ClientKey: session.client,
    'X-StopfinderAdmin-Version': '2.0',
    'X-RoutefinderAPI-Version': '2',
  };
}

async function stopfinderToken(session) {
  if (
    stopfinderAuth?.token &&
    stopfinderAuth.routeToken === session.token &&
    Date.now() - stopfinderAuth.at < 8 * 60 * 1000
  ) {
    return stopfinderAuth.token;
  }
  const response = await fetch(`${STOPFINDER_API}/v3/tokens`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token: session.token,
      clientId: session.client,
      userName: session.user,
      grantType: 'password',
      rfApiVersion: '2',
    }),
  });
  const json = await readJson(response);
  if (!response.ok || !json?.token) {
    throw new Error('Stopfinder messages are not available right now.');
  }
  stopfinderAuth = { token: json.token, routeToken: session.token, at: Date.now() };
  return json.token;
}

async function stopfinder(session, path, { method = 'GET', body, failure } = {}) {
  const token = await stopfinderToken(session);
  const response = await fetch(`${STOPFINDER_API}${path}`, {
    method,
    headers: stopfinderHeaders(session, token),
    body: body == null ? undefined : JSON.stringify(body),
  });
  const json = await readJson(response);
  if (!response.ok) {
    const detail = json?.title && json.title !== 'Bad Request' ? json.title : '';
    throw new Error(detail || failure || 'Stopfinder messages are not available right now.');
  }
  return json;
}

async function studentLocalId(session, studentId) {
  const params = new URLSearchParams({
    DBID: String(session.dbid),
    Id: String(studentId),
    '@fields': 'Id,LocalId',
  });
  const json = await routeFinderGet(session, `/students?${params}`);
  const item = (json?.Items || []).find((row) => Number(row?.Id) === studentId);
  return clean(item?.LocalId);
}

async function feedbackThreads(session) {
  const threads = [];
  for (let skip = 0; skip < 5000; skip += 500) {
    const json = await stopfinder(session, `/search/feedbackMessage?take=500&skip=${skip}`, {
      method: 'POST',
      body: {
        fields: ['id', 'riderId'],
        filterClause: '',
        filterSet: null,
        idFilter: { ExcludeAny: [], IncludeOnly: null },
        sortItems: [{ Name: 'id', isAscending: 'asc', Direction: 'Ascending' }],
      },
    });
    const items = json?.Items || [];
    threads.push(...items);
    if (items.length < 500) break;
  }
  return threads;
}

async function ridersFor(session, riderIds) {
  const riders = [];
  for (let index = 0; index < riderIds.length; index += RIDER_BATCH) {
    const params = new URLSearchParams();
    for (const id of riderIds.slice(index, index + RIDER_BATCH)) params.append('ids', String(id));
    const json = await stopfinder(session, `/riders?${params}`);
    if (Array.isArray(json)) riders.push(...json);
  }
  return riders;
}

async function messageIndex(session) {
  const key = `${session.client}:${session.dbid}`;
  if (riderIndex.key === key && Date.now() - riderIndex.at < INDEX_MS) return riderIndex.byLocalId;
  const threads = await feedbackThreads(session);
  const riderIds = [...new Set(threads.map((thread) => Number(thread?.riderId)).filter((id) => id > 0))];
  const riders = await ridersFor(session, riderIds);
  riderIndex = { at: Date.now(), key, byLocalId: ridersByLocalId(riders, threads) };
  return riderIndex.byLocalId;
}

function threadRecord(json) {
  if (Array.isArray(json)) return json[0] || null;
  return json?.id || json?.Id ? json : null;
}

async function readThread(session, threadId) {
  const json = await stopfinder(session, `/messagethreads/${encodeURIComponent(threadId)}`);
  return threadRecord(json);
}

export async function studentStopfinderMessages(studentId, auth) {
  const id = studentIdOf(studentId);
  if (!id) throw new Error('Choose a student.');
  const session = await tokenFor(auth);
  const localId = await studentLocalId(session, id);
  const index = localId ? await messageIndex(session) : new Map();
  const threadIds = threadsForLocalId(index, localId);
  const threads = [];
  for (const threadId of threadIds) {
    const thread = await readThread(session, threadId);
    if (thread) threads.push(stopfinderMessageView(thread));
  }
  threads.sort((a, b) => String(b.messages.at(-1)?.sentOn || '').localeCompare(String(a.messages.at(-1)?.sentOn || '')));
  return { studentId: id, threads };
}

export async function replyToStopfinderThread(studentId, threadId, body, auth) {
  const id = studentIdOf(studentId);
  const thread = studentIdOf(threadId);
  const text = String(body || '').trim();
  if (!id) throw new Error('Choose a student.');
  if (!thread) throw new Error('Choose a Stopfinder conversation.');
  if (!text) throw new Error('Write a reply.');
  const session = await tokenFor(auth);
  const localId = await studentLocalId(session, id);
  const index = localId ? await messageIndex(session) : new Map();
  if (!threadsForLocalId(index, localId).includes(thread)) {
    riderIndex.at = 0;
    const fresh = localId ? await messageIndex(session) : new Map();
    if (!threadsForLocalId(fresh, localId).includes(thread)) {
      throw new Error('That Stopfinder conversation is not for this student.');
    }
  }
  await stopfinder(session, '/messages', {
    method: 'POST',
    body: { messageThreadId: thread, body: text },
    failure: 'Stopfinder did not accept that reply.',
  });
  const updated = await readThread(session, thread);
  return { studentId: id, thread: updated ? stopfinderMessageView(updated) : null };
}
