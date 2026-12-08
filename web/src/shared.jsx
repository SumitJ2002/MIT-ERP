import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, readApiCache, readApiCacheTimestamp, writeApiCache } from './api';
import { readAppLockConfig, verifyBiometricUnlock, verifyPinLock } from './appLock';
import {
  THEME_OPTIONS,
  THEME_STORAGE_KEY,
  applyThemePreference,
  getNextRadioIndex,
  normalizeThemePreference,
  readThemePreference,
  resolveThemeMode,
  useThemePreference,
} from './theme';
import { rafSchedule, useRafThrottle } from './timing';

export {
  THEME_OPTIONS,
  THEME_STORAGE_KEY,
  applyThemePreference,
  getNextRadioIndex,
  normalizeThemePreference,
  readThemePreference,
  resolveThemeMode,
  useThemePreference,
};

export function useWindowedItems(items = [], batchSize = 50) {
  const [limit, setLimit] = useState(batchSize);
  const sentinelRef = useRef(null);
  const totalCount = Array.isArray(items) ? items.length : 0;

  useEffect(() => {
    setLimit(batchSize);
  }, [items, totalCount, batchSize]);

  const hasMore = limit < totalCount;

  useEffect(() => {
    if (!hasMore || typeof IntersectionObserver === 'undefined') return undefined;
    const node = sentinelRef.current;
    if (!node) return undefined;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setLimit(curr => Math.min(totalCount, curr + batchSize));
      }
    }, { rootMargin: '240px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, totalCount, batchSize]);

  return {
    visibleItems: hasMore ? items.slice(0, limit) : items,
    hasMore,
    totalCount,
    remainingCount: Math.max(0, totalCount - limit),
    showMore: () => setLimit(curr => Math.min(totalCount, curr + batchSize)),
    sentinelRef,
  };
}

export function WindowSentinel({ hasMore, remainingCount, batchSize = 50, onShowMore, sentinelRef }) {
  if (!hasMore) return null;
  return (
    <div ref={sentinelRef} className="d-flex justify-content-center align-items-center py-2">
      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onShowMore}>
        Show {Math.min(batchSize, remainingCount)} more ({remainingCount} remaining)
      </button>
    </div>
  );
}

export const sections = ['Overview', 'Account Credentials', 'Attendance', 'Batches & Sessions', 'Students', 'Fees', 'Notices & Events', 'Courses', 'Modules', 'Departments', 'Faculty', 'Managing Staff', 'Audit Logs'];
export const apiResources = { Students: 'students', Faculty: 'faculty', 'Managing Staff': 'managing-staff', Departments: 'departments', Courses: 'courses', Modules: 'modules', 'Batches & Sessions': 'batches', Attendance: 'attendance', Fees: 'fee-records', 'Notices & Events': 'announcements', 'Audit Logs': 'audit-logs' };
export const SIDEBAR_MIN_WIDTH = 200;
export const SIDEBAR_MAX_WIDTH = 420;
export const SIDEBAR_DEFAULT_WIDTH = 250;
export const iconPaths = {
  Overview: ['M3 3h8v8H3z', 'M13 3h8v5h-8z', 'M13 10h8v11h-8z', 'M3 13h8v8H3z'],
  'Account Credentials': ['M21 2l-2 2', 'M7 14a5 5 0 1 1 4.2-2.3L21 21', 'M16 16l2-2'],
  Students: ['M22 10v6', 'M2 10l10-5 10 5-10 5-10-5z', 'M6 12v5c3 3 9 3 12 0v-5'],
  Departments: ['M3 21h18', 'M5 21V5l7-2 7 2v16', 'M9 8h1', 'M14 8h1', 'M9 12h1', 'M14 12h1', 'M10 21v-5h4v5'],
  'Managing Staff': ['M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M19 13.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z', 'M19 7.5v1.3', 'M19 13.2v1.3', 'M15.5 11h1.3', 'M21.2 11h1.3', 'm16.5 8.5.9.9', 'm20.6 12.6.9.9', 'm21.5 8.5-.9.9', 'm17.4 12.6-.9.9'],
  Faculty: ['M2 3h20', 'M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3', 'm7 21 5-5 5 5', 'M8 8h8', 'M8 11.5h5'],
  Courses: ['M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z', 'M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z'],
  Modules: ['m12 2 9 5-9 5-9-5 9-5z', 'm3 12 9 5 9-5', 'm3 17 9 5 9-5'],
  'Module packages': ['m16.5 9.4-9-5.19', 'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z', 'M3.27 6.96 12 12.01l8.73-5.05', 'M12 22.08V12'],
  'Batches & Sessions': ['M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5', 'M16 2v4', 'M8 2v4', 'M3 10h5', 'M17.5 17.5 16 16.3V14', 'M16 22a6 6 0 1 0 0-12 6 6 0 0 0 0 12z'],
  Batches: ['M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5', 'M16 2v4', 'M8 2v4', 'M3 10h5', 'M17.5 17.5 16 16.3V14', 'M16 22a6 6 0 1 0 0-12 6 6 0 0 0 0 12z'],
  Enrollments: ['M8 3h8l2 2h3v16H3V5h3l2-2z', 'M8 11h8', 'M8 15h8'],
  Sessions: ['M8 2v4', 'M16 2v4', 'M3 9h18', 'M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2z', 'm9 15 2 2 4-4'],
  Attendance: ['M22 11.08V12a10 10 0 1 1-5.93-9.14', 'm9 11 3 3L22 4'],
  Fees: ['M6 3h12', 'M6 8h12', 'm6 13 8.5 8', 'M6 13h3', 'M9 13c6.667 0 6.667-10 0-10'],
  'Notices & Events': ['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a1.94 1.94 0 0 0 3.4 0'],
  'Audit Logs': ['M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z', 'M14 2v5h5', 'm9 15 2 2 4-4'],
  printer: ['M6 9V2h12v7', 'M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2', 'M6 14h12v8H6z'],
  edit: ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z'],
  shield: ['M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z', 'm9 12 2 2 4-4'],
  camera: ['M14 5h-4l-2 3H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2h-4z', 'M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8'],
  image: ['M4 4h16v16H4z', 'm4 15 5-5 4 4 3-3 4 4', 'M9 9h.01'],
  trash: ['M3 6h18', 'M8 6V4h8v2', 'm19 6-1 14H6L5 6', 'M10 11v5', 'M14 11v5'],
  archive: ['M3 4h18v4H3z', 'M5 8v12h14V8', 'M10 12h4'],
  power: ['M12 2v10', 'M18.4 6.6a9 9 0 1 1-12.8 0'],
  logout: ['M10 17l5-5-5-5', 'M15 12H3', 'M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7'],
  save: ['M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z', 'M17 21v-8H7v8', 'M7 3v5h8'],
  close: ['m18 6-12 12', 'm6 6 12 12'],
  key: ['M21 2l-2 2', 'M7 14a5 5 0 1 1 4.2-2.3L21 21', 'M16 16l2-2'],
  filter: ['M3 4h18l-7 8.5v5l-4 2v-7L3 4z'],
  download: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'm7 10 5 5 5-5', 'M12 15V3'],
  refresh: ['M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5', 'M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16', 'M16 16h5v5'],
  wifiOff: ['M2 2l20 20', 'M8.5 16.5a5 5 0 0 1 7 0', 'M5 12.86a10 10 0 0 1 5.17-2.69', 'M10.71 5.05A16 16 0 0 1 22.58 9', 'M1.42 9a15.91 15.91 0 0 1 4.7-2.88', 'M12 20h.01'],
  plus: ['M12 5v14', 'M5 12h14'],
  search: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'm21 21-4.35-4.35'],
  mail: ['M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z', 'm22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7'],
  phone: ['M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z'],
  calendar: ['M8 2v4', 'M16 2v4', 'M3 10h18', 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'],
  clock: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 6v6l4 2'],
  wallet: ['M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2', 'M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4'],
  bell: ['M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9', 'M13.73 21a2 2 0 0 1-3.46 0'],
  creditCard: ['M2 7h20v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7z', 'M2 7V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v1', 'M2 11h20', 'M6 16h4'],
  bank: ['M3 10h18', 'M12 3 2 8h20L12 3z', 'M5 10v8', 'M10 10v8', 'M14 10v8', 'M19 10v8', 'M2 21h20'],
  cash: ['M2 6h20v12H2z', 'M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', 'M6 12h.01', 'M18 12h.01'],
  checkCircle: ['M22 11.08V12a10 10 0 1 1-5.93-9.14', 'm9 11 3 3L22 4'],
  alertCircle: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 8v4', 'M12 16h.01'],
  info: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 16v-4', 'M12 8h.01'],
  inbox: ['M22 12h-6l-2 3h-4l-2-3H2', 'M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z'],
  chevronLeft: ['m15 18-6-6 6-6'],
  chevronRight: ['m9 18 6-6-6-6'],
  chevronDown: ['m6 9 6 6 6-6'],
  more: ['M12 12h.01', 'M19 12h.01', 'M5 12h.01', 'M4 6h16', 'M4 18h16'],
  graduation: ['M22 10v6', 'M2 10l10-5 10 5-10 5-10-5z', 'M6 12v5c3 3 9 3 12 0v-5'],
  user: ['M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8'],
  award: ['M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12z', 'm8.21 13.89-1.21 8.11 5-3 5 3-1.21-8.11'],
  barChart: ['M18 20V10', 'M12 20V4', 'M6 20v-6'],
  table: ['M3 3h18v18H3z', 'M3 9h18', 'M3 15h18', 'M9 3v18'],
  receipt: ['M4 3h16v18l-3-2-3 2-3-2-3 2-4-2V3z', 'M8 9h8', 'M8 13h6'],
  layers: ['m12 2 9 5-9 5-9-5 9-5z', 'm3 12 9 5 9-5', 'm3 17 9 5 9-5'],
  restore: ['M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5'],
  reverse: ['M9 14 4 9l5-5', 'M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11'],
  eye: ['M2 12 Q12 4 22 12 Q12 20 2 12 Z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  crop: ['M6 2v14a2 2 0 0 0 2 2h14', 'M18 22V8a2 2 0 0 0-2-2H2'],
  expand: ['M15 3h6v6', 'M9 21H3v-6', 'M21 3l-7 7', 'M3 21l7-7'],
  userPlus: ['M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2', 'M8.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M20 8v6', 'M23 11h-6'],
  calendarPlus: ['M8 2v4', 'M16 2v4', 'M3 10h18', 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z', 'M12 13v6', 'M9 16h6'],
  lock: ['M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z', 'M7 11V7a5 5 0 0 1 10 0v4'],
  fingerprint: ['M2 12C2 6.5 6.5 2 12 2a10 10 0 0 1 8 4', 'M5 19.5C5.5 18 6 15 6 12c0-.7.12-1.37.34-2', 'M17.29 21.02c.12-.6.43-2.3.5-3.02', 'M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4', 'M8.65 22c.21-.66.45-1.32.57-2', 'M14 13.12c0 2.38 0 6.38-1 8.88', 'M2 16h.01', 'M21.8 16c.2-2 .131-5.354 0-6', 'M9 6.8a6 6 0 0 1 9 5.2c0 .47 0 1.17-.02 2'],
  system: ['M4 17l6-6-6-6', 'M12 19h8'],
  sun: ['M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8z', 'M12 2v2', 'M12 20v2', 'm4.93 4.93 1.41 1.41', 'm17.66 17.66 1.41 1.41', 'M2 12h2', 'M20 12h2', 'm6.34 17.66-1.41 1.41', 'm19.07 4.93-1.41 1.41'],
  moon: ['M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z'],
  monitor: ['M2 3h20v14H2z', 'M8 21h8', 'M12 17v4'],
  check: ['m20 6-11 11-5-5'],
  copy: ['M8 8H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2', 'M10 4h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'],
  arrowUp: ['M12 19V5', 'm5 12 7-7 7 7'],
};

export const AppIcon = React.memo(function AppIcon({ name, size = 18, className = '' }) {
  return <svg className={`app-icon ${className}`} style={{ '--icon-size': `${size}px` }} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{(iconPaths[name] || iconPaths.Overview).map((path, index) => <path d={path} key={`${name}-${index}`} />)}</svg>;
});

export const RoleBadge = React.memo(function RoleBadge({ role, label: customLabel, size = 'sm' }) {
  if (!role) return null;
  const normalized = String(role).toUpperCase();
  const label = customLabel || (normalized === 'ADMIN' ? 'Admin' : normalized === 'STAFF' ? 'Managing Staff' : normalized === 'FACULTY' ? 'Faculty' : normalized === 'SYSTEM' ? 'System' : 'Student');
  const iconName = normalized === 'ADMIN' ? 'shield' : normalized === 'STAFF' ? 'Managing Staff' : normalized === 'FACULTY' ? 'Faculty' : normalized === 'SYSTEM' ? 'system' : 'graduation';
  return <span className={`role-badge role-badge-${normalized.toLowerCase()} ${size === 'lg' ? 'role-badge-lg' : ''}`}><AppIcon name={iconName} size={size === 'lg' ? 13 : 11} />{label}</span>;
});

export function RecordsSkeleton() {
  return (
    <div className="skeleton-list" aria-busy="true" aria-label="Loading records">
      {[0, 1, 2].map(idx => (
        <div className="skeleton-card" key={idx}>
          <div className="skeleton-line is-title" />
          <div className="skeleton-line is-sub" />
          <div className="skeleton-pills">
            <span className="skeleton-pill" />
            <span className="skeleton-pill" />
            <span className="skeleton-pill is-short" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function indiaTodayIso() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

export function useTodayIso() {
  const [todayIso, setTodayIso] = useState(indiaTodayIso);
  useEffect(() => {
    const syncToday = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const next = indiaTodayIso();
      setTodayIso(curr => (curr === next ? curr : next));
    };
    const intervalId = setInterval(syncToday, 30000);
    window.addEventListener('focus', syncToday);
    document.addEventListener('visibilitychange', syncToday);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', syncToday);
      document.removeEventListener('visibilitychange', syncToday);
    };
  }, []);
  return todayIso;
}

export function formatRecordValue(field, value) {
  if (value == null) return '-';
  if (typeof value === 'object') return JSON.stringify(value);
  const raw = String(value);
  if (!/(date|_at|_on|time|recorded at|created at)/i.test(field)) return raw;
  const dateOnly = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  if (field === 'Admission recorded at') return date.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true });
  const options = { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric' };
  if (/[T ]\d{2}:\d{2}/.test(raw)) Object.assign(options, { hour: '2-digit', minute: '2-digit', hour12: true });
  return date.toLocaleString('en-IN', options);
}

export function randomHex(length = 12) {
  const bytes = new Uint8Array(Math.ceil(length / 2));
  try {
    if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
    else throw new Error('Secure random values are unavailable.');
  } catch {
    for (let index = 0; index < bytes.length; index++) bytes[index] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('').slice(0, length);
}

export function randomId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${randomHex(16)}`;
}

export const WEEK_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DISCOUNT_OCCASIONS = ['Merit Scholarship', 'Festival Offer', 'Early Bird', 'Sibling Discount', 'Financial Aid', "Founder's Day Concession", 'Loyalty Discount'];

export function formatINR(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`;
}

export function computeSelectionBaseFee({ courseObj, selectionType, packageObj }) {
  if (!courseObj) return 0;
  if (selectionType === 'FIXED' && packageObj) {
    if (packageObj.is_default) return Number(courseObj.standard_fee || 0);
    return Number(packageObj.effective_fee ?? packageObj.fee ?? courseObj.standard_fee ?? 0);
  }
  return Number(courseObj.standard_fee || 0);
}

export function formatTime12h(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function buildAutoBatchName(moduleName, selectedDays, startTime, endTime, startDate) {
  const parts = [];
  if (moduleName) parts.push(moduleName);
  const ordered = WEEK_DAYS.filter(d => selectedDays.includes(d));
  if (ordered.length) {
    const key = ordered.join(',');
    if (key === 'Mon,Tue,Wed,Thu,Fri') parts.push('Weekday');
    else if (key === 'Sun,Sat') parts.push('Weekend');
    else if (ordered.length === 7) parts.push('Daily');
    else parts.push(`(${ordered.join(', ')})`);
  }
  if (startTime && endTime) {
    parts.push(`(${formatTime12h(startTime)} - ${formatTime12h(endTime)})`);
  } else if (startTime) {
    parts.push(`(${formatTime12h(startTime)})`);
  }
  if (startDate) {
    const m = String(startDate).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) {
      const label = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      parts.push(`· ${label}`);
    }
  }
  return parts.join(' ');
}

export const ATTENDANCE_META = {
  PRESENT: { short: 'P', label: 'Present', cls: 'att-present' },
  ABSENT: { short: 'A', label: 'Absent', cls: 'att-absent' },
  LATE: { short: 'L', label: 'Late', cls: 'att-late' },
  LEAVE: { short: 'LV', label: 'Leave', cls: 'att-leave' },
};

export const AnimatedTabs = React.memo(function AnimatedTabs({ ariaLabel, tabs, value, onChange }) {
  const wrapRef = useRef(null);
  const btnRefs = useRef({});
  const [indicator, setIndicator] = useState({ left: 0, top: 0, width: 0, height: 0, ready: false });

  useEffect(() => {
    function syncIndicator() {
      const btn = btnRefs.current[value];
      if (!btn) {
        setIndicator(prev => (prev.ready ? { ...prev, ready: false } : prev));
        return;
      }
      const nextLeft = btn.offsetLeft;
      const nextTop = btn.offsetTop;
      const nextWidth = btn.offsetWidth;
      const nextHeight = btn.offsetHeight;
      setIndicator(prev => (
        prev.ready
        && prev.left === nextLeft
        && prev.top === nextTop
        && prev.width === nextWidth
        && prev.height === nextHeight
          ? prev
          : { left: nextLeft, top: nextTop, width: nextWidth, height: nextHeight, ready: true }
      ));
      btn.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
    syncIndicator();
    const rafSync = rafSchedule(syncIndicator);
    const frame = requestAnimationFrame(syncIndicator);
    window.addEventListener('resize', rafSync, { passive: true });
    let ro = null;
    if (typeof ResizeObserver !== 'undefined' && wrapRef.current) {
      ro = new ResizeObserver(rafSync);
      ro.observe(wrapRef.current);
    }
    return () => {
      cancelAnimationFrame(frame);
      rafSync.cancel();
      window.removeEventListener('resize', rafSync);
      ro?.disconnect();
    };
  }, [value, tabs.map(t => `${t.value}:${t.count ?? ''}`).join('|')]);

  function handleTabKeyDown(event, index) {
    if (!tabs.length) return;
    let nextIdx = -1;
    if (event.key === 'ArrowRight') nextIdx = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIdx = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = tabs.length - 1;
    if (nextIdx < 0) return;
    event.preventDefault();
    const nextTab = tabs[nextIdx];
    if (nextTab) {
      onChange(nextTab.value);
      requestAnimationFrame(() => btnRefs.current[nextTab.value]?.focus());
    }
  }

  return (
    <div ref={wrapRef} className="ses-tabs" role="tablist" aria-label={ariaLabel}>
      {indicator.ready && (
        <span
          className="ses-tab-indicator"
          aria-hidden="true"
          style={{
            transform: `translate(${indicator.left}px, ${indicator.top}px)`,
            width: `${indicator.width}px`,
            height: `${indicator.height}px`,
          }}
        />
      )}
      {tabs.map((tab, index) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            ref={el => { if (el) btnRefs.current[tab.value] = el; else delete btnRefs.current[tab.value]; }}
            type="button"
            role="tab"
            tabIndex={active ? 0 : -1}
            aria-selected={active}
            className={`ses-tab ${active ? 'active' : ''}`}
            onClick={() => onChange(tab.value)}
            onKeyDown={event => handleTabKeyDown(event, index)}
          >
            {tab.icon && <AppIcon name={tab.icon} size={14} />}
            <span>{tab.label}</span>
            {tab.count !== undefined && <span className="enr-count-chip">{tab.count}</span>}
          </button>
        );
      })}
    </div>
  );
});

export function withPageSize(path, pageSize = 250) {
  if (!path || /(?:[?&])page_size=/.test(path)) return path;
  return `${path}${path.includes('?') ? '&' : '?'}page_size=${pageSize}`;
}

export function peekCachedPages(path) {
  return readApiCache(withPageSize(path), { allowStale: true });
}

const inFlightPageFetches = new Map();

function raceWithSignal(promise, signal) {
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

export async function fetchAllPages(path, { force = false, signal, ...options } = {}) {
  const cacheKey = withPageSize(path);
  if (!force) {
    const cached = readApiCache(cacheKey);
    if (cached !== null) return cached;
    const pending = inFlightPageFetches.get(cacheKey);
    if (pending) return raceWithSignal(pending, signal);
  }
    const loaderPromise = (async () => {
    try {
      const all = [];
      let nextPath = cacheKey;
      let guard = 0;
      while (nextPath && guard < 30) {
        const data = await api(nextPath, options);
        if (Array.isArray(data)) {
          writeApiCache(cacheKey, data);
          return data;
        }
        if (Array.isArray(data?.results)) all.push(...data.results);
        else {
          writeApiCache(cacheKey, data);
          return data;
        }
        if (!data.next) break;
        try {
          const parsed = new URL(data.next, window.location.origin);
          const apiPrefix = '/api/v1';
          const relPath = parsed.pathname.startsWith(apiPrefix) ? parsed.pathname.slice(apiPrefix.length) : parsed.pathname;
          nextPath = `${relPath}${parsed.search}`;
        } catch {
          break;
        }
        guard += 1;
      }
      writeApiCache(cacheKey, all);
      return all;
    } catch (error) {
      if (error?.name !== 'AbortError' && (error?.isOffline || error?.isNetworkError)) {
        const offlineCached = readApiCache(cacheKey, { allowStale: true });
        if (offlineCached !== null) {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('mit:offline-cache-used', {
              detail: { path: cacheKey, ts: readApiCacheTimestamp(cacheKey) || Date.now() },
            }));
          }
          return offlineCached;
        }
      }
      throw error;
    }
  })().finally(() => {
    if (inFlightPageFetches.get(cacheKey) === loaderPromise) {
      inFlightPageFetches.delete(cacheKey);
    }
  });

  if (!force) inFlightPageFetches.set(cacheKey, loaderPromise);
  return raceWithSignal(loaderPromise, signal);
}

export function getAttendanceBatchKey(rec) {
  return rec.batch_id != null ? `id:${rec.batch_id}` : `name:${rec.batch_name || 'Unassigned batch'}`;
}

export function getBatchObjectKey(batch) {
  return batch.id != null ? `id:${batch.id}` : `name:${batch.name || 'Unassigned batch'}`;
}

export const BATCH_STATUS_META = {
  ACTIVE: { label: 'Active', cls: 'is-ongoing', icon: '●' },
  PLANNED: { label: 'Planned', cls: 'is-planned', icon: '◷' },
  COMPLETED: { label: 'Completed', cls: 'is-completed', icon: '✓' },
  CANCELLED: { label: 'Cancelled', cls: 'is-cancelled', icon: '×' },
  CROSSES_VALIDATION: { label: 'Crosses validation date', cls: 'is-overdue', icon: '!' },
};

export function getBatchStatusMeta(status) {
  return BATCH_STATUS_META[status] || { label: status || '-', cls: 'is-planned', icon: '●' };
}

export const SESSION_STATUS_META = {
  PLANNED: { key: 'PLANNED', label: 'Planned', cls: 'is-planned', icon: '◷' },
  ONGOING: { key: 'ONGOING', label: 'Ongoing', cls: 'is-ongoing', icon: '●' },
  COMPLETED: { key: 'COMPLETED', label: 'Completed', cls: 'is-completed', icon: '✓' },
};

export const FEE_STATUS_META = {
  OPEN: { label: 'Pending', cls: 'is-planned' },
  PAID: { label: 'Paid', cls: 'is-completed' },
  WAIVED: { label: 'Waived', cls: 'is-ongoing' },
};

export function getFeeStatusMeta(status) {
  return FEE_STATUS_META[status] || FEE_STATUS_META.OPEN;
}

export function getSessionStatusMeta(session) {
  if (session?.session_status && SESSION_STATUS_META[session.session_status]) {
    return SESSION_STATUS_META[session.session_status];
  }
  const today = indiaTodayIso();
  const d = String(session?.date || '');
  if (d > today) return SESSION_STATUS_META.PLANNED;
  if (d < today) return SESSION_STATUS_META.COMPLETED;
  return SESSION_STATUS_META.ONGOING;
}

export function summarizeAttendanceStatuses(records) {
  const counts = { PRESENT: 0, ABSENT: 0, LATE: 0, LEAVE: 0 };
  for (const r of records) {
    if (counts[r.status] !== undefined) counts[r.status] += 1;
  }
  const total = records.length;
  const pct = total ? Math.round(((counts.PRESENT + counts.LATE * 0.5) / total) * 100) : 0;
  return { counts, total, pct };
}

export function formatShortSessionDate(dateIso) {
  const m = String(dateIso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dateIso || '-';
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

export function batchToneClass(counts, total) {
  if (!total) return 'att-more';
  if (counts.ABSENT > 0 && counts.PRESENT === 0 && counts.LATE === 0 && counts.LEAVE === 0) return 'att-absent';
  if (counts.PRESENT === total) return 'att-present';
  if (counts.ABSENT > 0) return 'att-absent';
  if (counts.LATE > 0) return 'att-late';
  return 'att-leave';
}

export function compactBatchStatusSummary(counts) {
  const parts = [];
  if (counts.PRESENT) parts.push(`${counts.PRESENT}P`);
  if (counts.ABSENT) parts.push(`${counts.ABSENT}A`);
  if (counts.LATE) parts.push(`${counts.LATE}L`);
  if (counts.LEAVE) parts.push(`${counts.LEAVE}LV`);
  return parts.join(' ');
}

export function AttendanceStatusControl({ record, userRole, updatingId, onUpdateStatus, compact = false, readOnly = false }) {
  const meta = ATTENDANCE_META[record.status] || { short: '?', label: record.status, cls: '' };
  const isBusy = updatingId === record.id;
  if (record.student_edit_window_status === 'UPCOMING') {
    return <span className="mod-assign-pill is-planned">◷ Planned</span>;
  }
  const canManage = !readOnly && ['ADMIN', 'STAFF', 'FACULTY'].includes(userRole);
  const canStudentToggle = !readOnly && userRole === 'STUDENT' && record.is_own && record.can_student_edit;

  if (canManage) {
    const statuses = ['PRESENT', 'ABSENT', 'LATE', 'LEAVE'];
    return (
      <div className={`att-quick-switch ${compact ? 'is-compact' : ''}`} role="group" aria-label={`Update attendance for ${record.student_name || 'student'}`}>
        {statuses.map(st => {
          const itemMeta = ATTENDANCE_META[st];
          const isActive = record.status === st;
          return (
            <button
              key={st}
              type="button"
              disabled={isBusy}
              className={`att-quick-btn ${itemMeta.cls} ${isActive ? 'is-active' : ''}`}
              title={`Mark ${itemMeta.label}`}
              aria-pressed={isActive}
              onClick={() => { if (!isActive) onUpdateStatus?.(record, st); }}
            >
              {itemMeta.short}
            </button>
          );
        })}
      </div>
    );
  }

  if (canStudentToggle) {
    return (
      <div className={`att-quick-switch ${compact ? 'is-compact' : ''}`} role="group" aria-label="Mark your live session attendance">
        {['PRESENT', 'ABSENT'].map(st => {
          const itemMeta = ATTENDANCE_META[st];
          const isActive = record.status === st;
          return (
            <button
              key={st}
              type="button"
              disabled={isBusy}
              className={`att-quick-btn ${itemMeta.cls} ${isActive ? 'is-active' : ''}`}
              title={`Mark yourself ${itemMeta.label}`}
              aria-pressed={isActive}
              onClick={() => { if (!isActive) onUpdateStatus?.(record, st); }}
            >
              {compact ? itemMeta.short : itemMeta.label}
            </button>
          );
        })}
      </div>
    );
  }

  const windowHint = userRole === 'STUDENT' && record.is_own
    ? (record.student_edit_window_status === 'UPCOMING' && record.session_starts_at
      ? `Opens ${String(record.session_starts_at).slice(0, 5)}`
      : 'Session ended')
    : '';

  return (
    <span className="d-inline-flex align-items-center gap-1 flex-wrap">
      <span
        className={`att-status-badge flex-shrink-0 ${meta.cls}`}
        title={[record.student_name, formatRecordValue('date', record.session_date), meta.label, record.session_topic, record.remarks].filter(Boolean).join(' · ')}
      >
        {meta.short} · {meta.label}
      </span>
      {windowHint && !compact && <small className="att-window-hint">{windowHint}</small>}
    </span>
  );
}

export function buildAttendanceFilterContext({
  items = [],
  batches = [],
  sessions = [],
  selectedDepartment = 'ALL',
  selectedFaculty = 'ALL',
  selectedBatch = 'ALL',
  selectedModule = 'ALL',
  selectedStudent = 'ALL',
}) {
  const batchMetaByKey = new Map();
  for (const b of batches || []) {
    batchMetaByKey.set(getBatchObjectKey(b), {
      key: getBatchObjectKey(b),
      name: b.name || `Batch #${b.id}`,
      moduleName: b.module_name || '',
      courseName: b.course_name || '',
      departmentName: b.department_name || 'Unassigned',
      facultyNames: b.faculty_names || [],
      students: b.students || [],
    });
  }
  for (const item of items || []) {
    const k = getAttendanceBatchKey(item);
    if (!batchMetaByKey.has(k)) {
      batchMetaByKey.set(k, {
        key: k,
        name: item.batch_name || 'Unassigned batch',
        moduleName: item.module_name || '',
        courseName: item.course_name || '',
        departmentName: item.department_name || 'Unassigned',
        facultyNames: [],
        students: [],
      });
    }
  }
  for (const ses of sessions || []) {
    const k = ses.batch != null ? `id:${ses.batch}` : `name:${ses.batch_name || 'Unassigned batch'}`;
    if (!batchMetaByKey.has(k)) {
      batchMetaByKey.set(k, {
        key: k,
        name: ses.batch_name || `Batch #${ses.batch}`,
        moduleName: ses.module_name || '',
        courseName: ses.course_name || '',
        departmentName: ses.department_name || 'Unassigned',
        facultyNames: ses.faculty_names || [],
        students: [],
      });
    }
  }
  const getItemDepartment = item =>
    item.department_name || batchMetaByKey.get(getAttendanceBatchKey(item))?.departmentName || 'Unassigned';
  const getItemFaculties = item =>
    batchMetaByKey.get(getAttendanceBatchKey(item))?.facultyNames || [];

  const batchOptions = Array.from(batchMetaByKey.values()).sort((a, b) => a.name.localeCompare(b.name));
  const departments = Array.from(new Set(batchOptions.map(b => b.departmentName || 'Unassigned'))).sort();
  const deptBatches = selectedDepartment === 'ALL'
    ? batchOptions
    : batchOptions.filter(b => b.departmentName === selectedDepartment);
  const faculties = Array.from(new Set(deptBatches.flatMap(b => b.facultyNames || []).filter(Boolean))).sort();
  const filteredBatchOptions = selectedFaculty === 'ALL'
    ? deptBatches
    : deptBatches.filter(b => (b.facultyNames || []).includes(selectedFaculty));
  const batchScopedItems = (items || []).filter(item => {
    if (selectedDepartment !== 'ALL' && getItemDepartment(item) !== selectedDepartment) return false;
    if (selectedFaculty !== 'ALL' && !getItemFaculties(item).includes(selectedFaculty)) return false;
    if (selectedBatch !== 'ALL' && getAttendanceBatchKey(item) !== selectedBatch) return false;
    return true;
  });
  const activeBatchesForModules = selectedBatch === 'ALL'
    ? filteredBatchOptions
    : filteredBatchOptions.filter(b => b.key === selectedBatch);
  const modules = Array.from(new Set([
    ...batchScopedItems.map(item => item.module_name),
    ...activeBatchesForModules.map(b => b.moduleName),
  ].filter(Boolean))).sort();
  const moduleScopedItems = selectedModule === 'ALL'
    ? batchScopedItems
    : batchScopedItems.filter(item => item.module_name === selectedModule);
  const students = Array.from(new Set(moduleScopedItems.map(item => item.student_name).filter(Boolean))).sort();

  const matchesMetadata = ({ deptName, facNames, bKey, modName, stuNames }) => {
    if (selectedDepartment !== 'ALL' && deptName !== selectedDepartment) return false;
    if (selectedFaculty !== 'ALL' && !(facNames || []).includes(selectedFaculty)) return false;
    if (selectedBatch !== 'ALL' && bKey !== selectedBatch) return false;
    if (selectedModule !== 'ALL' && modName !== selectedModule) return false;
    if (selectedStudent !== 'ALL' && !(stuNames || []).includes(selectedStudent)) return false;
    return true;
  };

  const filtered = (items || []).filter(item =>
    matchesMetadata({
      deptName: getItemDepartment(item),
      facNames: getItemFaculties(item),
      bKey: getAttendanceBatchKey(item),
      modName: item.module_name,
      stuNames: [item.student_name],
    })
  );

  const filteredSessions = (sessions || []).filter(ses => {
    const bKey = ses.batch != null ? `id:${ses.batch}` : `name:${ses.batch_name || 'Unassigned batch'}`;
    const meta = batchMetaByKey.get(bKey);
    return matchesMetadata({
      deptName: ses.department_name || meta?.departmentName || 'Unassigned',
      facNames: (ses.faculty_names && ses.faculty_names.length) ? ses.faculty_names : (meta?.facultyNames || []),
      bKey,
      modName: ses.module_name || meta?.moduleName || '',
      stuNames: meta?.students || [],
    });
  });

  const plannedSessions = filteredSessions.filter(ses => getSessionStatusMeta(ses).key === 'PLANNED');

  const activeFilterCount =
    (selectedDepartment !== 'ALL' ? 1 : 0) +
    (selectedFaculty !== 'ALL' ? 1 : 0) +
    (selectedBatch !== 'ALL' ? 1 : 0) +
    (selectedModule !== 'ALL' ? 1 : 0) +
    (selectedStudent !== 'ALL' ? 1 : 0);

  return {
    batchMetaByKey,
    departments,
    faculties,
    filteredBatchOptions,
    modules,
    students,
    filtered,
    filteredSessions,
    plannedSessions,
    activeFilterCount,
    getItemDepartment,
    getItemFaculties,
  };
}

export function buildFeeFilterContext({
  items = [],
  feeRecords = [],
  enrollments = [],
  batches = [],
  selectedDepartment = 'ALL',
  selectedFaculty = 'ALL',
  selectedBatch = 'ALL',
  selectedModule = 'ALL',
  selectedStudent = 'ALL',
}) {
  const batchMetaById = new Map();
  const batchMetaByKey = new Map();
  for (const b of batches || []) {
    const key = getBatchObjectKey(b);
    const meta = {
      key,
      name: b.name || `Batch #${b.id}`,
      moduleName: b.module_name || '',
      courseName: b.course_name || '',
      departmentName: b.department_name || 'Unassigned',
      facultyNames: b.faculty_names || [],
      students: b.students || [],
    };
    batchMetaByKey.set(key, meta);
    if (b.id != null) batchMetaById.set(String(b.id), meta);
  }

  const enrollmentById = new Map();
  for (const enr of enrollments || []) {
    if (enr?.id != null) enrollmentById.set(String(enr.id), enr);
  }

  const feeById = new Map();
  for (const fee of feeRecords || []) {
    if (fee?.id != null) feeById.set(String(fee.id), fee);
  }

  const enrichedItems = (items || []).map(item => {
    const parentFee = item?.fee_record != null ? (feeById.get(String(item.fee_record)) || {}) : item;
    const enr = parentFee?.enrollment != null ? enrollmentById.get(String(parentFee.enrollment)) : null;
    const departmentName = parentFee?.department_name || enr?.department_name || 'Unassigned';
    const studentName = item?.student_name || parentFee?.student_name || enr?.student_name || '';
    const courseName = item?.course_name || parentFee?.course_name || enr?.course_name || '';
    const enrModules = Array.isArray(enr?.modules) ? enr.modules : [];
    const batchKeysSet = new Set();
    const moduleNamesSet = new Set();
    const facultyNamesSet = new Set();

    for (const mod of enrModules) {
      if (mod?.module_name) moduleNamesSet.add(mod.module_name);
      if (mod?.batch != null) {
        const meta = batchMetaById.get(String(mod.batch));
        if (meta) {
          batchKeysSet.add(meta.key);
          if (meta.moduleName) moduleNamesSet.add(meta.moduleName);
          for (const fac of meta.facultyNames || []) {
            if (fac) facultyNamesSet.add(fac);
          }
        } else {
          batchKeysSet.add(`id:${mod.batch}`);
        }
      }
    }

    if (batchKeysSet.size === 0 && studentName) {
      for (const meta of batchMetaByKey.values()) {
        if ((meta.students || []).includes(studentName) && (!courseName || meta.courseName === courseName)) {
          batchKeysSet.add(meta.key);
          if (meta.moduleName) moduleNamesSet.add(meta.moduleName);
          for (const fac of meta.facultyNames || []) {
            if (fac) facultyNamesSet.add(fac);
          }
        }
      }
    }

    return {
      item,
      meta: {
        departmentName,
        facultyNames: Array.from(facultyNamesSet),
        batchKeys: Array.from(batchKeysSet),
        moduleNames: Array.from(moduleNamesSet),
        studentName,
      },
    };
  });

  const batchOptions = Array.from(batchMetaByKey.values()).sort((a, b) => a.name.localeCompare(b.name));
  const departments = Array.from(new Set([
    ...batchOptions.map(b => b.departmentName || 'Unassigned'),
    ...enrichedItems.map(entry => entry.meta.departmentName || 'Unassigned'),
  ])).sort();

  const deptBatches = selectedDepartment === 'ALL'
    ? batchOptions
    : batchOptions.filter(b => b.departmentName === selectedDepartment);
  const faculties = Array.from(new Set(deptBatches.flatMap(b => b.facultyNames || []).filter(Boolean))).sort();
  const filteredBatchOptions = selectedFaculty === 'ALL'
    ? deptBatches
    : deptBatches.filter(b => (b.facultyNames || []).includes(selectedFaculty));

  const batchScopedEntries = enrichedItems.filter(({ meta }) => {
    if (selectedDepartment !== 'ALL' && meta.departmentName !== selectedDepartment) return false;
    if (selectedFaculty !== 'ALL' && !meta.facultyNames.includes(selectedFaculty)) return false;
    if (selectedBatch !== 'ALL' && !meta.batchKeys.includes(selectedBatch)) return false;
    return true;
  });

  const activeBatchesForModules = selectedBatch === 'ALL'
    ? filteredBatchOptions
    : filteredBatchOptions.filter(b => b.key === selectedBatch);
  const batchModuleNames = activeBatchesForModules.map(b => b.moduleName).filter(Boolean);
  const modules = Array.from(new Set(
    selectedBatch !== 'ALL' || selectedFaculty !== 'ALL'
      ? (batchModuleNames.length ? batchModuleNames : batchScopedEntries.flatMap(entry => entry.meta.moduleNames))
      : [...batchModuleNames, ...batchScopedEntries.flatMap(entry => entry.meta.moduleNames)]
  )).sort();

  const moduleScopedEntries = selectedModule === 'ALL'
    ? batchScopedEntries
    : batchScopedEntries.filter(({ meta }) => meta.moduleNames.includes(selectedModule));
  const students = Array.from(new Set(moduleScopedEntries.map(({ meta }) => meta.studentName).filter(Boolean))).sort();

  const filtered = moduleScopedEntries
    .filter(({ meta }) => selectedStudent === 'ALL' || meta.studentName === selectedStudent)
    .map(({ item }) => item);

  const activeFilterCount =
    (selectedDepartment !== 'ALL' ? 1 : 0) +
    (selectedFaculty !== 'ALL' ? 1 : 0) +
    (selectedBatch !== 'ALL' ? 1 : 0) +
    (selectedModule !== 'ALL' ? 1 : 0) +
    (selectedStudent !== 'ALL' ? 1 : 0);

  return {
    departments,
    faculties,
    filteredBatchOptions,
    modules,
    students,
    filtered,
    activeFilterCount,
  };
}

export function useSubmitLock() {
  const lockRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const runLocked = useCallback(async fn => {
    if (lockRef.current) return undefined;
    lockRef.current = true;
    setSaving(true);
    try {
      return await fn();
    } finally {
      lockRef.current = false;
      setSaving(false);
    }
  }, []);
  return [saving, runLocked];
}

export function useRowActionLock() {
  const pendingRef = useRef(new Set());
  const [pendingKeys, setPendingKeys] = useState([]);
  const runKeyed = useCallback(async (key, fn) => {
    const normalized = String(key);
    if (pendingRef.current.has(normalized)) return undefined;
    pendingRef.current.add(normalized);
    setPendingKeys(Array.from(pendingRef.current));
    try {
      return await fn();
    } finally {
      pendingRef.current.delete(normalized);
      setPendingKeys(Array.from(pendingRef.current));
    }
  }, []);
  return [key => pendingKeys.includes(String(key)), runKeyed];
}

export function useDismissOnOutsideClick(ref, open, onClose, extraRef = null) {
  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = event => {
      if (event.target?.closest?.('[data-portal-dropdown="true"]')) return;
      if (ref.current?.contains(event.target) || extraRef?.current?.contains(event.target)) return;
      onClose();
    };
    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, ref, extraRef, onClose]);
}

function getFloatingViewportBounds(trigger) {
  const rect = trigger.getBoundingClientRect();
  const inModal = Boolean(trigger.closest('.modal-backdrop-custom, .crop-modal-backdrop, .camera-modal-backdrop'));
  const visualViewport = typeof window !== 'undefined' ? window.visualViewport : null;
  const visualH = visualViewport?.height || window.innerHeight;
  const viewportH = Math.min(window.innerHeight, visualH);
  const viewportW = document.documentElement?.clientWidth || window.innerWidth;
  const sideMargin = viewportW < 380 ? 10 : 12;
  const topbarRect = inModal ? null : document.querySelector('.topbar')?.getBoundingClientRect();
  const topFloor = topbarRect ? Math.max(12, Math.round(topbarRect.bottom) + 6) : 12;
  const bottomNavRect = inModal ? null : document.querySelector('.mobile-bottom-nav')?.getBoundingClientRect();
  const bottomNavVisible = Boolean(bottomNavRect && bottomNavRect.height > 0 && bottomNavRect.top < viewportH);
  const bottomInset = bottomNavVisible
    ? Math.max(12, Math.round(window.innerHeight - bottomNavRect.top) + 12)
    : 12;
  const bottomCeiling = Math.max(topFloor + 96, viewportH - bottomInset);
  return { rect, inModal, viewportH, viewportW, sideMargin, topFloor, bottomInset, bottomCeiling };
}

function useFloatingPosition(open, getTrigger, floatingRef, computeStyle) {
  const [style, setStyle] = useState(null);

  useLayoutEffect(() => {
    if (!open || typeof window === 'undefined') {
      setStyle(null);
      return undefined;
    }

    const updatePosition = () => {
      const trigger = getTrigger();
      if (!trigger) return;
      const bounds = getFloatingViewportBounds(trigger);
      const nextStyle = computeStyle(bounds, trigger, floatingRef.current);
      setStyle(prev => (
        prev
        && prev.top === nextStyle.top
        && prev.bottom === nextStyle.bottom
        && prev.left === nextStyle.left
        && prev.width === nextStyle.width
        && prev.maxHeight === nextStyle.maxHeight
        && prev.zIndex === nextStyle.zIndex
        && prev.transformOrigin === nextStyle.transformOrigin
          ? prev
          : nextStyle
      ));
    };

    updatePosition();
    const rafId = requestAnimationFrame(updatePosition);
    const schedulePosition = rafSchedule(updatePosition);
    const handleScroll = event => {
      if (floatingRef.current && floatingRef.current.contains(event.target)) return;
      schedulePosition();
    };
    window.addEventListener('resize', schedulePosition, { passive: true });
    window.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    window.visualViewport?.addEventListener('resize', schedulePosition, { passive: true });
    window.visualViewport?.addEventListener('scroll', schedulePosition, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      schedulePosition.cancel();
      window.removeEventListener('resize', schedulePosition);
      window.removeEventListener('scroll', handleScroll, { capture: true });
      window.visualViewport?.removeEventListener('resize', schedulePosition);
      window.visualViewport?.removeEventListener('scroll', schedulePosition);
    };
  }, [open]);

  return style;
}

export function FloatingPopover({
  open,
  anchorRef,
  onClose,
  className = '',
  ariaLabel,
  width = 300,
  children,
}) {
  const popoverRef = useRef(null);
  useDismissOnOutsideClick(anchorRef, open, onClose, popoverRef);

  const popoverStyle = useFloatingPosition(
    open,
    () => anchorRef.current?.querySelector('button, [aria-expanded]') || anchorRef.current,
    popoverRef,
    (bounds, _trigger, popNode) => {
      const sideMargin = bounds.sideMargin ?? 12;
      const maxAllowedW = Math.max(200, bounds.viewportW - sideMargin * 2);
      const popWidth = Math.min(width, maxAllowedW);
      const left = Math.max(sideMargin, Math.min(Math.round(bounds.rect.right - popWidth), bounds.viewportW - popWidth - sideMargin));
      const spaceBelow = bounds.bottomCeiling - bounds.rect.bottom - 8;
      const spaceAbove = bounds.rect.top - bounds.topFloor - 8;
      const measuredHeight = popNode?.scrollHeight || 0;
      const neededHeight = measuredHeight > 0 ? Math.min(measuredHeight + 6, 320) : 240;
      const placeAbove = spaceBelow < neededHeight && spaceAbove > spaceBelow;
      const availableHeight = placeAbove ? spaceAbove : spaceBelow;
      const maxHeight = Math.min(620, Math.max(110, Math.floor(availableHeight)));
      const anchorOnLeft = left >= bounds.rect.left - 2;
      return {
        position: 'fixed',
        boxSizing: 'border-box',
        top: placeAbove ? 'auto' : Math.max(bounds.topFloor, Math.round(bounds.rect.bottom + 8)),
        bottom: placeAbove ? Math.max(bounds.bottomInset, Math.round(bounds.viewportH - bounds.rect.top + 8)) : 'auto',
        left,
        right: 'auto',
        width: popWidth,
        maxWidth: maxAllowedW,
        maxHeight,
        zIndex: bounds.inModal ? 1250 : 1065,
        margin: 0,
        transformOrigin: `${placeAbove ? 'bottom' : 'top'} ${anchorOnLeft ? 'left' : 'right'}`,
      };
    },
  );

  if (!open) return null;
  const node = (
    <div
      ref={popoverRef}
      data-floating-popover="true"
      className={`ses-filter-popover is-portal ${className}`.trim()}
      style={popoverStyle || { visibility: 'hidden' }}
      role="region"
      aria-label={ariaLabel}
    >
      {children}
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
}

export function AttendanceFilterControl({
  ariaLabel,
  title,
  departments,
  faculties,
  filteredBatchOptions,
  modules,
  students,
  selectedDepartment,
  setSelectedDepartment,
  selectedFaculty,
  setSelectedFaculty,
  selectedBatch,
  setSelectedBatch,
  selectedModule,
  setSelectedModule,
  selectedStudent,
  setSelectedStudent,
  activeFilterCount,
}) {
  const [filterOpen, setFilterOpen] = useState(false);
  const filterWrapRef = useRef(null);

  return (
    <div className="ses-filter-wrap" ref={filterWrapRef}>
      <button
        type="button"
        className={`btn btn-sm ${activeFilterCount ? 'btn-outline-primary' : 'btn-outline-secondary'} button-icon`}
        aria-expanded={filterOpen}
        onClick={() => setFilterOpen(open => !open)}
      >
        <AppIcon name="filter" size={14} />
        Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
      </button>
      <FloatingPopover
        open={filterOpen}
        anchorRef={filterWrapRef}
        onClose={() => setFilterOpen(false)}
        ariaLabel={ariaLabel}
        width={300}
      >
          <div className="d-flex align-items-center justify-content-between mb-2">
            <strong style={{ fontSize: 13 }}>{title}</strong>
            {activeFilterCount > 0 && (
              <button
                type="button"
                className="btn btn-link btn-sm p-0 text-decoration-none"
                onClick={() => {
                  setSelectedDepartment('ALL');
                  setSelectedFaculty('ALL');
                  setSelectedBatch('ALL');
                  setSelectedModule('ALL');
                  setSelectedStudent('ALL');
                }}
              >
                Reset
              </button>
            )}
          </div>
          {departments.length > 0 && (
            <div className="mb-2">
              <label className="form-label mb-1">Department</label>
              <ThemedSelect className="form-select form-select-sm" aria-label="Filter by department" value={selectedDepartment} onChange={e => setSelectedDepartment(e.target.value)}>
                <option value="ALL">All departments ({departments.length})</option>
                {departments.map(name => <option key={name} value={name}>{name}</option>)}
              </ThemedSelect>
            </div>
          )}
          {faculties.length > 0 && (
            <div className="mb-2">
              <label className="form-label mb-1">Faculty</label>
              <ThemedSelect className="form-select form-select-sm" aria-label="Filter by faculty" value={selectedFaculty} onChange={e => setSelectedFaculty(e.target.value)}>
                <option value="ALL">All faculty ({faculties.length})</option>
                {faculties.map(name => <option key={name} value={name}>{name}</option>)}
              </ThemedSelect>
            </div>
          )}
          {filteredBatchOptions.length > 0 && (
            <div className="mb-2">
              <label className="form-label mb-1">Batch</label>
              <ThemedSelect className="form-select form-select-sm" aria-label="Filter by batch" value={selectedBatch} onChange={e => setSelectedBatch(e.target.value)}>
                <option value="ALL">All batches ({filteredBatchOptions.length})</option>
                {filteredBatchOptions.map(b => <option key={b.key} value={b.key}>{b.name}</option>)}
              </ThemedSelect>
            </div>
          )}
          {modules.length > 0 && (
            <div className={students.length > 0 ? 'mb-2' : undefined}>
              <label className="form-label mb-1">Module</label>
              <ThemedSelect className="form-select form-select-sm" aria-label="Filter by module" value={selectedModule} onChange={e => setSelectedModule(e.target.value)}>
                <option value="ALL">All modules ({modules.length})</option>
                {modules.map(name => <option key={name} value={name}>{name}</option>)}
              </ThemedSelect>
            </div>
          )}
          {students.length > 0 && (
            <div>
              <label className="form-label mb-1">Student</label>
              <ThemedSelect className="form-select form-select-sm" aria-label="Filter by student" value={selectedStudent} onChange={e => setSelectedStudent(e.target.value)}>
                <option value="ALL">All students ({students.length})</option>
                {students.map(name => <option key={name} value={name}>{name}</option>)}
              </ThemedSelect>
            </div>
          )}
      </FloatingPopover>
    </div>
  );
}

/** Converts a YYYY-MM-DD date or ISO timestamp to IST YYYY-MM-DD. */
export function toIstDateIso(value) {
  if (!value) return '';
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) {
    const prefix = raw.slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(prefix) ? prefix : '';
  }
  return dt.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

/** Returns true when at least one normalized YYYY-MM-DD string satisfies the date filter. */
export function matchesDateFilter(dateStrings, filter) {
  if (!filter || filter.mode === 'ALL') return true;
  const list = Array.isArray(dateStrings) ? dateStrings.filter(Boolean) : [];
  if (list.length === 0) return false;
  if (filter.mode === 'YEAR') {
    const prefix = `${filter.year}-`;
    return list.some(d => d.startsWith(prefix));
  }
  if (filter.mode === 'MONTH') {
    const prefix = `${filter.year}-${String(filter.month).padStart(2, '0')}`;
    return list.some(d => d.startsWith(prefix));
  }
  if (filter.mode === 'DAY' && filter.date) {
    return list.some(d => d === filter.date);
  }
  return true;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Shared date filter popover supporting All dates, Yearly, Monthly, and Daily selection. */
export function CalendarDateFilter({ value, onChange, dates = [], ariaLabel = 'Filter by date' }) {
  const todayIso = useTodayIso();
  const [todayYear, todayMonth] = todayIso.split('-').map(Number);
  const filter = value || { mode: 'ALL', year: todayYear, month: todayMonth, date: '' };
  const [open, setOpen] = useState(false);
  const [panelView, setPanelView] = useState(() => (filter.mode === 'ALL' ? 'DAY' : filter.mode));
  const [cursor, setCursor] = useState(() => ({ year: filter.year || todayYear, month: filter.month || todayMonth }));
  const wrapRef = useRef(null);

  const dayCounts = {};
  const monthCounts = {};
  const yearCounts = {};
  const yearsSet = new Set([todayYear, cursor.year]);
  for (const raw of dates || []) {
    const d = toIstDateIso(raw);
    if (!d) continue;
    dayCounts[d] = (dayCounts[d] || 0) + 1;
    const ym = d.slice(0, 7);
    monthCounts[ym] = (monthCounts[ym] || 0) + 1;
    const y = Number(d.slice(0, 4));
    if (Number.isFinite(y)) {
      yearCounts[y] = (yearCounts[y] || 0) + 1;
      yearsSet.add(y);
    }
  }
  const minYear = Math.min(...yearsSet, todayYear - 2);
  const maxYear = Math.max(...yearsSet, todayYear + 1);
  const yearOptions = [];
  for (let y = minYear; y <= maxYear; y++) yearOptions.push(y);

  function handleToggle() {
    setOpen(curr => {
      const next = !curr;
      if (next) {
        setPanelView(filter.mode === 'ALL' ? 'DAY' : filter.mode);
        setCursor({ year: filter.year || todayYear, month: filter.month || todayMonth });
      }
      return next;
    });
  }

  function shiftMonth(delta) {
    const next = new Date(cursor.year, cursor.month - 1 + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() + 1 });
  }

  const buttonLabel = filter.mode === 'DAY' && filter.date
    ? formatShortSessionDate(filter.date)
    : filter.mode === 'MONTH'
      ? `${SHORT_MONTHS[(filter.month || 1) - 1]} ${filter.year}`
      : filter.mode === 'YEAR'
        ? `Year ${filter.year}`
        : 'All dates';

  const calendarTitle = new Date(cursor.year, cursor.month - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  const firstWeekday = new Date(cursor.year, cursor.month - 1, 1).getDay();
  const daysInMonth = new Date(cursor.year, cursor.month, 0).getDate();
  const calCells = [];
  for (let i = 0; i < firstWeekday; i++) calCells.push(null);
  for (let day = 1; day <= daysInMonth; day++) calCells.push(day);
  while (calCells.length % 7 !== 0) calCells.push(null);

  return (
    <div className="ses-filter-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`btn btn-sm ${filter.mode !== 'ALL' ? 'btn-outline-primary' : 'btn-outline-secondary'} button-icon`}
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={handleToggle}
      >
        <AppIcon name="calendar" size={14} />
        {buttonLabel}
      </button>
      <FloatingPopover
        open={open}
        anchorRef={wrapRef}
        onClose={() => setOpen(false)}
        className="ses-cal-popover"
        ariaLabel={ariaLabel}
        width={308}
      >
          <div className="d-flex align-items-center justify-content-between mb-2">
            <strong style={{ fontSize: 13 }}>Date filter</strong>
            {filter.mode !== 'ALL' && (
              <button
                type="button"
                className="btn btn-link btn-sm p-0 text-decoration-none"
                onClick={() => {
                  onChange({ mode: 'ALL', year: todayYear, month: todayMonth, date: '' });
                  setOpen(false);
                }}
              >
                Clear
              </button>
            )}
          </div>

          <div className="ses-cal-mode-row mb-2" role="group" aria-label="Date granularity">
            <button
              type="button"
              className={`btn btn-sm ${filter.mode === 'ALL' ? 'btn-primary' : 'btn-outline-secondary'}`}
              onClick={() => {
                onChange({ mode: 'ALL', year: todayYear, month: todayMonth, date: '' });
                setOpen(false);
              }}
            >
              All
            </button>
            <button
              type="button"
              className={`btn btn-sm ${panelView === 'YEAR' ? 'btn-primary' : 'btn-outline-secondary'}`}
              onClick={() => setPanelView('YEAR')}
            >
              Yearly
            </button>
            <button
              type="button"
              className={`btn btn-sm ${panelView === 'MONTH' ? 'btn-primary' : 'btn-outline-secondary'}`}
              onClick={() => setPanelView('MONTH')}
            >
              Monthly
            </button>
            <button
              type="button"
              className={`btn btn-sm ${panelView === 'DAY' ? 'btn-primary' : 'btn-outline-secondary'}`}
              onClick={() => setPanelView('DAY')}
            >
              Daily
            </button>
          </div>

          {panelView === 'YEAR' && (
            <div className="ses-cal-years" role="grid" aria-label="Select year">
              {yearOptions.map(year => {
                const count = yearCounts[year] || 0;
                const isSelected = filter.mode === 'YEAR' && Number(filter.year) === year;
                const isCurrent = year === todayYear;
                return (
                  <button
                    key={year}
                    type="button"
                    className={`ses-cal-tile ${isSelected ? 'is-selected' : ''} ${isCurrent ? 'is-today' : ''} ${count > 0 ? 'has-sessions' : ''}`}
                    onClick={() => {
                      setCursor(curr => ({ ...curr, year }));
                      onChange({ mode: 'YEAR', year, month: cursor.month, date: '' });
                      setOpen(false);
                    }}
                  >
                    <span>{year}</span>
                    {count > 0 && <i className="ses-cal-dot" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          )}

          {panelView === 'MONTH' && (
            <>
              <div className="ses-cal-head">
                <button type="button" className="btn btn-sm btn-outline-secondary ses-cal-nav" aria-label="Previous year" onClick={() => setCursor(curr => ({ ...curr, year: curr.year - 1 }))}>&lsaquo;</button>
                <strong>{cursor.year}</strong>
                <button type="button" className="btn btn-sm btn-outline-secondary ses-cal-nav" aria-label="Next year" onClick={() => setCursor(curr => ({ ...curr, year: curr.year + 1 }))}>&rsaquo;</button>
              </div>
              <div className="ses-cal-months" role="grid" aria-label={`Select month in ${cursor.year}`}>
                {SHORT_MONTHS.map((lbl, idx) => {
                  const m = idx + 1;
                  const ym = `${cursor.year}-${String(m).padStart(2, '0')}`;
                  const count = monthCounts[ym] || 0;
                  const isSelected = filter.mode === 'MONTH' && Number(filter.year) === cursor.year && Number(filter.month) === m;
                  const isCurrent = cursor.year === todayYear && m === todayMonth;
                  return (
                    <button
                      key={ym}
                      type="button"
                      className={`ses-cal-tile ${isSelected ? 'is-selected' : ''} ${isCurrent ? 'is-today' : ''} ${count > 0 ? 'has-sessions' : ''}`}
                      onClick={() => {
                        setCursor({ year: cursor.year, month: m });
                        onChange({ mode: 'MONTH', year: cursor.year, month: m, date: '' });
                        setOpen(false);
                      }}
                    >
                      <span>{lbl}</span>
                      {count > 0 && <i className="ses-cal-dot" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {panelView === 'DAY' && (
            <>
              <div className="d-flex justify-content-end mb-2">
                <button
                  type="button"
                  className={`btn btn-sm ${filter.mode === 'DAY' && filter.date === todayIso ? 'btn-primary' : 'btn-outline-secondary'}`}
                  onClick={() => {
                    setCursor({ year: todayYear, month: todayMonth });
                    onChange({ mode: 'DAY', year: todayYear, month: todayMonth, date: todayIso });
                    setOpen(false);
                  }}
                >
                  Today
                </button>
              </div>
              <div className="ses-cal-head">
                <button type="button" className="btn btn-sm btn-outline-secondary ses-cal-nav" aria-label="Previous month" onClick={() => shiftMonth(-1)}>&lsaquo;</button>
                <strong>{calendarTitle}</strong>
                <button type="button" className="btn btn-sm btn-outline-secondary ses-cal-nav" aria-label="Next month" onClick={() => shiftMonth(1)}>&rsaquo;</button>
              </div>
              <div className="ses-cal-grid" role="grid" aria-label={`Select date (${calendarTitle})`}>
                {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(lbl => (
                  <span key={lbl} className="ses-cal-weekday">{lbl}</span>
                ))}
                {calCells.map((day, idx) => {
                  if (!day) return <span key={`pad-${idx}`} className="ses-cal-pad" aria-hidden="true" />;
                  const dateIso = `${cursor.year}-${String(cursor.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                  const dayCount = dayCounts[dateIso] || 0;
                  const isSelected = filter.mode === 'DAY' && filter.date === dateIso;
                  const isToday = dateIso === todayIso;
                  return (
                    <button
                      key={dateIso}
                      type="button"
                      className={`ses-cal-day ${isSelected ? 'is-selected' : ''} ${isToday ? 'is-today' : ''} ${dayCount > 0 ? 'has-sessions' : ''}`}
                      onClick={() => {
                        onChange({ mode: 'DAY', year: cursor.year, month: cursor.month, date: dateIso });
                        setOpen(false);
                      }}
                      title={dayCount ? `${dayCount} record${dayCount === 1 ? '' : 's'} on ${formatShortSessionDate(dateIso)}` : formatShortSessionDate(dateIso)}
                    >
                      <span>{day}</span>
                      {dayCount > 0 && <i className="ses-cal-dot" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </>
          )}
      </FloatingPopover>
    </div>
  );
}


const MODAL_OVERLAY_SELECTOR = '.modal-backdrop-custom, .crop-modal-backdrop, .camera-modal-backdrop, .offline-gate, .app-lock-backdrop';

function getFocusableElements(container) {
  if (!container) return [];
  const candidates = container.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  );
  return Array.from(candidates).filter(el => {
    if (el.closest('.form-dropdown-native')) return false;
    const style = typeof window !== 'undefined' ? window.getComputedStyle(el) : null;
    if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
    return true;
  });
}

export function useDialogFocusTrap(containerRef, active, onEscape) {
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  useEffect(() => {
    if (!active || typeof document === 'undefined') return undefined;
    const container = containerRef.current;
    if (!container) return undefined;

    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialogNode = container.querySelector('[role="dialog"], [role="alertdialog"]') || container.firstElementChild || container;

    if (!container.contains(document.activeElement)) {
      const focusable = getFocusableElements(container);
      const initialTarget = focusable[0] || dialogNode;
      if (initialTarget === dialogNode && !dialogNode.hasAttribute('tabindex')) {
        dialogNode.setAttribute('tabindex', '-1');
      }
      requestAnimationFrame(() => {
        if (container.isConnected && !container.contains(document.activeElement)) {
          initialTarget?.focus?.({ preventScroll: true });
        }
      });
    }

    const handleKeyDown = event => {
      if (event.key !== 'Escape' && event.key !== 'Tab') return;
      const overlays = Array.from(document.querySelectorAll(MODAL_OVERLAY_SELECTOR));
      if (overlays.length && overlays[overlays.length - 1] !== container) return;

      if (event.key === 'Escape') {
        if (event.defaultPrevented || !onEscapeRef.current) return;
        event.preventDefault();
        onEscapeRef.current();
        return;
      }

      const focusable = getFocusableElements(container);
      if (focusable.length === 0) {
        event.preventDefault();
        dialogNode?.focus?.();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey) {
        if (document.activeElement === first || !container.contains(document.activeElement)) {
          event.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !container.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused && previouslyFocused.isConnected && typeof previouslyFocused.focus === 'function') {
        const remaining = document.querySelectorAll(MODAL_OVERLAY_SELECTOR);
        if (remaining.length === 0) {
          requestAnimationFrame(() => previouslyFocused.focus({ preventScroll: true }));
        }
      }
    };
  }, [active, containerRef]);
}

export function SwipeModalBackdrop({ className = 'modal-backdrop-custom', variant = 'modal', role, onClose, children }) {
  const backdropRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const resolvedClassName = `${className}${variant === 'drawer' ? ' is-drawer' : ''}`;

  useDialogFocusTrap(backdropRef, true, () => closeRef.current?.());

  useEffect(() => {
    const backdrop = backdropRef.current;
    const sheet = backdrop?.firstElementChild;
    if (!backdrop || !sheet) return undefined;

    let dragging = false;
    let lockedAxis = '';
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let currentDy = 0;
    let pointerId = null;
    let closeTimer = null;

    const isMobileSheet = () => typeof window !== 'undefined' && window.innerWidth <= 768;
    const isTopGrabZone = clientY => {
      const rect = sheet.getBoundingClientRect();
      return (clientY - rect.top) <= 52;
    };
    const isInteractiveTarget = (target, inTopZone) => {
      if (!target || typeof target.closest !== 'function') return false;
      if (target.closest('.crop-frame, .form-dropdown-menu, input, textarea, select, option')) return true;
      if (!inTopZone && target.closest('button, a, label')) return true;
      return false;
    };

    const resetStyles = animate => {
      sheet.style.willChange = '';
      if (animate) {
        sheet.style.transition = 'transform .24s cubic-bezier(.22,1,.36,1)';
        backdrop.style.transition = 'opacity .2s ease';
      } else {
        sheet.style.transition = '';
        backdrop.style.transition = '';
      }
      sheet.style.transform = '';
      backdrop.style.opacity = '';
      if (animate) {
        setTimeout(() => {
          sheet.style.transition = '';
          backdrop.style.transition = '';
        }, 250);
      }
    };

    const beginDrag = (x, y, target, pId = null) => {
      if (!isMobileSheet() || target === backdrop) return;
      const topZone = isTopGrabZone(y);
      if (isInteractiveTarget(target, topZone)) return;
      if (!topZone && sheet.scrollTop > 2) return;
      dragging = true;
      lockedAxis = topZone ? 'y' : '';
      startX = x;
      startY = y;
      startTime = Date.now();
      currentDy = 0;
      pointerId = pId;
    };

    const updateDrag = (x, y, prevent) => {
      if (!dragging) return;
      const dx = x - startX;
      const dy = y - startY;
      if (!lockedAxis) {
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
          dragging = false;
          return;
        }
        if (dy > 6 && (sheet.scrollTop <= 1 || isTopGrabZone(startY))) {
          lockedAxis = 'y';
        } else if (dy < -4) {
          dragging = false;
          return;
        } else {
          return;
        }
      }
      const clampedDy = Math.max(0, dy);
      currentDy = clampedDy;
      if (clampedDy > 0 && prevent) prevent();
      scheduleDragPaint(clampedDy);
    };

    const scheduleDragPaint = rafSchedule(clampedDy => {
      if (!dragging) return;
      sheet.style.willChange = 'transform';
      sheet.style.transition = 'none';
      backdrop.style.transition = 'none';
      sheet.style.transform = `translateY(${clampedDy}px)`;
      backdrop.style.opacity = String(Math.max(0.25, 1 - clampedDy / 360));
    });

    const finishDrag = () => {
      if (!dragging) return;
      dragging = false;
      scheduleDragPaint.cancel();
      const elapsed = Math.max(16, Date.now() - startTime);
      const velocity = currentDy / elapsed;
      const shouldDismiss = lockedAxis === 'y' && (currentDy >= 90 || (currentDy >= 36 && velocity >= 0.42));
      lockedAxis = '';
      pointerId = null;

      if (shouldDismiss) {
        sheet.style.transition = 'transform .2s cubic-bezier(.32,.72,0,1)';
        backdrop.style.transition = 'opacity .2s ease';
        sheet.style.transform = 'translateY(105%)';
        backdrop.style.opacity = '0';
        closeTimer = setTimeout(() => closeRef.current?.(), 185);
      } else if (currentDy > 0) {
        resetStyles(true);
      } else {
        resetStyles(false);
      }
      currentDy = 0;
    };

    const onTouchStart = e => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      beginDrag(t.clientX, t.clientY, e.target, null);
    };
    const onTouchMove = e => {
      if (!dragging || e.touches.length !== 1) return;
      const t = e.touches[0];
      updateDrag(t.clientX, t.clientY, () => { if (e.cancelable) e.preventDefault(); });
    };
    const onTouchEnd = () => finishDrag();

    const onPointerDown = e => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      beginDrag(e.clientX, e.clientY, e.target, e.pointerId);
    };
    const onPointerMove = e => {
      if (e.pointerType === 'touch' || !dragging || (pointerId !== null && e.pointerId !== pointerId)) return;
      updateDrag(e.clientX, e.clientY, null);
    };
    const onPointerUp = e => {
      if (e.pointerType === 'touch') return;
      finishDrag();
    };

    sheet.addEventListener('touchstart', onTouchStart, { passive: true });
    sheet.addEventListener('touchmove', onTouchMove, { passive: false });
    sheet.addEventListener('touchend', onTouchEnd, { passive: true });
    sheet.addEventListener('touchcancel', onTouchEnd, { passive: true });
    sheet.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    return () => {
      clearTimeout(closeTimer);
      scheduleDragPaint.cancel();
      sheet.removeEventListener('touchstart', onTouchStart);
      sheet.removeEventListener('touchmove', onTouchMove);
      sheet.removeEventListener('touchend', onTouchEnd);
      sheet.removeEventListener('touchcancel', onTouchEnd);
      sheet.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, []);

  return (
    <div
      ref={backdropRef}
      className={resolvedClassName}
      role={role}
      onMouseDown={e => { if (e.target === e.currentTarget) onClose?.(); }}
    >
      {children}
    </div>
  );
}

export function ToastNotification({ toast, onDismiss }) {
  if (!toast) return null;
  return <div className="toast-viewport" aria-live={toast.type === 'error' ? 'assertive' : 'polite'}>
    <section className={`app-toast app-toast-${toast.type}`} role={toast.type === 'error' ? 'alert' : 'status'}>
      <span className="app-toast-icon" aria-hidden="true"><AppIcon name={toast.type === 'error' ? 'alertCircle' : 'checkCircle'} size={15} /></span>
      <div className="app-toast-copy"><strong>{toast.title}</strong><p>{toast.message}</p></div>
      <button type="button" className="app-toast-close" aria-label="Dismiss notification" onClick={onDismiss}><AppIcon name="close" size={14} /></button>
    </section>
  </div>;
}

export function PwaBanners({ pwa }) {
  if (!pwa.isOffline && !pwa.needRefresh && !pwa.showIosGuide) return null;
  const savedLabel = pwa.offlineSnapshotAt
    ? new Date(pwa.offlineSnapshotAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    : '';
  return <div className="pwa-banner-stack">
    {pwa.isOffline && (
      <div className="pwa-banner pwa-banner-offline" role="status">
        <span className="pwa-banner-copy">
          <AppIcon name="wifiOff" size={15} />
          <strong>Offline (read-only)</strong>
          <span>{savedLabel ? `Viewing saved data (${savedLabel}). Editing resumes online.` : 'Turn on Wi-Fi or mobile data to save or refresh.'}</span>
        </span>
        <span className="pwa-banner-actions">
          <button type="button" className="btn btn-sm btn-primary" onClick={() => pwa.retryConnection()} disabled={pwa.checkingConnection}>
            {pwa.checkingConnection ? 'Checking...' : 'Retry'}
          </button>
        </span>
      </div>
    )}
    {pwa.needRefresh && (
      <div className="pwa-banner pwa-banner-update" role="status">
        <span className="pwa-banner-copy"><AppIcon name="refresh" size={15} /><strong>App update ready</strong><span>Reload to get the latest MIT-ERP features.</span></span>
        <span className="pwa-banner-actions">
          <button type="button" className="btn btn-sm btn-primary" onClick={() => pwa.applyUpdate()}>Update</button>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => pwa.setNeedRefresh(false)}>Later</button>
        </span>
      </div>
    )}
    {pwa.showIosGuide && !pwa.isStandalone && (
      <div className="pwa-banner pwa-banner-ios" role="status">
        <span className="pwa-banner-copy"><AppIcon name="download" size={15} /><strong>Install on iPhone / iPad</strong><span>Tap Safari’s Share button, then choose <em>Add to Home Screen</em>.</span></span>
        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => pwa.setShowIosGuide(false)}>Got it</button>
      </div>
    )}
  </div>;
}

export function useFloatingMenuStyle(open, triggerRef, menuRef) {
  return useFloatingPosition(open, () => triggerRef.current, menuRef, (bounds, trigger, menuNode) => {
    const sideMargin = bounds.sideMargin ?? 12;
    const maxAllowedW = Math.max(180, bounds.viewportW - sideMargin * 2);
    const spaceBelow = bounds.bottomCeiling - bounds.rect.bottom - 6;
    const spaceAbove = bounds.rect.top - bounds.topFloor - 6;
    const measuredMenuHeight = menuNode?.scrollHeight || 0;
    const neededHeight = measuredMenuHeight > 0 ? Math.min(measuredMenuHeight + 6, 180) : 110;
    const placeAbove = spaceBelow < neededHeight && spaceAbove > spaceBelow;
    const availableHeight = placeAbove ? spaceAbove : spaceBelow;
    const maxHeight = Math.min(340, Math.max(72, Math.floor(availableHeight)));
    const menuWidth = Math.min(Math.max(bounds.rect.width, 180), maxAllowedW);
    const left = Math.max(sideMargin, Math.min(Math.round(bounds.rect.left), bounds.viewportW - menuWidth - sideMargin));
    const inPopover = Boolean(trigger.closest('[data-floating-popover="true"]'));
    return {
      position: 'fixed',
      boxSizing: 'border-box',
      top: placeAbove ? 'auto' : Math.max(bounds.topFloor, Math.round(bounds.rect.bottom + 6)),
      bottom: placeAbove ? Math.max(bounds.bottomInset, Math.round(bounds.viewportH - bounds.rect.top + 6)) : 'auto',
      left,
      right: 'auto',
      width: menuWidth,
      minWidth: menuWidth,
      maxWidth: maxAllowedW,
      maxHeight,
      zIndex: bounds.inModal ? 1290 : inPopover ? 1075 : 1068,
      margin: 0,
      transformOrigin: placeAbove ? 'bottom left' : 'top left',
    };
  });
}

export function ThemedSelect({ id, name, className = '', 'aria-label': ariaLabel, value, defaultValue, onChange, required = false, multiple = false, disabled = false, children }) {
  const [open, setOpen] = useState(false);
  const [localValue, setLocalValue] = useState(() => multiple ? (Array.isArray(defaultValue) ? defaultValue.map(String) : []) : String(defaultValue ?? ''));
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const menuStyle = useFloatingMenuStyle(open, triggerRef, menuRef);
  const options = React.Children.toArray(children).filter(option => React.isValidElement(option) && option.type === 'option');
  const rawValue = value === undefined ? localValue : value;
  const selectedValues = multiple
    ? (Array.isArray(rawValue) ? rawValue : rawValue == null || rawValue === '' ? [] : [rawValue]).map(String)
    : [String(rawValue ?? '')];
  const selectedOptions = options.filter(option => selectedValues.includes(String(option.props.value ?? '')));
  const hasSelection = multiple ? selectedValues.length > 0 : selectedValues[0] !== '';
  const placeholderOption = options.find(option => option.props.disabled && String(option.props.value ?? '') === '');
  const labels = (multiple ? selectedOptions : selectedOptions.slice(0, 1)).map(option => option.props.children);
  const triggerText = multiple
    ? (labels.length ? labels.length > 2 ? `${labels.slice(0, 2).join(', ')} +${labels.length - 2}` : labels.join(', ') : 'Choose one or more')
    : (labels[0] ?? placeholderOption?.props.children ?? 'Select an option');
  const isCompact = /\bform-select-sm\b/.test(className);
  const accessibleLabel = ariaLabel || placeholderOption?.props.children || name || 'Select an option';

  useEffect(() => {
    if (!open) return undefined;
    const handleOutsideMouseDown = event => {
      if (wrapperRef.current?.contains(event.target) || menuRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const handleEscape = event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleOutsideMouseDown);
    window.addEventListener('keydown', handleEscape, true);
    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown);
      window.removeEventListener('keydown', handleEscape, true);
    };
  }, [open]);

  function changeSelection(optionValue) {
    if (multiple) {
      const next = selectedValues.includes(optionValue)
        ? selectedValues.filter(selected => selected !== optionValue)
        : [...selectedValues, optionValue];
      if (value === undefined) setLocalValue(next);
      onChange?.({ target: { name, value: next, selectedOptions: next.map(val => ({ value: val })) } });
      return;
    }
    if (value === undefined) setLocalValue(optionValue);
    onChange?.({ target: { name, value: optionValue } });
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape' && open) {
      event.stopPropagation();
      setOpen(false);
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setOpen(true);
    }
  }

  const menuNode = open ? (
    <div
      ref={menuRef}
      data-portal-dropdown="true"
      className="department-dropdown form-dropdown-menu is-portal"
      style={menuStyle || { visibility: 'hidden' }}
      role="listbox"
      aria-label={accessibleLabel}
      aria-multiselectable={multiple || undefined}
    >
      {options.map((option, index) => {
        const optionValue = String(option.props.value ?? '');
        const isSelected = selectedValues.includes(optionValue);
        return <button
          key={option.key ?? `${optionValue}-${index}`}
          type="button"
          role="option"
          aria-selected={isSelected}
          className={isSelected ? 'active' : ''}
          disabled={option.props.disabled}
          onClick={() => changeSelection(optionValue)}
        >{option.props.children}</button>;
      })}
    </div>
  ) : null;

  return <div
    ref={wrapperRef}
    className="form-dropdown"
    data-form-dropdown="true"
    data-required={required ? 'true' : 'false'}
    data-selected={hasSelection ? 'true' : 'false'}
    data-field-label={accessibleLabel}
    onBlur={event => {
      if (wrapperRef.current?.contains(event.relatedTarget) || menuRef.current?.contains(event.relatedTarget)) return;
      setOpen(false);
    }}
  >
    {name && <select className="form-dropdown-native" name={name} multiple={multiple} value={multiple ? selectedValues : selectedValues[0]} onChange={() => {}} aria-hidden="true" tabIndex={-1}>{options}</select>}
    <button
      ref={triggerRef}
      id={id}
      type="button"
      className={`form-select ${isCompact ? 'form-select-sm' : ''} form-dropdown-trigger ${hasSelection ? '' : 'placeholder'}`.trim()}
      aria-label={accessibleLabel}
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-required={required}
      aria-invalid={required && !hasSelection}
      aria-multiselectable={multiple || undefined}
      disabled={disabled}
      onClick={() => setOpen(current => !current)}
      onKeyDown={handleKeyDown}
    >
      <span className="form-dropdown-value">{triggerText}</span>
    </button>
    {menuNode && typeof document !== 'undefined' ? createPortal(menuNode, document.body) : menuNode}
  </div>;
}

export function validateFormDropdowns(form, setError) {
  const missing = Array.from(form.querySelectorAll('[data-form-dropdown="true"][data-required="true"]'))
    .find(dropdown => dropdown.dataset.selected !== 'true');
  if (!missing) return true;
  const label = String(missing.dataset.fieldLabel || 'option').replace(/^Select (a |an )?/i, '').replace(/[.:]$/, '');
  setError(`Please select ${label.toLowerCase()}.`);
  missing.querySelector('button')?.focus();
  return false;
}

export function DepartmentSelect({ id, value, options }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(value || '');
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const menuStyle = useFloatingMenuStyle(open, triggerRef, menuRef);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutsideMouseDown = event => {
      if (wrapperRef.current?.contains(event.target) || menuRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const handleEscape = event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleOutsideMouseDown);
    window.addEventListener('keydown', handleEscape, true);
    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown);
      window.removeEventListener('keydown', handleEscape, true);
    };
  }, [open]);

  const menuNode = open ? (
    <div
      ref={menuRef}
      data-portal-dropdown="true"
      className="department-dropdown form-dropdown-menu is-portal"
      style={menuStyle || { visibility: 'hidden' }}
      role="listbox"
      aria-label="Departments"
    >
      <button type="button" role="option" aria-selected={!selected} className={!selected ? 'active' : ''} onClick={() => { setSelected(''); setOpen(false); }}>No department</button>
      {options.map(name => <button type="button" role="option" aria-selected={selected === name} className={selected === name ? 'active' : ''} key={name} onClick={() => { setSelected(name); setOpen(false); }}>{name}</button>)}
    </div>
  ) : null;

  return <div
    ref={wrapperRef}
    className="workspace-switcher department-switcher"
    onBlur={event => {
      if (wrapperRef.current?.contains(event.relatedTarget) || menuRef.current?.contains(event.relatedTarget)) return;
      setOpen(false);
    }}
  >
    <input type="hidden" name="department" value={selected} />
    <button ref={triggerRef} id={id} type="button" className="crumb-select department-select" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)} onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>{selected || 'Select department'}</button>
    {menuNode && typeof document !== 'undefined' ? createPortal(menuNode, document.body) : menuNode}
  </div>;
}

export function rateHealthClass(pct) {
  if (pct >= 75) return 'is-good';
  if (pct >= 40) return 'is-mid';
  return 'is-low';
}

export function cardActionProps(enabled, isSelected, onToggle, collapsedTitle = 'Click to show actions') {
  if (!enabled) return {};
  return {
    role: 'button',
    tabIndex: 0,
    'aria-expanded': isSelected,
    title: isSelected ? 'Click to hide details' : collapsedTitle,
    onClick: onToggle,
    onKeyDown: e => {
      if (e.target !== e.currentTarget) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onToggle();
      }
    },
  };
}

/** Mobile-app-style full-screen offline prompt when internet connectivity drops. */
export function OfflineAppGate({ pwa, canContinueOffline = false }) {
  const gateRef = useRef(null);
  const open = Boolean(pwa?.isOffline && !pwa?.offlineDismissed);
  useDialogFocusTrap(gateRef, open);
  if (!open) return null;
  const allowReadOnly = canContinueOffline || Boolean(pwa?.offlineSnapshotAt);
  const savedLabel = pwa?.offlineSnapshotAt
    ? new Date(pwa.offlineSnapshotAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    : '';
  return (
    <div ref={gateRef} className="offline-gate" role="dialog" aria-modal="true" aria-labelledby="offline-gate-title">
      <section className="offline-gate-card">
        <div className="offline-pulse-badge" aria-hidden="true">
          <AppIcon name="wifiOff" size={30} />
        </div>
        <p className="eyebrow">MILESTONE INSTITUTE OF TECHNOLOGY</p>
        <h2 id="offline-gate-title">You’re offline</h2>
        <p className="offline-gate-copy">
          {allowReadOnly
            ? `Saved workspace data${savedLabel ? ` (synced at ${savedLabel})` : ''} is available to browse read-only. Reconnect to mark attendance or record payments.`
            : 'Please connect to Wi-Fi or mobile data to use MIT-ERP, load student records, and save attendance or fee updates.'}
        </p>
        <div className="offline-gate-status" role="status">
          <span className="online-dot is-offline" aria-hidden="true" />
          <span>{pwa.checkingConnection ? 'Checking internet connection...' : 'Waiting for internet connection'}</span>
        </div>
        <div className="offline-gate-actions">
          <button
            type="button"
            className="btn btn-primary button-icon w-100 justify-content-center"
            onClick={() => pwa.retryConnection()}
            disabled={pwa.checkingConnection}
          >
            <AppIcon name="refresh" size={16} />
            {pwa.checkingConnection ? 'Checking connection...' : 'Try again'}
          </button>
          {allowReadOnly && (
            <button
              type="button"
              className="btn btn-outline-secondary w-100"
              onClick={() => pwa.setOfflineDismissed(true)}
            >
              Browse saved data (read-only)
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

/** Subtle mobile pull-to-refresh gesture at top of page without blocking tables/calendars/modals. */
export function usePullToRefresh({ enabled = true, onRefresh, threshold = 54 } = {}) {
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const pullDistanceRef = useRef(0);
  const startYRef = useRef(null);
  const startXRef = useRef(null);
  const armedRef = useRef(false);
  const hapticDoneRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      pullDistanceRef.current = 0;
      setPullDistance(0);
      startYRef.current = null;
      return undefined;
    }
    const isBlockedTarget = target => Boolean(
      target?.closest?.(
        '.modal-backdrop-custom, .crop-modal-backdrop, .camera-modal-backdrop, .floating-popover-portal, .app-lock-backdrop, .ses-tabs, .table-responsive, .att-calendar-shell, .att-calendar-grid, input, textarea, select'
      )
    );

    const onTouchStart = event => {
      if (refreshing || event.touches.length !== 1 || window.scrollY > 1) return;
      if (isBlockedTarget(event.target)) return;
      startYRef.current = event.touches[0].clientY;
      startXRef.current = event.touches[0].clientX;
      armedRef.current = false;
      hapticDoneRef.current = false;
    };

    const onTouchMove = event => {
      if (startYRef.current === null || event.touches.length !== 1) return;
      if (window.scrollY > 2) {
        startYRef.current = null;
        pullDistanceRef.current = 0;
        setPullDistance(0);
        return;
      }
      const dy = event.touches[0].clientY - startYRef.current;
      const dx = Math.abs(event.touches[0].clientX - (startXRef.current ?? event.touches[0].clientX));
      if (!armedRef.current) {
        if (dy < 10) return;
        if (dx > dy * 0.85) {
          startYRef.current = null;
          return;
        }
        armedRef.current = true;
      }
      if (dy <= 0) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
        return;
      }
      const damped = Math.min(76, Math.round(dy * 0.42));
      if (damped >= threshold && !hapticDoneRef.current) {
        hapticDoneRef.current = true;
        navigator.vibrate?.(10);
      }
      pullDistanceRef.current = damped;
      setPullDistance(damped);
    };

    const onTouchEnd = async () => {
      if (startYRef.current === null) return;
      const reached = armedRef.current && pullDistanceRef.current >= threshold;
      startYRef.current = null;
      startXRef.current = null;
      armedRef.current = false;
      if (!reached || refreshing) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
        return;
      }
      setRefreshing(true);
      pullDistanceRef.current = threshold;
      setPullDistance(threshold);
      try {
        await onRefreshRef.current?.();
      } finally {
        setRefreshing(false);
        pullDistanceRef.current = 0;
        setPullDistance(0);
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [enabled, refreshing, threshold]);

  return { pullDistance, refreshing, readyToRelease: pullDistance >= threshold };
}

export function PullToRefreshIndicator({ pullDistance, refreshing, readyToRelease }) {
  if (!refreshing && pullDistance < 12) return null;
  const offset = refreshing ? 14 : Math.min(24, Math.max(-28, pullDistance - 36));
  return (
    <div
      className={`ptr-pill ${readyToRelease ? 'is-ready' : ''} ${refreshing ? 'is-refreshing' : ''}`}
      style={{ transform: `translate(-50%, ${offset}px)` }}
      role="status"
      aria-live="polite"
    >
      <AppIcon name="refresh" size={14} className={refreshing ? 'spin-subtle' : ''} />
      <span>{refreshing ? 'Refreshing...' : readyToRelease ? 'Release to refresh' : 'Pull to refresh'}</span>
    </div>
  );
}

/** Optional 4-digit PIN & Biometric quick-unlock gate for returning PWA sessions. */
export function AppLockOverlay({ user, open, onUnlocked, onLogout }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lockRef = useRef(null);
  const cfg = open && user?.id ? readAppLockConfig(user.id) : null;
  const hasBiometric = Boolean(cfg?.biometricId);
  useDialogFocusTrap(lockRef, Boolean(open && user?.id && cfg?.pinHash));

  useEffect(() => {
    if (!open) {
      setPin('');
      setError('');
      setBusy(false);
    }
  }, [open]);

  const submitPin = useCallback(async candidate => {
    if (!user?.id || busy) return;
    setBusy(true);
    setError('');
    try {
      const ok = await verifyPinLock(user.id, candidate);
      if (ok) {
        setPin('');
        onUnlocked?.();
      } else {
        setPin('');
        setError('Incorrect 4-digit PIN. Try again.');
        navigator.vibrate?.(40);
      }
    } finally {
      setBusy(false);
    }
  }, [user?.id, busy, onUnlocked]);

  const appendDigit = useCallback(digit => {
    if (busy) return;
    setError('');
    setPin(prev => {
      if (prev.length >= 4) return prev;
      const next = `${prev}${digit}`;
      if (next.length === 4) {
        setTimeout(() => submitPin(next), 40);
      }
      return next;
    });
  }, [busy, submitPin]);

  const backspaceDigit = useCallback(() => {
    if (busy) return;
    setError('');
    setPin(prev => prev.slice(0, -1));
  }, [busy]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = event => {
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        appendDigit(event.key);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        backspaceDigit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, appendDigit, backspaceDigit]);

  const handleBiometric = async () => {
    if (!user?.id || busy || !hasBiometric) return;
    setBusy(true);
    setError('');
    try {
      const ok = await verifyBiometricUnlock(user.id);
      if (ok) {
        onUnlocked?.();
      } else {
        setError('Biometric check did not complete. Enter your 4-digit PIN.');
      }
    } catch {
      setError('Biometric unlock cancelled. Enter your 4-digit PIN.');
    } finally {
      setBusy(false);
    }
  };

  if (!open || !user?.id || !cfg?.pinHash) return null;
  const initials = (user?.display_name || user?.username || 'U')[0]?.toUpperCase() || 'U';

  return (
    <div ref={lockRef} className="app-lock-backdrop" role="dialog" aria-modal="true" aria-labelledby="app-lock-title">
      <section className="app-lock-card">
        <div className="app-lock-head">
          <span className={`avatar avatar-lock avatar-${(user?.role || '').toLowerCase()}`}>
            {user?.profile_picture ? <img src={user.profile_picture} alt="" /> : initials}
          </span>
          <p className="eyebrow mt-2 mb-1">MIT-ERP QUICK UNLOCK</p>
          <h2 id="app-lock-title">{user?.display_name || user?.username || 'Welcome back'}</h2>
          <p className="muted mb-0">Enter your 4-digit PIN{hasBiometric ? ' or use biometric' : ''} to continue.</p>
        </div>

        <div className={`app-lock-dots ${error ? 'is-error' : ''}`} aria-label={`${pin.length} of 4 PIN digits entered`}>
          {[0, 1, 2, 3].map(idx => (
            <span key={idx} className={`app-lock-dot ${idx < pin.length ? 'is-filled' : ''}`} />
          ))}
        </div>

        {error && <div className="alert alert-danger py-2 px-3 mb-0 w-100" style={{ fontSize: 12.5 }} role="alert">{error}</div>}

        <div className="app-lock-keypad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(digit => (
            <button key={digit} type="button" className="app-lock-key" disabled={busy} onClick={() => appendDigit(digit)}>
              {digit}
            </button>
          ))}
          {hasBiometric ? (
            <button
              type="button"
              className="app-lock-key is-biometric"
              aria-label="Unlock with biometric"
              title="Unlock with Fingerprint / Face ID"
              disabled={busy}
              onClick={handleBiometric}
            >
              <AppIcon name="fingerprint" size={22} />
            </button>
          ) : (
            <span className="app-lock-spacer" aria-hidden="true" />
          )}
          <button type="button" className="app-lock-key" disabled={busy} onClick={() => appendDigit('0')}>0</button>
          <button
            type="button"
            className="app-lock-key is-back"
            aria-label="Delete digit"
            disabled={busy || !pin.length}
            onClick={backspaceDigit}
          >
            &larr;
          </button>
        </div>

        <div className="app-lock-footer">
          {hasBiometric && (
            <button type="button" className="btn btn-outline-primary btn-sm button-icon" disabled={busy} onClick={handleBiometric}>
              <AppIcon name="fingerprint" size={15} />Use Fingerprint / Face ID
            </button>
          )}
          <button type="button" className="btn btn-link btn-sm text-decoration-none text-muted" disabled={busy} onClick={() => onLogout?.()}>
            Sign out &amp; use password
          </button>
        </div>
      </section>
    </div>
  );
}

/** Unified error / 404 recovery screen styled to match the mobile-ready ERP theme. */
export function AppStatusPage({ status = 'error', title, message, pathLabel = '', onRetry, onHome, onBack }) {
  const numericStatus = Number(status);
  const meta = status === 'offline' || numericStatus === 0
    ? {
        code: 'OFFLINE',
        icon: 'wifiOff',
        heading: title || 'No internet connection',
        desc: message || 'Turn on Wi-Fi or mobile data to load this screen.',
      }
    : numericStatus === 404
      ? {
          code: 'ERROR 404',
          icon: 'search',
          heading: title || 'Page not found',
          desc: message || 'The page or record you requested could not be found in MIT-ERP.',
        }
      : numericStatus === 403
        ? {
            code: 'ERROR 403',
            icon: 'shield',
            heading: title || 'Access restricted',
            desc: message || 'Your current account role does not have permission to view this section.',
          }
        : numericStatus === 429
          ? {
              code: 'RATE LIMIT',
              icon: 'clock',
              heading: title || 'Too many requests',
              desc: message || 'Please wait a moment before trying again.',
            }
          : {
              code: Number.isFinite(numericStatus) && numericStatus >= 400 ? `HTTP ${numericStatus}` : 'APP ERROR',
              icon: 'alertCircle',
              heading: title || 'Unable to load this view',
              desc: message || 'An unexpected error occurred while talking to the ERP server.',
            };

  return (
    <section className="app-status-card" role="alert">
      <div className="app-status-icon" aria-hidden="true">
        <AppIcon name={meta.icon} size={28} />
      </div>
      <span className="panel-badge">{meta.code}</span>
      <h2>{meta.heading}</h2>
      <p className="muted">{meta.desc}</p>
      {pathLabel && <code className="app-status-path">{pathLabel}</code>}
      <div className="app-status-actions">
        {onRetry && (
          <button type="button" className="btn btn-primary button-icon" onClick={onRetry}>
            <AppIcon name="refresh" size={15} />
            Try again
          </button>
        )}
        {onHome && (
          <button type="button" className={`btn ${onRetry ? 'btn-outline-secondary' : 'btn-primary'} button-icon`} onClick={onHome}>
            <AppIcon name="Overview" size={15} />
            Go to Overview
          </button>
        )}
        {onBack && (
          <button type="button" className="btn btn-outline-secondary button-icon" onClick={onBack}>
            <AppIcon name="restore" size={15} />
            Go back
          </button>
        )}
      </div>
    </section>
  );
}

/** Catches unexpected React runtime errors so the PWA never shows a blank screen. */
export class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected interface error occurred.',
    };
  }

  componentDidCatch(error) {
    const msg = String(error?.message || '');
    const isStaleChunk = /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError/i.test(msg);
    if (isStaleChunk && typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
      const reloadKey = 'mit_erp_chunk_reload';
      if (!sessionStorage.getItem(reloadKey)) {
        sessionStorage.setItem(reloadKey, '1');
        window.location.reload();
      }
    }
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <main className="login-screen" style={{ background: 'var(--mit-canvas)' }}>
        <div style={{ width: 'min(480px, 100%)' }}>
          <AppStatusPage
            status="error"
            title="Something went wrong"
            message={this.state.errorMessage}
            onRetry={() => window.location.reload()}
            onHome={() => {
              this.setState({ hasError: false, errorMessage: '' });
              window.location.assign('/?section=Overview');
            }}
          />
        </div>
      </main>
    );
  }
}

/** Return true if the signed-in role is permitted to view an announcement notice/event. */
export function isAnnouncementVisibleToRole(ann, role) {
  if (!ann) return false;
  const normalizedRole = String(role || '').toUpperCase();
  if (['ADMIN', 'STAFF'].includes(normalizedRole)) return true;
  if (ann.is_active === false) return false;
  const aud = String(ann.audience || 'ALL').toUpperCase();
  if (normalizedRole === 'STUDENT') return ['ALL', 'STUDENTS', 'BATCH'].includes(aud);
  if (normalizedRole === 'FACULTY') return ['ALL', 'FACULTY', 'BATCH'].includes(aud);
  return aud === 'ALL';
}

export const ANNOUNCEMENT_KIND_META = {
  NOTICE: { label: 'Notice', cls: 'is-planned', tone: 'is-notice' },
  EVENT: { label: 'Event', cls: 'is-live', tone: 'is-event' },
  NEWS: { label: 'News', cls: 'is-completed', tone: 'is-news' },
  HOLIDAY: { label: 'Holiday', cls: 'is-unassigned', tone: 'is-holiday' },
};

export const ANNOUNCEMENT_AUDIENCE_LABEL = {
  ALL: 'Everyone',
  STUDENTS: 'Students only',
  FACULTY: 'Faculty only',
  STAFF: 'Managing Staff only',
  BATCH: 'Batch',
};

const MIN_CROP_ZOOM = 1;
const MAX_CROP_ZOOM = 3;

export function clampCropPosition(x, y, state) {
  const scaled = state.baseScale * state.zoom;
  return {
    x: Math.min(0, Math.max(state.frameW - state.naturalWidth * scaled, x)),
    y: Math.min(0, Math.max(state.frameH - state.naturalHeight * scaled, y)),
  };
}

export function zoomCropState(state, nextZoom, pivotX = state.frameW / 2, pivotY = state.frameH / 2, panDx = 0, panDy = 0) {
  const zoom = Math.min(MAX_CROP_ZOOM, Math.max(MIN_CROP_ZOOM, Number(nextZoom) || MIN_CROP_ZOOM));
  const factor = zoom / state.zoom;
  const x = pivotX + (state.x - pivotX) * factor + panDx;
  const y = pivotY + (state.y - pivotY) * factor + panDy;
  return {
    ...state,
    zoom,
    ...clampCropPosition(x, y, { ...state, zoom }),
  };
}

export function ImageCropModal({
  imageUrl,
  title = 'Crop image',
  subtitle = 'Drag, pinch to zoom, or use the slider to frame your image cleanly.',
  confirmLabel = 'Use cropped image',
  fileNamePrefix = 'cropped-image',
  outputWidth = 512,
  outputHeight = 512,
  isWide = false,
  onSkip,
  onCancel,
  onApply,
}) {
  const imageRef = useRef(null);
  const frameRef = useRef(null);
  const pointersRef = useRef(new Map());
  const pinchRef = useRef(null);
  const pendingGestureRef = useRef({ dx: 0, dy: 0, scaleFactor: 1, clientPivotX: null, clientPivotY: null });
  const cropKey = `${imageUrl}::${outputWidth}::${outputHeight}::${isWide ? 1 : 0}`;
  const [crop, setCrop] = useState(null);
  const [loadError, setLoadError] = useState('');
  const activeCrop = crop?.key === cropKey ? crop : null;

  const measurePinch = () => {
    const active = Array.from(pointersRef.current.values());
    if (active.length < 2) return null;
    const [a, b] = active;
    return {
      distance: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY),
      midX: (a.clientX + b.clientX) / 2,
      midY: (a.clientY + b.clientY) / 2,
    };
  };

  const applyPendingGesture = useCallback(() => {
    const pending = pendingGestureRef.current;
    pendingGestureRef.current = { dx: 0, dy: 0, scaleFactor: 1, clientPivotX: null, clientPivotY: null };
    const { dx, dy, scaleFactor, clientPivotX, clientPivotY } = pending;
    if (!dx && !dy && scaleFactor === 1) return;
    setCrop(current => {
      if (!current || current.key !== cropKey) return current;
      if (scaleFactor !== 1 && clientPivotX !== null && clientPivotY !== null) {
        const frameEl = frameRef.current;
        const rect = frameEl?.getBoundingClientRect();
        const pivotX = rect ? clientPivotX - rect.left - (frameEl?.clientLeft || 0) : current.frameW / 2;
        const pivotY = rect ? clientPivotY - rect.top - (frameEl?.clientTop || 0) : current.frameH / 2;
        return zoomCropState(current, current.zoom * scaleFactor, pivotX, pivotY, dx, dy);
      }
      return { ...current, ...clampCropPosition(current.x + dx, current.y + dy, current) };
    });
  }, [cropKey]);

  const [flushCropGesture, cancelCropGesture] = useRafThrottle(applyPendingGesture);

  const resetGestureState = useCallback(() => {
    pointersRef.current.clear();
    pinchRef.current = null;
    cancelCropGesture();
    pendingGestureRef.current = { dx: 0, dy: 0, scaleFactor: 1, clientPivotX: null, clientPivotY: null };
  }, [cancelCropGesture]);

  const initializeFromImage = useCallback((image, key = cropKey) => {
    if (!image || !image.naturalWidth || !image.naturalHeight) return;
    const frameEl = frameRef.current;
    const defaultW = isWide ? 480 : 280;
    const frameW = frameEl?.clientWidth || defaultW;
    const frameH = frameEl?.clientHeight || Math.round(frameW * (outputHeight / outputWidth));
    const scale = Math.max(frameW / image.naturalWidth, frameH / image.naturalHeight);
    setLoadError('');
    setCrop(current => {
      if (current?.key === key) return current;
      return {
        key,
        frameW,
        frameH,
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
        baseScale: scale,
        zoom: 1,
        x: (frameW - image.naturalWidth * scale) / 2,
        y: (frameH - image.naturalHeight * scale) / 2,
      };
    });
  }, [cropKey, isWide, outputWidth, outputHeight]);

  useEffect(() => {
    resetGestureState();
    setLoadError('');
    const image = imageRef.current;
    if (image && image.complete && image.naturalWidth > 0) {
      initializeFromImage(image, cropKey);
    }
  }, [cropKey, initializeFromImage, resetGestureState]);

  useEffect(() => {
    const frameEl = frameRef.current;
    if (!frameEl) return undefined;
    const onWheel = event => {
      if (!event.deltaY) return;
      event.preventDefault();
      const rect = frameEl.getBoundingClientRect();
      const pivotX = event.clientX - rect.left - (frameEl.clientLeft || 0);
      const pivotY = event.clientY - rect.top - (frameEl.clientTop || 0);
      const sensitivity = event.ctrlKey ? 0.008 : 0.0018;
      const scaleFactor = Math.exp(-event.deltaY * sensitivity);
      setCrop(current => {
        if (!current || current.key !== cropKey) return current;
        return zoomCropState(current, current.zoom * scaleFactor, pivotX, pivotY);
      });
    };
    frameEl.addEventListener('wheel', onWheel, { passive: false });
    return () => frameEl.removeEventListener('wheel', onWheel);
  }, [cropKey]);

  function startCropPointer(event) {
    if (!activeCrop) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {}
    cancelCropGesture();
    applyPendingGesture();
    pointersRef.current.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY });
    pinchRef.current = measurePinch();
  }

  function moveCrop(event) {
    const prev = pointersRef.current.get(event.pointerId);
    if (!prev) return;
    pointersRef.current.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY });

    if (pointersRef.current.size >= 2) {
      const nextPinch = measurePinch();
      if (pinchRef.current && nextPinch && pinchRef.current.distance > 0 && nextPinch.distance > 0) {
        const pending = pendingGestureRef.current;
        if (pending.clientPivotX === null) pending.clientPivotX = pinchRef.current.midX;
        if (pending.clientPivotY === null) pending.clientPivotY = pinchRef.current.midY;
        pending.scaleFactor *= nextPinch.distance / pinchRef.current.distance;
        pending.dx += nextPinch.midX - pinchRef.current.midX;
        pending.dy += nextPinch.midY - pinchRef.current.midY;
        pinchRef.current = nextPinch;
        flushCropGesture();
      } else {
        pinchRef.current = nextPinch;
      }
      return;
    }

    pinchRef.current = null;
    pendingGestureRef.current.dx += event.clientX - prev.clientX;
    pendingGestureRef.current.dy += event.clientY - prev.clientY;
    flushCropGesture();
  }

  function endCropDrag(event) {
    if (!event) {
      resetGestureState();
      return;
    }
    if (!pointersRef.current.has(event.pointerId)) return;
    try {
      if (event.currentTarget?.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {}
    cancelCropGesture();
    applyPendingGesture();
    pointersRef.current.delete(event.pointerId);
    pinchRef.current = measurePinch();
  }

  function changeZoom(value) {
    setCrop(current => {
      if (!current || current.key !== cropKey) return current;
      return zoomCropState(current, value);
    });
  }

  function applyCrop() {
    const image = imageRef.current;
    if (!activeCrop || !image) return;
    const scale = activeCrop.baseScale * activeCrop.zoom;
    const sourceX = -activeCrop.x / scale;
    const sourceY = -activeCrop.y / scale;
    const sourceW = activeCrop.frameW / scale;
    const sourceH = activeCrop.frameH / scale;
    const canvas = document.createElement('canvas');
    canvas.width = outputWidth;
    canvas.height = outputHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(image, sourceX, sourceY, sourceW, sourceH, 0, 0, outputWidth, outputHeight);
    const finish = (blob, mime, ext) => {
      if (!blob) return;
      const file = new File([blob], `${fileNamePrefix}.${ext}`, { type: mime });
      let preview = '';
      try {
        preview = canvas.toDataURL(mime, mime === 'image/webp' ? 0.86 : 0.9);
      } catch {
        preview = URL.createObjectURL(blob);
      }
      onApply(file, preview);
    };
    canvas.toBlob(blob => {
      if (blob && blob.type === 'image/webp') {
        finish(blob, 'image/webp', 'webp');
        return;
      }
      canvas.toBlob(jpgBlob => finish(jpgBlob, 'image/jpeg', 'jpg'), 'image/jpeg', 0.9);
    }, 'image/webp', 0.86);
  }

  return (
    <SwipeModalBackdrop className="crop-modal-backdrop" role="presentation" onClose={onCancel}>
      <section className={`crop-modal ${isWide ? 'is-wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby="crop-title">
        <div className="crop-modal-heading">
          <div>
            <h3 id="crop-title">{title}</h3>
            <p>{subtitle}</p>
          </div>
          <button type="button" className="btn btn-sm btn-outline-secondary button-icon btn-mobile-icon" aria-label="Close" title="Close" onClick={onCancel}>
            <AppIcon name="close" size={15} /><span className="mobile-btn-label">Close</span>
          </button>
        </div>
        {loadError && (
          <div className="alert alert-warning mt-3 mb-0" role="alert">
            {loadError}
          </div>
        )}
        <div
          className={`crop-frame ${isWide ? 'is-wide' : ''}`}
          ref={frameRef}
          onDragStart={event => event.preventDefault()}
          onMouseDown={event => {
            if (activeCrop) event.preventDefault();
          }}
          onPointerDown={startCropPointer}
          onPointerMove={moveCrop}
          onPointerUp={endCropDrag}
          onPointerCancel={endCropDrag}
        >
          <img
            ref={imageRef}
            src={imageUrl}
            alt="Crop preview"
            onLoad={event => initializeFromImage(event.currentTarget, cropKey)}
            onError={() => {
              setCrop(null);
              setLoadError('Could not load this image for cropping. Try a PNG, JPG, GIF, or WebP file.');
            }}
            draggable="false"
            style={activeCrop ? { left: activeCrop.x, top: activeCrop.y, width: activeCrop.naturalWidth * activeCrop.baseScale * activeCrop.zoom, height: activeCrop.naturalHeight * activeCrop.baseScale * activeCrop.zoom } : undefined}
          />
        </div>
        <label className="crop-zoom-label">
          Zoom
          <input type="range" min={MIN_CROP_ZOOM} max={MAX_CROP_ZOOM} step="0.01" value={activeCrop?.zoom || MIN_CROP_ZOOM} disabled={!activeCrop} onChange={event => changeZoom(event.target.value)} />
        </label>
        <div className="crop-actions">
          <button type="button" className="btn btn-outline-secondary" onClick={onCancel}>Cancel</button>
          {onSkip && (
            <button type="button" className="btn btn-outline-primary" onClick={onSkip}>Use original</button>
          )}
          <button type="button" className="btn btn-primary" disabled={!activeCrop} onClick={applyCrop}>{confirmLabel}</button>
        </div>
      </section>
    </SwipeModalBackdrop>
  );
}

/** Modal showing full notice/event banner, full description, schedule, and audience details. */
export function AnnouncementDetailModal({
  announcement,
  onClose,
  onOpenBoard,
  isManager = false,
  onEdit,
  onDelete,
}) {
  if (!announcement) return null;
  const kMeta = ANNOUNCEMENT_KIND_META[announcement.kind] || ANNOUNCEMENT_KIND_META.NOTICE;
  const audienceLabel = announcement.audience === 'BATCH'
    ? `Batch: ${announcement.batch_name || 'Target batch'}`
    : (ANNOUNCEMENT_AUDIENCE_LABEL[announcement.audience] || announcement.audience || 'Everyone');

  return (
    <SwipeModalBackdrop onClose={onClose}>
      <div
        className="create-card ov-ann-detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ann-detail-title"
      >
        <div className="d-flex justify-content-between align-items-start gap-2">
          <div>
            <div className="d-flex align-items-center gap-1 flex-wrap mb-2">
              <span className={`mod-assign-pill ${kMeta.cls}`}>{kMeta.label}</span>
              {announcement.is_pinned && <span className="cm-subpill">Pinned</span>}
              <span className="enr-count-chip">{audienceLabel}</span>
              {announcement.is_active === false && <span className="mod-assign-pill is-unassigned">Hidden</span>}
            </div>
            <h2 id="ann-detail-title" className="m-0">{announcement.title}</h2>
          </div>
          <button type="button" className="btn btn-sm btn-outline-secondary button-icon flex-shrink-0 btn-mobile-icon" aria-label="Close" title="Close" onClick={onClose}>
            <AppIcon name="close" size={15} /><span className="mobile-btn-label">Close</span>
          </button>
        </div>

        {announcement.banner && (
          <div className="ov-ann-detail-banner mt-3">
            <img src={announcement.banner} alt={announcement.title} decoding="async" />
          </div>
        )}

        <div className="ov-ann-detail-meta mt-3">
          {announcement.event_date && (
            <div className="ov-ann-meta-chip">
              <AppIcon name="calendar" size={14} />
              <span>Event date: <strong>{formatRecordValue('date', announcement.event_date)}</strong></span>
            </div>
          )}
          <div className="ov-ann-meta-chip">
            <AppIcon name="Students" size={14} />
            <span>Audience: <strong>{audienceLabel}</strong></span>
          </div>
          <div className="ov-ann-meta-chip">
            <AppIcon name="clock" size={14} />
            <span>
              Posted {announcement.created_at ? formatRecordValue('created_at', announcement.created_at) : '-'}
              {announcement.created_by_name ? ` by ${announcement.created_by_name}` : ''}
            </span>
          </div>
        </div>

        <div className="ov-ann-detail-body mt-3">
          {announcement.message}
        </div>

        <div className="d-flex justify-content-end gap-2 flex-wrap mt-4">
          {onOpenBoard && (
            <button
              type="button"
              className="btn btn-outline-primary button-icon"
              onClick={() => {
                onClose?.();
                onOpenBoard();
              }}
            >
              Open notice board <AppIcon name="chevronRight" size={14} />
            </button>
          )}
          {isManager && onEdit && (
            <button
              type="button"
              className="btn btn-outline-primary button-icon btn-mobile-icon"
              aria-label="Edit announcement"
              title="Edit"
              onClick={() => {
                onClose?.();
                onEdit(announcement);
              }}
            >
              <AppIcon name="edit" size={14} /><span className="mobile-btn-label">Edit</span>
            </button>
          )}
          {isManager && onDelete && (
            <button
              type="button"
              className="btn btn-outline-danger button-icon btn-mobile-icon"
              aria-label="Delete announcement"
              title="Delete"
              onClick={() => {
                onClose?.();
                onDelete(announcement);
              }}
            >
              <AppIcon name="trash" size={14} /><span className="mobile-btn-label">Delete</span>
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={onClose}>Close</button>
        </div>
      </div>
    </SwipeModalBackdrop>
  );
}

/** Escape a scalar cell safely per RFC-4180 for CSV downloads. */
export function escapeCsvCell(value) {
  const raw = value == null ? '' : String(value);
  return /[",\r\n]/.test(raw) ? `"${raw.replaceAll('"', '""')}"` : raw;
}

/** Build and download a UTF-8 CSV file with BOM for spreadsheet compatibility. */
export function downloadCsv(filename, headers, rows) {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map(row => row.map(escapeCsvCell).join(','));
  const csv = `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`;
  if (typeof document === 'undefined' || typeof URL === 'undefined') return csv;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return csv;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

let confirmListener = null;

/** Accessible in-app confirmation modal replacing native window.confirm() / window.prompt() dialogs. */
export function ConfirmModal({
  open,
  title = 'Confirm action',
  message = '',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  promptLabel = '',
  promptDefaultValue = '',
  promptPlaceholder = '',
  onConfirm,
  onCancel,
}) {
  const [inputValue, setInputValue] = useState(promptDefaultValue);
  useEffect(() => {
    if (open) setInputValue(promptDefaultValue);
  }, [open, promptDefaultValue]);

  if (!open) return null;
  const hasPrompt = Boolean(promptLabel);
  return (
    <SwipeModalBackdrop onClose={onCancel}>
      <form
        className="create-card confirm-modal-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        aria-describedby={message ? 'confirm-modal-desc' : undefined}
        onSubmit={e => {
          e.preventDefault();
          onConfirm?.(hasPrompt ? inputValue : true);
        }}
      >
        <div className="d-flex justify-content-between align-items-start gap-2">
          <div>
            <p className="eyebrow">{tone === 'danger' ? 'CONFIRMATION REQUIRED' : 'CONFIRM ACTION'}</p>
            <h2 id="confirm-modal-title">{title}</h2>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary button-icon btn-mobile-icon"
            aria-label="Close"
            title="Close"
            onClick={onCancel}
          >
            <AppIcon name="close" size={15} />
            <span className="mobile-btn-label">Close</span>
          </button>
        </div>
        {message && <p id="confirm-modal-desc" className="confirm-modal-message">{message}</p>}
        {hasPrompt && (
          <>
            <label className="form-label mt-3" htmlFor="confirm-modal-input">{promptLabel}</label>
            <input
              id="confirm-modal-input"
              className="form-control"
              value={inputValue}
              placeholder={promptPlaceholder}
              onChange={e => setInputValue(e.target.value)}
            />
          </>
        )}
        <div className="d-flex justify-content-end gap-2 mt-4 flex-wrap">
          <button type="button" className="btn btn-outline-secondary" onClick={onCancel}>{cancelLabel}</button>
          <button type="submit" className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}>{confirmLabel}</button>
        </div>
      </form>
    </SwipeModalBackdrop>
  );
}

/** Host mounted once in App.jsx to serve confirmDialog() requests across views. */
export function ConfirmDialogHost() {
  const [request, setRequest] = useState(null);

  useEffect(() => {
    confirmListener = next => setRequest(next);
    return () => {
      if (confirmListener) confirmListener = null;
    };
  }, []);

  if (!request) return null;
  const finish = value => {
    const resolve = request.resolve;
    setRequest(null);
    resolve(value);
  };
  return (
    <ConfirmModal
      open
      title={request.title}
      message={request.message}
      confirmLabel={request.confirmLabel}
      cancelLabel={request.cancelLabel}
      tone={request.tone}
      promptLabel={request.promptLabel}
      promptDefaultValue={request.promptDefaultValue}
      promptPlaceholder={request.promptPlaceholder}
      onConfirm={val => finish(request.promptLabel ? val : true)}
      onCancel={() => finish(request.promptLabel ? null : false)}
    />
  );
}

/** Request user confirmation via an accessible in-app modal (with fallback outside mounted UI). */
export function confirmDialog(options) {
  const normalized = typeof options === 'string' ? { message: options } : (options || {});
  if (confirmListener) {
    return new Promise(resolve => {
      confirmListener({
        title: normalized.title || 'Confirm action',
        message: normalized.message || '',
        confirmLabel: normalized.confirmLabel || 'Confirm',
        cancelLabel: normalized.cancelLabel || 'Cancel',
        tone: normalized.tone || 'danger',
        promptLabel: normalized.promptLabel || '',
        promptDefaultValue: normalized.promptDefaultValue || '',
        promptPlaceholder: normalized.promptPlaceholder || '',
        resolve,
      });
    });
  }
  if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
    return Promise.resolve(window.confirm(normalized.message || normalized.title || 'Are you sure?'));
  }
  return Promise.resolve(false);
}

/** Open a clean printable document window for receipts or completion certificates. */
export function openPrintDocument({ title, htmlBody }) {
  if (typeof window === 'undefined') return false;
  const win = window.open('', '_blank', 'width=840,height=720');
  if (!win) return false;
  win.document.open();
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"/><title>${escapeHtml(title)}</title><style>
    body{font-family:'Inter','Manrope',system-ui,sans-serif;margin:0;padding:28px;color:#1d1e20;background:#fff}
    .doc-shell{max-width:740px;margin:0 auto;border:1px solid #e5e1da;border-radius:14px;padding:32px}
    .doc-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding-bottom:18px;border-bottom:2px solid #ec6502}
    .doc-brand{font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#c25202;font-weight:800;margin:0 0 6px}
    h1{margin:0;font-size:22px;color:#171717}
    .meta{color:#66625c;font-size:13px;margin:4px 0 0}
    .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 24px;margin:22px 0}
    .cell small{display:block;font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:#78746d;margin-bottom:4px}
    .cell strong{font-size:14px;color:#171717}
    .amount-box{background:#fff7f0;border:1px solid #f7cfb0;border-radius:10px;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;margin:18px 0}
    .cert-frame{border:6px double #ec6502;padding:36px;text-align:center;border-radius:8px}
    .cert-name{font-size:30px;font-weight:800;margin:18px 0 10px;color:#171717}
    .cert-course{font-size:20px;font-weight:700;color:#c25202;margin:10px 0}
    .print-bar{text-align:right;margin-bottom:14px}
    @media print{.print-bar{display:none}body{padding:0}.doc-shell{border:none}}
  </style></head><body>
    <div class="print-bar"><button onclick="window.print()" style="padding:8px 16px;background:#ec6502;color:#fff;border:0;border-radius:7px;font-weight:700;cursor:pointer">Print / Save as PDF</button></div>
    ${htmlBody}
  </body></html>`);
  win.document.close();
  return true;
}

/** Open a formatted printable payment receipt. */
export function printPaymentReceipt(tx) {
  const paidDate = formatRecordValue('paid_at', tx?.paid_at);
  return openPrintDocument({
    title: `MIT-ERP Fee Receipt #PAY-${tx?.id || ''}`,
    htmlBody: `<div class="doc-shell">
      <div class="doc-head">
        <div>
          <p class="doc-brand">Milestone Institute of Technology</p>
          <h1>Official Fee Receipt</h1>
          <p class="meta">Receipt No: PAY-${escapeHtml(tx?.id)} · Issued ${escapeHtml(paidDate)}</p>
        </div>
        <div style="text-align:right">
          <strong style="font-size:13px">${tx?.reversed_at ? 'REVERSED RECEIPT' : 'PAID'}</strong>
          <p class="meta">${escapeHtml(tx?.method || 'CASH')}</p>
        </div>
      </div>
      <div class="grid">
        <div class="cell"><small>Student Name</small><strong>${escapeHtml(tx?.student_name || '-')}</strong></div>
        <div class="cell"><small>Admission Number</small><strong>${escapeHtml(tx?.admission_number || '-')}</strong></div>
        <div class="cell"><small>Course</small><strong>${escapeHtml(tx?.course_name || 'Enrollment Fee')}</strong></div>
        <div class="cell"><small>Reference / UTR</small><strong>${escapeHtml(tx?.reference || 'N/A')}</strong></div>
      </div>
      <div class="amount-box">
        <div><small style="color:#855229;font-weight:700">AMOUNT RECEIVED</small><div style="font-size:24px;font-weight:800;color:#171717">${escapeHtml(formatINR(tx?.amount || 0))}</div></div>
        <div style="text-align:right"><small style="color:#66625c">REMAINING BALANCE</small><div style="font-size:16px;font-weight:700">${escapeHtml(formatINR(tx?.fee_balance || 0))}</div></div>
      </div>
      ${tx?.remarks ? `<p class="meta"><strong>Remarks:</strong> ${escapeHtml(tx.remarks)}</p>` : ''}
      <p class="meta" style="margin-top:26px">Computer-generated institute receipt via MIT-ERP.</p>
    </div>`,
  });
}

/** Open a printable Course Completion Certificate for an eligible enrollment. */
export function printCompletionCertificate({ studentName, admissionNumber, courseName, issuedDate, attendanceRate }) {
  return openPrintDocument({
    title: `Completion Certificate - ${studentName || 'Student'}`,
    htmlBody: `<div class="doc-shell"><div class="cert-frame">
      <p class="doc-brand">Milestone Institute of Technology</p>
      <h1 style="font-size:28px;letter-spacing:-.5px">Certificate of Completion</h1>
      <p class="meta" style="font-size:14px;margin-top:16px">This certifies that</p>
      <div class="cert-name">${escapeHtml(studentName)}</div>
      <p class="meta">Admission No: <strong>${escapeHtml(admissionNumber || '-')}</strong></p>
      <p class="meta" style="font-size:14px;margin-top:16px">has successfully completed all coursework, attendance (${escapeHtml(attendanceRate ?? 100)}%), and assessments for</p>
      <div class="cert-course">${escapeHtml(courseName)}</div>
      <div class="grid" style="margin-top:34px;text-align:center">
        <div class="cell"><small>Issued On</small><strong>${escapeHtml(issuedDate || formatRecordValue('date', indiaTodayIso()))}</strong></div>
        <div class="cell"><small>Authorized Signatory</small><strong>Academic Director, MIT</strong></div>
      </div>
    </div></div>`,
  });
}

/** 3-option segmented control for Light, Dark, and System themes. */
export function ThemeSegmentedControl({ className = '', ariaLabel = 'Color theme' }) {
  const { preference, setPreference } = useThemePreference();
  const radioRefs = useRef([]);

  const handleKeyDown = (event, index) => {
    const nextIndex = getNextRadioIndex(index, event.key, THEME_OPTIONS.length);
    if (nextIndex < 0) return;
    event.preventDefault();
    const nextOption = THEME_OPTIONS[nextIndex];
    if (!nextOption) return;
    setPreference(nextOption.value);
    radioRefs.current[nextIndex]?.focus();
  };

  return (
    <div className={`theme-segmented ${className}`.trim()} role="radiogroup" aria-label={ariaLabel}>
      {THEME_OPTIONS.map((option, index) => {
        const active = preference === option.value;
        return (
          <button
            key={option.value}
            ref={node => { radioRefs.current[index] = node; }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            className={`theme-segmented-btn ${active ? 'is-active' : ''}`}
            onClick={() => setPreference(option.value)}
            onKeyDown={event => handleKeyDown(event, index)}
          >
            <AppIcon name={option.icon} size={13} />
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Compact topbar theme switcher menu with Light, Dark, and System options. */
export function ThemeMenuButton() {
  const { preference, resolved, setPreference } = useThemePreference();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const optionRefs = useRef([]);
  const currentOption = THEME_OPTIONS.find(option => option.value === preference) || THEME_OPTIONS[2];

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const openAndFocus = targetIndex => {
    setOpen(true);
    requestAnimationFrame(() => {
      const idx = targetIndex >= 0
        ? targetIndex
        : Math.max(0, THEME_OPTIONS.findIndex(option => option.value === preference));
      optionRefs.current[idx]?.focus();
    });
  };

  const handleOptionKeyDown = (event, index) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu(true);
      return;
    }
    const nextIndex = getNextRadioIndex(index, event.key, THEME_OPTIONS.length);
    if (nextIndex < 0) return;
    event.preventDefault();
    optionRefs.current[nextIndex]?.focus();
  };

  return (
    <div
      className="header-theme-wrap"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="header-theme-btn"
        aria-label={`Theme: ${currentOption.label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`Theme: ${currentOption.label} (${resolved})`}
        onClick={() => (open ? closeMenu(false) : openAndFocus(-1))}
        onKeyDown={event => {
          if (event.key === 'Escape' && open) {
            event.preventDefault();
            closeMenu(true);
          } else if (event.key === 'ArrowDown') {
            event.preventDefault();
            openAndFocus(0);
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            openAndFocus(THEME_OPTIONS.length - 1);
          }
        }}
      >
        <AppIcon name={currentOption.icon} size={15} />
        <span className="header-theme-label">{currentOption.label}</span>
      </button>
      {open && (
        <div
          className="header-theme-menu"
          role="radiogroup"
          aria-label="Theme mode"
        >
          {THEME_OPTIONS.map((option, index) => {
            const active = preference === option.value;
            return (
              <button
                key={option.value}
                ref={node => { optionRefs.current[index] = node; }}
                type="button"
                role="radio"
                aria-checked={active}
                tabIndex={active ? 0 : -1}
                className={`header-theme-option ${active ? 'is-active' : ''}`}
                onClick={() => {
                  setPreference(option.value);
                  closeMenu(true);
                }}
                onKeyDown={event => handleOptionKeyDown(event, index)}
              >
                <span className="header-theme-option-copy">
                  <AppIcon name={option.icon} size={15} />
                  <span>
                    {option.label}
                    {option.value === 'system' && <small> ({resolved})</small>}
                  </span>
                </span>
                {active && <AppIcon name="check" size={14} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
