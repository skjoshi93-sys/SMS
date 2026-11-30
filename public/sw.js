// 100% Zero-Cache Self-Cleaning Service Worker Profile (Safari iOS/macOS, Chrome, Edge, Firefox safe)
// Automatically purges all legacy Cache Storage entries for this app ONLY and never intercepts or caches network traffic.

const SW_VERSION = 'sms-zero-cache-v10';

// 1. Force immediate installation & purge any legacy caches
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => Promise.all(cacheNames.map((name) => caches.delete(name))))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

// 2. Purge all stale caches on activation, immediately claim open tabs, and trigger live server sync
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames.map((name) => {
            console.info(`[SW-PURGE] Permanently deleting stale app cache: ${name}`);
            return caches.delete(name);
          })
        )
      )
      .catch(() => {})
      .then(() => self.clients.claim())
      .then(() =>
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
          clients.forEach((client) => {
            client.postMessage({ type: 'SW_ACTIVATED_CACHE_PURGED', version: SW_VERSION });
          });
        })
      )
  );
});

// 3. Intentionally NO fetch interception:
// Letting Safari (iOS/iPadOS/macOS), Chrome, Edge, and Firefox handle all requests natively
// with the server's strict Cache-Control: no-store headers prevents Safari SW redirect errors
// and guarantees zero stale Service Worker cache interference.

// 4. Client message listener for programmatic cache purge / immediate activation
self.addEventListener('message', (event) => {
  if (event.data && (event.data.type === 'PURGE_CACHES' || event.data.type === 'CLEAR_ALL' || event.data.type === 'SKIP_WAITING')) {
    if (event.data.type === 'SKIP_WAITING') {
      self.skipWaiting();
      return;
    }
    caches.keys()
      .then((names) => Promise.all(names.map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
      .then(() => {
        if (event.source && event.source.postMessage) {
          event.source.postMessage({ type: 'CACHES_PURGED_SUCCESS', version: SW_VERSION });
        }
      });
  }
});
