import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api, createIdempotencyKey } from './api';
import { useDebouncedValue } from './timing';
import { FilterChipsBar, buildScopeFilterChips } from './UiPatterns';
import {
  ANNOUNCEMENT_KIND_META,
  AnimatedTabs,
  AnnouncementDetailModal,
  AppIcon,
  ImageCropModal,
  RoleBadge,
  SwipeModalBackdrop,
  ThemedSelect,
  cardActionProps,
  confirmDialog,
  formatRecordValue,
  isAnnouncementVisibleToRole,
  useRowActionLock,
  useSubmitLock,
} from './shared';

const ENQ_STATUS_META = {
  NEW: { label: 'New', cls: 'is-planned' },
  CONTACTED: { label: 'Contacted', cls: 'is-ongoing' },
  DEMO_SCHEDULED: { label: 'Demo scheduled', cls: 'is-live' },
  FOLLOW_UP: { label: 'Follow up', cls: 'is-planned' },
  CONVERTED: { label: 'Converted', cls: 'is-completed' },
  CLOSED: { label: 'Closed', cls: 'is-unassigned' },
};

const LEAVE_STATUS_META = {
  PENDING: { label: 'Pending', cls: 'is-planned' },
  APPROVED: { label: 'Approved', cls: 'is-completed' },
  REJECTED: { label: 'Rejected', cls: 'is-unassigned' },
};

export function AnnouncementsView({ items = [], batches = [], isManager, userRole, onRefresh, notifyToast }) {
  const [kindFilter, setKindFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [audience, setAudience] = useState('ALL');
  const [bannerFile, setBannerFile] = useState(null);
  const [bannerPreview, setBannerPreview] = useState('');
  const [clearBanner, setClearBanner] = useState(false);
  const [bannerCropState, setBannerCropState] = useState(null);
  const [saving, runLocked] = useSubmitLock();
  const [isRowBusy, runRowAction] = useRowActionLock();
  const idemKeyRef = useRef('');
  const bannerObjectUrlRef = useRef('');
  const bannerCropObjectUrlRef = useRef('');
  const bannerInputRef = useRef(null);
  const debouncedSearch = useDebouncedValue(search, 180);
  const q = debouncedSearch.trim().toLowerCase();

  useEffect(() => () => {
    if (bannerObjectUrlRef.current) URL.revokeObjectURL(bannerObjectUrlRef.current);
    if (bannerCropObjectUrlRef.current) URL.revokeObjectURL(bannerCropObjectUrlRef.current);
  }, []);

  const revokeBannerPreviewUrl = () => {
    if (bannerObjectUrlRef.current) {
      URL.revokeObjectURL(bannerObjectUrlRef.current);
      bannerObjectUrlRef.current = '';
    }
  };

  const revokeBannerCropUrl = () => {
    if (bannerCropObjectUrlRef.current) {
      URL.revokeObjectURL(bannerCropObjectUrlRef.current);
      bannerCropObjectUrlRef.current = '';
    }
  };

  const roleScopedItems = useMemo(
    () => (items || []).filter(item => isAnnouncementVisibleToRole(item, userRole)),
    [items, userRole]
  );

  const filtered = useMemo(() => roleScopedItems.filter(item => {
    if (kindFilter !== 'ALL' && item.kind !== kindFilter) return false;
    if (!q) return true;
    return [item.title, item.message, item.created_by_name, item.batch_name].some(v => String(v || '').toLowerCase().includes(q));
  }), [roleScopedItems, kindFilter, q]);

  const openForm = (record = null) => {
    revokeBannerPreviewUrl();
    revokeBannerCropUrl();
    idemKeyRef.current = record ? '' : createIdempotencyKey();
    setEditing(record);
    setAudience(record?.audience || 'ALL');
    setBannerFile(null);
    setClearBanner(false);
    setBannerCropState(null);
    setBannerPreview(record?.banner || '');
    setShowModal(true);
  };

  const handleBannerChange = event => {
    const file = event.target.files?.[0] || null;
    if (!file) return;
    revokeBannerCropUrl();
    const url = URL.createObjectURL(file);
    bannerCropObjectUrlRef.current = url;
    setBannerCropState({ src: url, originalFile: file });
  };

  const handleRemoveBanner = () => {
    revokeBannerPreviewUrl();
    revokeBannerCropUrl();
    setBannerFile(null);
    setBannerPreview('');
    setBannerCropState(null);
    setClearBanner(true);
    if (bannerInputRef.current) bannerInputRef.current.value = '';
  };

  const closeBannerCrop = () => {
    revokeBannerCropUrl();
    setBannerCropState(null);
    if (bannerInputRef.current) bannerInputRef.current.value = '';
  };

  const useOriginalBanner = () => {
    if (!bannerCropState?.originalFile) {
      closeBannerCrop();
      return;
    }
    revokeBannerPreviewUrl();
    const nextUrl = URL.createObjectURL(bannerCropState.originalFile);
    bannerObjectUrlRef.current = nextUrl;
    setBannerFile(bannerCropState.originalFile);
    setClearBanner(false);
    setBannerPreview(nextUrl);
    closeBannerCrop();
  };

  const applyCroppedBanner = (croppedFile, previewDataUrl) => {
    revokeBannerPreviewUrl();
    setBannerFile(croppedFile);
    setClearBanner(false);
    setBannerPreview(previewDataUrl);
    closeBannerCrop();
  };

  const handleSave = async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get('title') || '').trim();
    const message = String(form.get('message') || '').trim();
    const kind = form.get('kind') || 'NOTICE';
    const batchVal = audience === 'BATCH' ? (Number(form.get('batch')) || null) : null;
    const eventDate = form.get('event_date') || null;
    const isPinned = form.get('is_pinned') === 'true';
    const isActive = form.get('is_active') !== 'false';

    let body;
    if (bannerFile || clearBanner) {
      const fd = new FormData();
      fd.set('title', title);
      fd.set('message', message);
      fd.set('kind', String(kind));
      fd.set('audience', audience);
      if (batchVal !== null) fd.set('batch', String(batchVal));
      if (eventDate) fd.set('event_date', String(eventDate));
      fd.set('is_pinned', isPinned ? 'true' : 'false');
      fd.set('is_active', isActive ? 'true' : 'false');
      if (bannerFile) fd.set('banner', bannerFile);
      if (clearBanner && !bannerFile) fd.set('clear_banner', 'true');
      body = fd;
    } else {
      body = JSON.stringify({
        title,
        message,
        kind,
        audience,
        batch: batchVal,
        event_date: eventDate,
        is_pinned: isPinned,
        is_active: isActive,
      });
    }

    await runLocked(async () => {
      try {
        await api(editing ? `/announcements/${editing.id}/` : '/announcements/', {
          method: editing ? 'PATCH' : 'POST',
          body,
          headers: !editing && idemKeyRef.current ? { 'X-Idempotency-Key': idemKeyRef.current } : undefined,
        });
        idemKeyRef.current = '';
        notifyToast?.(editing ? 'Notice updated' : 'Notice published', `${title} is now live.`);
        revokeBannerPreviewUrl();
        setShowModal(false);
        setEditing(null);
        setBannerFile(null);
        setClearBanner(false);
        setBannerPreview('');
        await onRefresh?.();
      } catch (e) {
        notifyToast?.('Could not save notice', e.message, 'error');
      }
    });
  };

  const togglePin = item => runRowAction(`ann-pin-${item.id}`, async () => {
    try {
      await api(`/announcements/${item.id}/`, { method: 'PATCH', body: JSON.stringify({ is_pinned: !item.is_pinned }) });
      await onRefresh?.();
    } catch (e) {
      notifyToast?.('Error', e.message, 'error');
    }
  });

  const deleteItem = async item => {
    const confirmed = await confirmDialog({
      title: 'Delete notice',
      message: `Delete notice "${item.title}"?`,
      confirmLabel: 'Delete',
    });
    if (!confirmed) return undefined;
    return runRowAction(`ann-del-${item.id}`, async () => {
      try {
        await api(`/announcements/${item.id}/`, { method: 'DELETE' });
        notifyToast?.('Notice deleted', `${item.title} was removed.`);
        await onRefresh?.();
      } catch (e) {
        notifyToast?.('Error', e.message, 'error');
      }
    });
  };

  return (
    <div className="ses-wrap" style={{ overflowX: 'clip' }}>
      <div className="enr-top-bar">
        <div className="search-input-wrap" style={{ maxWidth: 280 }}>
          <AppIcon name="search" size={14} className="search-input-icon" />
          <input className="form-control form-control-sm" type="search" placeholder="Search notices, events..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <div className="d-flex gap-1 flex-wrap align-items-center">
          {['ALL', 'NOTICE', 'EVENT', 'NEWS', 'HOLIDAY'].map(k => (
            <button key={k} type="button" className={`btn btn-sm ${kindFilter === k ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setKindFilter(k)}>
              {k === 'ALL' ? `All (${roleScopedItems.length})` : ANNOUNCEMENT_KIND_META[k]?.label || k}
            </button>
          ))}
          {isManager && (
            <button type="button" className="btn btn-sm btn-primary button-icon ms-1" onClick={() => openForm()}>
              <AppIcon name="plus" size={13} />Post notice / event
            </button>
          )}
        </div>
      </div>

      {(() => {
        const annChips = buildScopeFilterChips({
          search,
          setSearch,
          extraChips: kindFilter !== 'ALL'
            ? [{ key: 'kind', label: `Type: ${ANNOUNCEMENT_KIND_META[kindFilter]?.label || kindFilter}`, onRemove: () => setKindFilter('ALL') }]
            : [],
        });
        return (
          <>
            <FilterChipsBar chips={annChips} onClearAll={() => { setSearch(''); setKindFilter('ALL'); }} />
            {filtered.length === 0 ? (
              <div className="empty-state">
                <span className="empty-state-icon"><AppIcon name="Notices & Events" size={22} /></span>
                <strong>{annChips.length > 0 ? 'No notices match this filter' : 'No notices or events yet'}</strong>
                <small>{annChips.length > 0 ? 'Try clearing search or category filters.' : (isManager ? 'Post announcements, workshop dates, or holidays for staff, faculty, and students.' : 'Institute announcements and upcoming event dates will appear here.')}</small>
                <div className="d-flex gap-2 flex-wrap justify-content-center mt-2">
                  {annChips.length > 0 && (
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => { setSearch(''); setKindFilter('ALL'); }}>
                      Clear filters
                    </button>
                  )}
                  {annChips.length === 0 && isManager && (
                    <button type="button" className="btn btn-sm btn-primary button-icon" onClick={() => openForm()}>
                      <AppIcon name="plus" size={13} />Post notice / event
                    </button>
                  )}
                </div>
              </div>
            ) : (
        <div className="dir-grid">
          {filtered.map(item => {
            const kMeta = ANNOUNCEMENT_KIND_META[item.kind] || ANNOUNCEMENT_KIND_META.NOTICE;
            return (
              <article
                className={`dir-card is-clickable ${item.is_pinned ? 'is-selected' : ''}`}
                key={item.id}
                {...cardActionProps(true, selectedItem?.id === item.id, () => setSelectedItem(item), `View details for ${item.title}`)}
              >
                {item.banner && (
                  <div className="ann-card-banner">
                    <img src={item.banner} alt={item.title} loading="lazy" decoding="async" />
                  </div>
                )}
                <div className="d-flex align-items-start justify-content-between gap-2">
                  <div>
                    <div className="d-flex align-items-center gap-1 flex-wrap mb-1">
                      <span className={`mod-assign-pill ${kMeta.cls}`}>{kMeta.label}</span>
                      {item.is_pinned && <span className="cm-subpill">Pinned</span>}
                      <span className="enr-count-chip">{item.audience === 'BATCH' ? `Batch: ${item.batch_name || 'Target'}` : item.audience}</span>
                      {!item.is_active && <span className="mod-assign-pill is-unassigned">Hidden</span>}
                    </div>
                    <h4 className="m-0">{item.title}</h4>
                  </div>
                  <span className="cm-chevron" aria-hidden="true">›</span>
                </div>
                <p className="dir-card-desc mb-0" style={{ whiteSpace: 'pre-line' }}>{item.message}</p>
                <div className="card-meta-stack">
                  {item.event_date && <span className="card-meta-item"><AppIcon name="calendar" size={12} />Event date: {formatRecordValue('date', item.event_date)}</span>}
                  <span className="card-meta-item"><AppIcon name="clock" size={12} />Posted {formatRecordValue('created_at', item.created_at)} by {item.created_by_name}</span>
                </div>
                {isManager && (
                  <div className="dir-card-actions" onClick={e => e.stopPropagation()}>
                    <button type="button" className="btn btn-sm btn-outline-secondary" disabled={isRowBusy(`ann-pin-${item.id}`)} onClick={() => togglePin(item)}>{item.is_pinned ? 'Unpin' : 'Pin'}</button>
                    <button type="button" className="btn btn-sm btn-outline-primary button-icon btn-mobile-icon" aria-label={`Edit ${item.title}`} title="Edit" onClick={() => openForm(item)}><AppIcon name="edit" size={14} /><span className="mobile-btn-label">Edit</span></button>
                    <button type="button" className="btn btn-sm btn-outline-danger button-icon btn-mobile-icon" aria-label={`Delete ${item.title}`} title="Delete" disabled={isRowBusy(`ann-del-${item.id}`)} onClick={() => deleteItem(item)}><AppIcon name="trash" size={14} /><span className="mobile-btn-label">Delete</span></button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
          </>
        );
      })()}

      <AnnouncementDetailModal
        announcement={selectedItem}
        onClose={() => setSelectedItem(null)}
        isManager={isManager}
        onEdit={openForm}
        onDelete={deleteItem}
      />

      {showModal && (
        <SwipeModalBackdrop onClose={() => { revokeBannerPreviewUrl(); setShowModal(false); setEditing(null); }}>
          <form key={editing?.id || 'new-ann'} className="create-card create-card-scroll" role="dialog" aria-modal="true" aria-labelledby="ann-modal-title" onSubmit={handleSave}>
            <div className="d-flex justify-content-between align-items-start">
              <div><p className="eyebrow">NOTICE BOARD</p><h2 id="ann-modal-title">{editing ? 'Edit notice / event' : 'Post notice / event'}</h2></div>
              <button type="button" className="btn btn-sm btn-outline-secondary button-icon btn-mobile-icon" aria-label="Close" title="Close" onClick={() => { revokeBannerPreviewUrl(); setShowModal(false); setEditing(null); }}><AppIcon name="close" size={15} /><span className="mobile-btn-label">Close</span></button>
            </div>
            <label className="form-label mt-3" htmlFor="ann-title">Title</label>
            <input id="ann-title" className="form-control" name="title" defaultValue={editing?.title || ''} required />
            <div className="row g-2">
              <div className="col-sm-6">
                <label className="form-label mt-3" htmlFor="ann-kind">Type</label>
                <ThemedSelect id="ann-kind" name="kind" defaultValue={editing?.kind || 'NOTICE'}>
                  <option value="NOTICE">Notice</option>
                  <option value="EVENT">Event</option>
                  <option value="NEWS">News</option>
                  <option value="HOLIDAY">Holiday</option>
                </ThemedSelect>
              </div>
              <div className="col-sm-6">
                <label className="form-label mt-3" htmlFor="ann-audience">Audience</label>
                <ThemedSelect id="ann-audience" name="audience" value={audience} onChange={e => setAudience(e.target.value)}>
                  <option value="ALL">Everyone</option>
                  <option value="STUDENTS">Students only</option>
                  <option value="FACULTY">Faculty only (hidden from students)</option>
                  <option value="STAFF">Managing Staff only (hidden from students)</option>
                  <option value="BATCH">Specific Batch</option>
                </ThemedSelect>
              </div>
            </div>
            {audience === 'BATCH' && (
              <>
                <label className="form-label mt-3" htmlFor="ann-batch">Target batch</label>
                <ThemedSelect id="ann-batch" name="batch" defaultValue={editing?.batch ? String(editing.batch) : ''} required>
                  <option value="" disabled>Select batch</option>
                  {batches.map(b => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
                </ThemedSelect>
              </>
            )}
            <label className="form-label mt-3" htmlFor="ann-banner">Banner image (optional)</label>
            <input
              id="ann-banner"
              ref={bannerInputRef}
              className="form-control"
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp"
              onChange={handleBannerChange}
            />
            <small className="muted">Shown in the Overview slideshow and notice card (PNG, JPG, GIF, or WebP, max 5 MB).</small>
            {bannerPreview && (
              <div className="ann-upload-preview mt-2">
                <img src={bannerPreview} alt="Banner preview" />
                <div className="ann-upload-actions">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary button-icon"
                    onClick={() => setBannerCropState({ src: bannerPreview, originalFile: null })}
                  >
                    <AppIcon name="crop" size={13} />Crop banner
                  </button>
                  <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={handleRemoveBanner}>
                    <AppIcon name="trash" size={13} />Remove banner
                  </button>
                </div>
              </div>
            )}
            <label className="form-label mt-3" htmlFor="ann-message">Message</label>
            <textarea id="ann-message" className="form-control" name="message" rows="3" defaultValue={editing?.message || ''} required />
            <div className="row g-2">
              <div className="col-sm-6">
                <label className="form-label mt-3" htmlFor="ann-event-date">Event / target date (optional)</label>
                <input id="ann-event-date" className="form-control" name="event_date" type="date" defaultValue={editing?.event_date || ''} />
              </div>
              <div className="col-sm-6">
                <label className="form-label mt-3" htmlFor="ann-pinned">Pin to Overview</label>
                <ThemedSelect id="ann-pinned" name="is_pinned" defaultValue={editing?.is_pinned ? 'true' : 'false'}>
                  <option value="false">Normal</option>
                  <option value="true">Pinned highlight</option>
                </ThemedSelect>
              </div>
            </div>
            <div className="d-flex justify-content-end gap-2 mt-4">
              <button type="button" className="btn btn-outline-secondary" onClick={() => { revokeBannerPreviewUrl(); closeBannerCrop(); setShowModal(false); setEditing(null); }} disabled={saving}>Cancel</button>
              <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : editing ? 'Save changes' : 'Publish'}</button>
            </div>
          </form>
        </SwipeModalBackdrop>
      )}
      {bannerCropState?.src && (
        <ImageCropModal
          imageUrl={bannerCropState.src}
          title="Crop event / announcement banner"
          subtitle="Drag the image and adjust zoom to frame a clean 16:9 banner."
          confirmLabel="Use cropped banner"
          fileNamePrefix="announcement-banner"
          outputWidth={1280}
          outputHeight={720}
          isWide
          onSkip={bannerCropState.originalFile ? useOriginalBanner : undefined}
          onCancel={closeBannerCrop}
          onApply={applyCroppedBanner}
        />
      )}
    </div>
  );
}

export function EnquiriesView({ items = [], departments = [], courses = [], onRefresh, onConvertToStudent, notifyToast }) {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [selectedDept, setSelectedDept] = useState('');
  const [saving, runLocked] = useSubmitLock();
  const [isRowBusy, runRowAction] = useRowActionLock();
  const idemKeyRef = useRef('');
  const debouncedSearch = useDebouncedValue(search, 180);
  const q = debouncedSearch.trim().toLowerCase();

  const filtered = useMemo(() => (items || []).filter(row => {
    if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
    if (!q) return true;
    return [row.name, row.phone, row.email, row.course_name, row.source, row.notes].some(v => String(v || '').toLowerCase().includes(q));
  }), [items, statusFilter, q]);

  const deptCourses = useMemo(() => (selectedDept ? courses.filter(c => String(c.department) === String(selectedDept)) : courses), [courses, selectedDept]);

  const openForm = (record = null) => {
    idemKeyRef.current = record ? '' : createIdempotencyKey();
    setEditing(record);
    setSelectedDept(record?.department ? String(record.department) : '');
    setShowModal(true);
  };

  const handleSave = async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      name: String(form.get('name') || '').trim(),
      phone: String(form.get('phone') || '').trim(),
      email: String(form.get('email') || '').trim(),
      department: selectedDept ? Number(selectedDept) : null,
      course: form.get('course') ? Number(form.get('course')) : null,
      source: String(form.get('source') || 'Walk-in').trim(),
      status: form.get('status') || 'NEW',
      follow_up_date: form.get('follow_up_date') || null,
      notes: String(form.get('notes') || '').trim(),
    };
    await runLocked(async () => {
      try {
        await api(editing ? `/enquiries/${editing.id}/` : '/enquiries/', {
          method: editing ? 'PATCH' : 'POST',
          body: JSON.stringify(payload),
          headers: !editing && idemKeyRef.current ? { 'X-Idempotency-Key': idemKeyRef.current } : undefined,
        });
        idemKeyRef.current = '';
        notifyToast?.(editing ? 'Enquiry updated' : 'Enquiry recorded', `${payload.name} saved.`);
        setShowModal(false);
        setEditing(null);
        await onRefresh?.();
      } catch (e) {
        notifyToast?.('Error saving enquiry', e.message, 'error');
      }
    });
  };

  const deleteEnquiry = async row => {
    const confirmed = await confirmDialog({
      title: 'Delete enquiry',
      message: `Delete enquiry for "${row.name}"?`,
      confirmLabel: 'Delete',
    });
    if (!confirmed) return undefined;
    return runRowAction(`enq-del-${row.id}`, async () => {
      try {
        await api(`/enquiries/${row.id}/`, { method: 'DELETE' });
        notifyToast?.('Enquiry deleted', `${row.name} was removed.`);
        await onRefresh?.();
      } catch (e) {
        notifyToast?.('Error', e.message, 'error');
      }
    });
  };

  return (
    <div className="ses-wrap" style={{ overflowX: 'clip' }}>
      <div className="enr-top-bar">
        <div className="search-input-wrap" style={{ maxWidth: 280 }}>
          <AppIcon name="search" size={14} className="search-input-icon" />
          <input className="form-control form-control-sm" type="search" placeholder="Search lead name, phone, course..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <div className="d-flex gap-1 flex-wrap align-items-center">
          {['ALL', 'NEW', 'CONTACTED', 'DEMO_SCHEDULED', 'FOLLOW_UP', 'CONVERTED'].map(st => (
            <button key={st} type="button" className={`btn btn-sm ${statusFilter === st ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setStatusFilter(st)}>
              {st === 'ALL' ? `All (${items.length})` : ENQ_STATUS_META[st]?.label}
            </button>
          ))}
          <button type="button" className="btn btn-sm btn-primary button-icon ms-1" onClick={() => openForm()}>
            <AppIcon name="plus" size={13} />Add enquiry
          </button>
        </div>
      </div>

      {(() => {
        const enqChips = buildScopeFilterChips({
          search,
          setSearch,
          statusFilter,
          setStatusFilter,
          statusLabels: Object.fromEntries(Object.entries(ENQ_STATUS_META).map(([k, v]) => [k, v.label])),
        });
        return (
          <>
            <FilterChipsBar chips={enqChips} onClearAll={() => { setSearch(''); setStatusFilter('ALL'); }} />
            {filtered.length === 0 ? (
              <div className="empty-state">
                <span className="empty-state-icon"><AppIcon name="Students" size={22} /></span>
                <strong>{enqChips.length > 0 ? 'No enquiries matching filter' : 'No enquiries logged yet'}</strong>
                <small>{enqChips.length > 0 ? 'Try clearing search or status filters.' : 'Track walk-in, phone, or online leads and convert interested prospects directly into student admissions.'}</small>
                <div className="d-flex gap-2 flex-wrap justify-content-center mt-2">
                  {enqChips.length > 0 ? (
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => { setSearch(''); setStatusFilter('ALL'); }}>
                      Clear filters
                    </button>
                  ) : (
                    <button type="button" className="btn btn-sm btn-primary button-icon" onClick={() => openForm()}>
                      <AppIcon name="plus" size={13} />Add enquiry
                    </button>
                  )}
                </div>
              </div>
            ) : (
        <div className="dir-grid">
          {filtered.map(row => {
            const stMeta = ENQ_STATUS_META[row.status] || ENQ_STATUS_META.NEW;
            return (
              <article className="dir-card" key={row.id}>
                <div className="d-flex align-items-start justify-content-between gap-2">
                  <div>
                    <h4 className="m-0">{row.name}</h4>
                    <span className="cm-dept">{row.course_name || row.department_name || 'General enquiry'} · {row.source || 'Walk-in'}</span>
                  </div>
                  <span className={`mod-assign-pill ${stMeta.cls}`}>{stMeta.label}</span>
                </div>
                <div className="card-meta-stack">
                  {row.phone && <span className="card-meta-item"><AppIcon name="phone" size={12} />{row.phone}</span>}
                  {row.email && <span className="card-meta-item"><AppIcon name="mail" size={12} />{row.email}</span>}
                  {row.follow_up_date && <span className="card-meta-item"><AppIcon name="calendar" size={12} />Follow up: {formatRecordValue('date', row.follow_up_date)}</span>}
                </div>
                {row.notes && <p className="dir-card-desc mb-0">{row.notes}</p>}
                <div className="dir-card-actions">
                  {row.status !== 'CONVERTED' && (
                    <button type="button" className="btn btn-sm btn-primary button-icon" onClick={() => onConvertToStudent?.(row)}>
                      <AppIcon name="userPlus" size={13} />Admit student
                    </button>
                  )}
                  <button type="button" className="btn btn-sm btn-outline-primary button-icon btn-mobile-icon" aria-label={`Edit enquiry ${row.name}`} title="Edit" onClick={() => openForm(row)}><AppIcon name="edit" size={14} /><span className="mobile-btn-label">Edit</span></button>
                  <button type="button" className="btn btn-sm btn-outline-danger button-icon btn-mobile-icon" aria-label={`Delete enquiry ${row.name}`} title="Delete" disabled={isRowBusy(`enq-del-${row.id}`)} onClick={() => deleteEnquiry(row)}><AppIcon name="trash" size={14} /></button>
                </div>
              </article>
            );
          })}
        </div>
      )}
          </>
        );
      })()}

      {showModal && (
        <SwipeModalBackdrop onClose={() => { setShowModal(false); setEditing(null); }}>
          <form key={editing?.id || 'new-enq'} className="create-card" role="dialog" aria-modal="true" aria-labelledby="enq-modal-title" onSubmit={handleSave}>
            <div className="d-flex justify-content-between align-items-start">
              <div><p className="eyebrow">COUNSELING PIPELINE</p><h2 id="enq-modal-title">{editing ? 'Edit enquiry' : 'New student enquiry'}</h2></div>
              <button type="button" className="btn btn-sm btn-outline-secondary button-icon btn-mobile-icon" aria-label="Close" title="Close" onClick={() => setShowModal(false)}><AppIcon name="close" size={15} /><span className="mobile-btn-label">Close</span></button>
            </div>
            <label className="form-label mt-3" htmlFor="enq-name">Prospect name</label>
            <input id="enq-name" className="form-control" name="name" defaultValue={editing?.name || ''} required />
            <div className="row g-2">
              <div className="col-sm-6">
                <label className="form-label mt-3" htmlFor="enq-phone">Phone</label>
                <input id="enq-phone" className="form-control" name="phone" defaultValue={editing?.phone || ''} />
              </div>
              <div className="col-sm-6">
                <label className="form-label mt-3" htmlFor="enq-email">Email</label>
                <input id="enq-email" className="form-control" name="email" type="email" defaultValue={editing?.email || ''} />
              </div>
            </div>
            <div className="row g-2">
              <div className="col-sm-6">
                <label className="form-label mt-3" htmlFor="enq-dept">Department</label>
                <ThemedSelect id="enq-dept" name="department" value={selectedDept} onChange={e => setSelectedDept(e.target.value)}>
                  <option value="">Any department</option>
                  {departments.map(d => <option key={d.id} value={String(d.id)}>{d.name}</option>)}
                </ThemedSelect>
              </div>
              <div className="col-sm-6">
                <label className="form-label mt-3" htmlFor="enq-course">Interested course</label>
                <ThemedSelect id="enq-course" name="course" defaultValue={editing?.course ? String(editing.course) : ''}>
                  <option value="">Undecided</option>
                  {deptCourses.map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
                </ThemedSelect>
              </div>
            </div>
            <div className="row g-2">
              <div className="col-sm-4">
                <label className="form-label mt-3" htmlFor="enq-source">Source</label>
                <ThemedSelect id="enq-source" name="source" defaultValue={editing?.source || 'Walk-in'}>
                  {['Walk-in', 'Phone Call', 'Website', 'Social Media', 'Referral'].map(s => <option key={s} value={s}>{s}</option>)}
                </ThemedSelect>
              </div>
              <div className="col-sm-4">
                <label className="form-label mt-3" htmlFor="enq-status">Stage</label>
                <ThemedSelect id="enq-status" name="status" defaultValue={editing?.status || 'NEW'}>
                  {Object.entries(ENQ_STATUS_META).map(([val, meta]) => <option key={val} value={val}>{meta.label}</option>)}
                </ThemedSelect>
              </div>
              <div className="col-sm-4">
                <label className="form-label mt-3" htmlFor="enq-followup">Follow-up date</label>
                <input id="enq-followup" className="form-control" name="follow_up_date" type="date" defaultValue={editing?.follow_up_date || ''} />
              </div>
            </div>
            <label className="form-label mt-3" htmlFor="enq-notes">Counselor notes</label>
            <textarea id="enq-notes" className="form-control" name="notes" rows="2" defaultValue={editing?.notes || ''} />
            <div className="d-flex justify-content-end gap-2 mt-4">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShowModal(false)} disabled={saving}>Cancel</button>
              <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save enquiry'}</button>
            </div>
          </form>
        </SwipeModalBackdrop>
      )}
    </div>
  );
}

export function FacultyOpsView({ tasks = [], reports = [], facultyList = [], batches = [], isManager, userRole, onRefresh, notifyToast }) {
  const [subTab, setSubTab] = useState('tasks');
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reviewingReport, setReviewingReport] = useState(null);
  const [saving, runLocked] = useSubmitLock();
  const [isRowBusy, runRowAction] = useRowActionLock();
  const idemKeyRef = useRef('');

  const createTask = async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await runLocked(async () => {
      try {
        await api('/faculty-tasks/', {
          method: 'POST',
          headers: idemKeyRef.current ? { 'X-Idempotency-Key': idemKeyRef.current } : undefined,
          body: JSON.stringify({
            faculty: Number(form.get('faculty')),
            batch: form.get('batch') ? Number(form.get('batch')) : null,
            title: String(form.get('title') || '').trim(),
            details: String(form.get('details') || '').trim(),
            due_date: form.get('due_date') || null,
          }),
        });
        idemKeyRef.current = '';
        notifyToast?.('Task assigned', 'Faculty task saved.');
        setShowTaskModal(false);
        await onRefresh?.();
      } catch (e) {
        notifyToast?.('Error', e.message, 'error');
      }
    });
  };

  const updateTaskStatus = (task, nextStatus) => runRowAction(`task-${task.id}`, async () => {
    try {
      await api(`/faculty-tasks/${task.id}/`, { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) });
      await onRefresh?.();
    } catch (e) {
      notifyToast?.('Error', e.message, 'error');
    }
  });

  const saveReport = async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await runLocked(async () => {
      try {
        if (reviewingReport) {
          await api(`/faculty-reports/${reviewingReport.id}/`, {
            method: 'PATCH',
            body: JSON.stringify({
              status: 'REVIEWED',
              admin_remarks: String(form.get('admin_remarks') || '').trim(),
            }),
          });
          notifyToast?.('Report reviewed', 'Review remarks saved.');
        } else {
          await api('/faculty-reports/', {
            method: 'POST',
            headers: idemKeyRef.current ? { 'X-Idempotency-Key': idemKeyRef.current } : undefined,
            body: JSON.stringify({
              batch: form.get('batch') ? Number(form.get('batch')) : null,
              period_start: form.get('period_start'),
              period_end: form.get('period_end'),
              details: String(form.get('details') || '').trim(),
              status: form.get('status') || 'SUBMITTED',
            }),
          });
          idemKeyRef.current = '';
          notifyToast?.('Report submitted', 'Faculty report recorded.');
        }
        setShowReportModal(false);
        setReviewingReport(null);
        await onRefresh?.();
      } catch (e) {
        notifyToast?.('Error', e.message, 'error');
      }
    });
  };

  return (
    <div className="ses-wrap" style={{ overflowX: 'clip' }}>
      <div className="enr-top-bar">
        <AnimatedTabs
          ariaLabel="Faculty tasks and reports"
          value={subTab}
          onChange={setSubTab}
          tabs={[
            { value: 'tasks', label: `Assigned tasks (${tasks.length})`, icon: 'checkCircle' },
            { value: 'reports', label: `Work reports (${reports.length})`, icon: 'Audit Logs' },
          ]}
        />
        <div className="d-flex gap-2">
          {subTab === 'tasks' && isManager && (
            <button type="button" className="btn btn-sm btn-primary button-icon" onClick={() => { idemKeyRef.current = createIdempotencyKey(); setShowTaskModal(true); }}>
              <AppIcon name="plus" size={13} />Assign task
            </button>
          )}
          {subTab === 'reports' && userRole === 'FACULTY' && (
            <button type="button" className="btn btn-sm btn-primary button-icon" onClick={() => { idemKeyRef.current = createIdempotencyKey(); setReviewingReport(null); setShowReportModal(true); }}>
              <AppIcon name="plus" size={13} />Submit report
            </button>
          )}
        </div>
      </div>

      {subTab === 'tasks' ? (
        tasks.length === 0 ? (
          <div className="empty-state"><strong>No tasks assigned yet</strong><small>{isManager ? 'Assign action items with due dates to faculty members.' : 'Tasks assigned to you by management will appear here.'}</small></div>
        ) : (
          <div className="dir-grid">
            {tasks.map(t => (
              <article className="dir-card" key={t.id}>
                <div className="d-flex justify-content-between align-items-start gap-2">
                  <div>
                    <h4 className="m-0">{t.title}</h4>
                    <span className="cm-dept">{t.faculty_name}{t.batch_name ? ` · ${t.batch_name}` : ''}</span>
                  </div>
                  <span className={`mod-assign-pill ${t.status === 'DONE' ? 'is-completed' : t.status === 'IN_PROGRESS' ? 'is-live' : 'is-planned'}`} style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>{t.status.replace('_', ' ')}</span>
                </div>
                {t.details && <p className="dir-card-desc mb-0">{t.details}</p>}
                {t.due_date && <small className="muted">Due {formatRecordValue('date', t.due_date)}</small>}
                <div className="dir-card-actions">
                  {t.status !== 'IN_PROGRESS' && <button type="button" className="btn btn-sm btn-outline-primary" disabled={isRowBusy(`task-${t.id}`)} onClick={() => updateTaskStatus(t, 'IN_PROGRESS')}>In progress</button>}
                  {t.status !== 'DONE' && <button type="button" className="btn btn-sm btn-outline-primary" disabled={isRowBusy(`task-${t.id}`)} onClick={() => updateTaskStatus(t, 'DONE')}>Mark done</button>}
                </div>
              </article>
            ))}
          </div>
        )
      ) : (
        reports.length === 0 ? (
          <div className="empty-state"><strong>No faculty reports yet</strong><small>Faculty periodic batch reports and review remarks appear here.</small></div>
        ) : (
          <div className="dir-grid">
            {reports.map(r => (
              <article className="dir-card" key={r.id}>
                <div className="d-flex justify-content-between align-items-start gap-2">
                  <div>
                    <h4 className="m-0">{r.faculty_name}</h4>
                    <span className="cm-dept">{formatRecordValue('date', r.period_start)} – {formatRecordValue('date', r.period_end)}{r.batch_name ? ` · ${r.batch_name}` : ''}</span>
                  </div>
                  <span className={`mod-assign-pill ${r.status === 'REVIEWED' ? 'is-completed' : r.status === 'SUBMITTED' ? 'is-live' : 'is-planned'}`}>{r.status}</span>
                </div>
                <p className="dir-card-desc mb-0">{r.details}</p>
                {r.admin_remarks && <small className="text-success fw-semibold">Review remarks: {r.admin_remarks}</small>}
                {isManager && r.status !== 'REVIEWED' && (
                  <div className="dir-card-actions">
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => { setReviewingReport(r); setShowReportModal(true); }}>Review report</button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )
      )}

      {showTaskModal && (
        <SwipeModalBackdrop onClose={() => setShowTaskModal(false)}>
          <form className="create-card" role="dialog" aria-modal="true" aria-labelledby="task-modal-title" onSubmit={createTask}>
            <div className="d-flex justify-content-between align-items-start">
              <div><p className="eyebrow">FACULTY OPERATIONS</p><h2 id="task-modal-title">Assign faculty task</h2></div>
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setShowTaskModal(false)}>Close</button>
            </div>
            <label className="form-label mt-3" htmlFor="task-faculty">Faculty</label>
            <ThemedSelect id="task-faculty" name="faculty" required defaultValue="">
              <option value="" disabled>Select faculty</option>
              {facultyList.map(f => <option key={f.id} value={String(f.id)}>{f.name}</option>)}
            </ThemedSelect>
            <label className="form-label mt-3" htmlFor="task-batch">Batch (optional)</label>
            <ThemedSelect id="task-batch" name="batch" defaultValue="">
              <option value="">General / All batches</option>
              {batches.map(b => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
            </ThemedSelect>
            <label className="form-label mt-3" htmlFor="task-title">Task title</label>
            <input id="task-title" className="form-control" name="title" required />
            <label className="form-label mt-3" htmlFor="task-details">Details</label>
            <textarea id="task-details" className="form-control" name="details" rows="2" />
            <label className="form-label mt-3" htmlFor="task-due">Due date</label>
            <input id="task-due" className="form-control" name="due_date" type="date" />
            <div className="d-flex justify-content-end gap-2 mt-4">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShowTaskModal(false)}>Cancel</button>
              <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Assign'}</button>
            </div>
          </form>
        </SwipeModalBackdrop>
      )}

      {showReportModal && (
        <SwipeModalBackdrop onClose={() => { setShowReportModal(false); setReviewingReport(null); }}>
          <form className="create-card" role="dialog" aria-modal="true" aria-labelledby="report-modal-title" onSubmit={saveReport}>
            <div className="d-flex justify-content-between align-items-start">
              <div><p className="eyebrow">FACULTY REPORT</p><h2 id="report-modal-title">{reviewingReport ? 'Review work report' : 'Submit work report'}</h2></div>
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setShowReportModal(false)}>Close</button>
            </div>
            {reviewingReport ? (
              <>
                <p className="muted mt-2">{reviewingReport.details}</p>
                <label className="form-label mt-3" htmlFor="report-admin-remarks">Review remarks</label>
                <textarea id="report-admin-remarks" className="form-control" name="admin_remarks" rows="3" defaultValue={reviewingReport.admin_remarks || ''} required />
              </>
            ) : (
              <>
                <label className="form-label mt-3" htmlFor="report-batch">Batch (optional)</label>
                <ThemedSelect id="report-batch" name="batch" defaultValue="">
                  <option value="">All assigned batches</option>
                  {batches.map(b => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
                </ThemedSelect>
                <div className="row g-2">
                  <div className="col-sm-6"><label className="form-label mt-3" htmlFor="report-start">Period start</label><input id="report-start" className="form-control" name="period_start" type="date" required /></div>
                  <div className="col-sm-6"><label className="form-label mt-3" htmlFor="report-end">Period end</label><input id="report-end" className="form-control" name="period_end" type="date" required /></div>
                </div>
                <label className="form-label mt-3" htmlFor="report-summary">Report summary</label>
                <textarea id="report-summary" className="form-control" name="details" rows="3" required />
                <input type="hidden" name="status" value="SUBMITTED" />
              </>
            )}
            <div className="d-flex justify-content-end gap-2 mt-4">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShowReportModal(false)}>Cancel</button>
              <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : reviewingReport ? 'Mark reviewed' : 'Submit'}</button>
            </div>
          </form>
        </SwipeModalBackdrop>
      )}
    </div>
  );
}

export function LeaveRequestsView({ items = [], batches = [], userRole, onRefresh, notifyToast }) {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showModal, setShowModal] = useState(false);
  const [reviewTarget, setReviewTarget] = useState(null);
  const [saving, runLocked] = useSubmitLock();
  const [isRowBusy, runRowAction] = useRowActionLock();
  const idemKeyRef = useRef('');
  const canApply = ['STUDENT', 'FACULTY'].includes(userRole);
  const canReview = ['ADMIN', 'STAFF', 'FACULTY'].includes(userRole);

  const filtered = useMemo(() => (items || []).filter(row => statusFilter === 'ALL' || row.status === statusFilter), [items, statusFilter]);

  const submitLeave = async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await runLocked(async () => {
      try {
        await api('/leave-requests/', {
          method: 'POST',
          headers: idemKeyRef.current ? { 'X-Idempotency-Key': idemKeyRef.current } : undefined,
          body: JSON.stringify({
            batch: form.get('batch') ? Number(form.get('batch')) : null,
            start_date: form.get('start_date'),
            end_date: form.get('end_date'),
            reason: String(form.get('reason') || '').trim(),
          }),
        });
        idemKeyRef.current = '';
        notifyToast?.('Leave request submitted', 'Pending review by management.');
        setShowModal(false);
        await onRefresh?.();
      } catch (e) {
        notifyToast?.('Error', e.message, 'error');
      }
    });
  };

  const handleReviewSubmit = event => {
    event.preventDefault();
    if (!reviewTarget) return undefined;
    const { row, decision } = reviewTarget;
    const form = new FormData(event.currentTarget);
    const notes = String(form.get('review_notes') || '').trim();
    return runRowAction(`leave-${row.id}`, async () => {
      try {
        await api(`/leave-requests/${row.id}/review/`, {
          method: 'POST',
          body: JSON.stringify({ status: decision, review_notes: notes }),
        });
        notifyToast?.(`Leave ${decision.toLowerCase()}`, `Updated leave request #${row.id}.`);
        setReviewTarget(null);
        await onRefresh?.();
      } catch (e) {
        notifyToast?.('Could not review', e.message, 'error');
      }
    });
  };

  return (
    <div className="ses-wrap" style={{ overflowX: 'clip' }}>
      <div className="enr-top-bar">
        <div className="d-flex gap-1 flex-wrap">
          {['ALL', 'PENDING', 'APPROVED', 'REJECTED'].map(st => (
            <button key={st} type="button" className={`btn btn-sm ${statusFilter === st ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setStatusFilter(st)}>
              {st === 'ALL' ? `All (${items.length})` : LEAVE_STATUS_META[st].label}
            </button>
          ))}
        </div>
        {canApply && (
          <button type="button" className="btn btn-sm btn-primary button-icon" onClick={() => { idemKeyRef.current = createIdempotencyKey(); setShowModal(true); }}>
            <AppIcon name="plus" size={13} />Request leave
          </button>
        )}
      </div>

      {(() => {
        const leaveChips = buildScopeFilterChips({
          statusFilter,
          setStatusFilter,
          statusLabels: Object.fromEntries(Object.entries(LEAVE_STATUS_META).map(([k, v]) => [k, v.label])),
        });
        return (
          <>
            <FilterChipsBar chips={leaveChips} onClearAll={() => setStatusFilter('ALL')} />
            {filtered.length === 0 ? (
              <div className="empty-state">
                <span className="empty-state-icon"><AppIcon name="mail" size={22} /></span>
                <strong>No leave requests</strong>
                <small>{leaveChips.length > 0 ? 'Switch to All to see other leave requests.' : (canApply ? 'Submit a leave request with dates and reason for approval.' : 'Student and faculty leave applications appear here.')}</small>
                <div className="d-flex gap-2 flex-wrap justify-content-center mt-2">
                  {leaveChips.length > 0 && (
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setStatusFilter('ALL')}>
                      Show all requests
                    </button>
                  )}
                  {leaveChips.length === 0 && canApply && (
                    <button type="button" className="btn btn-sm btn-primary button-icon" onClick={() => { idemKeyRef.current = createIdempotencyKey(); setShowModal(true); }}>
                      <AppIcon name="plus" size={13} />Request leave
                    </button>
                  )}
                </div>
              </div>
            ) : (
        <div className="dir-grid">
          {filtered.map(row => {
            const stMeta = LEAVE_STATUS_META[row.status] || LEAVE_STATUS_META.PENDING;
            const canDecide = canReview && row.status === 'PENDING' && !(userRole === 'FACULTY' && row.requester_role === 'FACULTY');
            return (
              <article className="dir-card" key={row.id}>
                <div className="d-flex justify-content-between align-items-start gap-2">
                  <div>
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                      <h4 className="m-0">{row.requester_name}</h4>
                      <RoleBadge role={row.requester_role} />
                    </div>
                    <span className="cm-dept">{formatRecordValue('date', row.start_date)} – {formatRecordValue('date', row.end_date)}{row.batch_name ? ` · ${row.batch_name}` : ''}</span>
                  </div>
                  <span className={`mod-assign-pill ${stMeta.cls}`}>{stMeta.label}</span>
                </div>
                <p className="dir-card-desc mb-0">{row.reason}</p>
                {row.review_notes && <small className="muted">Review note: {row.review_notes} ({row.reviewed_by_name})</small>}
                {canDecide && (
                  <div className="dir-card-actions">
                    <button type="button" className="btn btn-sm btn-outline-primary" disabled={isRowBusy(`leave-${row.id}`)} onClick={() => setReviewTarget({ row, decision: 'APPROVED' })}>Approve</button>
                    <button type="button" className="btn btn-sm btn-outline-danger" disabled={isRowBusy(`leave-${row.id}`)} onClick={() => setReviewTarget({ row, decision: 'REJECTED' })}>Reject</button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
          </>
        );
      })()}

      {showModal && (
        <SwipeModalBackdrop onClose={() => setShowModal(false)}>
          <form className="create-card" role="dialog" aria-modal="true" aria-labelledby="leave-modal-title" onSubmit={submitLeave}>
            <div className="d-flex justify-content-between align-items-start">
              <div><p className="eyebrow">LEAVE APPLICATION</p><h2 id="leave-modal-title">Request leave</h2></div>
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setShowModal(false)}>Close</button>
            </div>
            <label className="form-label mt-3" htmlFor="leave-batch">Batch (optional)</label>
            <ThemedSelect id="leave-batch" name="batch" defaultValue="">
              <option value="">All my batches</option>
              {batches.map(b => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
            </ThemedSelect>
            <div className="row g-2">
              <div className="col-sm-6"><label className="form-label mt-3" htmlFor="leave-start">From date</label><input id="leave-start" className="form-control" name="start_date" type="date" required /></div>
              <div className="col-sm-6"><label className="form-label mt-3" htmlFor="leave-end">To date</label><input id="leave-end" className="form-control" name="end_date" type="date" required /></div>
            </div>
            <label className="form-label mt-3" htmlFor="leave-reason">Reason</label>
            <textarea id="leave-reason" className="form-control" name="reason" rows="3" required />
            <div className="d-flex justify-content-end gap-2 mt-4">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="btn btn-primary" disabled={saving}>{saving ? 'Submitting...' : 'Submit request'}</button>
            </div>
          </form>
        </SwipeModalBackdrop>
      )}
      {reviewTarget && (
        <SwipeModalBackdrop onClose={() => setReviewTarget(null)}>
          <form className="create-card confirm-modal-card" role="dialog" aria-modal="true" aria-labelledby="leave-review-title" onSubmit={handleReviewSubmit}>
            <div className="d-flex justify-content-between align-items-start gap-2">
              <div>
                <p className="eyebrow">LEAVE REVIEW</p>
                <h2 id="leave-review-title">
                  {reviewTarget.decision === 'APPROVED' ? 'Approve leave' : 'Reject leave'} — {reviewTarget.row.requester_name}
                </h2>
              </div>
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setReviewTarget(null)}>Close</button>
            </div>
            <label className="form-label mt-3" htmlFor="leave-review-notes">Review note (optional)</label>
            <textarea id="leave-review-notes" className="form-control" name="review_notes" rows="2" placeholder="Optional note for applicant..." />
            <div className="d-flex justify-content-end gap-2 mt-4">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setReviewTarget(null)}>Cancel</button>
              <button
                type="submit"
                className={`btn ${reviewTarget.decision === 'REJECTED' ? 'btn-danger' : 'btn-primary'}`}
                disabled={isRowBusy(`leave-${reviewTarget.row.id}`)}
              >
                {reviewTarget.decision === 'APPROVED' ? 'Confirm approval' : 'Confirm rejection'}
              </button>
            </div>
          </form>
        </SwipeModalBackdrop>
      )}
    </div>
  );
}
