/**
 * Custom service worker (injectManifest).
 *
 * Two reasons it is hand-written rather than generated: notification action
 * buttons only exist when the notification is shown by a service worker, and
 * something has to route the click back into whichever tab is open. The rest
 * is a normal precache plus a cache-first rule for the web fonts so the app
 * still looks like itself offline.
 */

import { createHandlerBoundToURL, precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// Single-page app: every navigation resolves to the shell.
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

registerRoute(
  ({ url }) => url.origin === 'https://fonts.googleapis.com',
  new CacheFirst({
    cacheName: 'circadia-font-css',
    plugins: [new ExpirationPlugin({ maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 * 365 })],
  })
);

registerRoute(
  ({ url }) => url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'circadia-fonts',
    plugins: [new ExpirationPlugin({ maxEntries: 24, maxAgeSeconds: 60 * 60 * 24 * 365 })],
  })
);

/**
 * Focus an existing tab if there is one, otherwise open the app, then tell it
 * which action button was pressed.
 */
self.addEventListener('notificationclick', (event) => {
  const action = event.action || 'open';
  const blockId = event.notification?.data?.blockId ?? null;
  event.notification.close();

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      let client = clientList.find((c) => 'focus' in c);
      if (client) {
        await client.focus();
      } else {
        client = await self.clients.openWindow('/');
        // A freshly opened window is not listening yet.
        await new Promise((resolve) => setTimeout(resolve, 800));
      }

      if (client) {
        client.postMessage({ type: 'notification-action', action, blockId });
      }
    })()
  );
});
