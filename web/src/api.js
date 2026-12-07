const base = import.meta.env.VITE_API_URL || '/api/v1';

export function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `mit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const fieldLabels = {
  account_password: 'Account password',
  account_username: 'Account username',
  admission_number: 'Admission number',
  agreed_fee: 'Agreed fee',
  course: 'Course',
  department: 'Department',
  email: 'Email',
  enrollment_modules: 'Module enrollments',
  module_ids: 'Course modules',
  name: 'Name',
  package: 'Fixed package',
  student: 'Student',
};

function fieldLabel(field) {
  return fieldLabels[field] || field.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}

function validationMessage(field, value) {
  const message = String(value);
  if (message.toLowerCase().includes('already exists in this department')) {
    return 'A course with this name already exists in the selected department. Choose another name or edit the existing course.';
  }
  if (message.toLowerCase().includes('account with this email already exists')) {
    return 'This email is already linked to an account. Use another email address, or leave the email blank to use the generated account address.';
  }
  if (field === 'admission_number' && message.toLowerCase().includes('already been used')) {
    return 'This admission number belongs to a previous student account and cannot be reused. Enter a new admission number to continue.';
  }
  if (message.toLowerCase() === 'this field is required.') {
    return 'This field is required. Enter a value before saving.';
  }
  return message;
}

function formatApiError(body, statusCode, retryAfter) {
  if (statusCode === 429) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) {
      return `Too many requests. Please wait ${Math.ceil(seconds)} second${Math.ceil(seconds) === 1 ? '' : 's'} before trying again.`;
    }
    return body?.detail || 'Too many requests. Please wait a moment before trying again.';
  }
  if (body?.detail) {
    const detail = String(body.detail);
    if (detail.startsWith('CSRF Failed:')) {
      return 'Your session could not be verified. Refresh the page, sign in again, and retry the action.';
    }
    return detail;
  }

  if (body && typeof body === 'object') {
    const messages = Object.entries(body).flatMap(([field, values]) => {
      const list = Array.isArray(values) ? values : [values];
      return list.map(value => {
        const label = field === 'non_field_errors' ? '' : `${fieldLabel(field)}: `;
        return `${label}${validationMessage(field, value)}`;
      });
    });
    if (messages.length) return messages.join('\n');
  }

  if (statusCode === 401) return 'Your session has expired or you are not signed in. Sign in again, then retry the action.';
  if (statusCode === 403) return 'You do not have permission to complete this action, or your session could not be verified. Refresh the page and sign in again.';
  if (statusCode === 404) return 'The requested record or page could not be found (404). Return to the workspace or refresh and try again.';
  if (statusCode === 408) return 'The request took too long to respond. Check your internet connection and try again.';
  if (statusCode === 413) return 'The uploaded file is too large. Choose a file smaller than 5 MB and retry.';
  if (statusCode >= 500) return `The server encountered a temporary error (HTTP ${statusCode}). Refresh or try again in a moment.`;
  return `The request could not be completed (HTTP ${statusCode}). Review the details and try again.`;
}

const listCache = new Map();
const LIST_CACHE_MAX = 60;
const LIST_CACHE_TTL_MS = 30000;
const OFFLINE_CACHE_KEY = 'mit_erp_offline_cache_v1';
const OFFLINE_CACHE_MAX = 35;
const inFlightGets = new Map();

function getPersistStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function shouldPersistCacheKey(key = '') {
  const raw = String(key || '');
  if (!raw) return false;
  return !['/auth/csrf/', '/auth/session/', '/auth/logout/', '/auth/token/', '/auth/credentials/', '/auth/password-reset/', '/audit-logs/', '/push/'].some(prefix => raw.startsWith(prefix));
}

function readPersistentMap() {
  const storage = getPersistStorage();
  if (!storage) return {};
  try {
    const raw = storage.getItem(OFFLINE_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writePersistentMap(mapObj) {
  const storage = getPersistStorage();
  if (!storage) return;
  const entries = Object.entries(mapObj || {}).sort((a, b) => Number(a[1]?.ts || 0) - Number(b[1]?.ts || 0));
  while (entries.length > OFFLINE_CACHE_MAX) entries.shift();
  while (entries.length >= 0) {
    try {
      storage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
      return;
    } catch {
      if (entries.length === 0) return;
      entries.shift();
    }
  }
}

function writePersistentCache(key, data, ts = Date.now()) {
  if (!shouldPersistCacheKey(key)) return;
  const mapObj = readPersistentMap();
  mapObj[key] = { ts, data };
  writePersistentMap(mapObj);
}

export function clearOfflineStorageCache() {
  const storage = getPersistStorage();
  if (!storage) return;
  try {
    storage.removeItem(OFFLINE_CACHE_KEY);
  } catch {}
}

export function getLatestOfflineSnapshotTime() {
  let latest = 0;
  for (const entry of listCache.values()) {
    if (entry?.ts > latest) latest = entry.ts;
  }
  const persisted = readPersistentMap();
  for (const entry of Object.values(persisted)) {
    if (Number(entry?.ts || 0) > latest) latest = Number(entry.ts || 0);
  }
  return latest || null;
}

export function readApiCacheTimestamp(key) {
  const mem = listCache.get(key);
  if (mem?.ts) return mem.ts;
  const persisted = readPersistentMap();
  return persisted[key]?.ts || null;
}

function pruneExpiredCache(now = Date.now()) {
  for (const [key, entry] of listCache.entries()) {
    if (now - entry.ts > LIST_CACHE_TTL_MS) listCache.delete(key);
  }
}

export function readApiCache(key, { allowStale = false } = {}) {
  const entry = listCache.get(key);
  if (entry) {
    if (!allowStale && Date.now() - entry.ts > LIST_CACHE_TTL_MS) {
      listCache.delete(key);
    } else {
      return entry.data;
    }
  }
  if (!allowStale) return null;
  const persisted = readPersistentMap();
  const saved = persisted[key];
  if (!saved || saved.data === undefined) return null;
  return saved.data;
}

export function writeApiCache(key, data) {
  const now = Date.now();
  if (listCache.size >= LIST_CACHE_MAX) pruneExpiredCache(now);
  if (listCache.size >= LIST_CACHE_MAX) {
    const oldestKey = listCache.keys().next().value;
    if (oldestKey !== undefined) listCache.delete(oldestKey);
  }
  listCache.set(key, { ts: now, data });
  writePersistentCache(key, data, now);
}

export function invalidateApiCache(prefix = '') {
  if (!prefix) {
    listCache.clear();
    return;
  }
  for (const key of Array.from(listCache.keys())) {
    if (key.startsWith(prefix)) listCache.delete(key);
  }
}

function awaitWithSignal(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'));
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(new DOMException('The operation was aborted.', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      val => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      err => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

export async function api(path, { token, timeoutMs = 15000, ...options } = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const canCoalesceGet = method === 'GET' && !token && !options.headers && options.cache !== 'no-store';
  const requestKey = `${base}${path}`;

  if (canCoalesceGet) {
    const pendingGet = inFlightGets.get(requestKey);
    if (pendingGet) return awaitWithSignal(pendingGet, options.signal);
  }

  const execute = async signalForFetch => {
    const csrf = typeof document !== 'undefined'
      ? document.cookie.split('; ').find(row => row.startsWith('csrftoken='))?.split('=')[1]
      : '';
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

    const controller = new AbortController();
    let timedOut = false;
    const abortFromCaller = () => controller.abort();
    if (signalForFetch) {
      if (signalForFetch.aborted) controller.abort();
      else signalForFetch.addEventListener('abort', abortFromCaller, { once: true });
    }
    const timer = timeoutMs > 0 ? setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs) : null;

    let response;
    try {
      response = await fetch(requestKey, {
        ...options,
        signal: controller.signal,
        credentials: 'include',
        headers: { ...(!isFormData ? { 'Content-Type': 'application/json' } : {}), ...(csrf && !['GET', 'HEAD', 'OPTIONS'].includes(method) ? { 'X-CSRFToken': decodeURIComponent(csrf) } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options?.headers },
      });
    } catch (error) {
      if (error?.name === 'AbortError' && !timedOut) throw error;
      const browserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (browserOffline && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mit:network-offline'));
      }
      if (method === 'GET' && !options.skipOfflineFallback) {
        const fallback = readApiCache(path, { allowStale: true });
        if (fallback !== null) {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('mit:offline-cache-used', {
              detail: { path, ts: readApiCacheTimestamp(path) || Date.now() },
            }));
          }
          return fallback;
        }
      }
      const isReadOnlyWriteBlock = !['GET', 'HEAD', 'OPTIONS'].includes(method) && browserOffline;
      const netError = new Error(
        timedOut
          ? 'Request timed out. Check your internet connection and try again.'
          : isReadOnlyWriteBlock
            ? 'You are offline (read-only mode). Connect to Wi-Fi or mobile data to save changes.'
            : browserOffline
              ? 'No internet connection. Turn on Wi-Fi or mobile data and try again.'
              : 'Could not reach the ERP server. Check your internet connection or try again shortly.'
      );
      netError.status = timedOut ? 408 : 0;
      netError.isOffline = browserOffline;
      netError.isNetworkError = true;
      throw netError;
    } finally {
      if (timer) clearTimeout(timer);
      if (signalForFetch) signalForFetch.removeEventListener('abort', abortFromCaller);
    }

    const body = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 401 && !path.startsWith('/auth/session/') && !path.startsWith('/auth/me/') && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mit:auth-expired'));
      }
      const err = new Error(formatApiError(body, response.status, response.headers.get('Retry-After')));
      err.status = response.status;
      err.body = body;
      throw err;
    }
    if (method === 'GET' && !options.skipOfflineCache && path.startsWith('/auth/me/') && body) {
      writePersistentCache('/auth/me/', body);
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) invalidateApiCache();
    return body;
  };

  if (!canCoalesceGet) {
    return execute(options.signal);
  }

  // Coalesce concurrent identical GETs without tying one caller's AbortSignal to another caller.
  const sharedPromise = execute(null).finally(() => {
    if (inFlightGets.get(requestKey) === sharedPromise) {
      inFlightGets.delete(requestKey);
    }
  });
  inFlightGets.set(requestKey, sharedPromise);
  return awaitWithSignal(sharedPromise, options.signal);
}

/** Fetch one paginated page from a DRF endpoint with optional query parameters. */
export async function fetchPaginatedPage(resourcePath, { page = 1, search = '', params = {}, signal } = {}) {
  const qs = new URLSearchParams();
  if (page && Number(page) > 1) qs.set('page', String(page));
  if (search && String(search).trim()) qs.set('search', String(search).trim());
  for (const [key, val] of Object.entries(params || {})) {
    if (val !== undefined && val !== null && val !== '' && val !== 'ALL') qs.set(key, String(val));
  }
  const suffix = qs.toString() ? `${resourcePath.includes('?') ? '&' : '?'}${qs.toString()}` : '';
  const data = await api(`${resourcePath}${suffix}`, { signal });
  if (Array.isArray(data)) {
    return { results: data, count: data.length, next: null, previous: null };
  }
  return {
    results: Array.isArray(data?.results) ? data.results : [],
    count: Number(data?.count ?? (data?.results?.length || 0)),
    next: data?.next || null,
    previous: data?.previous || null,
  };
}
