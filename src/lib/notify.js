/**
 * Web Notifications, with the service worker doing the work when it can so
 * action buttons (`Start`, `Snooze 5`) actually exist. Everything degrades:
 * SW → plain Notification → in-app toast only.
 *
 * Permission is never requested here on load. `requestPermission` is called
 * from a button with an explanation next to it.
 */

export function notificationsSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

/** @returns {NotificationPermission} */
export function currentPermission() {
  if (!notificationsSupported()) return 'denied';
  return Notification.permission;
}

/**
 * @returns {Promise<NotificationPermission>}
 */
export async function requestPermission() {
  if (!notificationsSupported()) return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

/**
 * @param {Object} input
 * @param {string} input.title
 * @param {string} input.body
 * @param {string} input.tag        collapses repeats of the same reminder
 * @param {boolean=} input.sticky   drift-tier notifications do not auto-dismiss
 * @param {Array<{action: string, title: string}>=} input.actions
 * @param {Object=} input.data
 * @returns {Promise<boolean>} whether a system notification was shown
 */
export async function showNotification({ title, body, tag, sticky, actions, data }) {
  if (!notificationsSupported() || Notification.permission !== 'granted') return false;

  const options = {
    body,
    tag,
    renotify: true,
    requireInteraction: Boolean(sticky),
    silent: true, // the app plays its own cue; two sounds is worse than one
    icon: '/icon.svg',
    badge: '/icon.svg',
    data: data || {},
  };

  if ('serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification(title, { ...options, actions: actions || [] });
      return true;
    } catch {
      // fall through to the constructor path
    }
  }

  try {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}

/**
 * Notification action buttons are handled by the service worker, which posts
 * the choice back to whichever tab is open.
 *
 * @param {(payload: {action: string, blockId: string|null}) => void} handler
 * @returns {() => void} unsubscribe
 */
export function onNotificationAction(handler) {
  if (!('serviceWorker' in navigator)) return () => {};
  const listener = (event) => {
    const payload = event.data;
    if (!payload || payload.type !== 'notification-action') return;
    handler({ action: payload.action, blockId: payload.blockId ?? null });
  };
  navigator.serviceWorker.addEventListener('message', listener);
  return () => navigator.serviceWorker.removeEventListener('message', listener);
}
