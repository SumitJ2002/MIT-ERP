import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppIcon, useDialogFocusTrap } from './shared';

/** Filter command palette entries against a user search string cleanly. */
export function filterCommandItems(commands = [], query = '') {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return commands;
  const tokens = q.split(/\s+/).filter(Boolean);
  return commands.filter(item => {
    const haystack = `${item.group || ''} ${item.label || ''} ${item.hint || ''} ${item.keywords || ''}`.toLowerCase();
    return tokens.every(tok => haystack.includes(tok));
  });
}

/** Validate only the controls inside a visible wizard step container while leaving other steps mounted. */
export function validateWizardStepFields(stepNode) {
  if (!stepNode || typeof stepNode.querySelectorAll !== 'function') return true;
  const controls = Array.from(stepNode.querySelectorAll('input, select, textarea'));
  for (const control of controls) {
    if (control.disabled || control.type === 'hidden') continue;
    if (typeof control.checkValidity === 'function' && !control.checkValidity()) {
      control.reportValidity?.();
      control.focus?.();
      return false;
    }
  }
  return true;
}

/** Build uniform removable FilterChipsBar items from shared dashboard/view filter state. */
export function buildScopeFilterChips({
  period,
  setPeriod,
  periodLabels = { MONTH: 'This month', '30D': 'Last 30d', '7D': 'Last 7d' },
  search,
  setSearch,
  statusFilter,
  setStatusFilter,
  statusLabels = {},
  selectedDepartment,
  setSelectedDepartment,
  selectedFaculty,
  setSelectedFaculty,
  selectedBatch,
  setSelectedBatch,
  batchOptions = [],
  selectedModule,
  setSelectedModule,
  selectedStudent,
  setSelectedStudent,
  extraChips = [],
} = {}) {
  const chips = [];
  if (period && period !== 'ALL' && setPeriod) {
    chips.push({ key: 'period', label: `Period: ${periodLabels[period] || period}`, onRemove: () => setPeriod('ALL') });
  }
  if (String(search || '').trim() && setSearch) {
    chips.push({ key: 'search', label: `Search: "${String(search).trim()}"`, onRemove: () => setSearch('') });
  }
  if (statusFilter && statusFilter !== 'ALL' && setStatusFilter) {
    chips.push({ key: 'status', label: `Status: ${statusLabels[statusFilter] || statusFilter}`, onRemove: () => setStatusFilter('ALL') });
  }
  if (selectedDepartment && selectedDepartment !== 'ALL' && setSelectedDepartment) {
    chips.push({ key: 'dept', label: `Dept: ${selectedDepartment}`, onRemove: () => setSelectedDepartment('ALL') });
  }
  if (selectedFaculty && selectedFaculty !== 'ALL' && setSelectedFaculty) {
    chips.push({ key: 'faculty', label: `Faculty: ${selectedFaculty}`, onRemove: () => setSelectedFaculty('ALL') });
  }
  if (selectedBatch && selectedBatch !== 'ALL' && setSelectedBatch) {
    const batchObj = batchOptions.find(b => b.key === selectedBatch);
    chips.push({ key: 'batch', label: `Batch: ${batchObj?.label || selectedBatch}`, onRemove: () => setSelectedBatch('ALL') });
  }
  if (selectedModule && selectedModule !== 'ALL' && setSelectedModule) {
    chips.push({ key: 'module', label: `Module: ${selectedModule}`, onRemove: () => setSelectedModule('ALL') });
  }
  if (selectedStudent && selectedStudent !== 'ALL' && setSelectedStudent) {
    chips.push({ key: 'student', label: `Student: ${selectedStudent}`, onRemove: () => setSelectedStudent('ALL') });
  }
  for (const extra of extraChips) {
    if (extra) chips.push(extra);
  }
  return chips;
}

/** Global Command Palette (Ctrl+K / Cmd+K) for fast workspace navigation and actions. */
export function CommandPaletteModal({ open, onClose, commands = [], activeSection = '' }) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  useDialogFocusTrap(containerRef, open, onClose);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  const filtered = useMemo(() => filterCommandItems(commands, query), [commands, query]);
  const safeIndex = filtered.length ? Math.min(activeIndex, filtered.length - 1) : 0;

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const grouped = [];
  const byGroup = new Map();
  filtered.forEach((cmd, flatIdx) => {
    const groupName = cmd.group || 'Commands';
    if (!byGroup.has(groupName)) {
      const bucket = { group: groupName, items: [] };
      byGroup.set(groupName, bucket);
      grouped.push(bucket);
    }
    byGroup.get(groupName).items.push({ ...cmd, flatIdx });
  });

  const runCommand = cmd => {
    if (!cmd) return;
    onClose?.();
    cmd.onSelect?.();
  };

  return (
    <div
      ref={containerRef}
      className="modal-backdrop-custom cmd-palette-backdrop"
      onClick={event => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <section className="cmd-palette-card" role="dialog" aria-modal="true" aria-label="Quick command palette">
        <div className="cmd-palette-search">
          <AppIcon name="search" size={16} />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded="true"
            aria-controls="cmd-palette-listbox"
            aria-activedescendant={filtered[safeIndex] ? `cmd-opt-${filtered[safeIndex].id}` : undefined}
            placeholder="Jump to workspace, sub-view, action, or theme..."
            value={query}
            onChange={event => setQuery(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                if (filtered.length) setActiveIndex(curr => (curr + 1) % filtered.length);
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                if (filtered.length) setActiveIndex(curr => (curr - 1 + filtered.length) % filtered.length);
              } else if (event.key === 'Enter' && filtered[safeIndex]) {
                event.preventDefault();
                runCommand(filtered[safeIndex]);
              }
            }}
          />
          <button type="button" className="btn btn-sm btn-outline-secondary cmd-palette-close-btn" onClick={onClose} aria-label="Close command palette">
            <AppIcon name="close" size={14} />
          </button>
        </div>

        <div id="cmd-palette-listbox" className="cmd-palette-results" role="listbox" aria-label="Available commands">
          {filtered.length === 0 ? (
            <div className="cmd-palette-empty">
              <AppIcon name="search" size={20} />
              <strong>No matching pages or actions</strong>
              <small>Try "students", "attendance", "leave", "fee", or "dark theme".</small>
            </div>
          ) : (
            grouped.map(sectionGroup => (
              <div className="cmd-palette-group" key={sectionGroup.group}>
                <div className="cmd-palette-group-label">{sectionGroup.group}</div>
                {sectionGroup.items.map(cmd => {
                  const isHighlighted = cmd.flatIdx === safeIndex;
                  const isCurrent = cmd.sectionName && cmd.sectionName === activeSection && !cmd.subLabel;
                  return (
                    <button
                      key={cmd.id}
                      id={`cmd-opt-${cmd.id}`}
                      type="button"
                      role="option"
                      aria-selected={isHighlighted}
                      className={`cmd-palette-item ${isHighlighted ? 'is-active' : ''}`}
                      onMouseEnter={() => setActiveIndex(cmd.flatIdx)}
                      onClick={() => runCommand(cmd)}
                    >
                      <span className="cmd-palette-item-icon">
                        <AppIcon name={cmd.icon || 'Overview'} size={15} />
                      </span>
                      <span className="cmd-palette-item-copy">
                        <strong>{cmd.label}</strong>
                        {cmd.hint && <small>{cmd.hint}</small>}
                      </span>
                      {isCurrent && <span className="cmd-palette-badge">Current</span>}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="cmd-palette-footer" aria-hidden="true">
          <span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span>
          <span><kbd>↵</kbd> Open</span>
          <span><kbd>Esc</kbd> Close</span>
        </div>
      </section>
    </div>
  );
}

/** Removable active-filter chip strip shown beneath toolbars. */
export function FilterChipsBar({ chips = [], onClearAll, className = '' }) {
  if (!Array.isArray(chips) || chips.length === 0) return null;
  return (
    <div className={`filter-chips-bar ${className}`.trim()} role="region" aria-label="Active filters">
      <span className="filter-chips-label">Filters:</span>
      <div className="filter-chips-list">
        {chips.map(chip => (
          <button
            key={chip.key}
            type="button"
            className="filter-chip-btn"
            aria-label={`Remove ${chip.label} filter`}
            onClick={chip.onRemove}
          >
            <span>{chip.label}</span>
            <AppIcon name="close" size={12} />
          </button>
        ))}
      </div>
      {onClearAll && chips.length > 1 && (
        <button type="button" className="btn btn-link btn-sm filter-chips-clear" onClick={onClearAll}>
          Clear all
        </button>
      )}
    </div>
  );
}

/** Floating multi-select bulk action bar positioned safely above mobile bottom navigation. */
export function BulkActionBar({ count = 0, itemLabel = 'selected', onClear, actions = [] }) {
  if (!count) return null;
  return (
    <div className="bulk-action-bar" role="region" aria-label="Bulk actions" aria-live="polite">
      <div className="bulk-action-summary">
        <span className="bulk-action-count">{count}</span>
        <span>{itemLabel}</span>
      </div>
      <div className="bulk-action-buttons">
        {actions.map(act => (
          <button
            key={act.key}
            type="button"
            className={`btn btn-sm button-icon ${act.tone === 'danger' ? 'btn-danger' : act.tone === 'primary' ? 'btn-primary' : 'btn-outline-secondary'}`}
            disabled={act.disabled}
            onClick={act.onClick}
          >
            {act.icon && <AppIcon name={act.icon} size={13} />}
            <span>{act.label}</span>
          </button>
        ))}
        {onClear && (
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onClear}>
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

/** Copy plain text to the system clipboard cleanly on secure or localhost HTTP origins. */
export async function copyTextSafely(text) {
  const raw = String(text ?? '');
  if (!raw) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(raw);
      return true;
    }
  } catch {
    // Fallback below handles restricted clipboard permissions.
  }
  if (typeof document === 'undefined') return false;
  try {
    const area = document.createElement('textarea');
    area.value = raw;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/** Button that copies text and displays temporary inline confirmation state. */
export function CopyButton({ text, label = 'Copy', copiedLabel = 'Copied', className = 'btn btn-sm btn-outline-secondary button-icon', ariaLabel, stopPropagation = false }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const handleCopy = async event => {
    if (stopPropagation) event.stopPropagation();
    const ok = await copyTextSafely(text);
    if (!ok) return;
    setCopied(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 1800);
  };

  return (
    <button
      type="button"
      className={`${className} ${copied ? 'is-copied' : ''}`.trim()}
      aria-label={ariaLabel || label}
      onClick={handleCopy}
    >
      <AppIcon name={copied ? 'check' : 'copy'} size={13} />
      <span>{copied ? copiedLabel : label}</span>
    </button>
  );
}

/** Sort directory student cards by name, latest admission, pending fee balance, or admission number. */
export function sortStudentsList(rows = [], sortBy = 'name') {
  const list = [...rows];
  if (sortBy === 'balance') {
    return list.sort((a, b) => (Number(b.fee_summary?.balance || 0) - Number(a.fee_summary?.balance || 0)) || String(a.name || '').localeCompare(String(b.name || '')));
  }
  if (sortBy === 'recent') {
    return list.sort((a, b) => String(b.admission_date || '').localeCompare(String(a.admission_date || '')) || (Number(b.id || 0) - Number(a.id || 0)));
  }
  if (sortBy === 'admission') {
    return list.sort((a, b) => String(a.admission_number || '').localeCompare(String(b.admission_number || ''), undefined, { numeric: true }));
  }
  return list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
}

/** Sort department-grouped student fee cards cleanly. */
export function sortFeeStudentGroups(students = [], sortBy = 'name') {
  const list = [...students];
  if (sortBy === 'balance') {
    return list.sort((a, b) => (Number(b.balance || 0) - Number(a.balance || 0)) || a.name.localeCompare(b.name));
  }
  if (sortBy === 'paid') {
    return list.sort((a, b) => (Number(b.totalPaid || 0) - Number(a.totalPaid || 0)) || a.name.localeCompare(b.name));
  }
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

/** Evaluate password strength & confirmation match for inline security feedback. */
export function evaluatePasswordStrength(password = '', confirmPassword = '') {
  const pwd = String(password || '');
  const confirm = String(confirmPassword || '');
  const minLength = pwd.length >= 8;
  const notNumeric = pwd.length > 0 && !/^\d+$/.test(pwd);
  const hasVariety = /[A-Za-z]/.test(pwd) && (/\d/.test(pwd) || /[^A-Za-z0-9]/.test(pwd));
  const hasConfirm = confirm.length > 0;
  const matches = hasConfirm && pwd === confirm;
  const checksPassed = (minLength ? 1 : 0) + (notNumeric ? 1 : 0) + (hasVariety ? 1 : 0);
  const level = !pwd ? 'empty' : (minLength && notNumeric && hasVariety ? 'strong' : (minLength && notNumeric) ? 'fair' : 'weak');
  const label = level === 'strong' ? 'Strong' : level === 'fair' ? 'Fair' : level === 'weak' ? 'Needs work' : '';
  const pct = !pwd ? 0 : Math.min(100, Math.round((checksPassed / 3) * 100));
  return { minLength, notNumeric, hasVariety, hasConfirm, matches, level, label, pct };
}

/** Live inline password requirements & confirmation indicator. */
export function PasswordStrengthChecklist({ password = '', confirmPassword = '', showMatch = true }) {
  const info = evaluatePasswordStrength(password, confirmPassword);
  if (!password && !confirmPassword) return null;
  return (
    <div className="pw-strength-box" aria-live="polite">
      {password && (
        <div className="pw-strength-head">
          <div className="pw-strength-track" aria-hidden="true">
            <i className={`is-${info.level}`} style={{ width: `${info.pct}%` }} />
          </div>
          <span className={`pw-strength-label is-${info.level}`}>{info.label}</span>
        </div>
      )}
      <div className="pw-strength-pills">
        <span className={`pw-req-pill ${info.minLength ? 'is-met' : ''}`}>{info.minLength ? '✓' : '○'} 8+ chars</span>
        <span className={`pw-req-pill ${info.notNumeric ? 'is-met' : ''}`}>{info.notNumeric ? '✓' : '○'} Not digits only</span>
        <span className={`pw-req-pill ${info.hasVariety ? 'is-met' : ''}`}>{info.hasVariety ? '✓' : '○'} Mix letters &amp; numbers</span>
        {showMatch && info.hasConfirm && (
          <span className={`pw-req-pill ${info.matches ? 'is-met' : 'is-warn'}`}>
            {info.matches ? '✓ Passwords match' : '✕ Does not match'}
          </span>
        )}
      </div>
    </div>
  );
}

/** Floating Scroll-to-Top button shown after scrolling down long pages. */
export function ScrollTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onScroll = () => {
      const next = window.scrollY > 420;
      setVisible(curr => (curr === next ? curr : next));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;

  const scrollUp = () => {
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  };

  return (
    <button
      type="button"
      className="scroll-top-fab"
      onClick={scrollUp}
      aria-label="Scroll back to top"
      title="Back to top"
    >
      <AppIcon name="arrowUp" size={18} />
    </button>
  );
}
