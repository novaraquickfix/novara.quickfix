import { supabase, isSupabaseConfigured, isValidUuid } from './supabase';

export type DevicePermissionState = NotificationPermission | 'unsupported';

export interface NotificationPrefs {
  jobAlerts: boolean;
  messageAlerts: boolean;
  escrowAlerts: boolean;
  showOnlineStatus: boolean;
  readReceipts: boolean;
}

export const DEFAULT_NOTIF_PREFS: NotificationPrefs = {
  jobAlerts: true,
  messageAlerts: true,
  escrowAlerts: true,
  showOnlineStatus: true,
  readReceipts: true,
};

const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY || '').trim();
let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

export function isNotificationApiSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function isServiceWorkerSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
}

export function isPushManagerSupported(): boolean {
  return isServiceWorkerSupported() && typeof window !== 'undefined' && 'PushManager' in window;
}

export function isVapidConfigured(): boolean {
  return VAPID_PUBLIC_KEY.length > 20;
}

export function getNotificationPermission(): DevicePermissionState {
  if (!isNotificationApiSupported()) return 'unsupported';
  return Notification.permission;
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    (window.navigator as any)?.standalone === true
  );
}

export function getStoredNotifPrefs(userId?: string | null): NotificationPrefs {
  try {
    const raw = localStorage.getItem(`quickfix_notif_prefs_${userId || 'guest'}`);
    return raw ? { ...DEFAULT_NOTIF_PREFS, ...JSON.parse(raw) } : DEFAULT_NOTIF_PREFS;
  } catch {
    return DEFAULT_NOTIF_PREFS;
  }
}

export function getDeviceNotifEnabledPref(userId?: string | null): boolean {
  try {
    const val = localStorage.getItem(`quickfix_device_push_${userId || 'guest'}`);
    if (val === 'false') return false;
    return getNotificationPermission() === 'granted';
  } catch {
    return getNotificationPermission() === 'granted';
  }
}

export function setDeviceNotifEnabledPref(userId: string | null | undefined, enabled: boolean) {
  try {
    localStorage.setItem(`quickfix_device_push_${userId || 'guest'}`, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function detectPlatformLabel(): string {
  if (typeof navigator === 'undefined') return 'web';
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  if (/windows/i.test(ua)) return 'windows';
  if (/macintosh|mac os x/i.test(ua)) return 'macos';
  if (/linux/i.test(ua)) return 'linux';
  return 'web';
}

export async function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!isServiceWorkerSupported()) return null;
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then(async () => {
        const readyReg = await navigator.serviceWorker.ready;
        return readyReg;
      })
      .catch((err) => {
        console.warn('Service worker registration failed:', err);
        swRegistrationPromise = null;
        return null;
      });
  }
  return swRegistrationPromise;
}

async function saveSubscriptionToSupabase(userId: string, subscription: PushSubscription) {
  if (!isSupabaseConfigured() || !isValidUuid(userId)) return;
  const json = subscription.toJSON();
  const endpoint = subscription.endpoint;
  const p256dh = json.keys?.p256dh || '';
  const auth = json.keys?.auth || '';
  if (!endpoint || !p256dh || !auth) return;

  await supabase.from('push_subscriptions').upsert(
    {
      user_id: userId,
      endpoint,
      p256dh,
      auth,
      platform: detectPlatformLabel(),
      user_agent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 240) : null,
      is_active: true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'endpoint' }
  );
}

export async function syncExistingPushSubscription(userId?: string | null) {
  if (!userId || getNotificationPermission() !== 'granted') return;
  const reg = await registerNotificationServiceWorker();
  if (!reg || !isPushManagerSupported()) return;

  try {
    let sub = await reg.pushManager.getSubscription();
    if (!sub && isVapidConfigured()) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
      });
    }
    if (sub) {
      await saveSubscriptionToSupabase(userId, sub);
    }
  } catch (err) {
    console.warn('Push subscription sync skipped:', err);
  }
}

export async function enableDeviceNotifications(userId?: string | null): Promise<{
  ok: boolean;
  pushSubscribed: boolean;
  reason?: 'unsupported' | 'ios_install_required' | 'denied' | 'dismissed' | 'error';
  message: string;
}> {
  if (!isNotificationApiSupported()) {
    if (isIosDevice() && !isStandalonePwa()) {
      return {
        ok: false,
        pushSubscribed: false,
        reason: 'ios_install_required',
        message: 'On iPhone/iPad, tap Share → Add to Home Screen first, then open QuickFix from your Home Screen to turn on notifications.',
      };
    }
    return {
      ok: false,
      pushSubscribed: false,
      reason: 'unsupported',
      message: 'This browser does not support system notifications.',
    };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission === 'denied') {
    setDeviceNotifEnabledPref(userId, false);
    return {
      ok: false,
      pushSubscribed: false,
      reason: 'denied',
      message: 'Notifications are blocked in your browser/device site settings. Allow notifications for QuickFix and try again.',
    };
  }

  if (permission !== 'granted') {
    return {
      ok: false,
      pushSubscribed: false,
      reason: 'dismissed',
      message: 'Permission prompt was dismissed before allowing notifications.',
    };
  }

  setDeviceNotifEnabledPref(userId, true);

  let pushSubscribed = false;
  try {
    const reg = await registerNotificationServiceWorker();
    if (reg && isPushManagerSupported() && isVapidConfigured()) {
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
        });
      }
      if (sub && userId) {
        await saveSubscriptionToSupabase(userId, sub);
      }
      pushSubscribed = !!sub;
    }
  } catch (err) {
    console.warn('Web Push subscription fallback to local OS notifications:', err);
  }

  return {
    ok: true,
    pushSubscribed,
    message: pushSubscribed
      ? 'Phone & laptop notifications are active (including background Web Push).'
      : 'Phone & laptop OS notifications are enabled whenever QuickFix is open or minimized.',
  };
}

export async function disableDeviceNotifications(userId?: string | null): Promise<void> {
  setDeviceNotifEnabledPref(userId, false);
  if (!isServiceWorkerSupported()) return;

  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = await reg?.pushManager?.getSubscription();
    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe();
      if (isSupabaseConfigured() && endpoint) {
        await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
      }
    }
  } catch (err) {
    console.warn('Error unsubscribing push:', err);
  }
}

export async function showSystemNotification(opts: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}): Promise<boolean> {
  if (getNotificationPermission() !== 'granted') return false;

  try {
    const reg = await registerNotificationServiceWorker();
    if (reg && 'showNotification' in reg) {
      await reg.showNotification(opts.title, {
        body: opts.body,
        icon: '/favicon.svg',
        badge: '/favicon.svg',
        tag: opts.tag || `quickfix-${Date.now()}`,
        data: { url: opts.url || '/messages' },
      });
      return true;
    }

    if (isNotificationApiSupported()) {
      const n = new Notification(opts.title, {
        body: opts.body,
        icon: '/favicon.svg',
        tag: opts.tag,
      });
      n.onclick = () => {
        window.focus();
        if (opts.url) {
          window.location.assign(opts.url);
        }
        n.close();
      };
      return true;
    }
  } catch (err) {
    console.warn('Failed to show OS notification:', err);
  }
  return false;
}

export async function sendTestDeviceNotification(): Promise<boolean> {
  return showSystemNotification({
    title: 'QuickFix Alerts Active 🔔',
    body: 'Phone & laptop notifications are working! You will get messages, quotes, and 70/30 escrow updates here.',
    url: '/profile',
    tag: 'quickfix-test-notification',
  });
}

export async function triggerServerPushNotification(payload: {
  recipientUserId: string;
  title: string;
  body: string;
  url?: string;
  tag?: string;
}) {
  if (!isSupabaseConfigured() || !isValidUuid(payload.recipientUserId)) return;
  try {
    await supabase.functions.invoke('send-push-notification', {
      body: payload,
    });
  } catch {
    // Non-blocking best effort
  }
}
