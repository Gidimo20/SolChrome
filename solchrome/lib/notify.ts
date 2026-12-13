// Shows a browser notification. Android only allows them through a service worker, where the
// plain constructor throws, so that is the fallback. Returns false if neither way works.
export async function notify(title: string, body: string) {
  try {
    new Notification(title, { body });
    return true;
  } catch {}
  try {
    await navigator.serviceWorker.register('/notify-sw.js');
    await (await navigator.serviceWorker.ready).showNotification(title, { body });
    return true;
  } catch {
    return false;
  }
}
