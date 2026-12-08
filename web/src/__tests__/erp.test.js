import { describe, expect, it, vi } from 'vitest';

vi.mock('virtual:pwa-register', () => ({
  registerSW: () => () => Promise.resolve(),
}));

import { urlBase64ToUint8Array } from '../pwa.js';
import { api, clearOfflineStorageCache, createIdempotencyKey, invalidateApiCache, readApiCache, writeApiCache } from '../api.js';
import { disableAppLock, enablePinLock, isAppLockEnabled, verifyPinLock } from '../appLock.js';
import { rafSchedule, throttle } from '../timing.js';
import {
  buildScopeFilterChips,
  evaluatePasswordStrength,
  filterCommandItems,
  sortFeeStudentGroups,
  sortStudentsList,
} from '../UiPatterns.jsx';
import {
  THEME_OPTIONS,
  buildAutoBatchName,
  clampCropPosition,
  computeSelectionBaseFee,
  downloadCsv,
  escapeCsvCell,
  formatINR,
  formatTime12h,
  getFeeStatusMeta,
  getNextRadioIndex,
  isAnnouncementVisibleToRole,
  matchesDateFilter,
  normalizeThemePreference,
  resolveThemeMode,
  summarizeAttendanceStatuses,
  toIstDateIso,
  zoomCropState,
} from '../shared.jsx';

describe('CSV export helpers', () => {
  it('escapes commas, quotes, newlines, and nullish values per RFC-4180', () => {
    expect(escapeCsvCell('MIT-101')).toBe('MIT-101');
    expect(escapeCsvCell('Power BI, DAX')).toBe('"Power BI, DAX"');
    expect(escapeCsvCell('Said "Yes"')).toBe('"Said ""Yes"""');
    expect(escapeCsvCell('Line1\nLine2')).toBe('"Line1\nLine2"');
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(undefined)).toBe('');
  });

  it('builds a BOM-prefixed CSV string when called outside DOM download', () => {
    const csv = downloadCsv(
      'fees.csv',
      ['Student', 'Amount'],
      [['Riya, S.', '12000']],
    );
    expect(csv.startsWith('\uFEFFStudent,Amount\r\n')).toBe(true);
    expect(csv).toContain('"Riya, S.",12000');
  });
});

describe('Date & formatting helpers', () => {
  it('normalizes dates and UTC timestamps into IST YYYY-MM-DD', () => {
    expect(toIstDateIso('2026-12-04')).toBe('2026-12-04');
    // 2026-12-04T20:00:00Z is 2026-12-05 01:30 AM in Asia/Kolkata (+05:30)
    expect(toIstDateIso('2026-12-04T20:00:00Z')).toBe('2026-12-05');
    expect(toIstDateIso('')).toBe('');
  });

  it('matches ALL, YEAR, MONTH, and DAY date filters', () => {
    const dates = ['2026-11-18', '2026-12-04'];
    expect(matchesDateFilter(dates, { mode: 'ALL' })).toBe(true);
    expect(matchesDateFilter(dates, { mode: 'YEAR', year: 2026 })).toBe(true);
    expect(matchesDateFilter(dates, { mode: 'YEAR', year: 2025 })).toBe(false);
    expect(matchesDateFilter(dates, { mode: 'MONTH', year: 2026, month: 12 })).toBe(true);
    expect(matchesDateFilter(dates, { mode: 'MONTH', year: 2026, month: 10 })).toBe(false);
    expect(matchesDateFilter(dates, { mode: 'DAY', date: '2026-11-18' })).toBe(true);
    expect(matchesDateFilter(dates, { mode: 'DAY', date: '2026-11-19' })).toBe(false);
  });

  it('formats INR currency and 12-hour times properly', () => {
    expect(formatINR(58000)).toBe('₹58,000');
    expect(formatINR(0)).toBe('₹0');
    expect(formatTime12h('14:30')).toBe('2:30 PM');
    expect(formatTime12h('09:05')).toBe('9:05 AM');
    expect(formatTime12h('00:00')).toBe('12:00 AM');
  });

  it('builds readable automatic batch names', () => {
    const label = buildAutoBatchName(
      'Power BI',
      ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      '10:00',
      '11:30',
      '2026-12-01',
    );
    expect(label).toContain('Power BI');
    expect(label).toContain('Weekday');
    expect(label).toContain('10:00 AM - 11:30 AM');
  });
});

describe('Fee, package & attendance helpers', () => {
  it('computes base fee for default and custom packages', () => {
    const course = { standard_fee: '20000.00' };
    expect(computeSelectionBaseFee({ courseObj: course, selectionType: 'FIXED', packageObj: { is_default: true, fee: '15000.00' } })).toBe(20000);
    expect(computeSelectionBaseFee({ courseObj: course, selectionType: 'FIXED', packageObj: { is_default: false, effective_fee: '16500.00' } })).toBe(16500);
    expect(computeSelectionBaseFee({ courseObj: null, selectionType: 'FIXED', packageObj: null })).toBe(0);
  });

  it('maps fee statuses and falls back safely', () => {
    expect(getFeeStatusMeta('PAID').label).toBe('Paid');
    expect(getFeeStatusMeta('WAIVED').label).toBe('Waived');
    expect(getFeeStatusMeta('UNKNOWN')).toEqual(getFeeStatusMeta('OPEN'));
  });

  it('summarizes attendance status distributions', () => {
    const stats = summarizeAttendanceStatuses([
      { status: 'PRESENT' },
      { status: 'PRESENT' },
      { status: 'LATE' },
      { status: 'LEAVE' },
      { status: 'ABSENT' },
    ]);
    expect(stats.total).toBe(5);
    expect(stats.counts.PRESENT).toBe(2);
    expect(stats.counts.LATE).toBe(1);
    expect(stats.counts.LEAVE).toBe(1);
    expect(stats.counts.ABSENT).toBe(1);
    expect(stats.pct).toBe(50);
  });

  it('hides faculty, managing staff, and inactive notices from students', () => {
    expect(isAnnouncementVisibleToRole({ audience: 'FACULTY', is_active: true }, 'STUDENT')).toBe(false);
    expect(isAnnouncementVisibleToRole({ audience: 'STAFF', is_active: true }, 'STUDENT')).toBe(false);
    expect(isAnnouncementVisibleToRole({ audience: 'STUDENTS', is_active: false }, 'STUDENT')).toBe(false);
    expect(isAnnouncementVisibleToRole({ audience: 'STUDENTS', is_active: true }, 'STUDENT')).toBe(true);
    expect(isAnnouncementVisibleToRole({ audience: 'ALL', is_active: true }, 'STUDENT')).toBe(true);
    expect(isAnnouncementVisibleToRole({ audience: 'STAFF', is_active: true }, 'FACULTY')).toBe(false);
    expect(isAnnouncementVisibleToRole({ audience: 'STUDENTS', is_active: true }, 'FACULTY')).toBe(false);
    expect(isAnnouncementVisibleToRole({ audience: 'FACULTY', is_active: true }, 'FACULTY')).toBe(true);
  });

  it('decodes URL-safe base64 VAPID keys to Uint8Array', () => {
    const sampleKey = 'BE1IvTl7J2wxn3ty19ry9hdGaTuYqaIALZTalKZBClOstYycct103ZIDVPfOpLFVsMko878aO75bXsjOhk3oPdU';
    const bytes = urlBase64ToUint8Array(sampleKey);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBe(65);
    expect(bytes[0]).toBe(0x04);
  });
});

describe('Throttling, rAF coalescing & API optimization', () => {
  it('throttles rapid bursts with leading + trailing execution and supports cancel()', () => {
    vi.useFakeTimers();
    try {
      const seen = [];
      const fn = throttle(val => seen.push(val), 100);
      fn('first');
      fn('second');
      fn('third');
      expect(seen).toEqual(['first']);

      vi.advanceTimersByTime(100);
      expect(seen).toEqual(['first', 'third']);

      vi.advanceTimersByTime(100);
      fn('fourth');
      fn('fifth');
      fn.cancel();
      vi.advanceTimersByTime(120);
      expect(seen).toEqual(['first', 'third', 'fourth']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('coalesces multiple rafSchedule calls into a single frame with latest args', () => {
    vi.useFakeTimers();
    try {
      const calls = [];
      const scheduled = rafSchedule(x => calls.push(x));
      scheduled(10);
      scheduled(20);
      scheduled(30);
      expect(calls).toEqual([]);
      vi.advanceTimersByTime(20);
      expect(calls).toEqual([30]);

      scheduled(40);
      scheduled.cancel();
      vi.advanceTimersByTime(20);
      expect(calls).toEqual([30]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('coalesces concurrent identical GET requests and isolates caller aborts', async () => {
    let fetchCount = 0;
    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => {
      fetchCount += 1;
      await new Promise(resolve => setTimeout(resolve, 15));
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    try {
      const ac1 = new AbortController();
      const ac2 = new AbortController();
      const p1 = api('/students/?page_size=250', { signal: ac1.signal });
      const p2 = api('/students/?page_size=250', { signal: ac2.signal });
      ac1.abort();

      await expect(p1).rejects.toMatchObject({ name: 'AbortError' });
      await expect(p2).resolves.toEqual({ ok: true });
      expect(fetchCount).toBe(1);
    } finally {
      globalThis.fetch = origFetch;
      invalidateApiCache();
    }
  });

  it('stores and invalidates API list cache cleanly', () => {
    invalidateApiCache();
    writeApiCache('/students/?page_size=250', [{ id: 1 }]);
    expect(readApiCache('/students/?page_size=250')).toEqual([{ id: 1 }]);
    invalidateApiCache('/students/');
    expect(readApiCache('/students/?page_size=250')).toBeNull();
  });

  it('generates distinct non-empty idempotency keys per attempt', () => {
    const k1 = createIdempotencyKey();
    const k2 = createIdempotencyKey();
    expect(k1.length).toBeGreaterThan(8);
    expect(k2.length).toBeGreaterThan(8);
    expect(k1).not.toBe(k2);
  });
});

describe('image crop pinch and zoom geometry', () => {
  const baseState = {
    frameW: 268,
    frameH: 268,
    naturalWidth: 320,
    naturalHeight: 200,
    baseScale: 268 / 200,
    zoom: 1,
    x: (268 - 320 * (268 / 200)) / 2,
    y: 0,
  };

  it('zooms around an off-center pinch pivot and clamps zoom bounds cleanly', () => {
    const zoomedIn = zoomCropState(baseState, 2, 180, 90, 0, 0);
    expect(zoomedIn.zoom).toBe(2);
    expect(zoomedIn.x).toBeLessThanOrEqual(0);
    expect(zoomedIn.y).toBeLessThanOrEqual(0);
    expect(zoomedIn.x).toBeGreaterThanOrEqual(baseState.frameW - baseState.naturalWidth * baseState.baseScale * 2);
    expect(zoomedIn.y).toBeGreaterThanOrEqual(baseState.frameH - baseState.naturalHeight * baseState.baseScale * 2);

    const overMax = zoomCropState(zoomedIn, 5, 134, 134);
    expect(overMax.zoom).toBe(3);

    const underMin = zoomCropState(zoomedIn, 0.4, 134, 134);
    expect(underMin.zoom).toBe(1);
  });

  it('clamps panned coordinates so image always covers the crop frame', () => {
    expect(clampCropPosition(40, 25, baseState)).toEqual({ x: 0, y: 0 });
    expect(clampCropPosition(-999, -999, baseState)).toEqual({
      x: baseState.frameW - baseState.naturalWidth * baseState.baseScale,
      y: 0,
    });
  });
});

function installMockLocalStorage() {
  const store = new Map();
  const prev = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => store.set(key, String(val)),
    removeItem: key => store.delete(key),
    clear: () => store.clear(),
  };
  return () => {
    globalThis.localStorage = prev;
  };
}

describe('offline read-only storage cache & quick PIN app lock', () => {
  it('persists safe GET snapshots across memory cache invalidation and skips sensitive endpoints', () => {
    const restore = installMockLocalStorage();
    try {
      clearOfflineStorageCache();
      writeApiCache('/students/?page_size=250', [{ id: 10, name: 'Asha' }]);
      writeApiCache('/audit-logs/', [{ id: 1 }]);
      invalidateApiCache();

      expect(readApiCache('/students/?page_size=250')).toBeNull();
      expect(readApiCache('/students/?page_size=250', { allowStale: true })).toEqual([{ id: 10, name: 'Asha' }]);
      expect(readApiCache('/audit-logs/', { allowStale: true })).toBeNull();

      clearOfflineStorageCache();
      expect(readApiCache('/students/?page_size=250', { allowStale: true })).toBeNull();
    } finally {
      restore();
    }
  });

  it('validates, hashes, verifies, and disables 4-digit quick PIN lock', async () => {
    const restore = installMockLocalStorage();
    try {
      await expect(enablePinLock(42, '12')).rejects.toThrow(/4-digit/);
      await enablePinLock(42, '2580');
      expect(isAppLockEnabled(42)).toBe(true);
      await expect(verifyPinLock(42, '2580')).resolves.toBe(true);
      await expect(verifyPinLock(42, '0000')).resolves.toBe(false);

      disableAppLock(42);
      expect(isAppLockEnabled(42)).toBe(false);
    } finally {
      restore();
    }
  });
});

describe('theme preference helpers', () => {
  it('supports Light, Dark, and System options and resolves against system preference', () => {
    expect(THEME_OPTIONS.map(option => option.value)).toEqual(['light', 'dark', 'system']);
    expect(normalizeThemePreference('dark')).toBe('dark');
    expect(normalizeThemePreference('light')).toBe('light');
    expect(normalizeThemePreference('system')).toBe('system');
    expect(normalizeThemePreference('unexpected')).toBe('system');

    expect(resolveThemeMode('light', true)).toBe('light');
    expect(resolveThemeMode('dark', false)).toBe('dark');
    expect(resolveThemeMode('system', true)).toBe('dark');
    expect(resolveThemeMode('system', false)).toBe('light');

    expect(getNextRadioIndex(0, 'ArrowRight', 3)).toBe(1);
    expect(getNextRadioIndex(2, 'ArrowRight', 3)).toBe(0);
    expect(getNextRadioIndex(0, 'ArrowLeft', 3)).toBe(2);
    expect(getNextRadioIndex(1, 'Home', 3)).toBe(0);
    expect(getNextRadioIndex(1, 'End', 3)).toBe(2);
  });
});

describe('UI pattern helpers (Command Palette & Filter Chips)', () => {
  it('filters command palette entries across label, group, hint, and keywords', () => {
    const sample = [
      { id: '1', group: 'Navigation', label: 'Students', hint: 'Open workspace', keywords: 'admissions' },
      { id: '2', group: 'Quick Actions', label: 'Add new student', hint: '3-step wizard', keywords: 'create enroll' },
      { id: '3', group: 'Appearance', label: 'Theme: Dark', hint: 'Dark mode', keywords: 'color' },
    ];
    expect(filterCommandItems(sample, '')).toHaveLength(3);
    expect(filterCommandItems(sample, 'dark theme').map(i => i.id)).toEqual(['3']);
    expect(filterCommandItems(sample, 'student wizard').map(i => i.id)).toEqual(['2']);
  });

  it('builds uniform removable filter chips and triggers reset callbacks', () => {
    let dept = 'Computer Science';
    let search = 'riya';
    const chips = buildScopeFilterChips({
      search,
      setSearch: val => { search = val; },
      selectedDepartment: dept,
      setSelectedDepartment: val => { dept = val; },
    });
    expect(chips.map(c => c.key)).toEqual(['search', 'dept']);
    chips[0].onRemove();
    chips[1].onRemove();
    expect(search).toBe('');
    expect(dept).toBe('ALL');
  });

  it('sorts student and fee lists deterministically and evaluates password strength', () => {
    const sortedStu = sortStudentsList([
      { id: 1, name: 'Zara', admission_number: 'MIT-10', admission_date: '2026-01-01', fee_summary: { balance: 2000 } },
      { id: 2, name: 'Asha', admission_number: 'MIT-2', admission_date: '2026-03-01', fee_summary: { balance: 5000 } },
    ], 'balance');
    expect(sortedStu.map(s => s.name)).toEqual(['Asha', 'Zara']);

    const sortedFee = sortFeeStudentGroups([
      { name: 'Riya', balance: 500, totalPaid: 10000 },
      { name: 'Kabir', balance: 4000, totalPaid: 6000 },
    ], 'paid');
    expect(sortedFee.map(s => s.name)).toEqual(['Riya', 'Kabir']);

    expect(evaluatePasswordStrength('12345678', '12345678').notNumeric).toBe(false);
    const strong = evaluatePasswordStrength('Campus2026', 'Campus2026');
    expect(strong.level).toBe('strong');
    expect(strong.matches).toBe(true);
  });
});
