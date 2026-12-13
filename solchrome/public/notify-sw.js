// Only here so that Android can show alerts. It does not cache or intercept anything.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then(pages => pages[0] ? pages[0].focus() : self.clients.openWindow('/arbitrage')));
});
