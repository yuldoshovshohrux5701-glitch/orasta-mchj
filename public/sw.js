// EMERGENCY CACHE CLEAR - Self-destructing Service Worker
// This will clear ALL caches and unregister itself

self.addEventListener('install', (event) => {
    console.log('🧹 Emergency cache clear initiated');
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames.map((cacheName) => {
                    console.log('Deleting cache:', cacheName);
                    return caches.delete(cacheName);
                })
            );
        }).then(() => {
            console.log('✅ All caches cleared');
            return self.skipWaiting();
        })
    );
});

self.addEventListener('activate', (event) => {
    console.log('🔥 Self-destructing Service Worker activated');
    event.waitUntil(
        self.registration.unregister().then(() => {
            console.log('✅ Service Worker unregistered');
            return self.clients.matchAll();
        }).then((clients) => {
            clients.forEach(client => client.navigate(client.url));
        })
    );
});
