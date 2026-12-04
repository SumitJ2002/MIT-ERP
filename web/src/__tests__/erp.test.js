import { describe, expect, it } from 'vitest';
import {
  buildAutoBatchName,
  computeSelectionBaseFee,
  downloadCsv,
  escapeCsvCell,
  formatINR,
  formatTime12h,
  getFeeStatusMeta,
  matchesDateFilter,
  summarizeAttendanceStatuses,
  toIstDateIso,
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
});
