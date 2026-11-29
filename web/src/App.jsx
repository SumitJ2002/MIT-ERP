import React, { useEffect, useRef, useState } from 'react';
import { api } from './api';

const sections = ['Overview', 'Account Credentials', 'Students', 'Departments', 'Faculty', 'Courses', 'Modules', 'Module packages', 'Batches', 'Enrollments', 'Sessions', 'Attendance', 'Attendance reports', 'Fees', 'Payments'];
const apiResources = { Students: 'students', Faculty: 'faculty', Departments: 'departments', Courses: 'courses', Modules: 'modules', 'Module packages': 'module-packages', Batches: 'batches', Enrollments: 'enrollments', Sessions: 'sessions', Attendance: 'attendance', 'Attendance reports': 'attendance/report', Fees: 'fee-records', Payments: 'payments' };
const SIDEBAR_MIN_WIDTH = 200;
const SIDEBAR_MAX_WIDTH = 420;
const SIDEBAR_DEFAULT_WIDTH = 250;
const iconPaths = {
  Overview: ['M3 3h8v8H3z', 'M13 3h8v5h-8z', 'M13 10h8v11h-8z', 'M3 13h8v8H3z'],
  'Account Credentials': ['M7 14a5 5 0 1 1 4.2-2.3L21 21', 'M16 16l2-2', 'M18 18l2-2'],
  Students: ['M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8', 'M20 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
  Departments: ['M3 21h18', 'M5 21V5l7-2 7 2v16', 'M9 8h1', 'M14 8h1', 'M9 12h1', 'M14 12h1', 'M10 21v-5h4v5'],
  Faculty: ['M12 15a4 4 0 1 0 0-8 4 4 0 0 0 0 8', 'M5 21a7 7 0 0 1 14 0', 'm16 11 2 2 4-4'],
  Courses: ['M4 19.5A2.5 2.5 0 0 1 6.5 17H20', 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z'],
  Modules: ['M3 3h8v8H3z', 'M13 3h8v8h-8z', 'M3 13h8v8H3z', 'M13 13h8v8h-8z'],
  'Module packages': ['m12 3 9 5-9 5-9-5 9-5z', 'M3 8v8l9 5 9-5V8', 'M12 13v8'],
  Batches: ['M3 7h8v8H3z', 'M13 7h8v8h-8z', 'M8 17h8v4H8z', 'M7 3h10v2H7z'],
  Enrollments: ['M8 3h8l2 2h3v16H3V5h3l2-2z', 'M8 11h8', 'M8 15h8'],
  Sessions: ['M8 2v4', 'M16 2v4', 'M3 9h18', 'M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2z', 'm9 15 2 2 4-4'],
  Attendance: ['M22 11.1V12a10 10 0 1 1-5.9-9.1', 'm9 11 3 3L22 4'],
  'Attendance reports': ['M3 3v18h18', 'M8 16v-4', 'M13 16V8', 'M18 16v-7'],
  Fees: ['M4 3h16v18l-3-2-3 2-3-2-3 2-4-2V3z', 'M8 8h8', 'M8 12h8', 'M8 16h4'],
  Payments: ['M2 7h20v13H2z', 'M2 11h20', 'M6 16h4', 'M2 7l2-4h16l2 4'],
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
};

function AppIcon({ name, size = 18, className = '' }) {
  return <svg className={`app-icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{(iconPaths[name] || iconPaths.Overview).map((path, index) => <path d={path} key={`${name}-${index}`} />)}</svg>;
}

function RoleBadge({ role, size = 'sm' }) {
  if (!role) return null;
  const normalized = String(role).toUpperCase();
  const label = normalized === 'ADMIN' ? 'Admin' : normalized === 'FACULTY' ? 'Faculty' : 'Student';
  const icon = normalized === 'ADMIN' ? '★ ' : normalized === 'FACULTY' ? '🎓 ' : normalized === 'STUDENT' ? '📚 ' : '';
  return <span className={`role-badge role-badge-${normalized.toLowerCase()} ${size === 'lg' ? 'role-badge-lg' : ''}`}>{icon}{label}</span>;
}

function indiaTodayIso() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

function formatRecordValue(field, value) {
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

function randomHex(length = 12) {
  const bytes = new Uint8Array(Math.ceil(length / 2));
  try {
    if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
    else throw new Error('Secure random values are unavailable.');
  } catch {
    for (let index = 0; index < bytes.length; index++) bytes[index] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('').slice(0, length);
}

function randomId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${randomHex(16)}`;
}

const ATTENDANCE_META = {
  PRESENT: { short: 'P', label: 'Present', cls: 'att-present' },
  ABSENT: { short: 'A', label: 'Absent', cls: 'att-absent' },
  LATE: { short: 'L', label: 'Late', cls: 'att-late' },
  LEAVE: { short: 'LV', label: 'Leave', cls: 'att-leave' },
};

function AttendanceCalendar({ items, userRole }) {
  const [selectedStudent, setSelectedStudent] = useState('ALL');
  const [selectedModule, setSelectedModule] = useState('ALL');
  const todayIso = indiaTodayIso();
  const [todayYear, todayMonth] = todayIso.split('-').map(Number);

  const students = Array.from(new Set(items.map(item => item.student_name).filter(Boolean))).sort();
  const modules = Array.from(new Set(items.map(item => item.module_name).filter(Boolean))).sort();

  const filtered = items.filter(item => {
    if (userRole !== 'STUDENT' && selectedStudent !== 'ALL' && item.student_name !== selectedStudent) return false;
    if (selectedModule !== 'ALL' && item.module_name !== selectedModule) return false;
    return true;
  });

  const latestDate = filtered.map(item => item.session_date).filter(Boolean).sort().at(-1);
  const [cursor, setCursor] = useState(() => {
    if (latestDate) {
      const [y, m] = latestDate.split('-').map(Number);
      return { year: y, month: m };
    }
    return { year: todayYear, month: todayMonth };
  });
  const [selectedDate, setSelectedDate] = useState(latestDate || '');

  useEffect(() => {
    if (latestDate) {
      const [y, m] = latestDate.split('-').map(Number);
      setCursor({ year: y, month: m });
      setSelectedDate(latestDate);
    }
  }, [latestDate]);

  const monthPrefix = `${cursor.year}-${String(cursor.month).padStart(2, '0')}`;
  const monthItems = filtered.filter(item => String(item.session_date || '').startsWith(monthPrefix));

  const byDate = {};
  for (const item of monthItems) {
    if (!item.session_date) continue;
    (byDate[item.session_date] ||= []).push(item);
  }

  const counts = { PRESENT: 0, ABSENT: 0, LATE: 0, LEAVE: 0 };
  for (const item of monthItems) {
    if (counts[item.status] !== undefined) counts[item.status] += 1;
  }
  const totalMonth = monthItems.length;
  const pct = totalMonth ? Math.round(((counts.PRESENT + counts.LATE * 0.5) / totalMonth) * 100) : 0;

  const firstWeekday = new Date(cursor.year, cursor.month - 1, 1).getDay();
  const daysInMonth = new Date(cursor.year, cursor.month, 0).getDate();
  const monthTitle = new Date(cursor.year, cursor.month - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });

  function shiftMonth(delta) {
    const next = new Date(cursor.year, cursor.month - 1 + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() + 1 });
    setSelectedDate('');
  }

  const cells = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(day);

  const selectedRecords = selectedDate ? (byDate[selectedDate] || []) : [];

  return <div className="att-calendar-wrap">
    <div className="att-calendar-controls">
      <div className="att-month-nav">
        <button type="button" className="btn btn-sm btn-outline-secondary" aria-label="Previous month" onClick={() => shiftMonth(-1)}>&lsaquo;</button>
        <strong>{monthTitle}</strong>
        <button type="button" className="btn btn-sm btn-outline-secondary" aria-label="Next month" onClick={() => shiftMonth(1)}>&rsaquo;</button>
        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => { setCursor({ year: todayYear, month: todayMonth }); setSelectedDate(todayIso); }}>Today</button>
      </div>
      <div className="att-filter-row">
        {userRole !== 'STUDENT' && students.length > 1 && (
          <ThemedSelect className="form-select form-select-sm" aria-label="Filter by student" value={selectedStudent} onChange={e => setSelectedStudent(e.target.value)}>
            <option value="ALL">All students</option>
            {students.map(name => <option key={name} value={name}>{name}</option>)}
          </ThemedSelect>
        )}
        {modules.length > 1 && (
          <ThemedSelect className="form-select form-select-sm" aria-label="Filter by module" value={selectedModule} onChange={e => setSelectedModule(e.target.value)}>
            <option value="ALL">All modules</option>
            {modules.map(name => <option key={name} value={name}>{name}</option>)}
          </ThemedSelect>
        )}
      </div>
    </div>

    <div className="att-summary-strip">
      <span className="att-stat att-present"><b>P</b> Present: {counts.PRESENT}</span>
      <span className="att-stat att-absent"><b>A</b> Absent: {counts.ABSENT}</span>
      <span className="att-stat att-late"><b>L</b> Late: {counts.LATE}</span>
      <span className="att-stat att-leave"><b>LV</b> Leave: {counts.LEAVE}</span>
      <span className="att-stat att-rate">Attendance: <strong>{totalMonth ? `${pct}%` : '-'}</strong></span>
    </div>

    <div className="att-calendar-grid" role="grid" aria-label={`Attendance calendar for ${monthTitle}`}>
      {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
        <div className="att-weekday" key={day}>{day}</div>
      ))}
      {cells.map((day, index) => {
        if (!day) return <div className="att-day att-day-empty" key={`empty-${index}`} />;
        const dateIso = `${monthPrefix}-${String(day).padStart(2, '0')}`;
        const records = byDate[dateIso] || [];
        const isToday = dateIso === todayIso;
        const isSelected = dateIso === selectedDate;
        return (
          <button
            type="button"
            key={dateIso}
            className={`att-day ${records.length ? 'has-records' : ''} ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}`}
            onClick={() => setSelectedDate(dateIso)}
            title={records.map(r => `${r.module_name || 'Session'}: ${r.status}`).join(', ') || dateIso}
          >
            <span className="att-day-num">{day}</span>
            {records.length > 0 && (
              <div className="att-day-pills">
                {records.slice(0, 3).map(rec => {
                  const meta = ATTENDANCE_META[rec.status] || { short: '?', cls: '' };
                  return <span key={rec.id} className={`att-pill ${meta.cls}`}>{meta.short}</span>;
                })}
                {records.length > 3 && <span className="att-pill att-more">+{records.length - 3}</span>}
              </div>
            )}
          </button>
        );
      })}
    </div>

    {selectedDate && (
      <div className="att-day-details">
        <div className="att-day-details-head">
          <strong>{formatRecordValue('date', selectedDate)}</strong>
          <span>{selectedRecords.length ? `${selectedRecords.length} session${selectedRecords.length === 1 ? '' : 's'}` : 'No sessions recorded'}</span>
        </div>
        {selectedRecords.length > 0 && (
          <div className="att-day-list">
            {selectedRecords.map(rec => {
              const meta = ATTENDANCE_META[rec.status] || { short: '?', label: rec.status, cls: '' };
              return (
                <div className="att-day-item" key={rec.id}>
                  <div className="att-day-item-main">
                    <strong>{rec.module_name || 'Class session'}{rec.batch_name ? ` · ${rec.batch_name}` : ''}</strong>
                    <small>
                      {userRole !== 'STUDENT' && rec.student_name ? `${rec.student_name} · ` : ''}
                      {rec.session_starts_at ? `${String(rec.session_starts_at).slice(0, 5)}–${String(rec.session_ends_at || '').slice(0, 5)}` : ''}
                      {rec.session_topic ? ` · ${rec.session_topic}` : ''}
                    </small>
                  </div>
                  <span className={`att-status-badge ${meta.cls}`}>{meta.short} · {meta.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    )}
  </div>;
}

function readSessionValue(key, fallback = '') {
  try { return sessionStorage.getItem(key) ?? fallback; }
  catch { return fallback; }
}

function writeSessionValue(key, value) {
  try { sessionStorage.setItem(key, value); return true; }
  catch { return false; }
}

function removeSessionValue(key) {
  try { sessionStorage.removeItem(key); }
  catch { /* Storage may be disabled in private browser contexts. */ }
}

function ToastNotification({ toast, onDismiss }) {
  if (!toast) return null;
  return <div className="toast-viewport" aria-live={toast.type === 'error' ? 'assertive' : 'polite'}>
    <section className={`app-toast app-toast-${toast.type}`} role={toast.type === 'error' ? 'alert' : 'status'}>
      <span className="app-toast-icon" aria-hidden="true">{toast.type === 'error' ? '!' : '✓'}</span>
      <div className="app-toast-copy"><strong>{toast.title}</strong><p>{toast.message}</p></div>
      <button type="button" className="app-toast-close" aria-label="Dismiss notification" onClick={onDismiss}>×</button>
    </section>
  </div>;
}

function visibleStudentRecords(data, includeArchived) {
  const records = data?.results || data || [];
  return includeArchived ? records : records.filter(student => student.status !== 'ARCHIVED');
}

function CredentialsPage({ credentials, onClear }) {
  return <section className="panel credentials-panel"><div className="table-toolbar"><div><h3>Account credentials</h3><p>Student and faculty logins are shown in separate sections. These details stay in this browser session until cleared or you sign out.</p></div><span className="panel-badge">ADMIN ONLY</span></div>{credentials.length === 0 ? <div className="empty-state"><span>i</span><strong>No credentials to show</strong><small>New student and faculty credentials will appear here after their accounts are created.</small></div> : <div className="credential-groups">{['Student', 'Faculty'].map(type => { const group = credentials.filter(credential => credential.type === type); return <section key={type} className="credential-group"><div className="d-flex align-items-center gap-2 mb-2"><h4 className="m-0">{type} logins</h4><RoleBadge role={type.toUpperCase()} /></div>{group.length === 0 ? <p className="muted">No {type.toLowerCase()} credentials in this session.</p> : <div className="table-responsive"><table className="table align-middle"><thead><tr><th>Name</th><th>Username</th><th>Temporary password</th><th>Action</th></tr></thead><tbody>{group.map(credential => <tr key={credential.id}><td><div className="d-inline-flex align-items-center gap-2"><span className={`avatar avatar-${type.toLowerCase()}`} style={{ width: 22, height: 22, fontSize: 9, display: 'inline-grid', placeItems: 'center' }}>{credential.person[0]?.toUpperCase()}</span><span>{credential.person}</span><RoleBadge role={type.toUpperCase()} /></div></td><td><code>{credential.username}</code></td><td><code>{credential.password}</code></td><td><button type="button" className="btn btn-sm btn-outline-danger" onClick={() => onClear(credential.id)}>Clear</button></td></tr>)}</tbody></table></div>}</section>; })}</div>}</section>;
}

function ProfileImageCropper({ imageUrl, onCancel, onApply }) {
  const imageRef = useRef(null);
  const frameRef = useRef(null);
  const dragRef = useRef(null);
  const [crop, setCrop] = useState(null);
  function initializeCrop(event) {
    const image = event.currentTarget;
    const size = frameRef.current?.getBoundingClientRect().width || 280;
    const scale = Math.max(size / image.naturalWidth, size / image.naturalHeight);
    setCrop({ size, naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight, baseScale: scale, zoom: 1, x: (size - image.naturalWidth * scale) / 2, y: (size - image.naturalHeight * scale) / 2 });
  }
  function clampPosition(x, y, state) {
    const scaled = state.baseScale * state.zoom;
    return { x: Math.min(0, Math.max(state.size - state.naturalWidth * scaled, x)), y: Math.min(0, Math.max(state.size - state.naturalHeight * scaled, y)) };
  }
  function moveCrop(event) {
    if (!dragRef.current) return;
    const dx = event.clientX - dragRef.current.clientX;
    const dy = event.clientY - dragRef.current.clientY;
    dragRef.current = { clientX: event.clientX, clientY: event.clientY };
    setCrop(current => {
      if (!current) return current;
      return { ...current, ...clampPosition(current.x + dx, current.y + dy, current) };
    });
  }
  function changeZoom(value) {
    setCrop(current => {
      if (!current) return current;
      const zoom = Number(value);
      const factor = zoom / current.zoom;
      const x = current.size / 2 + (current.x - current.size / 2) * factor;
      const y = current.size / 2 + (current.y - current.size / 2) * factor;
      return { ...current, zoom, ...clampPosition(x, y, { ...current, zoom }) };
    });
  }
  function applyCrop() {
    const image = imageRef.current;
    if (!crop || !image) return;
    const scale = crop.baseScale * crop.zoom;
    const sourceX = -crop.x / scale;
    const sourceY = -crop.y / scale;
    const sourceSize = crop.size / scale;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    canvas.getContext('2d')?.drawImage(image, sourceX, sourceY, sourceSize, sourceSize, 0, 0, 512, 512);
    canvas.toBlob(blob => {
      if (!blob) return;
      const file = new File([blob], 'profile-picture.jpg', { type: 'image/jpeg' });
      onApply(file, canvas.toDataURL('image/jpeg', 0.92));
    }, 'image/jpeg', 0.92);
  }
  return <div className="crop-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onCancel(); }}><section className="crop-modal" role="dialog" aria-modal="true" aria-labelledby="crop-title"><div className="crop-modal-heading"><div><h3 id="crop-title">Crop profile picture</h3><p>Drag the image and adjust zoom to frame your photo.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={onCancel}><AppIcon name="close" size={15} />Close</button></div><div className="crop-frame" ref={frameRef} onPointerDown={event => { if (!crop) return; event.currentTarget.setPointerCapture(event.pointerId); dragRef.current = { clientX: event.clientX, clientY: event.clientY }; }} onPointerMove={moveCrop} onPointerUp={() => { dragRef.current = null; }} onPointerCancel={() => { dragRef.current = null; }}>
    <img ref={imageRef} src={imageUrl} alt="Crop preview" onLoad={initializeCrop} draggable="false" style={crop ? { left: crop.x, top: crop.y, width: crop.naturalWidth * crop.baseScale * crop.zoom, height: crop.naturalHeight * crop.baseScale * crop.zoom } : undefined} />
  </div><label className="crop-zoom-label">Zoom<input type="range" min="1" max="3" step="0.01" value={crop?.zoom || 1} disabled={!crop} onChange={event => changeZoom(event.target.value)} /></label><div className="crop-actions"><button type="button" className="btn btn-outline-secondary" onClick={onCancel}>Cancel</button><button type="button" className="btn btn-primary" disabled={!crop} onClick={applyCrop}>Use cropped photo</button></div></section></div>;
}

function ProfilePage({ user, onSave, saving, onLogout }) {
  const [editing, setEditing] = useState(false);
  const [photoPreview, setPhotoPreview] = useState(user?.profile_picture || '');
  const [photoFile, setPhotoFile] = useState(null);
  const [cropSource, setCropSource] = useState('');
  const [clearPicture, setClearPicture] = useState(false);
  const [name, setName] = useState(user?.display_name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [mobile, setMobile] = useState(user?.mobile || '');
  const [profileError, setProfileError] = useState('');
  const videoRef = useRef(null);
  const cameraStream = useRef(null);
  const galleryInput = useRef(null);
  const cameraInput = useRef(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  useEffect(() => {
    setPhotoPreview(user?.profile_picture || '');
    setPhotoFile(null);
    setCropSource('');
    setClearPicture(false);
    setName(user?.display_name || '');
    setEmail(user?.email || '');
    setMobile(user?.mobile || '');
    setProfileError('');
  }, [user?.id, user?.display_name, user?.email, user?.mobile, user?.profile_picture]);
  function choosePhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCropSource(String(reader.result || ''));
    reader.readAsDataURL(file);
  }
  function stopCamera() {
    cameraStream.current?.getTracks().forEach(track => track.stop());
    cameraStream.current = null;
    setCameraOpen(false);
  }
  async function openCamera() {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      if (cameraInput.current) {
        cameraInput.current.click();
        return;
      }
      setCameraError('Camera live preview requires a secure page (HTTPS or localhost). Tap below to take a photo directly with your device camera.');
      setCameraOpen(true);
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (!devices.some(device => device.kind === 'videoinput')) {
        setCameraError('No camera is available on this device. Connect or enable a camera, then try again.');
        setCameraOpen(true);
        return;
      }
      cameraStream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      setCameraOpen(true);
    } catch (error) {
      const message = error?.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access for this site in your browser settings, then try again.' : error?.name === 'NotFoundError' ? 'No camera is available on this device. Connect or enable a camera, then try again.' : error?.name === 'NotReadableError' ? 'A camera is available but cannot be opened. Close other apps using the camera and try again.' : `Could not open the camera. ${error?.message || 'Check browser camera permissions.'}`;
      setCameraError(message);
      setCameraOpen(true);
    }
  }
  useEffect(() => {
    if (!cameraOpen || !videoRef.current || !cameraStream.current) return;
    videoRef.current.srcObject = cameraStream.current;
    videoRef.current.play().catch(() => {});
  }, [cameraOpen]);
  useEffect(() => () => cameraStream.current?.getTracks().forEach(track => track.stop()), []);
  function captureCameraPhoto() {
    const video = videoRef.current;
    if (!video?.videoWidth || !video.videoHeight) {
      setCameraError('The camera is still starting. Wait a moment and try again.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(blob => {
      if (!blob) {
        setCameraError('Could not capture the camera image. Please try again.');
        return;
      }
      const file = new File([blob], 'camera-photo.jpg', { type: 'image/jpeg' });
      const reader = new FileReader();
      reader.onload = () => {
        setCropSource(String(reader.result || ''));
        setCameraError('');
      };
      reader.readAsDataURL(file);
      stopCamera();
    }, 'image/jpeg', 0.92);
  }
  async function submit(event) {
    event.preventDefault();
    if (['STUDENT', 'FACULTY'].includes(user?.role) && mobile.trim()) {
      const digits = mobile.replace(/\D/g, '');
      if (!/^\+?[\d\s().-]+$/.test(mobile.trim()) || digits.length < 7 || digits.length > 15) {
        setProfileError('Enter a valid phone number with 7 to 15 digits. You may use a leading +, spaces, parentheses, periods, or hyphens.');
        return;
      }
    }
    setProfileError('');
    const data = new FormData();
    data.set('name', name.trim());
    data.set('email', email.trim());
    if (['STUDENT', 'FACULTY'].includes(user?.role)) data.set('mobile', mobile.trim());
    if (photoFile) data.set('profile_picture', photoFile);
    if (clearPicture) data.set('clear_profile_picture', 'true');
    if (await onSave(data)) setEditing(false);
  }
  function cancelEdit() {
    setName(user?.display_name || '');
    setEmail(user?.email || '');
    setMobile(user?.mobile || '');
    setProfileError('');
    setPhotoPreview(user?.profile_picture || '');
    setPhotoFile(null);
    setCropSource('');
    setClearPicture(false);
    setEditing(false);
  }
  const initials = (user?.display_name || user?.username || 'U')[0]?.toUpperCase();
  const details = [['Full name', user?.display_name], ['Email', user?.email], ['Username', user?.username], ['Role', user?.role], ['Mobile', user?.mobile], ['Department', user?.department], ['Admission number', user?.admission_number], ['Admission date', user?.admission_date], ['Admission recorded at', user?.admission_recorded_at], ['Account status', user?.profile_status]].filter(([label]) => {
    if (label === 'Role' && user?.role === 'STUDENT') return false;
    if (['Admission number', 'Admission date', 'Admission recorded at'].includes(label) && ['ADMIN', 'FACULTY'].includes(user?.role)) return false;
    if (['Department', 'Mobile'].includes(label) && user?.role === 'ADMIN') return false;
    return true;
  });
  if (!editing) return <section className="panel profile-panel">
    <div className="profile-heading"><div className="profile-avatar-wrapper"><div className={`avatar profile-avatar avatar-${(user?.role || '').toLowerCase()}`}>{user?.profile_picture ? <img src={user.profile_picture} alt="Profile" /> : initials}</div>{user?.role === 'ADMIN' && <span className="avatar-corner-badge badge-admin" title="Administrator">★</span>}{user?.role === 'FACULTY' && <span className="avatar-corner-badge badge-faculty" title="Faculty">🎓</span>}{user?.role === 'STUDENT' && <span className="avatar-corner-badge badge-student" title="Student">📚</span>}</div><div className="profile-heading-copy"><div className="d-flex align-items-center gap-2 flex-wrap"><h3 className="m-0">{user?.display_name || 'Profile information'}</h3>{user?.role && <RoleBadge role={user.role} size="lg" />}</div><p className="mt-1 mb-0">{user?.role ? `${user.role === 'ADMIN' ? 'Administrator' : user.role === 'FACULTY' ? 'Faculty Member' : 'Student'} account` : 'User account'}</p></div><div className="profile-action-group"><button type="button" className="btn btn-primary button-icon" onClick={() => setEditing(true)}><AppIcon name="edit" size={16} />Edit profile</button><button type="button" className="btn btn-outline-secondary button-icon profile-signout-btn" onClick={onLogout}><AppIcon name="logout" size={16} />Sign out</button></div></div>
    <dl className="profile-details">{details.map(([label, value]) => <div className="profile-detail" key={label}><dt>{label}</dt><dd>{value ? formatRecordValue(label, value) : 'Not provided'}</dd></div>)}</dl>
  </section>;
  return <form className="panel profile-panel" onSubmit={submit}>
    <div className="profile-heading"><div className="profile-avatar-wrapper"><div className={`avatar profile-avatar avatar-${(user?.role || '').toLowerCase()}`}>{photoPreview ? <img src={photoPreview} alt="Profile preview" /> : initials}</div>{user?.role === 'ADMIN' && <span className="avatar-corner-badge badge-admin" title="Administrator">★</span>}{user?.role === 'FACULTY' && <span className="avatar-corner-badge badge-faculty" title="Faculty">🎓</span>}{user?.role === 'STUDENT' && <span className="avatar-corner-badge badge-student" title="Student">📚</span>}</div><div className="profile-heading-copy"><div className="d-flex align-items-center gap-2 flex-wrap"><h3 className="m-0">Edit profile</h3>{user?.role && <RoleBadge role={user.role} size="lg" />}</div><p className="mt-1 mb-0">{user?.role ? `${user.role === 'ADMIN' ? 'Administrator' : user.role === 'FACULTY' ? 'Faculty Member' : 'Student'} account` : 'User account'}</p></div></div>
    <div className="profile-photo-control"><span className="form-label">Profile picture</span><input ref={galleryInput} className="visually-hidden" type="file" accept="image/*" onChange={choosePhoto} /><input ref={cameraInput} className="visually-hidden" type="file" accept="image/*" capture="user" onChange={choosePhoto} /><div className="profile-photo-actions"><button type="button" className="btn btn-outline-primary button-icon" onClick={openCamera}><AppIcon name="camera" size={16} />Use camera</button><button type="button" className="btn btn-outline-secondary button-icon" onClick={() => galleryInput.current?.click()}><AppIcon name="image" size={16} />Choose from gallery</button>{photoPreview && <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => { setPhotoPreview(''); setPhotoFile(null); setClearPicture(true); }}><AppIcon name="trash" size={15} />Remove picture</button>}</div><small>PNG, JPG, GIF, or WebP. Up to 5 MB.</small></div>
    {profileError && <div className="alert alert-danger mt-3 mb-0" role="alert">{profileError}</div>}
    <div className="profile-form-grid"><label className="profile-field"><span className="form-label">Full name</span><input className="form-control" value={name} onChange={event => setName(event.target.value)} autoComplete="name" maxLength={200} required /></label><label className="profile-field"><span className="form-label">Email</span><input className="form-control" type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" required /></label>{['STUDENT', 'FACULTY'].includes(user?.role) && <label className="profile-field"><span className="form-label">Mobile</span><input className="form-control" type="tel" value={mobile} onChange={event => { setMobile(event.target.value); setProfileError(''); }} autoComplete="tel" maxLength={30} aria-invalid={Boolean(profileError)} /></label>}<label className="profile-field"><span className="form-label">Username</span><input className="form-control" value={user?.username || ''} readOnly aria-readonly="true" /></label></div>
    <div className="profile-save-row"><button type="button" className="btn btn-outline-secondary" onClick={cancelEdit} disabled={saving}>Cancel</button><button className="btn btn-primary button-icon" disabled={saving}><AppIcon name="save" size={16} />{saving ? 'Saving...' : 'Save profile'}</button></div>
    {cameraOpen && <div className="camera-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) stopCamera(); }}><section className="camera-modal" role="dialog" aria-modal="true" aria-labelledby="camera-title"><div className="crop-modal-heading"><div><h3 id="camera-title">Take profile photo</h3><p>Position yourself in the camera preview.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={stopCamera}><AppIcon name="close" size={15} />Close</button></div>{cameraError && <div className="alert alert-warning mt-3 mb-0" role="alert"><div>{cameraError}</div><div className="mt-2"><button type="button" className="btn btn-sm btn-primary button-icon" onClick={() => { stopCamera(); cameraInput.current?.click(); }}><AppIcon name="camera" size={15} />Take photo with device camera</button></div></div>}{cameraStream.current && <video ref={videoRef} className="camera-preview" autoPlay playsInline muted />}{cameraStream.current && <div className="crop-actions"><button type="button" className="btn btn-outline-secondary" onClick={stopCamera}>Cancel</button><button type="button" className="btn btn-primary" onClick={captureCameraPhoto}>Capture photo</button></div>}</section></div>}    {cropSource && <ProfileImageCropper imageUrl={cropSource} onCancel={() => setCropSource('')} onApply={(file, preview) => { setPhotoFile(file); setPhotoPreview(preview); setClearPicture(false); setCropSource(''); }} />}
  </form>;
}
function CredentialsSettings({ user, onSave, saving }) {
  const [editing, setEditing] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newUsername, setNewUsername] = useState(user?.username || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const isFaculty = user?.role === 'FACULTY';
  async function submit(event) {
    event.preventDefault();
    if (newPassword.length < 8) {
      setError('Use a password with at least 8 characters.');
      return;
    }
    if (/^\d+$/.test(newPassword)) {
      setError('The password cannot contain only numbers.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('The new password and confirmation do not match.');
      return;
    }
    const payload = { current_password: currentPassword, new_password: newPassword, confirm_password: confirmPassword };
    if (isFaculty) payload.new_username = newUsername.trim();
    if (await onSave(payload)) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setEditing(false);
    }
  }
  function cancel() {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setNewUsername(user?.username || '');
    setError('');
    setEditing(false);
  }
  return <section className="panel credential-settings">
    <div className="security-heading"><div><h3 className="icon-heading"><AppIcon name="shield" size={18} />Account security</h3><p>{isFaculty ? 'Change your temporary username and password.' : 'Change your temporary password.'}</p></div>{!editing && <button type="button" className="btn btn-outline-primary button-icon" onClick={() => setEditing(true)}><AppIcon name={isFaculty ? 'key' : 'shield'} size={16} />{isFaculty ? 'Change credentials' : 'Change password'}</button>}</div>
    {editing && <form onSubmit={submit} className="credential-edit-form">
      {isFaculty && <label className="profile-field"><span className="form-label">New username</span><input className="form-control" autoComplete="username" value={newUsername} onChange={event => { setNewUsername(event.target.value); setError(''); }} maxLength={150} required /></label>}
      <label className="profile-field"><span className="form-label">Current password</span><input className="form-control" type="password" autoComplete="current-password" value={currentPassword} onChange={event => { setCurrentPassword(event.target.value); setError(''); }} required /></label>
      <label className="profile-field"><span className="form-label">New password</span><input className="form-control" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={event => { setNewPassword(event.target.value); setError(''); }} required /><small>Use at least 8 characters. Numeric-only and commonly used passwords are rejected.</small></label>
      <label className="profile-field"><span className="form-label">Confirm new password</span><input className="form-control" type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={event => { setConfirmPassword(event.target.value); setError(''); }} required /></label>
      {error && <div className="alert alert-danger mb-0" role="alert">{error}</div>}
      <div className="profile-save-row"><button type="button" className="btn btn-outline-secondary" onClick={cancel} disabled={saving}>Cancel</button><button className="btn btn-primary button-icon" disabled={saving}><AppIcon name="save" size={16} />{saving ? 'Saving...' : 'Save security changes'}</button></div>
    </form>}
  </section>;
}

function ThemedSelect({ name, value, defaultValue, onChange, required = false, multiple = false, disabled = false, children }) {
  const [open, setOpen] = useState(false);
  const [localValue, setLocalValue] = useState(() => multiple ? (Array.isArray(defaultValue) ? defaultValue.map(String) : []) : String(defaultValue ?? ''));
  const triggerRef = useRef(null);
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

  function changeSelection(optionValue) {
    if (multiple) {
      const next = selectedValues.includes(optionValue)
        ? selectedValues.filter(selected => selected !== optionValue)
        : [...selectedValues, optionValue];
      if (value === undefined) setLocalValue(next);
      onChange?.({ target: { name, value: next } });
      return;
    }
    if (value === undefined) setLocalValue(optionValue);
    onChange?.({ target: { name, value: optionValue } });
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') setOpen(false);
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setOpen(true);
    }
  }

  return <div
    className="form-dropdown"
    data-form-dropdown="true"
    data-required={required ? 'true' : 'false'}
    data-selected={hasSelection ? 'true' : 'false'}
    data-field-label={placeholderOption?.props.children || name || 'option'}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
  >
    {name && <select className="form-dropdown-native" name={name} multiple={multiple} value={multiple ? selectedValues : selectedValues[0]} onChange={() => {}} aria-hidden="true" tabIndex={-1}>{options}</select>}
    <button
      ref={triggerRef}
      type="button"
      className={`form-select form-dropdown-trigger ${hasSelection ? '' : 'placeholder'}`}
      aria-label={placeholderOption?.props.children || name || 'Select an option'}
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
    {open && <div className="workspace-dropdown department-dropdown form-dropdown-menu" role="listbox" aria-label={placeholderOption?.props.children || name || 'Options'} aria-multiselectable={multiple || undefined}>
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
    </div>}
  </div>;
}

function validateFormDropdowns(form, setError) {
  const missing = Array.from(form.querySelectorAll('[data-form-dropdown="true"][data-required="true"]'))
    .find(dropdown => dropdown.dataset.selected !== 'true');
  if (!missing) return true;
  const label = String(missing.dataset.fieldLabel || 'option').replace(/^Select (a |an )?/i, '').replace(/[.:]$/, '');
  setError(`Please select ${label.toLowerCase()}.`);
  missing.querySelector('button')?.focus();
  return false;
}

function DepartmentSelect({ value, options }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(value || '');
  return <div className="workspace-switcher department-switcher" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <input type="hidden" name="department" value={selected} />
    <button type="button" className="crumb-select department-select" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)} onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>{selected || 'Select department'}</button>
    {open && <div className="workspace-dropdown department-dropdown" role="listbox" aria-label="Departments"><button type="button" role="option" aria-selected={!selected} className={!selected ? 'active' : ''} onClick={() => { setSelected(''); setOpen(false); }}>No department</button>{options.map(name => <button type="button" role="option" aria-selected={selected === name} className={selected === name ? 'active' : ''} key={name} onClick={() => { setSelected(name); setOpen(false); }}>{name}</button>)}</div>}
  </div>;
}

export default function App() {
  const [authenticated, setAuthenticated] = useState(false);
  const [user, setUser] = useState(null);
  const [section, setSection] = useState('Overview');
  const [studentStatusFilter, setStudentStatusFilter] = useState('ALL');
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = Number(readSessionValue('mit-sidebar-width'));
    return Number.isFinite(saved) && saved >= SIDEBAR_MIN_WIDTH && saved <= SIDEBAR_MAX_WIDTH ? saved : SIDEBAR_DEFAULT_WIDTH;
  });
  const sidebarWidthRef = useRef(sidebarWidth);
  const resizeStart = useRef(null);
  const [items, setItems] = useState([]);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const [loading, setLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [credentialSaving, setCredentialSaving] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [showFacultyForm, setShowFacultyForm] = useState(false);
  const [editingFaculty, setEditingFaculty] = useState(null);
  const [showRecordForm, setShowRecordForm] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState(null);
  const [editingCourse, setEditingCourse] = useState(null);
  const [selectedBatchModule, setSelectedBatchModule] = useState('');
  const [selectedEnrollmentCourse, setSelectedEnrollmentCourse] = useState('');
  const [selectedEnrollmentDepartment, setSelectedEnrollmentDepartment] = useState('');
  const [selectedEnrollmentType, setSelectedEnrollmentType] = useState('CUSTOM');
  const [selectedAttendanceSession, setSelectedAttendanceSession] = useState('');
  const [attendanceView, setAttendanceView] = useState(null);
  const effectiveAttendanceView = attendanceView ?? (user?.role === 'STUDENT' ? 'calendar' : 'table');
  const [lookups, setLookups] = useState({ courses: [], modules: [], 'module-packages': [], enrollments: [], sessions: [], 'fee-records': [], faculty: [], students: [], batches: [], departments: [] });
  const recordLabel = { Courses: 'course', Modules: 'course module', 'Module packages': 'module package', Batches: 'batch', Enrollments: 'course enrollment', Departments: 'department', Sessions: 'class session', Attendance: 'attendance record', Fees: 'fee record', Payments: 'payment' }[section] || 'record';
  const visibleSections = sections.filter(name => name !== 'Account Credentials' || user?.role === 'ADMIN');
  const [issuedCredentials, setIssuedCredentials] = useState(() => {
    try { return JSON.parse(readSessionValue('issuedCredentials', '[]')).map(credential => ({ ...credential, id: credential.id || randomId() })); }
    catch { return []; }
  });

  function notifyToast(title, message, type = 'success') {
    setToast({ id: Date.now(), title, message, type });
  }

  function setError(message) {
    if (message) notifyToast('Could not complete the action', message, 'error');
  }

  useEffect(() => {
    if (!toast) return undefined;
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), toast.type === 'error' ? 7000 : 4500);
    return () => clearTimeout(toastTimer.current);
  }, [toast]);

  useEffect(() => {
    if (!mobileSidebarOpen) return undefined;
    document.body.classList.add('mobile-sidebar-open');
    function closeOnEscape(event) { if (event.key === 'Escape') setMobileSidebarOpen(false); }
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.classList.remove('mobile-sidebar-open');
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [mobileSidebarOpen]);

  function rememberCredentials(credentials) {
    const entry = { ...credentials, id: randomId() };
    setIssuedCredentials(current => {
      const next = [...current, entry];
      writeSessionValue('issuedCredentials', JSON.stringify(next));
      return next;
    });
  }

  function clearCredentials(id) {
    setIssuedCredentials(current => {
      const next = current.filter(credential => credential.id !== id);
      writeSessionValue('issuedCredentials', JSON.stringify(next));
      return next;
    });
  }

  function generatedPassword() {
    return `${randomHex(12)}Aa1!`;
  }

  function startSidebarResize(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    resizeStart.current = { pointerX: event.clientX, width: sidebarWidthRef.current };
    event.currentTarget.setPointerCapture(event.pointerId);
    document.body.classList.add('sidebar-resizing');
  }

  function moveSidebarResize(event) {
    if (!resizeStart.current) return;
    const next = Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, resizeStart.current.width + event.clientX - resizeStart.current.pointerX));
    sidebarWidthRef.current = next;
    setSidebarWidth(next);
  }

  function finishSidebarResize() {
    if (!resizeStart.current) return;
    resizeStart.current = null;
    document.body.classList.remove('sidebar-resizing');
    writeSessionValue('mit-sidebar-width', String(sidebarWidthRef.current));
  }

  function resizeSidebarWithKeyboard(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? SIDEBAR_MIN_WIDTH : event.key === 'End' ? SIDEBAR_MAX_WIDTH : Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, sidebarWidthRef.current + (event.key === 'ArrowRight' ? 20 : -20)));
    sidebarWidthRef.current = next;
    setSidebarWidth(next);
    writeSessionValue('mit-sidebar-width', String(next));
  }

  useEffect(() => {
    api('/auth/csrf/').then(() => api('/auth/me/')).then(data => { setUser(data); setAuthenticated(true); }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!authenticated || ['Overview', 'Account Credentials', 'My Profile'].includes(section)) { setItems([]); return; }
    setLoading(true); setError(''); setItems([]);
    const resource = apiResources[section];
    const query = section === 'Students' && user?.role === 'ADMIN' && studentStatusFilter === 'ARCHIVED' ? '?status=ARCHIVED' : '';
    api(`/${resource}/${query}`).then(data => setItems(section === 'Students' ? visibleStudentRecords(data, studentStatusFilter === 'ARCHIVED') : data.results || data)).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, [authenticated, section, studentStatusFilter, user?.role]);

  async function login(event) {
    event.preventDefault(); setError('');
    const form = new FormData(event.currentTarget);
    try {
      await api('/auth/csrf/');
      const data = await api('/auth/session/', { method: 'POST', body: JSON.stringify({ username: form.get('username'), password: form.get('password') }) });
      setUser(data); setAuthenticated(true); notifyToast('Signed in', 'Welcome to the ERP workspace.');
    } catch (e) { setError(e.message); }
  }

  async function saveProfile(formData) {
    setProfileSaving(true);
    try {
      const updated = await api('/auth/me/', { method: 'PATCH', body: formData });
      let latest = updated;
      try { latest = await api('/auth/me/', { cache: 'no-store' }); }
      catch { /* PATCH already returned the saved profile. */ }
      setUser(latest);
      notifyToast('Profile saved', 'Your name, email, and profile picture have been updated.');
      return true;
    } catch (error) {
      setError(error.message);
      return false;
    } finally {
      setProfileSaving(false);
    }
  }

  async function saveCredentials(payload) {
    setCredentialSaving(true);
    try {
      const updated = await api('/auth/credentials/', { method: 'POST', body: JSON.stringify(payload) });
      setUser(updated);
      notifyToast('Credentials updated', 'Your account credentials were changed successfully.');
      return true;
    } catch (error) {
      setError(error.message);
      return false;
    } finally {
      setCredentialSaving(false);
    }
  }

  async function logout() {
    try { await api('/auth/logout/', { method: 'POST' }); }
    finally { removeSessionValue('issuedCredentials'); removeSessionValue('mit-sidebar-width'); setIssuedCredentials([]); setSidebarWidth(SIDEBAR_DEFAULT_WIDTH); sidebarWidthRef.current = SIDEBAR_DEFAULT_WIDTH; setMobileSidebarOpen(false); setAuthenticated(false); setUser(null); setItems([]); }
  }

  async function openStudentForm(student = null) {
    setEditingStudent(student);
    setError('');
    setShowCreate(true);
    try {
      const data = await api('/departments/');
      setLookups(current => ({ ...current, departments: data.results || data }));
    } catch (e) { setError(e.message); }
  }

  async function saveStudent(event) {
    event.preventDefault(); setError('');
    if (!validateFormDropdowns(event.currentTarget, setError)) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    data.department = Number(data.department);
    const credentials = editingStudent ? null : { username: data.admission_number, password: generatedPassword() };
    if (credentials) {
      data.account_username = credentials.username;
      data.account_password = credentials.password;
    }
    try {
      const savedStudent = await api(editingStudent ? `/students/${editingStudent.id}/` : '/students/', { method: editingStudent ? 'PATCH' : 'POST', body: JSON.stringify(data) });
      if (credentials) rememberCredentials({ ...credentials, username: savedStudent.username || credentials.username, person: data.name, type: 'Student' });
      notifyToast(editingStudent ? 'Student updated' : 'Student added', `${data.name} ${editingStudent ? 'has been updated' : 'was added to the student list'}.`);
      setShowCreate(false);
      setEditingStudent(null);
      const query = studentStatusFilter === 'ARCHIVED' ? '?status=ARCHIVED' : '';
      const result = await api(`/students/${query}`); setItems(visibleStudentRecords(result, studentStatusFilter === 'ARCHIVED'));
    } catch (e) { setError(e.message); }
  }

  function openFacultyForm(faculty = null) {
    setEditingFaculty(faculty);
    setError('');
    setShowFacultyForm(true);
    api('/departments/?is_active=true').then(data => setLookups(current => ({ ...current, departments: data.results || data }))).catch(e => setError(e.message));
  }

  async function saveFaculty(event) {
    event.preventDefault(); setError('');
    if (!validateFormDropdowns(event.currentTarget, setError)) return;
    const form = new FormData(event.currentTarget);
    const data = Object.fromEntries(form);
    data.is_active = form.get('is_active') === 'true';
    const path = editingFaculty ? `/faculty/${editingFaculty.id}/` : '/faculty/';
    const credentials = !editingFaculty ? { username: `${(data.email || data.name).toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '')}.faculty.${randomHex(4)}`, password: generatedPassword() } : null;
    if (credentials) {
      data.account_username = credentials.username;
      data.account_password = credentials.password;
    }
    try {
      await api(path, { method: editingFaculty ? 'PATCH' : 'POST', body: JSON.stringify(data) });
      if (credentials) rememberCredentials({ ...credentials, person: data.name, type: 'Faculty' });
      notifyToast(editingFaculty ? 'Faculty updated' : 'Faculty added', `${data.name} ${editingFaculty ? 'has been updated' : 'was added to the faculty list'}.`);
      setShowFacultyForm(false); setEditingFaculty(null);
      const result = await api('/faculty/'); setItems(result.results || result);
    } catch (e) { setError(e.message); }
  }

  async function setFacultyActive(faculty) {
    setError('');
    try {
      await api(`/faculty/${faculty.id}/`, { method: 'PATCH', body: JSON.stringify({ is_active: !faculty.is_active }) });
      notifyToast(faculty.is_active ? 'Faculty deactivated' : 'Faculty activated', `${faculty.name} is now ${faculty.is_active ? 'inactive' : 'active'}.`);
      const result = await api('/faculty/'); setItems(result.results || result);
    } catch (e) { setError(e.message); }
  }

  async function issueCredentials(sectionName, record) {
    setError('');
    try {
      const credential = await api(`/${sectionName.toLowerCase()}/${record.id}/credentials/`, { method: 'POST', body: JSON.stringify({}) });
      rememberCredentials(credential);
      notifyToast('Login credentials generated', `Credentials for ${credential.person} are available in the Account credentials panel.`);
    } catch (e) { setError(e.message); }
  }

  async function setDepartmentActive(department) {
    try {
      await api(`/departments/${department.id}/`, { method: 'PATCH', body: JSON.stringify({ is_active: !department.is_active }) });
      notifyToast(department.is_active ? 'Department deactivated' : 'Department activated', `${department.name} is now ${department.is_active ? 'inactive' : 'active'}.`);
      const result = await api('/departments/'); setItems(result.results || result);
    } catch (e) { setError(e.message); }
  }

  async function deleteRecord(sectionName, record) {
    const isStudent = sectionName === 'Students';
    const action = isStudent ? 'Archive' : 'Delete';
    const retentionNote = isStudent ? ' The profile will be retained and the admission number will stay reserved.' : '';
    if (!window.confirm(`${action} ${sectionName.slice(0, -1).toLowerCase()} "${record.name || record.admission_number}"?${retentionNote}`)) return;
    setError('');
    try {
      await api(`/${sectionName.toLowerCase()}/${record.id}/`, { method: 'DELETE' });
      const query = isStudent && studentStatusFilter === 'ARCHIVED' ? '?status=ARCHIVED' : '';
      const result = await api(`/${sectionName.toLowerCase()}/${query}`); setItems(isStudent ? visibleStudentRecords(result, studentStatusFilter === 'ARCHIVED') : result.results || result);
      if (isStudent) notifyToast('Student archived', `${record.name || record.admission_number} moved to the archive. Their admission number remains reserved.`);
      else notifyToast('Record deleted', `${record.name || record.id} was deleted.`);
    } catch (e) { setError(e.message); }
  }

  async function restoreStudent(student) {
    if (!window.confirm(`Return "${student.name || student.admission_number}" to the main student list? Their login account will be reactivated.`)) return;
    setError('');
    try {
      await api(`/students/${student.id}/restore/`, { method: 'POST', body: JSON.stringify({}) });
      const result = await api('/students/?status=ARCHIVED');
      setItems(result.results || result);
      notifyToast('Student restored', `${student.name || student.admission_number} returned to the main student list.`);
    } catch (e) { setError(e.message); }
  }

  async function openRecordForm() {
    setError('');
    setEditingDepartment(null);
    setEditingCourse(null);
    setSelectedBatchModule('');
    setSelectedEnrollmentCourse('');
    setSelectedEnrollmentDepartment('');
    setSelectedEnrollmentType('CUSTOM');
    setSelectedAttendanceSession('');
    setShowRecordForm(true);
    const resourcesBySection = { Courses: ['departments'], Modules: ['courses'], 'Module packages': ['courses','modules'], Batches: ['modules', 'faculty','enrollments','students'], Enrollments: ['students','departments','courses','modules','module-packages'], Sessions: ['batches'], Attendance: ['sessions', 'enrollments','students'], Fees: ['enrollments'], Payments: ['fee-records'] };
    const resources = resourcesBySection[section] || [];
    try {
      const entries = await Promise.all(resources.map(async resource => {
        const data = await api(`/${resource}/`);
        return [resource, data.results || data];
      }));
      setLookups(current => ({ ...current, ...Object.fromEntries(entries) }));
    } catch (e) { setError(e.message); }
  }

  async function editCourse(course) {
    setEditingDepartment(null);
    setEditingCourse(course);
    setError('');
    setShowRecordForm(true);
    try {
      const data = await api('/departments/?is_active=true');
      setLookups(current => ({ ...current, departments: data.results || data }));
    } catch (e) { setError(e.message); }
  }

  async function createRecord(event) {
    event.preventDefault(); setError('');
    if (!validateFormDropdowns(event.currentTarget, setError)) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (section === 'Courses') {
      data.department = Number(data.department);
      data.duration_months = data.duration_months ? Number(data.duration_months) : null;
      data.standard_fee = Number(data.standard_fee || 0);
      data.is_active = true;
    } else if (section === 'Batches') {
      data.module = Number(data.module);
      data.end_date = data.end_date || null;
      data.faculty = Array.from(event.currentTarget.elements.faculty.selectedOptions, option => Number(option.value));
      data.enrollment_modules = Array.from(event.currentTarget.elements.enrollment_modules.selectedOptions, option => Number(option.value));
      data.schedule = [];
    } else if (section === 'Enrollments') {
      data.course = Number(data.course);
      if (user?.role === 'ADMIN') data.student = Number(data.student);
      data.module_ids = data.selection_type === 'CUSTOM' ? Array.from(event.currentTarget.elements.module_ids.selectedOptions, option => Number(option.value)) : [];
      if (data.package) data.package = Number(data.package);
    } else if (section === 'Module packages') {
      data.course = Number(data.course);
      data.modules = Array.from(event.currentTarget.elements.modules.selectedOptions, option => Number(option.value));
    } else if (section === 'Sessions') {
      data.batch = Number(data.batch);
    } else if (section === 'Attendance') {
      data.session = Number(data.session);
      for (const key of ['absent','late','leave']) data[key] = Array.from(event.currentTarget.elements[key].selectedOptions, option => Number(option.value));
      try {
        await api('/attendance/mark-session/', { method: 'POST', body: JSON.stringify(data) });
        setShowRecordForm(false);
        const result = await api('/attendance/'); setItems(result.results || result);
        notifyToast('Attendance saved', 'The selected session attendance has been recorded.');
      } catch (e) { setError(e.message); }
      return;
    } else if (section === 'Fees') {
      data.enrollment = Number(data.enrollment);
    } else if (section === 'Payments') {
      data.fee_record = Number(data.fee_record);
    } else if (section === 'Modules') {
      data.course = Number(data.course);
      const names = data.module_names.split(/\r?\n|,/).map(name => name.trim()).filter(Boolean);
      if (!names.length) { setError('Add at least one module name.'); return; }
      try {
        const existing = await api(`/modules/?course=${data.course}`);
        const modules = existing.results || existing;
        const existingNames = new Set(modules.map(module => module.name.trim().toLowerCase()));
        const newNames = [...new Set(names)].filter(name => !existingNames.has(name.toLowerCase()));
        if (!newNames.length) { setError('These modules already exist in this course.'); return; }
        const start = modules.length + 1;
        await Promise.all(newNames.map((name, index) => api('/modules/', { method: 'POST', body: JSON.stringify({ course: data.course, name, position: start + index }) })));
        setShowRecordForm(false);
        const result = await api('/modules/'); setItems(result.results || result);
        notifyToast('Modules created', `${newNames.length} module${newNames.length === 1 ? '' : 's'} added to the course.`);
      } catch (e) { setError(e.message); }
      return;
    }
    try {
      const editing = section === 'Departments' && editingDepartment;
      const editingCourseRecord = section === 'Courses' && editingCourse;
      const resource = apiResources[section];
      await api(editing ? `/departments/${editingDepartment.id}/` : editingCourseRecord ? `/courses/${editingCourse.id}/` : `/${resource}/`, { method: editing || editingCourseRecord ? 'PATCH' : 'POST', body: JSON.stringify(data) });
      setShowRecordForm(false);
      setEditingDepartment(null);
      setEditingCourse(null);
      const result = await api(`/${resource}/`);
      setItems(result.results || result);
      notifyToast(editing ? 'Department updated' : editingCourseRecord ? 'Course updated' : `${recordLabel[0].toUpperCase()}${recordLabel.slice(1)} created`, editing ? 'Department details were saved.' : editingCourseRecord ? 'Course details were saved.' : `The ${recordLabel} was created successfully.`);
    } catch (e) { setError(e.message); }
  }

  if (!authenticated) return <><ToastNotification toast={toast} onDismiss={() => setToast(null)} /><main className="login-screen"><form className="login-card" onSubmit={login}>
    <div className="brand-mark login-brand-mark"><picture><source media="(max-width: 700px)" srcSet="/mit-mark-logo.webp?v=20261129" /><img src="/mit-header-logo.webp?v=20261129" alt="Milestone Institute of Technology" /></picture></div><p className="eyebrow">STUDENT MANAGEMENT PORTAL</p><h1>Student ERP</h1><p className="muted">Sign in to continue to your workspace.</p>
    <label className="form-label mt-4">Username</label><input className="form-control" name="username" autoComplete="username" required />
    <label className="form-label mt-3">Password</label><input className="form-control" name="password" type="password" autoComplete="current-password" required />
    <button className="btn btn-primary w-100 mt-4">Sign in</button>
  </form></main></>;

  return <><ToastNotification toast={toast} onDismiss={() => setToast(null)} /><div className="shell" style={{ '--sidebar-width': `${sidebarWidth}px` }}>
    <aside id="primary-sidebar" className={`sidebar ${mobileSidebarOpen ? 'mobile-open' : ''}`}><div className="side-brand"><img className="sidebar-logo" src="/mit-footer-logo.webp" alt="Milestone Institute of Technology" /><span className="mobile-mark-crop"><img src="/mit-footer-logo.webp" alt="MIT" /></span><div><strong>Student ERP</strong><small>Institute workspace</small></div></div>
      <nav>{visibleSections.map(name => <button key={name} className={`nav-item ${section === name ? 'selected' : ''}`} onClick={() => { setSection(name); setWorkspaceMenuOpen(false); setMobileSidebarOpen(false); }}><span className="nav-icon"><AppIcon name={name} /></span>{name}</button>)}</nav>
      <div className="side-footer"><span className="online-dot" /> Shared ERP workspace</div>
      <div className="sidebar-resize-handle" role="separator" tabIndex={0} aria-label="Resize sidebar" aria-orientation="vertical" aria-valuemin={SIDEBAR_MIN_WIDTH} aria-valuemax={SIDEBAR_MAX_WIDTH} aria-valuenow={Math.round(sidebarWidth)} onPointerDown={startSidebarResize} onPointerMove={moveSidebarResize} onPointerUp={finishSidebarResize} onPointerCancel={finishSidebarResize} onKeyDown={resizeSidebarWithKeyboard} />
    </aside>
    {mobileSidebarOpen && <button type="button" className="mobile-sidebar-backdrop" aria-label="Close navigation menu" onClick={() => setMobileSidebarOpen(false)} />}
    <main className="main"><header className="topbar"><div className="topbar-heading"><button type="button" className="mobile-menu-button" aria-label={mobileSidebarOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={mobileSidebarOpen} aria-controls="primary-sidebar" onClick={() => setMobileSidebarOpen(open => !open)}><span /><span /><span /></button><span className="eyebrow">MILESTONE INSTITUTE OF TECHNOLOGY</span><nav className="crumb" aria-label="Breadcrumb"><button type="button" className="crumb-link" onClick={() => { setSection('Overview'); setWorkspaceMenuOpen(false); setMobileSidebarOpen(false); }}>Workspace</button><span aria-hidden="true">/</span><div className="workspace-switcher" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setWorkspaceMenuOpen(false); }}><button type="button" className="crumb-select" aria-label="Switch workspace page" aria-haspopup="listbox" aria-expanded={workspaceMenuOpen} onClick={() => setWorkspaceMenuOpen(open => !open)} onKeyDown={event => { if (event.key === 'Escape') setWorkspaceMenuOpen(false); }}>{section}</button>{workspaceMenuOpen && <div className="workspace-dropdown" role="listbox" aria-label="Workspace pages">{visibleSections.map(name => <button type="button" role="option" aria-selected={section === name} className={section === name ? 'active' : ''} key={name} onClick={() => { setSection(name); setWorkspaceMenuOpen(false); setMobileSidebarOpen(false); }}>{name}</button>)}</div>}</div></nav></div>
      <div className="user-menu"><button type="button" className="account-profile-button" aria-label="Open account profile" onClick={() => { setSection('My Profile'); setWorkspaceMenuOpen(false); setMobileSidebarOpen(false); }}><span className={`avatar avatar-${(user?.role || '').toLowerCase()}`}>{user?.profile_picture ? <img src={user.profile_picture} alt="" /> : (user?.display_name || user?.username || user?.email || 'U')[0]?.toUpperCase() || 'U'}</span><span className="account-profile-copy"><span className="d-flex align-items-center gap-2"><strong>{user?.display_name || user?.username || 'Account'}</strong>{user?.role && <RoleBadge role={user.role} />}</span><small>{user?.email || ''}</small></span></button></div>
    </header>
    <div className="content"><div className="page-title"><div><p className="eyebrow">{section === 'Overview' ? 'YOUR INSTITUTE AT A GLANCE' : section === 'My Profile' ? 'YOUR ACCOUNT' : 'MANAGE RECORDS'}</p><h1>{section}</h1><p className="muted">{section === 'Overview' ? 'A clear view of students, programs, and daily operations.' : section === 'Account Credentials' ? 'Review student and faculty login details from this session.' : section === 'My Profile' ? 'View your account and profile information.' : `Browse ${section.toLowerCase()} available to your account.`}</p></div>
      {section === 'Students' && user?.role === 'ADMIN' && <div className="d-flex gap-2 flex-wrap"><button className={`btn ${studentStatusFilter === 'ARCHIVED' ? 'btn-outline-secondary' : 'btn-outline-primary'}`} onClick={() => { setItems([]); setStudentStatusFilter(current => current === 'ARCHIVED' ? 'ALL' : 'ARCHIVED'); }}>{studentStatusFilter === 'ARCHIVED' ? 'View all students' : 'View archived students'}</button><button className="btn btn-primary" onClick={() => openStudentForm()}>Add student</button></div>}
      {section === 'Faculty' && user?.role === 'ADMIN' && <button className="btn btn-primary" onClick={() => openFacultyForm()}>Add faculty</button>}
      {['Courses', 'Modules', 'Module packages', 'Batches', 'Departments'].includes(section) && user?.role === 'ADMIN' && <button className="btn btn-primary" onClick={openRecordForm}>Add {recordLabel}{['Modules','Module packages'].includes(section) ? 's' : ''}</button>}
      {section === 'Enrollments' && ['ADMIN','STUDENT'].includes(user?.role) && <button className="btn btn-primary" onClick={openRecordForm}>Enroll in course</button>}
      {['Sessions', 'Attendance'].includes(section) && ['ADMIN', 'FACULTY'].includes(user?.role) && <button className="btn btn-primary" onClick={openRecordForm}>Add {recordLabel}</button>}
      {['Fees', 'Payments'].includes(section) && user?.role === 'ADMIN' && <button className="btn btn-primary" onClick={openRecordForm}>Add {recordLabel}</button>}
    </div>
    {section === 'My Profile' ? <><ProfilePage user={user} onSave={saveProfile} saving={profileSaving} onLogout={logout} />{['STUDENT', 'FACULTY'].includes(user?.role) && <CredentialsSettings user={user} onSave={saveCredentials} saving={credentialSaving} />}</> : section === 'Overview' ? <><div className="welcome-panel"><div><span className="welcome-tag">WELCOME BACK</span><h2>Welcome, {user?.display_name || user?.username || 'there'}.</h2><p>Student records and academic operations in one shared workspace.</p></div><div className="welcome-orbit"><i /><i /><i /></div></div>
      <div className="stat-grid"><div className="stat-card"><span className="stat-icon blue"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19v-1.5a5.5 5.5 0 0 1 11 0V19zM16 5.2a3.2 3.2 0 0 1 0 6.2m1.2 2.4a5 5 0 0 1 3.3 4.7V19h-3"/></svg></span><small>Students</small><strong>-</strong><span className="stat-note">Connected records</span></div><div className="stat-card"><span className="stat-icon green"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M8 3.5v3M16 3.5v3M3.5 9h17M8 13h3m-3 3h7"/></svg></span><small>Active batches</small><strong>-</strong><span className="stat-note">Across all courses</span></div><div className="stat-card"><span className="stat-icon orange"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5V6.8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12.7H6a2 2 0 0 0-2 2zm0 0a2 2 0 0 1 2-2h14M8 9h8m-8 4h8"/></svg></span><small>Courses</small><strong>-</strong><span className="stat-note">Programs offered</span></div><div className="stat-card"><span className="stat-icon violet"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0m-3-10 2 2 3-3"/></svg></span><small>My Role</small><strong className="role-value d-inline-flex align-items-center mt-1">{user?.role ? <RoleBadge role={user.role} size="lg" /> : '-'}</strong><span className="stat-note">Access is role based</span></div></div>
      <div className="lower-grid"><section className="panel"><div className="panel-head"><div><h3>Get started</h3><p>Choose a workspace to explore</p></div><span className="panel-badge">PHASE 2</span></div><div className="quick-links">{visibleSections.slice(1).map((name, i) => <button key={name} onClick={() => setSection(name)}><span className={`quick-icon q${i}`}><AppIcon name={name} size={17} /></span><span><strong>{name}</strong><small>View and manage records</small></span><b>&gt;</b></button>)}</div></section><section className="panel note-panel"><div className="note-icon">*</div><p className="eyebrow">CONNECTED SYSTEM</p><h3>One API, every screen.</h3><p>The website and mobile app share the same records, permissions, and business rules through the Django API.</p><div className="api-status"><span className="online-dot" /> API workspace ready</div></section></div></>
      : section === 'Account Credentials' && user?.role === 'ADMIN' ? <CredentialsPage credentials={issuedCredentials} onClear={clearCredentials} />
      : <section className="panel records-panel"><div className="table-toolbar"><div><h3>{section} directory</h3><p>{section === 'Students' && studentStatusFilter === 'ARCHIVED' ? 'Archived profiles and reserved admission numbers' : section === 'Attendance' && effectiveAttendanceView === 'calendar' ? 'Monthly calendar showing attendance on session dates' : 'Records visible to your role'}</p></div><div className="d-flex align-items-center gap-2 flex-wrap">{section === 'Attendance' && <div className="btn-group btn-group-sm" role="group" aria-label="Attendance view"><button type="button" className={`btn ${effectiveAttendanceView === 'calendar' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setAttendanceView('calendar')}>Calendar</button><button type="button" className={`btn ${effectiveAttendanceView === 'table' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setAttendanceView('table')}>Table</button></div>}<span className="panel-badge">{items.length} RECORD{items.length === 1 ? '' : 'S'}</span></div></div>{loading ? <div className="empty-state">Loading records...</div> : items.length === 0 ? <div className="empty-state"><span>?</span><strong>{section === 'Students' && studentStatusFilter === 'ARCHIVED' ? 'No archived students' : 'No records to show yet'}</strong><small>{section === 'Students' && studentStatusFilter === 'ARCHIVED' ? 'Archived student profiles will appear here, and their admission numbers remain reserved.' : section === 'Module packages' ? 'Create a fixed package to offer students, or let them choose custom modules.' : 'Records will appear here when they are added.'}</small></div> : section === 'Attendance' && effectiveAttendanceView === 'calendar' ? <AttendanceCalendar items={items} userRole={user?.role} /> : <div className="table-responsive"><table className="table align-middle"><thead><tr>{Object.keys(items[0]).filter(k => !['id','user','schedule','course','package','department'].includes(k)).slice(0,5).map(k => <th key={k}>{k.replaceAll('_',' ')}</th>)}{['Faculty','Students','Departments','Courses','Modules'].includes(section) && user?.role === 'ADMIN' && <th>Actions</th>}</tr></thead><tbody>{items.map((row,i)=><tr key={row.id || i}>{Object.entries(row).filter(([k])=>!['id','user','schedule','course','package','department'].includes(k)).slice(0,5).map(([k,v])=>{ if (section === 'Faculty' && k === 'name') { return <td key={k}><div className="d-inline-flex align-items-center gap-2"><span className="avatar avatar-faculty" style={{ width: 26, height: 26, fontSize: 10, flex: '0 0 26px' }}>{String(v)[0]?.toUpperCase() || 'F'}</span><strong>{formatRecordValue(k, v)}</strong><RoleBadge role="FACULTY" /></div></td>; } if (section === 'Students' && k === 'name') { return <td key={k}><div className="d-inline-flex align-items-center gap-2"><span className="avatar avatar-student" style={{ width: 26, height: 26, fontSize: 10, flex: '0 0 26px' }}>{String(v)[0]?.toUpperCase() || 'S'}</span><strong>{formatRecordValue(k, v)}</strong><RoleBadge role="STUDENT" /></div></td>; } return <td key={k}>{v == null ? '-' : typeof v === 'object' ? JSON.stringify(v) : formatRecordValue(k,v)}</td>; })}{['Faculty','Students','Departments','Courses','Modules'].includes(section) && user?.role === 'ADMIN' && <td className="faculty-actions">{section === 'Faculty' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => openFacultyForm(row)}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-secondary button-icon" onClick={() => setFacultyActive(row)}><AppIcon name="power" size={14} />{row.is_active ? 'Deactivate' : 'Activate'}</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button></>}{section === 'Courses' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => editCourse(row)}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button></>}{section === 'Modules' && <button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button>}{section === 'Departments' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => { setEditingDepartment(row); setError(''); setShowRecordForm(true); }}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-secondary button-icon" onClick={() => setDepartmentActive(row)}><AppIcon name="power" size={14} />{row.is_active ? 'Deactivate' : 'Activate'}</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="trash" size={14} />Delete</button></>}{section === 'Faculty' && <button className="btn btn-sm btn-outline-primary button-icon" onClick={() => issueCredentials(section, row)}><AppIcon name="key" size={14} />Issue login</button>}{section === 'Students' && row.status === 'ARCHIVED' && <button className="btn btn-sm btn-outline-primary" onClick={() => restoreStudent(row)}>Return to main list</button>}{section === 'Students' && row.status !== 'ARCHIVED' && <><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => issueCredentials(section, row)}><AppIcon name="key" size={14} />Issue login</button><button className="btn btn-sm btn-outline-primary button-icon" onClick={() => openStudentForm(row)}><AppIcon name="edit" size={14} />Edit</button><button className="btn btn-sm btn-outline-danger button-icon" onClick={() => deleteRecord(section, row)}><AppIcon name="archive" size={14} />Archive</button></>}</td>}</tr>)}</tbody></table></div>}</section>}
    </div>
    {showFacultyForm && <div className="modal-backdrop-custom" onMouseDown={e => { if (e.target === e.currentTarget) { setShowFacultyForm(false); setEditingFaculty(null); } }}><form className="create-card" onSubmit={saveFaculty}><div className="d-flex justify-content-between align-items-start"><div><p className="eyebrow">FACULTY DIRECTORY</p><h2>{editingFaculty ? 'Edit faculty profile' : 'Add faculty'}</h2><p className="muted">Manage faculty contact and department details.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => { setShowFacultyForm(false); setEditingFaculty(null); }}><AppIcon name="close" size={15} />Close</button></div><label className="form-label mt-3">Faculty name</label><input className="form-control" name="name" defaultValue={editingFaculty?.name || ''} required/><label className="form-label mt-3">Email</label><input className="form-control" name="email" type="email" defaultValue={editingFaculty?.email || ''}/><label className="form-label mt-3">Mobile</label><input className="form-control" name="mobile" defaultValue={editingFaculty?.mobile || ''}/><label className="form-label mt-3">Department</label><DepartmentSelect value={editingFaculty?.department} options={lookups.departments.map(item => item.name)}/><label className="form-label mt-3">Profile status</label><ThemedSelect className="form-select" name="is_active" defaultValue={editingFaculty?.is_active === false ? 'false' : 'true'}><option value="true">Active</option><option value="false">Inactive</option></ThemedSelect><div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => { setShowFacultyForm(false); setEditingFaculty(null); }}>Cancel</button><button className="btn btn-primary">{editingFaculty ? 'Save changes' : 'Create faculty profile'}</button></div></form></div>}
    {showRecordForm && <div className="modal-backdrop-custom" onMouseDown={e => { if (e.target === e.currentTarget) setShowRecordForm(false); }}><form className="create-card" onSubmit={createRecord}>
      <div className="d-flex justify-content-between align-items-start"><div><p className="eyebrow">ACADEMIC RECORDS</p><h2>{editingDepartment ? 'Edit department' : editingCourse ? 'Edit course' : `Add ${recordLabel}`}</h2><p className="muted">Enter the details to add this record.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => { setShowRecordForm(false); setEditingDepartment(null); setEditingCourse(null); }}><AppIcon name="close" size={15} />Close</button></div>
      {section === 'Module packages' && <><label className="form-label mt-3">Course</label><ThemedSelect className="form-select" name="course" required defaultValue=""><option value="" disabled>Select a course</option>{lookups.courses.map(item => <option key={item.id} value={item.id}>{item.department_name} | {item.name}</option>)}</ThemedSelect><label className="form-label mt-3">Package name</label><input className="form-control" name="name" placeholder="Full Data Analytics" required/><label className="form-label mt-3">Included modules</label><ThemedSelect className="form-select" name="modules" multiple size="5" required>{lookups.modules.map(item => <option key={item.id} value={item.id}>{item.department_name} | {item.course_name} | {item.name}</option>)}</ThemedSelect><div className="form-check mt-3"><input className="form-check-input" type="checkbox" name="is_default" value="true" id="default-package"/><label className="form-check-label" htmlFor="default-package">Use as the default package</label></div></>}
      {section === 'Modules' && <><label className="form-label mt-3">Course</label><ThemedSelect className="form-select" name="course" required defaultValue=""><option value="" disabled>Select a course</option>{lookups.courses.map(item => <option key={item.id} value={item.id}>{item.department_name && item.department_name !== 'Unassigned' ? `${item.department_name} | ` : ''}{item.name}</option>)}</ThemedSelect><label className="form-label mt-3">Module names</label><textarea className="form-control" name="module_names" rows="6" placeholder={'Data Analytics example, one module per line:\nPython\nSQL\nAdvanced Excel\nTableau\nPower BI'} required/><small className="muted">Modules inherit the department assigned to their course.</small></>}
      {section === 'Departments' && <><label className="form-label mt-3">Department name</label><input className="form-control" name="name" defaultValue={editingDepartment?.name || ''} required/><label className="form-label mt-3">Description</label><textarea className="form-control" name="description" rows="3" defaultValue={editingDepartment?.description || ''}/></>}
      {section === 'Courses' && <><label className="form-label mt-3">Course name</label><input className="form-control" name="name" defaultValue={editingCourse?.name || ''} required/><label className="form-label mt-3">Department</label><ThemedSelect className="form-select" name="department" required defaultValue={editingCourse?.department || ''}><option value="" disabled>Select a department</option>{lookups.departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect><label className="form-label mt-3">Description</label><textarea className="form-control" name="description" rows="3" defaultValue={editingCourse?.description || ''}/><div className="row"><div className="col-sm-6"><label className="form-label mt-3">Duration (months)</label><input className="form-control" name="duration_months" type="number" min="1" defaultValue={editingCourse?.duration_months || ''}/></div><div className="col-sm-6"><label className="form-label mt-3">Standard fee</label><input className="form-control" name="standard_fee" type="number" min="0" step="0.01" defaultValue={editingCourse?.standard_fee || '0'} required/></div></div></>}
      {section === 'Batches' && <><label className="form-label mt-3">Course module</label><ThemedSelect className="form-select" name="module" required defaultValue="" onChange={event => setSelectedBatchModule(event.target.value)}><option value="" disabled>Select a module</option>{lookups.modules.map(item => <option key={item.id} value={item.id}>{item.department_name} | {item.course_name} | {item.name}</option>)}</ThemedSelect><label className="form-label mt-3">Batch name</label><input className="form-control" name="name" required/><div className="row"><div className="col-sm-6"><label className="form-label mt-3">Start date</label><input className="form-control" name="start_date" type="date" lang="en-IN" required/></div><div className="col-sm-6"><label className="form-label mt-3">End date</label><input className="form-control" name="end_date" type="date" lang="en-IN"/></div></div><label className="form-label mt-3">Students enrolled in this module</label><ThemedSelect className="form-select" name="enrollment_modules" multiple size="5">{lookups.enrollments.flatMap(enrollment => enrollment.modules.filter(module => String(module.module) === String(selectedBatchModule) && !module.batch).map(module => <option key={module.id} value={module.id}>{lookups.students.find(student => student.id === enrollment.student)?.name || `Student ${enrollment.student}`} ? {enrollment.course_name}</option>))}</ThemedSelect><label className="form-label mt-3">Faculty (optional)</label><ThemedSelect className="form-select" name="faculty" multiple size="3">{lookups.faculty.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect><label className="form-label mt-3">Status</label><ThemedSelect className="form-select" name="status" defaultValue="PLANNED"><option value="PLANNED">Planned</option><option value="ACTIVE">Active</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option></ThemedSelect></>}
      {section === 'Sessions' && <><label className="form-label mt-3">Batch</label><ThemedSelect className="form-select" name="batch" required defaultValue=""><option value="" disabled>Select a batch</option>{lookups.batches.map(item => <option key={item.id} value={item.id}>{item.name}{item.module_name ? ` ? ${item.module_name}` : ''}</option>)}</ThemedSelect><label className="form-label mt-3">Class date</label><input className="form-control" name="date" type="date" lang="en-IN" required/><div className="row"><div className="col-6"><label className="form-label mt-3">Starts</label><input className="form-control" name="starts_at" type="time" required/></div><div className="col-6"><label className="form-label mt-3">Ends</label><input className="form-control" name="ends_at" type="time" required/></div></div><label className="form-label mt-3">Topic</label><input className="form-control" name="topic"/><label className="form-label mt-3">Notes</label><textarea className="form-control" name="notes" rows="2"/></>}
      {section === 'Attendance' && <><label className="form-label mt-3">Class session</label><ThemedSelect className="form-select" name="session" required defaultValue="" onChange={event => setSelectedAttendanceSession(event.target.value)}><option value="" disabled>Select a session</option>{lookups.sessions.map(item => <option key={item.id} value={item.id}>{item.date} ? {item.topic || `Session ${item.id}`}</option>)}</ThemedSelect>{['absent','late','leave'].map(status => { const session=lookups.sessions.find(item => String(item.id)===String(selectedAttendanceSession)); const roster=lookups.enrollments.flatMap(enrollment => enrollment.modules.filter(module => String(module.batch)===String(session?.batch)).map(module => ({id:module.id,name:lookups.students.find(student => student.id===enrollment.student)?.name || `Student ${enrollment.student}`}))); return <React.Fragment key={status}><label className="form-label mt-3">{status[0].toUpperCase()+status.slice(1)} (optional)</label><ThemedSelect className="form-select" name={status} multiple size="3">{roster.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</ThemedSelect></React.Fragment>; })}<small className="muted">Every assigned student is marked Present unless listed as Absent, Late, or Leave.</small></>}
      {section === 'Fees' && <><label className="form-label mt-3">Enrollment</label><ThemedSelect className="form-select" name="enrollment" required defaultValue=""><option value="" disabled>Select an enrollment</option>{lookups.enrollments.map(item => <option key={item.id} value={item.id}>{item.student} · {item.batch}</option>)}</ThemedSelect><label className="form-label mt-3">Total fee</label><input className="form-control" name="total_fee" type="number" min="0" step="0.01" required/><label className="form-label mt-3">Due date</label><input className="form-control" name="due_date" type="date" lang="en-IN"/></>}
      {section === 'Payments' && <><label className="form-label mt-3">Fee record</label><ThemedSelect className="form-select" name="fee_record" required defaultValue=""><option value="" disabled>Select a fee record</option>{lookups['fee-records'].map(item => <option key={item.id} value={item.id}>Fee #{item.id} · Balance {item.balance}</option>)}</ThemedSelect><label className="form-label mt-3">Amount</label><input className="form-control" name="amount" type="number" min="0.01" step="0.01" required/><label className="form-label mt-3">Payment method</label><ThemedSelect className="form-select" name="method" defaultValue="CASH"><option value="CASH">Cash</option><option value="BANK">Bank transfer</option><option value="CARD">Card</option><option value="OTHER">Other</option></ThemedSelect><label className="form-label mt-3">Reference</label><input className="form-control" name="reference"/></>}
      {section === 'Enrollments' && <>
        {user?.role === 'ADMIN' && <><label className="form-label mt-3">Student</label><ThemedSelect className="form-select" name="student" required defaultValue=""><option value="" disabled>Select a student</option>{lookups.students.map(item => <option key={item.id} value={item.id}>{item.name} ({item.admission_number})</option>)}</ThemedSelect></>}
        <label className="form-label mt-3">Department</label>
        <ThemedSelect className="form-select" required value={selectedEnrollmentDepartment} onChange={event => { setSelectedEnrollmentDepartment(event.target.value); setSelectedEnrollmentCourse(''); }}><option value="" disabled>Select a department</option>{lookups.departments.filter(item => item.is_active).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect>
        <label className="form-label mt-3">Course</label>
        <ThemedSelect className="form-select" name="course" required value={selectedEnrollmentCourse} disabled={!selectedEnrollmentDepartment} onChange={event => setSelectedEnrollmentCourse(event.target.value)}><option value="" disabled>Select a course</option>{lookups.courses.filter(item => String(item.department) === String(selectedEnrollmentDepartment) && item.is_active).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect>
        <label className="form-label mt-3">Module selection</label>
        <ThemedSelect className="form-select" name="selection_type" value={selectedEnrollmentType} onChange={event => setSelectedEnrollmentType(event.target.value)}><option value="FIXED">Fixed package</option><option value="CUSTOM">Customize modules</option></ThemedSelect>
        {selectedEnrollmentType === 'FIXED' ? <><label className="form-label mt-3">Fixed package</label><ThemedSelect className="form-select" name="package" required defaultValue=""><option value="" disabled>Select a package</option>{lookups['module-packages'].filter(item => String(item.course) === String(selectedEnrollmentCourse)).map(item => <option key={item.id} value={item.id}>{item.name}{item.is_default ? ' (default)' : ''}</option>)}</ThemedSelect></> : <><label className="form-label mt-3">Choose course modules</label><ThemedSelect className="form-select" name="module_ids" multiple size={5} required>{lookups.modules.filter(item => String(item.course) === String(selectedEnrollmentCourse)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect><small className="muted">Choose one or more modules from this course.</small></>}
        <label className="form-label mt-3">Enrollment date</label><input className="form-control" name="enrolled_on" type="date" lang="en-IN" required defaultValue={indiaTodayIso()}/>
        {user?.role === 'ADMIN' && <><label className="form-label mt-3">Agreed course fee</label><input className="form-control" name="agreed_fee" type="number" min="0" step="0.01" required/></>}
        <label className="form-label mt-3">Status</label><ThemedSelect className="form-select" name="status" defaultValue="ACTIVE"><option value="ACTIVE">Active</option><option value="COMPLETED">Completed</option><option value="PAUSED">Paused</option><option value="CANCELLED">Cancelled</option></ThemedSelect>
      </>}
      <div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => setShowRecordForm(false)}>Cancel</button><button className="btn btn-primary">{editingDepartment ? 'Save department' : editingCourse ? 'Save course' : `Create ${recordLabel}`}</button></div>
    </form></div>}
    {showCreate && <div className="modal-backdrop-custom" onMouseDown={e => { if (e.target === e.currentTarget) { setShowCreate(false); setEditingStudent(null); } }}><form className="create-card" onSubmit={saveStudent}><div className="d-flex justify-content-between align-items-start"><div><p className="eyebrow">ADMISSIONS</p><h2>{editingStudent ? 'Edit student profile' : 'Add student'}</h2><p className="muted">Assign a home department. Course enrollment may be in any department.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => { setShowCreate(false); setEditingStudent(null); }}><AppIcon name="close" size={15} />Close</button></div><label className="form-label mt-3">Admission number</label><input className="form-control" name="admission_number" required defaultValue={editingStudent?.admission_number || ''} readOnly={Boolean(editingStudent)}/><label className="form-label mt-3">Student name</label><input className="form-control" name="name" required defaultValue={editingStudent?.name || ''}/><label className="form-label mt-3">Home department</label><ThemedSelect className="form-select" name="department" required defaultValue={editingStudent?.department || ''}><option value="" disabled>Select a department</option>{lookups.departments.filter(item => item.is_active || String(item.id) === String(editingStudent?.department)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ThemedSelect><div className="row"><div className="col-sm-6"><label className="form-label mt-3">Mobile</label><input className="form-control" name="mobile" defaultValue={editingStudent?.mobile || ''}/></div><div className="col-sm-6"><label className="form-label mt-3">Email</label><input className="form-control" name="email" type="email" defaultValue={editingStudent?.email || ''}/></div></div><label className="form-label mt-3">Admission date</label><input className="form-control" name="admission_date" type="date" lang="en-IN" required defaultValue={editingStudent?.admission_date || indiaTodayIso()}/><small className="muted">Defaults to today in India. The exact admission record time is captured automatically.</small><div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => { setShowCreate(false); setEditingStudent(null); }}>Cancel</button><button className="btn btn-primary">{editingStudent ? 'Save student' : 'Create student'}</button></div></form></div>}
    </main>
  </div></>;
}
