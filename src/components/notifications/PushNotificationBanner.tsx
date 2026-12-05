import { useState, useEffect } from 'react';
import { BellRing, X, CheckCircle2 } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useUiStore } from '../../store/uiStore';
import {
  enableDeviceNotifications,
  getDeviceNotifEnabledPref,
  getNotificationPermission,
  isIosDevice,
  isNotificationApiSupported,
  isStandalonePwa,
  sendTestDeviceNotification,
} from '../../lib/notifications';

const DISMISS_KEY = 'quickfix_push_banner_dismissed';

export function PushNotificationBanner() {
  const { profile, isAuthenticated } = useAuthStore();
  const notify = useUiStore((s) => s.notify);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || !profile?.id) {
      setVisible(false);
      return;
    }

    try {
      if (localStorage.getItem(`${DISMISS_KEY}_${profile.id}`) === '1') {
        setVisible(false);
        return;
      }
    } catch {
      // ignore
    }

    const perm = getNotificationPermission();
    const enabled = getDeviceNotifEnabledPref(profile.id);
    const needsIosInstall = isIosDevice() && !isStandalonePwa() && !isNotificationApiSupported();

    if ((perm === 'default' && !enabled) || needsIosInstall) {
      setVisible(true);
    } else {
      setVisible(false);
    }
  }, [isAuthenticated, profile?.id]);

  const handleDismiss = () => {
    setVisible(false);
    try {
      if (profile?.id) {
        localStorage.setItem(`${DISMISS_KEY}_${profile.id}`, '1');
      }
    } catch {
      // ignore
    }
  };

  const handleEnable = async () => {
    setBusy(true);
    try {
      const res = await enableDeviceNotifications(profile?.id);
      if (res.ok) {
        await sendTestDeviceNotification();
        notify('Device Alerts Activated 🔔', res.message, 'success');
        setVisible(false);
      } else {
        notify('Enable Notifications', res.message, 'warning');
      }
    } finally {
      setBusy(false);
    }
  };

  if (!visible) return null;

  const iosInstallNeeded = isIosDevice() && !isStandalonePwa() && !isNotificationApiSupported();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2">
      <div className="bg-gradient-to-r from-sky-50 to-cyan-50 dark:from-sky-950/60 dark:to-gray-900 border border-sky-200 dark:border-sky-800 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#38BDF8] text-white flex items-center justify-center shrink-0">
            <BellRing className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-gray-900 dark:text-white">
              Get Phone & Laptop Notifications
            </p>
            <p className="text-[11px] text-gray-600 dark:text-gray-300 leading-snug">
              {iosInstallNeeded
                ? 'On iPhone/iPad: tap Share → Add to Home Screen, then open QuickFix to activate push alerts.'
                : 'Receive instant desktop & mobile system alerts for messages, quotes, and 70/30 escrow updates.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          {!iosInstallNeeded && (
            <button
              type="button"
              disabled={busy}
              onClick={handleEnable}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-xs font-black shadow-sm transition disabled:opacity-60"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {busy ? 'Activating…' : 'Turn On Alerts'}
            </button>
          )}
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss notification prompt"
            className="w-8 h-8 rounded-xl bg-white/80 dark:bg-gray-800 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
