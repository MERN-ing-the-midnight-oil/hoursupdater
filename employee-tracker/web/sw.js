self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : '' };
  }
  const strength = payload.strength === 'quiet' || payload.strength === 'insistent' ? payload.strength : 'normal';
  const options = {
    body: payload.body || 'The hallway board changed.',
    tag: 'hallway-route',
    renotify: strength !== 'quiet',
    silent: strength === 'quiet',
  };
  if (strength === 'insistent') {
    options.requireInteraction = true;
    options.vibrate = [180, 80, 180];
  }
  event.waitUntil(self.registration.showNotification(payload.title || 'MeepleUp, LLC', options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL('./?tool=hallway', self.registration.scope).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if (!client.url.startsWith(self.registration.scope)) continue;
        if ('navigate' in client) await client.navigate(url);
        if ('focus' in client) await client.focus();
        return;
      }
      await self.clients.openWindow(url);
    })()
  );
});
