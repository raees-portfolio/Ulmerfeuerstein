export async function requestBrowserNotifications(): Promise<NotificationPermission | 'unsupported'> {
  if (!('Notification' in window)) return 'unsupported'
  if (Notification.permission !== 'default') return Notification.permission
  try {
    return await Notification.requestPermission()
  } catch {
    return Notification.permission
  }
}

export async function showBrowserNotification(title: string, body: string, tag: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const options: NotificationOptions = {
    body,
    tag,
    icon: '/pwa-icon.svg',
    badge: '/pwa-icon.svg',
  }
  try {
    const registration = await navigator.serviceWorker?.getRegistration()
    if (registration?.showNotification) {
      await registration.showNotification(title, options)
      return
    }
  } catch {
    // Fall back to a page notification when the service worker is unavailable.
  }
  new Notification(title, options)
}
