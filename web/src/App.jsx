import React, { useEffect, useState } from 'react';
import { api } from './api';

const sections = ['Overview', 'Students', 'Faculty', 'Departments', 'Courses', 'Modules', 'Module packages', 'Batches', 'Enrollments', 'Sessions', 'Attendance', 'Attendance reports', 'Fees', 'Payments'];
const apiResources = { Students: 'students', Faculty: 'faculty', Departments: 'departments', Courses: 'courses', Modules: 'modules', 'Module packages': 'module-packages', Batches: 'batches', Enrollments: 'enrollments', Sessions: 'sessions', Attendance: 'attendance', 'Attendance reports': 'attendance/report', Fees: 'fee-records', Payments: 'payments' };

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
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [showFacultyForm, setShowFacultyForm] = useState(false);
  const [editingFaculty, setEditingFaculty] = useState(null);
  const [showRecordForm, setShowRecordForm] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState(null);
  const [editingCourse, setEditingCourse] = useState(null);
  const [selectedBatchModule, setSelectedBatchModule] = useState('');
  const [selectedEnrollmentCourse, setSelectedEnrollmentCourse] = useState('');
  const [selectedAttendanceSession, setSelectedAttendanceSession] = useState('');
  const [lookups, setLookups] = useState({ courses: [], modules: [], 'module-packages': [], enrollments: [], sessions: [], 'fee-records': [], faculty: [], students: [], batches: [], departments: [] });
  const recordLabel = { Courses: 'course', Modules: 'course module', 'Module packages': 'module package', Batches: 'batch', Enrollments: 'course enrollment', Departments: 'department', Sessions: 'class session', Attendance: 'attendance record', Fees: 'fee record', Payments: 'payment' }[section] || 'record';
  const [issuedCredentials, setIssuedCredentials] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('issuedCredentials') || '[]').map(credential => ({ ...credential, id: credential.id || crypto.randomUUID() })); }
    catch { return []; }
  });

  function rememberCredentials(credentials) {
    setIssuedCredentials(current => {
      const next = [...current, { ...credentials, id: crypto.randomUUID() }];
      sessionStorage.setItem('issuedCredentials', JSON.stringify(next));
      return next;
    });
  }

  function clearCredentials(id) {
    setIssuedCredentials(current => {
      const next = current.filter(credential => credential.id !== id);
      sessionStorage.setItem('issuedCredentials', JSON.stringify(next));
      return next;
    });
  }

  function generatedPassword() {
    return `${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}Aa1!`;
  }

  useEffect(() => {
    api('/auth/csrf/').then(() => api('/auth/me/')).then(data => { setUser(data); setAuthenticated(true); }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!authenticated || section === 'Overview') { setItems([]); return; }
    setLoading(true); setError('');
    const resource = apiResources[section];
    api(`/${resource}/`).then(data => setItems(data.results || data)).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, [authenticated, section]);

  async function login(event) {
    event.preventDefault(); setError('');
    const form = new FormData(event.currentTarget);
    try {
      await api('/auth/csrf/');
      const data = await api('/auth/session/', { method: 'POST', body: JSON.stringify({ username: form.get('username'), password: form.get('password') }) });
      setUser(data); setAuthenticated(true);
    } catch (e) { setError(e.message); }
  }

  async function logout() {
    try { await api('/auth/logout/', { method: 'POST' }); }
    finally { sessionStorage.removeItem('issuedCredentials'); setIssuedCredentials([]); setAuthenticated(false); setUser(null); setItems([]); }
  }

  async function createStudent(event) {
    event.preventDefault(); setError('');
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const credentials = { username: data.admission_number, password: generatedPassword() };
    data.account_username = credentials.username;
    data.account_password = credentials.password;
    try {
      await api('/students/', { method: 'POST', body: JSON.stringify(data) });
      rememberCredentials({ ...credentials, person: data.name, type: 'Student' });
      setShowCreate(false);
      const result = await api('/students/'); setItems(result.results || result);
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
    const form = new FormData(event.currentTarget);
    const data = Object.fromEntries(form);
    data.is_active = form.get('is_active') === 'true';
    const path = editingFaculty ? `/faculty/${editingFaculty.id}/` : '/faculty/';
    const credentials = !editingFaculty ? { username: `${(data.email || data.name).toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '')}.faculty.${crypto.randomUUID().slice(0, 4)}`, password: generatedPassword() } : null;
    if (credentials) {
      data.account_username = credentials.username;
      data.account_password = credentials.password;
    }
    try {
      await api(path, { method: editingFaculty ? 'PATCH' : 'POST', body: JSON.stringify(data) });
      if (credentials) rememberCredentials({ ...credentials, person: data.name, type: 'Faculty' });
      setShowFacultyForm(false); setEditingFaculty(null);
      const result = await api('/faculty/'); setItems(result.results || result);
    } catch (e) { setError(e.message); }
  }

  async function setFacultyActive(faculty) {
    setError('');
    try {
      await api(`/faculty/${faculty.id}/`, { method: 'PATCH', body: JSON.stringify({ is_active: !faculty.is_active }) });
      const result = await api('/faculty/'); setItems(result.results || result);
    } catch (e) { setError(e.message); }
  }

  async function issueCredentials(sectionName, record) {
    setError('');
    try {
      const credential = await api(`/${sectionName.toLowerCase()}/${record.id}/credentials/`, { method: 'POST', body: JSON.stringify({}) });
      rememberCredentials(credential);
    } catch (e) { setError(e.message); }
  }

  async function setDepartmentActive(department) {
    try {
      await api(`/departments/${department.id}/`, { method: 'PATCH', body: JSON.stringify({ is_active: !department.is_active }) });
      const result = await api('/departments/'); setItems(result.results || result);
    } catch (e) { setError(e.message); }
  }

  async function deleteRecord(sectionName, record) {
    if (!window.confirm(`Delete ${sectionName.slice(0, -1).toLowerCase()} “${record.name || record.admission_number}”?`)) return;
    setError('');
    try {
      await api(`/${sectionName.toLowerCase()}/${record.id}/`, { method: 'DELETE' });
      const result = await api(`/${sectionName.toLowerCase()}/`); setItems(result.results || result);
    } catch (e) { setError(e.message); }
  }

  async function openRecordForm() {
    setError('');
    setEditingDepartment(null);
    setEditingCourse(null);
    setSelectedBatchModule('');
    setSelectedEnrollmentCourse('');
    setSelectedAttendanceSession('');
    setShowRecordForm(true);
    const resourcesBySection = { Courses: ['departments'], Modules: ['courses'], 'Module packages': ['courses','modules'], Batches: ['modules', 'faculty','enrollments','students'], Enrollments: ['students','courses','modules','module-packages'], Sessions: ['batches'], Attendance: ['sessions', 'enrollments','students'], Fees: ['enrollments'], Payments: ['fee-records'] };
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
    } catch (e) { setError(e.message); }
  }

  if (!authenticated) return <main className="login-screen"><form className="login-card" onSubmit={login}>
    <div className="brand-mark"><img src="/mit-header-logo.webp" alt="Milestone Institute of Technology" /></div><p className="eyebrow">STUDENT MANAGEMENT PORTAL</p><h1>Student ERP</h1><p className="muted">Sign in to continue to your workspace.</p>
    <label className="form-label mt-4">Username</label><input className="form-control" name="username" autoComplete="username" required />
    <label className="form-label mt-3">Password</label><input className="form-control" name="password" type="password" autoComplete="current-password" required />
    {error && <div className="alert alert-danger mt-3">{error}</div>}<button className="btn btn-primary w-100 mt-4">Sign in</button>
  </form></main>;

  return <div className="shell">
    <aside className="sidebar"><div className="side-brand"><img className="sidebar-logo" src="/mit-footer-logo.webp" alt="Milestone Institute of Technology" /><div><strong>Student ERP</strong><small>Institute workspace</small></div></div>
      <nav>{sections.map(name => <button key={name} className={`nav-item ${section === name ? 'selected' : ''}`} onClick={() => setSection(name)}><span className="nav-dot" />{name}</button>)}</nav>
      <div className="side-footer"><span className="online-dot" /> Shared ERP workspace</div>
    </aside>
    <main className="main"><header className="topbar"><div><span className="eyebrow">MILESTONE INSTITUTE OF TECHNOLOGY</span><nav className="crumb" aria-label="Breadcrumb"><button type="button" className="crumb-link" onClick={() => { setSection('Overview'); setWorkspaceMenuOpen(false); }}>Workspace</button><span aria-hidden="true">/</span><div className="workspace-switcher" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setWorkspaceMenuOpen(false); }}><button type="button" className="crumb-select" aria-label="Switch workspace page" aria-haspopup="listbox" aria-expanded={workspaceMenuOpen} onClick={() => setWorkspaceMenuOpen(open => !open)} onKeyDown={event => { if (event.key === 'Escape') setWorkspaceMenuOpen(false); }}>{section}</button>{workspaceMenuOpen && <div className="workspace-dropdown" role="listbox" aria-label="Workspace pages">{sections.map(name => <button type="button" role="option" aria-selected={section === name} className={section === name ? 'active' : ''} key={name} onClick={() => { setSection(name); setWorkspaceMenuOpen(false); }}>{name}</button>)}</div>}</div></nav></div>
      <div className="user-menu"><div className="avatar">{user?.email?.[0]?.toUpperCase() || 'U'}</div><div><strong>{user?.email || 'Account'}</strong><small>{user?.role || 'User'}</small></div><button className="btn btn-sm btn-outline-secondary ms-3" onClick={logout}>Sign out</button></div>
    </header>
    <div className="content">{user?.role === 'ADMIN' && issuedCredentials.length > 0 && <section className="panel credentials-panel"><div className="table-toolbar"><div><h3>Account credentials</h3><p>Student and faculty credentials are listed separately.</p></div><span className="panel-badge">ADMIN ONLY</span></div><div className="credential-groups">{['Student', 'Faculty'].map(type => { const group = issuedCredentials.filter(credential => credential.type === type); return group.length > 0 && <section key={type} className="credential-group"><h4>{type} logins</h4><div className="table-responsive"><table className="table align-middle"><thead><tr><th>Name</th><th>Username</th><th>Temporary password</th><th>Action</th></tr></thead><tbody>{group.map(credential => <tr key={credential.id}><td>{credential.person}</td><td><code>{credential.username}</code></td><td><code>{credential.password}</code></td><td><button type="button" className="btn btn-sm btn-outline-danger" onClick={() => clearCredentials(credential.id)}>Clear</button></td></tr>)}</tbody></table></div></section>; })}</div></section>}<div className="page-title"><div><p className="eyebrow">{section === 'Overview' ? 'YOUR INSTITUTE AT A GLANCE' : 'MANAGE RECORDS'}</p><h1>{section}</h1><p className="muted">{section === 'Overview' ? 'A clear view of students, programs, and daily operations.' : `Browse ${section.toLowerCase()} available to your account.`}</p></div>
      {section === 'Students' && user?.role === 'ADMIN' && <button className="btn btn-primary" onClick={() => setShowCreate(true)}>Add student</button>}
      {section === 'Faculty' && user?.role === 'ADMIN' && <button className="btn btn-primary" onClick={() => openFacultyForm()}>Add faculty</button>}
      {['Courses', 'Modules', 'Module packages', 'Batches', 'Departments'].includes(section) && user?.role === 'ADMIN' && <button className="btn btn-primary" onClick={openRecordForm}>Add {recordLabel}{['Modules','Module packages'].includes(section) ? 's' : ''}</button>}
      {section === 'Enrollments' && ['ADMIN','STUDENT'].includes(user?.role) && <button className="btn btn-primary" onClick={openRecordForm}>Enroll in course</button>}
      {['Sessions', 'Attendance'].includes(section) && ['ADMIN', 'FACULTY'].includes(user?.role) && <button className="btn btn-primary" onClick={openRecordForm}>Add {recordLabel}</button>}
      {['Fees', 'Payments'].includes(section) && user?.role === 'ADMIN' && <button className="btn btn-primary" onClick={openRecordForm}>Add {recordLabel}</button>}
    </div>
    {section === 'Overview' ? <><div className="welcome-panel"><div><span className="welcome-tag">WELCOME BACK</span><h2>Your institute, in sync.</h2><p>Student records and academic operations in one shared workspace.</p></div><div className="welcome-orbit"><i /><i /><i /></div></div>
      <div className="stat-grid"><div className="stat-card"><span className="stat-icon blue"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19v-1.5a5.5 5.5 0 0 1 11 0V19zM16 5.2a3.2 3.2 0 0 1 0 6.2m1.2 2.4a5 5 0 0 1 3.3 4.7V19h-3"/></svg></span><small>Students</small><strong>-</strong><span className="stat-note">Connected records</span></div><div className="stat-card"><span className="stat-icon green"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M8 3.5v3M16 3.5v3M3.5 9h17M8 13h3m-3 3h7"/></svg></span><small>Active batches</small><strong>-</strong><span className="stat-note">Across all courses</span></div><div className="stat-card"><span className="stat-icon orange"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5V6.8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12.7H6a2 2 0 0 0-2 2zm0 0a2 2 0 0 1 2-2h14M8 9h8m-8 4h8"/></svg></span><small>Courses</small><strong>-</strong><span className="stat-note">Programs offered</span></div><div className="stat-card"><span className="stat-icon violet"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0m-3-10 2 2 3-3"/></svg></span><small>My Role</small><strong className="role-value">{user?.role || '-'}</strong><span className="stat-note">Access is role based</span></div></div>
      <div className="lower-grid"><section className="panel"><div className="panel-head"><div><h3>Get started</h3><p>Choose a workspace to explore</p></div><span className="panel-badge">PHASE 2</span></div><div className="quick-links">{sections.slice(1).map((name, i) => <button key={name} onClick={() => setSection(name)}><span className={`quick-icon q${i}`}>{{Students:'S',Faculty:'F',Departments:'D',Courses:'C',Modules:'M',Batches:'B',Enrollments:'E',Sessions:'L',Attendance:'A',Fees:'$',Payments:'P'}[name]}</span><span><strong>{name}</strong><small>View and manage records</small></span><b>&gt;</b></button>)}</div></section><section className="panel note-panel"><div className="note-icon">*</div><p className="eyebrow">CONNECTED SYSTEM</p><h3>One API, every screen.</h3><p>The website and mobile app share the same records, permissions, and business rules through the Django API.</p><div className="api-status"><span className="online-dot" /> API workspace ready</div></section></div></>
      : <section className="panel records-panel"><div className="table-toolbar"><div><h3>{section} directory</h3><p>Records visible to your role</p></div><span className="panel-badge">{items.length} RECORD{items.length === 1 ? '' : 'S'}</span></div>{error && <div className="alert alert-warning">{error}</div>}{loading ? <div className="empty-state">Loading records...</div> : items.length === 0 ? <div className="empty-state"><span>?</span><strong>No records to show yet</strong><small>{section === 'Module packages' ? 'Create a fixed package to offer students, or let them choose custom modules.' : 'Records will appear here when they are added.'}</small></div> : <div className="table-responsive"><table className="table align-middle"><thead><tr>{Object.keys(items[0]).filter(k => !['id','user','schedule','course','package','department'].includes(k)).slice(0,5).map(k => <th key={k}>{k.replaceAll('_',' ')}</th>)}{['Faculty','Students','Departments','Courses','Modules'].includes(section) && user?.role === 'ADMIN' && <th>Actions</th>}</tr></thead><tbody>{items.map((row,i)=><tr key={row.id || i}>{Object.entries(row).filter(([k])=>!['id','user','schedule','course','package','department'].includes(k)).slice(0,5).map(([k,v])=><td key={k}>{v == null ? '-' : typeof v === 'object' ? JSON.stringify(v) : String(v)}</td>)}{['Faculty','Students','Departments','Courses','Modules'].includes(section) && user?.role === 'ADMIN' && <td className="faculty-actions">{section === 'Faculty' && <><button className="btn btn-sm btn-outline-primary" onClick={() => openFacultyForm(row)}>Edit</button><button className="btn btn-sm btn-outline-secondary" onClick={() => setFacultyActive(row)}>{row.is_active ? 'Deactivate' : 'Activate'}</button><button className="btn btn-sm btn-outline-danger" onClick={() => deleteRecord(section, row)}>Delete</button></>}{section === 'Courses' && <><button className="btn btn-sm btn-outline-primary" onClick={() => editCourse(row)}>Edit</button><button className="btn btn-sm btn-outline-danger" onClick={() => deleteRecord(section, row)}>Delete</button></>}{section === 'Modules' && <button className="btn btn-sm btn-outline-danger" onClick={() => deleteRecord(section, row)}>Delete</button>}{section === 'Departments' && <><button className="btn btn-sm btn-outline-primary" onClick={() => { setEditingDepartment(row); setError(''); setShowRecordForm(true); }}>Edit</button><button className="btn btn-sm btn-outline-secondary" onClick={() => setDepartmentActive(row)}>{row.is_active ? 'Deactivate' : 'Activate'}</button><button className="btn btn-sm btn-outline-danger" onClick={() => deleteRecord(section, row)}>Delete</button></>}{['Faculty','Students'].includes(section) && <button className="btn btn-sm btn-outline-primary" onClick={() => issueCredentials(section, row)}>Issue login</button>}{section === 'Students' && <button className="btn btn-sm btn-outline-danger" onClick={() => deleteRecord(section, row)}>Delete</button>}</td>}</tr>)}</tbody></table></div>}</section>}
    </div>
    {showFacultyForm && <div className="modal-backdrop-custom" onMouseDown={e => { if (e.target === e.currentTarget) { setShowFacultyForm(false); setEditingFaculty(null); } }}><form className="create-card" onSubmit={saveFaculty}><div className="d-flex justify-content-between align-items-start"><div><p className="eyebrow">FACULTY DIRECTORY</p><h2>{editingFaculty ? 'Edit faculty profile' : 'Add faculty'}</h2><p className="muted">Manage faculty contact and department details.</p></div><button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => { setShowFacultyForm(false); setEditingFaculty(null); }}>Close</button></div><label className="form-label mt-3">Faculty name</label><input className="form-control" name="name" defaultValue={editingFaculty?.name || ''} required/><label className="form-label mt-3">Email</label><input className="form-control" name="email" type="email" defaultValue={editingFaculty?.email || ''}/><label className="form-label mt-3">Mobile</label><input className="form-control" name="mobile" defaultValue={editingFaculty?.mobile || ''}/><label className="form-label mt-3">Department</label><DepartmentSelect value={editingFaculty?.department} options={lookups.departments.map(item => item.name)}/><label className="form-label mt-3">Profile status</label><select className="form-select" name="is_active" defaultValue={editingFaculty?.is_active === false ? 'false' : 'true'}><option value="true">Active</option><option value="false">Inactive</option></select>{error && <div className="alert alert-danger mt-3">{error}</div>}<div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => { setShowFacultyForm(false); setEditingFaculty(null); }}>Cancel</button><button className="btn btn-primary">{editingFaculty ? 'Save changes' : 'Create faculty profile'}</button></div></form></div>}
    {showRecordForm && <div className="modal-backdrop-custom" onMouseDown={e => { if (e.target === e.currentTarget) setShowRecordForm(false); }}><form className="create-card" onSubmit={createRecord}>
      <div className="d-flex justify-content-between align-items-start"><div><p className="eyebrow">ACADEMIC RECORDS</p><h2>{editingDepartment ? 'Edit department' : editingCourse ? 'Edit course' : `Add ${recordLabel}`}</h2><p className="muted">Enter the details to add this record.</p></div><button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => { setShowRecordForm(false); setEditingDepartment(null); setEditingCourse(null); }}>Close</button></div>
      {section === 'Module packages' && <><label className="form-label mt-3">Course</label><select className="form-select" name="course" required defaultValue=""><option value="" disabled>Select a course</option>{lookups.courses.map(item => <option key={item.id} value={item.id}>{item.department_name} | {item.name}</option>)}</select><label className="form-label mt-3">Package name</label><input className="form-control" name="name" placeholder="Full Data Analytics" required/><label className="form-label mt-3">Included modules</label><select className="form-select" name="modules" multiple size="5" required>{lookups.modules.map(item => <option key={item.id} value={item.id}>{item.department_name} | {item.course_name} | {item.name}</option>)}</select><div className="form-check mt-3"><input className="form-check-input" type="checkbox" name="is_default" value="true" id="default-package"/><label className="form-check-label" htmlFor="default-package">Use as the default package</label></div></>}
      {section === 'Modules' && <><label className="form-label mt-3">Course</label><select className="form-select" name="course" required defaultValue=""><option value="" disabled>Select a course</option>{lookups.courses.map(item => <option key={item.id} value={item.id}>{item.department_name && item.department_name !== 'Unassigned' ? `${item.department_name} | ` : ''}{item.name}</option>)}</select><label className="form-label mt-3">Module names</label><textarea className="form-control" name="module_names" rows="6" placeholder={'Data Analytics example, one module per line:\nPython\nSQL\nAdvanced Excel\nTableau\nPower BI'} required/><small className="muted">Modules inherit the department assigned to their course.</small></>}
      {section === 'Departments' && <><label className="form-label mt-3">Department name</label><input className="form-control" name="name" defaultValue={editingDepartment?.name || ''} required/><label className="form-label mt-3">Description</label><textarea className="form-control" name="description" rows="3" defaultValue={editingDepartment?.description || ''}/></>}
      {section === 'Courses' && <><label className="form-label mt-3">Course name</label><input className="form-control" name="name" defaultValue={editingCourse?.name || ''} required/><label className="form-label mt-3">Department</label><select className="form-select" name="department" required defaultValue={editingCourse?.department || ''}><option value="" disabled>Select a department</option>{lookups.departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select><label className="form-label mt-3">Description</label><textarea className="form-control" name="description" rows="3" defaultValue={editingCourse?.description || ''}/><div className="row"><div className="col-sm-6"><label className="form-label mt-3">Duration (months)</label><input className="form-control" name="duration_months" type="number" min="1" defaultValue={editingCourse?.duration_months || ''}/></div><div className="col-sm-6"><label className="form-label mt-3">Standard fee</label><input className="form-control" name="standard_fee" type="number" min="0" step="0.01" defaultValue={editingCourse?.standard_fee || '0'} required/></div></div></>}
      {section === 'Batches' && <><label className="form-label mt-3">Course module</label><select className="form-select" name="module" required defaultValue="" onChange={event => setSelectedBatchModule(event.target.value)}><option value="" disabled>Select a module</option>{lookups.modules.map(item => <option key={item.id} value={item.id}>{item.department_name} | {item.course_name} | {item.name}</option>)}</select><label className="form-label mt-3">Batch name</label><input className="form-control" name="name" required/><div className="row"><div className="col-sm-6"><label className="form-label mt-3">Start date</label><input className="form-control" name="start_date" type="date" required/></div><div className="col-sm-6"><label className="form-label mt-3">End date</label><input className="form-control" name="end_date" type="date"/></div></div><label className="form-label mt-3">Students enrolled in this module</label><select className="form-select" name="enrollment_modules" multiple size="5">{lookups.enrollments.flatMap(enrollment => enrollment.modules.filter(module => String(module.module) === String(selectedBatchModule) && !module.batch).map(module => <option key={module.id} value={module.id}>{lookups.students.find(student => student.id === enrollment.student)?.name || `Student ${enrollment.student}`} ? {enrollment.course_name}</option>))}</select><label className="form-label mt-3">Faculty (optional)</label><select className="form-select" name="faculty" multiple size="3">{lookups.faculty.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select><label className="form-label mt-3">Status</label><select className="form-select" name="status" defaultValue="PLANNED"><option value="PLANNED">Planned</option><option value="ACTIVE">Active</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option></select></>}
      {section === 'Sessions' && <><label className="form-label mt-3">Batch</label><select className="form-select" name="batch" required defaultValue=""><option value="" disabled>Select a batch</option>{lookups.batches.map(item => <option key={item.id} value={item.id}>{item.name}{item.module_name ? ` ? ${item.module_name}` : ''}</option>)}</select><label className="form-label mt-3">Class date</label><input className="form-control" name="date" type="date" required/><div className="row"><div className="col-6"><label className="form-label mt-3">Starts</label><input className="form-control" name="starts_at" type="time" required/></div><div className="col-6"><label className="form-label mt-3">Ends</label><input className="form-control" name="ends_at" type="time" required/></div></div><label className="form-label mt-3">Topic</label><input className="form-control" name="topic"/><label className="form-label mt-3">Notes</label><textarea className="form-control" name="notes" rows="2"/></>}
      {section === 'Attendance' && <><label className="form-label mt-3">Class session</label><select className="form-select" name="session" required defaultValue="" onChange={event => setSelectedAttendanceSession(event.target.value)}><option value="" disabled>Select a session</option>{lookups.sessions.map(item => <option key={item.id} value={item.id}>{item.date} ? {item.topic || `Session ${item.id}`}</option>)}</select>{['absent','late','leave'].map(status => { const session=lookups.sessions.find(item => String(item.id)===String(selectedAttendanceSession)); const roster=lookups.enrollments.flatMap(enrollment => enrollment.modules.filter(module => String(module.batch)===String(session?.batch)).map(module => ({id:module.id,name:lookups.students.find(student => student.id===enrollment.student)?.name || `Student ${enrollment.student}`}))); return <React.Fragment key={status}><label className="form-label mt-3">{status[0].toUpperCase()+status.slice(1)} (optional)</label><select className="form-select" name={status} multiple size="3">{roster.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select></React.Fragment>; })}<small className="muted">Every assigned student is marked Present unless listed as Absent, Late, or Leave.</small></>}
      {section === 'Fees' && <><label className="form-label mt-3">Enrollment</label><select className="form-select" name="enrollment" required defaultValue=""><option value="" disabled>Select an enrollment</option>{lookups.enrollments.map(item => <option key={item.id} value={item.id}>{item.student} · {item.batch}</option>)}</select><label className="form-label mt-3">Total fee</label><input className="form-control" name="total_fee" type="number" min="0" step="0.01" required/><label className="form-label mt-3">Due date</label><input className="form-control" name="due_date" type="date"/></>}
      {section === 'Payments' && <><label className="form-label mt-3">Fee record</label><select className="form-select" name="fee_record" required defaultValue=""><option value="" disabled>Select a fee record</option>{lookups['fee-records'].map(item => <option key={item.id} value={item.id}>Fee #{item.id} · Balance {item.balance}</option>)}</select><label className="form-label mt-3">Amount</label><input className="form-control" name="amount" type="number" min="0.01" step="0.01" required/><label className="form-label mt-3">Payment method</label><select className="form-select" name="method" defaultValue="CASH"><option value="CASH">Cash</option><option value="BANK">Bank transfer</option><option value="CARD">Card</option><option value="OTHER">Other</option></select><label className="form-label mt-3">Reference</label><input className="form-control" name="reference"/></>}
      {section === 'Enrollments' && <>{user?.role === 'ADMIN' && <><label className="form-label mt-3">Student</label><select className="form-select" name="student" required defaultValue=""><option value="" disabled>Select a student</option>{lookups.students.map(item => <option key={item.id} value={item.id}>{item.name} ({item.admission_number})</option>)}</select></>}<label className="form-label mt-3">Course</label><select className="form-select" name="course" required defaultValue="" onChange={event => setSelectedEnrollmentCourse(event.target.value)}><option value="" disabled>Select a course</option>{lookups.courses.map(item => <option key={item.id} value={item.id}>{item.department_name} | {item.name}</option>)}</select><label className="form-label mt-3">Module selection</label><select className="form-select" name="selection_type" defaultValue="CUSTOM"><option value="FIXED">Fixed package</option><option value="CUSTOM">Customize modules</option></select><label className="form-label mt-3">Fixed package (if selected)</label><select className="form-select" name="package" defaultValue=""><option value="">Select a package</option>{lookups['module-packages'].filter(item => String(item.course) === String(selectedEnrollmentCourse)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select><label className="form-label mt-3">Custom modules (if selected)</label><select className="form-select" name="module_ids" multiple size="5">{lookups.modules.filter(item => String(item.course) === String(selectedEnrollmentCourse)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select><label className="form-label mt-3">Enrollment date</label><input className="form-control" name="enrolled_on" type="date" required defaultValue={new Date().toISOString().slice(0,10)}/>{user?.role === 'ADMIN' && <><label className="form-label mt-3">Agreed course fee</label><input className="form-control" name="agreed_fee" type="number" min="0" step="0.01" required/></>}<label className="form-label mt-3">Status</label><select className="form-select" name="status" defaultValue="ACTIVE"><option value="ACTIVE">Active</option><option value="COMPLETED">Completed</option><option value="PAUSED">Paused</option><option value="CANCELLED">Cancelled</option></select></>}
      {error && <div className="alert alert-danger mt-3">{error}</div>}<div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => setShowRecordForm(false)}>Cancel</button><button className="btn btn-primary">{editingDepartment ? 'Save department' : editingCourse ? 'Save course' : `Create ${recordLabel}`}</button></div>
    </form></div>}
    {showCreate && <div className="modal-backdrop-custom" onMouseDown={e => { if (e.target === e.currentTarget) setShowCreate(false); }}><form className="create-card" onSubmit={createStudent}><div className="d-flex justify-content-between align-items-start"><div><p className="eyebrow">ADMISSIONS</p><h2>Add student</h2><p className="muted">Create a profile with its unique admission number.</p></div><button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setShowCreate(false)}>Close</button></div><label className="form-label mt-3">Admission number</label><input className="form-control" name="admission_number" required/><label className="form-label mt-3">Student name</label><input className="form-control" name="name" required/><div className="row"><div className="col-sm-6"><label className="form-label mt-3">Mobile</label><input className="form-control" name="mobile"/></div><div className="col-sm-6"><label className="form-label mt-3">Email</label><input className="form-control" name="email" type="email"/></div></div><label className="form-label mt-3">Admission date</label><input className="form-control" name="admission_date" type="date" required/>{error && <div className="alert alert-danger mt-3">{error}</div>}<div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => setShowCreate(false)}>Cancel</button><button className="btn btn-primary">Create student</button></div></form></div>}
    </main>
  </div>;
}
