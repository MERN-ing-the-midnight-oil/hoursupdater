import { darkBusBubbleLines, studentCheckBubbleLines } from '../src/theBoard.js';

const DARK_LIVE_KEY = 'the-board-dark-live';
const DARK_DISMISS_KEY = 'the-board-dark-bubble-dismissed';
const DARK_CHANNEL = 'teamster-dark-bus';
const STUDENT_LIVE_KEY = 'the-board-student-live';
const STUDENT_DISMISS_KEY = 'the-board-student-bubble-dismissed';
const STUDENT_CHANNEL = 'teamster-student-check';
const BEAT_MS = 5000;
const FRESH_MS = 30000;

function readJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || '');
  } catch {
    return null;
  }
}

function createPublisher(liveKey, channelName) {
  let lastSignature = null;
  let lastPopup = null;
  let lastBeat = 0;
  let channel = null;

  function bus() {
    if (channel || typeof BroadcastChannel === 'undefined') return channel;
    try {
      channel = new BroadcastChannel(channelName);
    } catch {
      channel = null;
    }
    return channel;
  }

  return {
    publish(routes, options = {}) {
      if (typeof localStorage === 'undefined') return;
      const list = Array.isArray(routes) ? routes : [];
      const popup = options.popup !== false;
      const signature = list.map((route) => String(route?.key || '')).join('\n');
      const now = Date.now();
      if (signature === lastSignature && popup === lastPopup && now - lastBeat < BEAT_MS) return;
      lastSignature = signature;
      lastPopup = popup;
      lastBeat = now;
      const record = { at: now, routes: list, popup };
      localStorage.setItem(liveKey, JSON.stringify(record));
      try {
        bus()?.postMessage(record);
      } catch {
        // The stored notice still reaches the other tab.
      }
    },
    read() {
      const saved = readJson(liveKey);
      const routes = Array.isArray(saved?.routes) ? saved.routes : [];
      return { at: Number(saved?.at) || 0, routes, popup: saved?.popup !== false };
    },
    subscribe(paint) {
      window.addEventListener('storage', (event) => {
        if (event.key === liveKey) paint();
      });
      try {
        bus()?.addEventListener('message', () => paint());
      } catch {
        // The stored notice is read on the timer.
      }
    },
  };
}

const darkPublisher = createPublisher(DARK_LIVE_KEY, DARK_CHANNEL);
const studentPublisher = createPublisher(STUDENT_LIVE_KEY, STUDENT_CHANNEL);

export function readDarkBusBubble() {
  return darkPublisher.read();
}

export function readStudentCheckBubble() {
  return studentPublisher.read();
}

// Dispatch Dash writes the alarming routes. Teamster Tracker reads them.
export function publishDarkBusBubble(routes, options = {}) {
  darkPublisher.publish(routes, options);
}

export function publishStudentCheckBubble(routes, options = {}) {
  studentPublisher.publish(routes, options);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// A modal dialog inside a transformed or clipped parent can sit under the page.
// Move it onto the document element, the highest node it can attach to.
export function raiseNoticeDialog(dialog) {
  const root = dialog?.ownerDocument?.documentElement;
  if (!root || !dialog || dialog === root || typeof root.appendChild !== 'function') return dialog || null;
  if (dialog.parentNode !== root) root.appendChild(dialog);
  return dialog;
}

function showRaisedNotice(dialog) {
  raiseNoticeDialog(dialog);
  if (!dialog || dialog.open) return;
  try {
    dialog.showModal();
  } catch {
    const body = dialog.ownerDocument?.body;
    if (body && dialog.parentNode !== body) body.appendChild(dialog);
    try {
      dialog.showModal();
    } catch {
      // A browser can block a modal until the page has been clicked.
    }
  }
}

function mountNoticeBubble({
  dialogId,
  listId,
  titleId,
  dismissId,
  openId,
  dismissKey,
  openHref,
  singular,
  plural,
  linesFor,
  publisher,
}) {
  const dialog = document.querySelector(dialogId);
  const list = document.querySelector(listId);
  const title = document.querySelector(titleId);
  if (!(dialog instanceof HTMLDialogElement) || !list || !title) return;
  let dismissed = '';
  try {
    dismissed = sessionStorage.getItem(dismissKey) || '';
  } catch {
    dismissed = '';
  }
  let shown = '';
  let closingForUpdate = false;

  function hide() {
    shown = '';
    if (!dialog.open) return;
    closingForUpdate = true;
    dialog.close();
  }

  function paint() {
    const record = publisher.read();
    if (record.popup === false) {
      hide();
      return;
    }
    const fresh = Date.now() - record.at < FRESH_MS;
    const routes = fresh ? record.routes : [];
    const signature = routes.map((route) => String(route?.key || '')).join('\n');
    if (!signature) {
      dismissed = '';
      try {
        sessionStorage.removeItem(dismissKey);
      } catch {
        // A dismissed notice can return on the next alarm.
      }
      hide();
      return;
    }
    if (signature === dismissed) {
      hide();
      return;
    }
    raiseNoticeDialog(dialog);
    if (signature === shown && dialog.open) return;
    shown = signature;
    title.textContent = routes.length === 1 ? singular : plural;
    list.innerHTML = linesFor(routes)
      .map((line) => `<li>${escapeHtml(line)}</li>`)
      .join('');
    dialog.classList.add('is-alarming');
    showRaisedNotice(dialog);
  }

  dialog.addEventListener('close', () => {
    if (closingForUpdate) {
      closingForUpdate = false;
      return;
    }
    if (!shown) return;
    dismissed = shown;
    shown = '';
    try {
      sessionStorage.setItem(dismissKey, dismissed);
    } catch {
      // The notice stays closed until this page loads again.
    }
  });
  document.querySelector(dismissId)?.addEventListener('click', () => {
    if (shown) {
      dismissed = shown;
      try {
        sessionStorage.setItem(dismissKey, dismissed);
      } catch {
        // Closing the dialog still hides this notice.
      }
    }
    hide();
  });
  document.querySelector(openId)?.addEventListener('click', () => {
    location.href = openHref;
  });
  publisher.subscribe(paint);
  paint();
  window.setInterval(paint, 2000);
}

export function mountDarkBusBubble() {
  mountNoticeBubble({
    dialogId: '#dark-bus-bubble',
    listId: '#dark-bus-bubble-list',
    titleId: '#dark-bus-bubble-title',
    dismissId: '#dark-bus-bubble-dismiss',
    openId: '#dark-bus-bubble-open',
    dismissKey: DARK_DISMISS_KEY,
    openHref: '/the-board/admin/darkbus',
    singular: 'Dark bus',
    plural: 'Dark buses',
    linesFor: darkBusBubbleLines,
    publisher: darkPublisher,
  });
}

export function mountStudentCheckBubble() {
  mountNoticeBubble({
    dialogId: '#student-check-bubble',
    listId: '#student-check-bubble-list',
    titleId: '#student-check-bubble-title',
    dismissId: '#student-check-bubble-dismiss',
    openId: '#student-check-bubble-open',
    dismissKey: STUDENT_DISMISS_KEY,
    openHref: '/the-board/admin/studentcheck',
    singular: 'Student Check',
    plural: 'Student Checks',
    linesFor: studentCheckBubbleLines,
    publisher: studentPublisher,
  });
}
