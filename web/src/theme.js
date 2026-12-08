import { useCallback, useEffect, useState } from 'react';

export const THEME_STORAGE_KEY = 'mit-theme-preference';
export const THEME_OPTIONS = [
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'dark', label: 'Dark', icon: 'moon' },
  { value: 'system', label: 'System', icon: 'monitor' },
];

/** Normalize user theme preference into one of light, dark, or system. */
export function normalizeThemePreference(value) {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
}

/** Resolve light or dark mode from a preference and system dark flag. */
export function resolveThemeMode(preference, prefersDark = false) {
  const normalized = normalizeThemePreference(preference);
  if (normalized === 'system') return prefersDark ? 'dark' : 'light';
  return normalized;
}

/** Read the persisted theme preference cleanly across SSR/Node/private browsing. */
export function readThemePreference() {
  if (typeof window === 'undefined') return 'system';
  try {
    return normalizeThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'system';
  }
}

function readSystemPrefersDark() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/** Persist and apply a Light, Dark, or System color theme to the document. */
export function applyThemePreference(preference) {
  const normalized = normalizeThemePreference(preference);
  const resolved = resolveThemeMode(normalized, readSystemPrefersDark());
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, normalized);
    } catch {
      // Storage may be unavailable in restricted contexts; DOM theme still updates.
    }
  }
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.dataset.theme = resolved;
    root.dataset.themeMode = normalized;
    root.style.colorScheme = resolved;
    const meta = document.getElementById('mit-theme-color');
    if (meta) meta.setAttribute('content', resolved === 'dark' ? '#121211' : '#f8f7f4');
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof window.CustomEvent === 'function') {
    window.dispatchEvent(new window.CustomEvent('mit-theme-change', { detail: { preference: normalized, resolved } }));
  }
  return { preference: normalized, resolved };
}

/** Subscribe UI components to the active theme preference and resolved appearance. */
export function useThemePreference() {
  const [preference, setPreferenceState] = useState(readThemePreference);
  const [systemDark, setSystemDark] = useState(readSystemPrefersDark);

  useEffect(() => {
    applyThemePreference(preference);
  }, [preference, systemDark]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const syncState = () => {
      setPreferenceState(readThemePreference());
      setSystemDark(readSystemPrefersDark());
    };
    const media = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    const onMediaChange = event => setSystemDark(Boolean(event?.matches));
    const onStorage = event => {
      if (!event?.key || event.key === THEME_STORAGE_KEY) syncState();
    };
    window.addEventListener('mit-theme-change', syncState);
    window.addEventListener('storage', onStorage);
    media?.addEventListener?.('change', onMediaChange);
    return () => {
      window.removeEventListener('mit-theme-change', syncState);
      window.removeEventListener('storage', onStorage);
      media?.removeEventListener?.('change', onMediaChange);
    };
  }, []);

  const setPreference = useCallback(nextPref => {
    const normalized = normalizeThemePreference(nextPref);
    setPreferenceState(normalized);
    applyThemePreference(normalized);
  }, []);

  return {
    preference,
    resolved: resolveThemeMode(preference, systemDark),
    setPreference,
  };
}

/** Compute next radio option index for WAI-ARIA radiogroup arrow-key navigation. */
export function getNextRadioIndex(currentIndex, key, total) {
  if (!total) return -1;
  if (key === 'ArrowRight' || key === 'ArrowDown') return (currentIndex + 1) % total;
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (currentIndex - 1 + total) % total;
  if (key === 'Home') return 0;
  if (key === 'End') return total - 1;
  return -1;
}
