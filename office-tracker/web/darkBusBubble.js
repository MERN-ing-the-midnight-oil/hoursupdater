import { darkBusBubbleLines } from '../src/theBoard.js';

const LIVE_KEY = 'the-board-dark-live';
const DISMISS_KEY = 'the-board-dark-bubble-dismissed';
const CHANNEL_NAME = 'teamster-dark-bus';
const BEAT_MS = 5000;
const FRESH_MS = 30000;

let lastSignature = null;
let lastBeat = 0;
let channel = null;

function readJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || '');
  } catch {
    return null;
  }
}

function bubbleChannel() {
  if (channel || typeof BroadcastChannel === 'undefined') return channel;
  try {
    channel = new BroadcastChannel(CHANNEL_NAME);
  } catch {
    channel = null;
  }
  return channel;
}

export function readDarkBusBubble() {
  const saved = readJson(LIVE_KEY);
  const routes = Array.isArray(saved?.routes) ? saved.routes : [];
  return { at: Number(saved?.at) || 0, routes };
}

// Dispatch Dash writes the flashing routes. Teamster Tracker reads them.
export function publishDarkBusBubble(routes) {
  if (typeof localStorage === 'undefined') return;
  const list = Array.isArray(routes) ? routes : [];
  const signature = list.map((route) => String(route?.key || '')).join('\n');
  const now = Date.now();
  if (signature === lastSignature && now - lastBeat < BEAT_MS) return;
  lastSignature = signature;
  lastBeat = now;
  const record = { at: now, routes: list };
  localStorage.setItem(LIVE_KEY, JSON.stringify(record));
  try {
    bubbleChannel()?.postMessage(record);
  } catch {
    // The stored notice still reaches the other tab.
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function mountDarkBusBubble() {
  const dialog = document.querySelector('#dark-bus-bubble');
  const list = document.querySelector('#dark-bus-bubble-list');
  const title = document.querySelector('#dark-bus-bubble-title');
  if (!(dialog instanceof HTMLDialogElement) || !list || !title) return;
  let dismissed = '';
  try {
    dismissed = sessionStorage.getItem(DISMISS_KEY) || '';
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
    const record = readDarkBusBubble();
    const fresh = Date.now() - record.at < FRESH_MS;
    const routes = fresh ? record.routes : [];
    const signature = routes.map((route) => String(route?.key || '')).join('\n');
    if (!signature) {
      dismissed = '';
      try {
        sessionStorage.removeItem(DISMISS_KEY);
      } catch {
        // A dismissed notice can return on the next dark bus.
      }
      hide();
      return;
    }
    if (signature === dismissed) {
      hide();
      return;
    }
    if (signature === shown && dialog.open) return;
    shown = signature;
    title.textContent = routes.length === 1 ? 'Dark bus' : 'Dark buses';
    list.innerHTML = darkBusBubbleLines(routes)
      .map((line) => `<li>${escapeHtml(line)}</li>`)
      .join('');
    dialog.classList.add('is-alarming');
    if (!dialog.open) dialog.showModal();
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
      sessionStorage.setItem(DISMISS_KEY, dismissed);
    } catch {
      // The notice stays closed until this page loads again.
    }
  });
  document.querySelector('#dark-bus-bubble-dismiss')?.addEventListener('click', () => {
    if (shown) {
      dismissed = shown;
      try {
        sessionStorage.setItem(DISMISS_KEY, dismissed);
      } catch {
        // Closing the dialog still hides this notice.
      }
    }
    hide();
  });
  document.querySelector('#dark-bus-bubble-open')?.addEventListener('click', () => {
    location.href = '/the-board/admin/darkbus';
  });
  window.addEventListener('storage', (event) => {
    if (event.key === LIVE_KEY) paint();
  });
  try {
    bubbleChannel()?.addEventListener('message', () => paint());
  } catch {
    // The stored notice is read on the timer.
  }
  paint();
  window.setInterval(paint, 2000);
}
