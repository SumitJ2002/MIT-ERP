import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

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

/**
 * Tracks PWA installation prompt, standalone display mode, offline connectivity,
 * retry health checks, and service worker update availability.
 */
export function usePwa({ onReconnect } = {}) {
  const [isOffline, setIsOffline] = useState(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false));
  const [offlineDismissed, setOfflineDismissed] = useState(false);
  const [checkingConnection, setCheckingConnection] = useState(false);
  const [isStandalone, setIsStandalone] = useState(detectStandalone);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [needRefresh, setNeedRefresh] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [installDismissed, setInstallDismissed] = useState(false);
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
      setOfflineDismissed(false);
    };
    const handleNetworkOfflineEvent = () => {
      setIsOffline(true);
      setOfflineDismissed(false);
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
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    mediaQuery?.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('mit:network-offline', handleNetworkOfflineEvent);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mediaQuery?.removeEventListener?.('change', handleDisplayModeChange);
    };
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
  };
}
