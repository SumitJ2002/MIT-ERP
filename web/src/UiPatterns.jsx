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
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onClose} aria-label="Close command palette">
            Esc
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
