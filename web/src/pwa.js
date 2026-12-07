import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { api, getLatestOfflineSnapshotTime } from './api';

function detectStandalone() {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone === true
  );
}

function detectIos() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iphone|ipad|ipod/i.test(ua) && !window.MSStream;
}

/** Convert a URL-safe base64 VAPID public key string into a Uint8Array for PushManager.subscribe. */
export function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (String(base64String || '').length % 4)) % 4);
  const base64 = (String(base64String || '') + padding).replaceAll('-', '+').replaceAll('_', '/');
  const rawData = atob(base64);
  const output = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    output[i] = rawData.charCodeAt(i);
  }
  return output;
}

function isPushApiSupported() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/**
 * Tracks PWA installation prompt, standalone display mode, offline connectivity,
 * retry health checks, Web Push notification subscription, and service worker updates.
 */
export function usePwa({ onReconnect, authenticated = false, userId = null } = {}) {
  const [isOffline, setIsOffline] = useState(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false));
  const [offlineDismissed, setOfflineDismissed] = useState(() => Boolean(typeof navigator !== 'undefined' && !navigator.onLine && getLatestOfflineSnapshotTime()));
  const [offlineSnapshotAt, setOfflineSnapshotAt] = useState(() => getLatestOfflineSnapshotTime());
  const [checkingConnection, setCheckingConnection] = useState(false);
  const [isStandalone, setIsStandalone] = useState(detectStandalone);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [needRefresh, setNeedRefresh] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [installDismissed, setInstallDismissed] = useState(false);
  const [push, setPush] = useState(() => ({
    supported: isPushApiSupported(),
    permission: typeof Notification !== 'undefined' ? Notification.permission : 'default',
    enabledOnServer: false,
    publicKey: '',
    subscribed: false,
    busy: false,
    error: '',
  }));
  const updateSwRef = useRef(null);
  const onReconnectRef = useRef(onReconnect);
  onReconnectRef.current = onReconnect;
  const isIos = detectIos();

  useEffect(() => {
    const updateSw = registerSW({
      immediate: true,
      onNeedRefresh() {
        setNeedRefresh(true);
      },
      onRegisterError() {
        // Keep the web app running seamlessly even when SW registration is blocked on insecure origins.
      },
    });
    updateSwRef.current = updateSw;

    const handleOnline = () => {
      setIsOffline(false);
      setOfflineDismissed(false);
      onReconnectRef.current?.();
    };
    const handleOffline = () => {
      setIsOffline(true);
      setOfflineSnapshotAt(prev => getLatestOfflineSnapshotTime() || prev);
      if (!getLatestOfflineSnapshotTime()) {
        setOfflineDismissed(false);
      }
    };
    const handleNetworkOfflineEvent = () => {
      setIsOffline(true);
      setOfflineSnapshotAt(prev => getLatestOfflineSnapshotTime() || prev);
    };
    const handleOfflineCacheUsed = event => {
      const ts = Number(event?.detail?.ts || 0) || getLatestOfflineSnapshotTime();
      if (ts) setOfflineSnapshotAt(ts);
    };
    const handleBeforeInstallPrompt = event => {
      event.preventDefault();
      setDeferredPrompt(event);
    };
    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setShowIosGuide(false);
    };

    const mediaQuery = window.matchMedia?.('(display-mode: standalone)');
    const handleDisplayModeChange = () => setIsStandalone(detectStandalone());

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('mit:network-offline', handleNetworkOfflineEvent);
    window.addEventListener('mit:offline-cache-used', handleOfflineCacheUsed);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    mediaQuery?.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('mit:network-offline', handleNetworkOfflineEvent);
      window.removeEventListener('mit:offline-cache-used', handleOfflineCacheUsed);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mediaQuery?.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  const refreshPushStatus = useCallback(async () => {
    const supported = isPushApiSupported();
    const permission = typeof Notification !== 'undefined' ? Notification.permission : 'default';
    if (!authenticated || !userId || !supported) {
      setPush(prev => ({
        ...prev,
        supported,
        permission,
        subscribed: false,
        enabledOnServer: false,
        error: '',
      }));
      return;
    }
    try {
      const cfg = await api('/push/config/', { cache: 'no-store' });
      const reg = await navigator.serviceWorker.ready;
      const existingSub = await reg.pushManager.getSubscription();
      const serverEnabled = Boolean(cfg?.enabled && cfg?.public_key);
      if (existingSub && serverEnabled && permission === 'granted' && Number(cfg?.subscribed_count || 0) === 0) {
        // Re-bind browser subscription to the currently signed-in account after user switching.
        const raw = existingSub.toJSON();
        await api('/push/subscribe/', {
          method: 'POST',
          body: JSON.stringify({ endpoint: existingSub.endpoint, keys: raw?.keys || {} }),
        }).catch(() => {});
      }
      setPush(prev => ({
        ...prev,
        supported,
        permission,
        enabledOnServer: serverEnabled,
        publicKey: cfg?.public_key || '',
        subscribed: Boolean(existingSub && permission === 'granted' && serverEnabled),
        error: '',
      }));
    } catch {
      // Keep UI usable when offline or unconfigured.
    }
  }, [authenticated, userId]);

  useEffect(() => {
    refreshPushStatus();
  }, [refreshPushStatus]);

  const enablePushNotifications = useCallback(async () => {
    if (!isPushApiSupported()) {
      const msg = isIos && !isStandalone
        ? 'Install MIT-ERP to your Home Screen first to enable iOS push notifications.'
        : 'Push notifications require HTTPS or localhost with Service Worker support.';
      setPush(prev => ({ ...prev, error: msg }));
      return { ok: false, message: msg };
    }
    setPush(prev => ({ ...prev, busy: true, error: '' }));
    try {
      const cfg = await api('/push/config/', { cache: 'no-store' });
      if (!cfg?.enabled || !cfg?.public_key) {
        const msg = 'Push notifications are not enabled on the server yet.';
        setPush(prev => ({ ...prev, busy: false, error: msg }));
        return { ok: false, message: msg };
      }
      const perm = Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();
      if (perm !== 'granted') {
        const msg = perm === 'denied'
          ? 'Notifications are blocked in your browser site settings.'
          : 'Notification permission request was dismissed.';
        setPush(prev => ({ ...prev, busy: false, permission: perm, subscribed: false, error: msg }));
        return { ok: false, message: msg };
      }
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(cfg.public_key),
        });
      }
      const raw = sub.toJSON();
      await api('/push/subscribe/', {
        method: 'POST',
        body: JSON.stringify({
          endpoint: sub.endpoint,
          keys: raw?.keys || {},
        }),
      });
      setPush(prev => ({
        ...prev,
        permission: 'granted',
        enabledOnServer: true,
        publicKey: cfg.public_key,
        subscribed: true,
        busy: false,
        error: '',
      }));
      return { ok: true };
    } catch (err) {
      const msg = err?.message || 'Could not enable push notifications.';
      setPush(prev => ({ ...prev, busy: false, error: msg }));
      return { ok: false, message: msg };
    }
  }, [isIos, isStandalone]);

  const disablePushNotifications = useCallback(async () => {
    setPush(prev => ({ ...prev, busy: true, error: '' }));
    try {
      if (isPushApiSupported()) {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await api('/push/unsubscribe/', {
            method: 'POST',
            body: JSON.stringify({ endpoint: sub.endpoint }),
          }).catch(() => {});
          await sub.unsubscribe().catch(() => {});
        } else {
          await api('/push/unsubscribe/', { method: 'POST', body: JSON.stringify({}) }).catch(() => {});
        }
      }
      setPush(prev => ({ ...prev, subscribed: false, busy: false, error: '' }));
      return { ok: true };
    } catch (err) {
      const msg = err?.message || 'Could not disable push notifications.';
      setPush(prev => ({ ...prev, busy: false, error: msg }));
      return { ok: false, message: msg };
    }
  }, []);

  const cleanupPushOnLogout = useCallback(async () => {
    if (!isPushApiSupported()) return;
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager?.getSubscription();
      if (sub) {
        await api('/push/unsubscribe/', {
          method: 'POST',
          body: JSON.stringify({ endpoint: sub.endpoint }),
        }).catch(() => {});
        await sub.unsubscribe().catch(() => {});
      }
    } catch {
      // Never block user sign-out if push cleanup fails offline.
    } finally {
      setPush(prev => ({ ...prev, subscribed: false }));
    }
  }, []);

  const retryConnection = useCallback(async () => {
    if (checkingConnection) return false;
    setCheckingConnection(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const apiBase = import.meta.env.VITE_API_URL || '/api/v1';
      const res = await fetch(`${apiBase}/auth/csrf/`, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'include',
        signal: controller.signal,
      });
      if (res.ok || res.status < 500) {
        setIsOffline(false);
        setOfflineDismissed(false);
        onReconnectRef.current?.();
        return true;
      }
      return false;
    } catch {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setIsOffline(true);
      }
      return false;
    } finally {
      clearTimeout(timer);
      setCheckingConnection(false);
    }
  }, [checkingConnection]);

  async function promptInstall() {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice.catch(() => null);
      if (choice?.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
      return choice?.outcome || 'dismissed';
    }
    if (isIos && !isStandalone) {
      setShowIosGuide(current => !current);
      return 'ios-guide';
    }
    return null;
  }

  function applyUpdate() {
    setNeedRefresh(false);
    return updateSwRef.current?.(true);
  }

  const canInstall = !isStandalone && (Boolean(deferredPrompt) || isIos);

  return {
    isOffline,
    offlineDismissed,
    setOfflineDismissed,
    offlineSnapshotAt,
    checkingConnection,
    retryConnection,
    isStandalone,
    isIos,
    canInstall,
    showIosGuide,
    setShowIosGuide,
    installDismissed,
    setInstallDismissed,
    needRefresh,
    setNeedRefresh,
    promptInstall,
    applyUpdate,
    push,
    refreshPushStatus,
    enablePushNotifications,
    disablePushNotifications,
    cleanupPushOnLogout,
  };
}
