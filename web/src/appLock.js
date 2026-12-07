const LOCK_PREFIX = 'mit_erp_app_lock_';

function getStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function bytesToHex(bytes) {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function bytesToBase64Url(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function base64UrlToBytes(text) {
  const padded = String(text || '').replaceAll('-', '+').replaceAll('_', '/') + '==='.slice((String(text || '').length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function getAppLockStorageKey(userId) {
  return `${LOCK_PREFIX}${String(userId || '').trim()}`;
}

export function readAppLockConfig(userId) {
  const storage = getStorage();
  if (!storage || !userId) return null;
  try {
    const raw = storage.getItem(getAppLockStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.pinHash || !parsed.salt) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isAppLockEnabled(userId) {
  return Boolean(readAppLockConfig(userId)?.pinHash);
}

export async function hashPin(pin, salt) {
  const input = `${String(salt)}:${String(pin)}`;
  if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return bytesToHex(new Uint8Array(digest));
  }
  let h1 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h1 ^= input.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return `fb-${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

function randomHexSalt() {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    return bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`;
}

export async function enablePinLock(userId, pin) {
  const cleanPin = String(pin || '').trim();
  if (!/^\d{4}$/.test(cleanPin)) {
    throw new Error('Enter a 4-digit numeric PIN.');
  }
  if (!userId) throw new Error('User profile not loaded.');
  const storage = getStorage();
  if (!storage) throw new Error('Device storage is unavailable in this browser mode.');
  const existing = readAppLockConfig(userId);
  const salt = randomHexSalt();
  const pinHash = await hashPin(cleanPin, salt);
  const next = {
    salt,
    pinHash,
    biometricId: existing?.biometricId || '',
    updatedAt: Date.now(),
  };
  storage.setItem(getAppLockStorageKey(userId), JSON.stringify(next));
  return next;
}

export async function verifyPinLock(userId, pin) {
  const cfg = readAppLockConfig(userId);
  if (!cfg?.pinHash || !cfg?.salt) return false;
  const candidate = await hashPin(String(pin || '').trim(), cfg.salt);
  return candidate === cfg.pinHash;
}

export function disableAppLock(userId) {
  const storage = getStorage();
  if (!storage || !userId) return;
  storage.removeItem(getAppLockStorageKey(userId));
}

export async function isBiometricSupported() {
  if (typeof window === 'undefined' || !window.PublicKeyCredential || !navigator.credentials?.create) {
    return false;
  }
  try {
    if (typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
      return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    }
    return false;
  } catch {
    return false;
  }
}

export async function registerBiometricUnlock(userId, user) {
  const supported = await isBiometricSupported();
  if (!supported) {
    throw new Error('Device biometric unlock (Fingerprint / Face ID) is not available in this browser.');
  }
  const existing = readAppLockConfig(userId);
  if (!existing?.pinHash) {
    throw new Error('Set a 4-digit quick PIN first before enabling biometric unlock.');
  }
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userIdBytes = new TextEncoder().encode(`mit-erp-lock-${userId}`).slice(0, 64);
  const credential = await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: 'MIT-ERP App Lock' },
      user: {
        id: userIdBytes,
        name: String(user?.username || user?.email || `user-${userId}`),
        displayName: String(user?.display_name || user?.username || 'MIT-ERP User'),
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'discouraged',
      },
      timeout: 45000,
    },
  });
  if (!credential?.rawId) {
    throw new Error('Biometric setup was cancelled.');
  }
  const next = {
    ...existing,
    biometricId: bytesToBase64Url(credential.rawId),
    updatedAt: Date.now(),
  };
  getStorage()?.setItem(getAppLockStorageKey(userId), JSON.stringify(next));
  return next;
}

export function clearBiometricUnlock(userId) {
  const existing = readAppLockConfig(userId);
  if (!existing) return null;
  const next = { ...existing, biometricId: '', updatedAt: Date.now() };
  getStorage()?.setItem(getAppLockStorageKey(userId), JSON.stringify(next));
  return next;
}

export async function verifyBiometricUnlock(userId) {
  const cfg = readAppLockConfig(userId);
  if (!cfg?.biometricId || !navigator.credentials?.get) return false;
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [
        {
          id: base64UrlToBytes(cfg.biometricId),
          type: 'public-key',
          transports: ['internal'],
        },
      ],
      userVerification: 'required',
      timeout: 45000,
    },
  });
  return Boolean(assertion?.rawId);
}
