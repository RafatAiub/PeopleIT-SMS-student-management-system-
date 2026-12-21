/* Web push handler, loaded by the Workbox service worker via importScripts
 * (see vite.config.mts). Kept separate so the app's caching rules stay as
 * they are. Payload from the backend push channel:
 *   { title, body, url, tag }
 */
self.addEventListener('push', function (event) {
  var data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : '' };
  }
  var title = data.title || 'PeopleNIT SMS';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/pwa-192.png',
      badge: '/pwa-badge-96.png',
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      data: { url: data.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var raw = (event.notification.data && event.notification.data.url) || '/';
  // Same-origin only: a payload can never send someone to another site.
  var target;
  try {
    target = new URL(raw, self.location.origin);
    if (target.origin !== self.location.origin) target = new URL('/', self.location.origin);
  } catch (e) {
    target = new URL('/', self.location.origin);
  }
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (new URL(c.url).origin === self.location.origin && 'focus' in c) {
          return c.focus().then(function (w) {
            // navigate() rejects for a window this worker does not control yet
            // (e.g. the first launch); open a new one instead.
            if (!w || !('navigate' in w)) return self.clients.openWindow(target.href);
            return w.navigate(target.href).catch(function () {
              return self.clients.openWindow(target.href);
            });
          });
        }
      }
      return self.clients.openWindow(target.href);
    }),
  );
});
