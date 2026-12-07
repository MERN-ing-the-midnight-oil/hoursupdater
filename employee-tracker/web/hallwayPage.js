import {
  hallwayApiOrigin,
  hallwayFreshness,
  hallwayRouteChoices,
  hallwayRouteLabel,
  hallwayStrength,
  phoneHallwayMarkup,
} from '../../office-tracker/src/hallwaySnapshot.js';

const ALERT_KEY = 'teamster-hallway-alert';
const STRENGTH_KEY = 'teamster-hallway-strength';
const POLL_MS = 15 * 1000;
const STRENGTH_HINTS = {
  quiet: 'Quiet is a banner only. No sound.',
  normal: 'Normal plays a sound.',
  insistent: 'Insistent plays a sound, vibrates, and stays until you tap it.',
};

function urlBase64ToBytes(value) {
  const text = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = text + '='.repeat((4 - (text.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function savedAlert() {
  try {
    const parsed = JSON.parse(localStorage.getItem(ALERT_KEY) || '');
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function phoneNeedsInstall() {
  const phone = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
  const installed =
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  return phone && !installed;
}

export function mountHallwayBoard({ password, routes } = {}) {
  const tool = document.querySelector('#hallway-tool');
  const board = document.querySelector('#hallway-board');
  const freshness = document.querySelector('#hallway-freshness');
  const form = document.querySelector('#hallway-alert');
  const routeSelect = document.querySelector('#hallway-route');
  const strengthGroup = document.querySelector('#hallway-strength');
  const strengthHint = document.querySelector('#hallway-strength-hint');
  const toggle = document.querySelector('#hallway-alert-toggle');
  const installState = document.querySelector('#hallway-install-state');
  const installButton = document.querySelector('#hallway-install');
  const status = document.querySelector('#hallway-alert-status');
  const origin = hallwayApiOrigin(window.location);
  let timer = 0;
  let publicKey = '';
  let alertsOn = Boolean(savedAlert()?.route);

  function catalog() {
    try {
      const listed = typeof routes === 'function' ? routes() : routes;
      return Array.isArray(listed) ? listed : [];
    } catch {
      return [];
    }
  }

  function setStatus(message) {
    if (status) status.textContent = message || '';
  }

  function chosenStrength() {
    const pressed = strengthGroup?.querySelector('[aria-pressed="true"]');
    return hallwayStrength(pressed?.dataset.strength || localStorage.getItem(STRENGTH_KEY));
  }

  function paintStrength(strength) {
    const value = hallwayStrength(strength);
    for (const button of strengthGroup?.querySelectorAll('[data-strength]') || []) {
      button.setAttribute('aria-pressed', button.dataset.strength === value ? 'true' : 'false');
    }
    if (strengthHint) strengthHint.textContent = STRENGTH_HINTS[value];
  }

  function paintInstallNote() {
    const phone = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
    const installed =
      window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    if (installState) {
      if (phone && installed) {
        installState.textContent = 'This phone has Teamster Tools on the home screen, so alerts can arrive here.';
      } else if (phone) {
        installState.textContent =
          'This is a browser tab. Finish the steps below, then open Teamster Tools from the home-screen icon and turn alerts on.';
      } else {
        installState.textContent =
          'On a phone, open Teamster Tools from the home-screen icon. A browser tab on a phone cannot deliver these alerts.';
      }
    }
    if (installButton) installButton.hidden = phone && installed;
  }

  function paintToggle() {
    if (!toggle) return;
    const saved = savedAlert();
    alertsOn = Boolean(saved?.route);
    toggle.textContent = alertsOn ? 'Turn alerts off' : 'Turn alerts on';
    const ready = (routeSelect?.options.length || 0) > 1;
    toggle.disabled = !ready;
    if (routeSelect) routeSelect.disabled = !ready;
    if (alertsOn && saved?.route && routeSelect) {
      const option = [...routeSelect.options].find((item) => item.value === saved.route);
      if (option) routeSelect.value = saved.route;
    }
  }

  function fillRoutes(snapshot) {
    if (!routeSelect) return;
    const current = routeSelect.value || savedAlert()?.route || '';
    const choices = hallwayRouteChoices(snapshot, catalog());
    routeSelect.replaceChildren();
    const blank = document.createElement('option');
    blank.value = '';
    blank.textContent = 'Choose a route';
    routeSelect.append(blank);
    for (const choice of choices) {
      const option = document.createElement('option');
      option.value = choice.key;
      option.textContent = `Route ${choice.label}`;
      routeSelect.append(option);
    }
    if ([...routeSelect.options].some((option) => option.value === current)) routeSelect.value = current;
  }

  async function refresh() {
    if (!board) return;
    try {
      const response = await fetch(`${origin}/api/the-board/hallway`, {
        cache: 'no-store',
        headers: { 'x-teamster-pass': password },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        freshness.textContent = data.error || 'The hallway board is not available from this page yet.';
        return;
      }
      const snapshot = data.snapshot;
      board.innerHTML = snapshot
        ? phoneHallwayMarkup(snapshot)
        : '<p class="board-empty">Dispatch Dash has not published the board.</p>';
      if (freshness) freshness.textContent = hallwayFreshness(snapshot?.publishedAt).label;
      fillRoutes(snapshot);
      paintToggle();
    } catch {
      if (freshness) freshness.textContent = 'The hallway board is not available from this page yet.';
    }
  }

  async function loadPublicKey() {
    if (publicKey) return publicKey;
    try {
      const response = await fetch('./hallway-config.json', { cache: 'no-store' });
      const data = response.ok ? await response.json() : {};
      publicKey = String(data?.publicKey || '');
    } catch {
      publicKey = '';
    }
    return publicKey;
  }

  async function enableAlerts() {
    const route = routeSelect?.value || '';
    if (!route) {
      setStatus('Choose a route.');
      return;
    }
    if (phoneNeedsInstall()) {
      setStatus('Open Teamster Tools from the home-screen icon, then turn alerts on.');
      document.querySelector('#install-dialog')?.showModal();
      return;
    }
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      setStatus('This browser cannot deliver these alerts.');
      return;
    }
    const key = await loadPublicKey();
    if (!key) {
      setStatus('Alerts are not turned on for this site yet.');
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      setStatus('Alerts stay off until this phone allows notifications.');
      return;
    }
    await navigator.serviceWorker.register('./sw.js');
    const ready = await navigator.serviceWorker.ready;
    let subscription = await ready.pushManager.getSubscription();
    if (!subscription) {
      subscription = await ready.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToBytes(key),
      });
    }
    const json = subscription.toJSON();
    const response = await fetch(`${origin}/api/the-board/hallway-alerts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-teamster-pass': password },
      body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys, route, strength: chosenStrength() }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setStatus(data.error || 'That alert could not be saved.');
      return;
    }
    const strength = hallwayStrength(data.strength || chosenStrength());
    localStorage.setItem(ALERT_KEY, JSON.stringify({ endpoint: json.endpoint, route: data.route || route, strength }));
    localStorage.setItem(STRENGTH_KEY, strength);
    paintStrength(strength);
    paintToggle();
    const label = routeSelect.selectedOptions[0]?.textContent || `Route ${hallwayRouteLabel(route)}`;
    setStatus(`Alerts are on for ${label}. A change waits 5 minutes, and announcements are included.`);
  }

  async function disableAlerts() {
    const saved = savedAlert();
    try {
      const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('./sw.js') : null;
      const subscription = registration ? await registration.pushManager.getSubscription() : null;
      const endpoint = subscription?.endpoint || saved?.endpoint || '';
      if (subscription) await subscription.unsubscribe();
      if (endpoint) {
        await fetch(`${origin}/api/the-board/hallway-alerts`, {
          method: 'DELETE',
          headers: { 'content-type': 'application/json', 'x-teamster-pass': password },
          body: JSON.stringify({ endpoint }),
        });
      }
    } catch {
      // The phone copy is cleared either way. A leftover server row expires when push rejects it.
    }
    localStorage.removeItem(ALERT_KEY);
    alertsOn = false;
    paintToggle();
    setStatus('Alerts are off on this phone.');
  }

  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    void (alertsOn ? disableAlerts() : enableAlerts()).catch(() => {
      setStatus('That alert could not be saved.');
    });
  });

  routeSelect?.addEventListener('change', () => {
    if (!alertsOn) return;
    void enableAlerts().catch(() => {
      setStatus('That route could not be saved.');
    });
  });

  strengthGroup?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-strength]');
    if (!button || !strengthGroup.contains(button)) return;
    paintStrength(button.dataset.strength);
    localStorage.setItem(STRENGTH_KEY, chosenStrength());
    if (!alertsOn) return;
    void enableAlerts().catch(() => {
      setStatus('That setting could not be saved.');
    });
  });

  installButton?.addEventListener('click', () => {
    document.querySelector('#install-dialog')?.showModal();
  });

  return {
    show() {
      if (tool) tool.hidden = false;
      document.title = 'Hallway Board · Teamster Tools';
      paintInstallNote();
      paintStrength(savedAlert()?.strength || localStorage.getItem(STRENGTH_KEY) || 'normal');
      fillRoutes(null);
      paintToggle();
      void refresh();
      window.clearInterval(timer);
      timer = window.setInterval(() => {
        void refresh();
      }, POLL_MS);
    },
    hide() {
      if (tool) tool.hidden = true;
      window.clearInterval(timer);
      timer = 0;
    },
  };
}
