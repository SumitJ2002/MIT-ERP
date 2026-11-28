import React, { useEffect, useState } from 'react';
import { api } from './api';

const sections = ['Overview', 'Students', 'Faculty', 'Courses', 'Batches', 'Enrollments'];

export default function App() {
  const [authenticated, setAuthenticated] = useState(false);
  const [user, setUser] = useState(null);
  const [section, setSection] = useState('Overview');
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [showFacultyForm, setShowFacultyForm] = useState(false);
  const [editingFaculty, setEditingFaculty] = useState(null);

  useEffect(() => {
    api('/auth/csrf/').then(() => api('/auth/me/')).then(data => { setUser(data); setAuthenticated(true); }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!authenticated || section === 'Overview') { setItems([]); return; }
    setLoading(true); setError('');
    const resource = { Students: 'students', Faculty: 'faculty', Courses: 'courses', Batches: 'batches', Enrollments: 'enrollments' }[section];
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
    finally { setAuthenticated(false); setUser(null); setItems([]); }
  }

  async function createStudent(event) {
    event.preventDefault(); setError('');
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await api('/students/', { method: 'POST', body: JSON.stringify(data) });
      setShowCreate(false);
      const result = await api('/students/'); setItems(result.results || result);
    } catch (e) { setError(e.message); }
  }

  function openFacultyForm(faculty = null) {
    setEditingFaculty(faculty);
    setError('');
    setShowFacultyForm(true);
  }

  async function saveFaculty(event) {
    event.preventDefault(); setError('');
    const form = new FormData(event.currentTarget);
    const data = Object.fromEntries(form);
    data.is_active = form.get('is_active') === 'true';
    const path = editingFaculty ? `/faculty/${editingFaculty.id}/` : '/faculty/';
    try {
      await api(path, { method: editingFaculty ? 'PATCH' : 'POST', body: JSON.stringify(data) });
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
    <main className="main"><header className="topbar"><div><span className="eyebrow">MILESTONE INSTITUTE OF TECHNOLOGY</span><nav className="crumb" aria-label="Breadcrumb"><button type="button" className="crumb-link" onClick={() => setSection('Overview')}>Workspace</button><span aria-hidden="true">/</span><select className="crumb-select" aria-label="Switch workspace page" value={section} onChange={event => setSection(event.target.value)}>{sections.map(name => <option key={name} value={name}>{name}</option>)}</select></nav></div>
      <div className="user-menu"><div className="avatar">{user?.email?.[0]?.toUpperCase() || 'U'}</div><div><strong>{user?.email || 'Account'}</strong><small>{user?.role || 'User'}</small></div><button className="btn btn-sm btn-outline-secondary ms-3" onClick={logout}>Sign out</button></div>
    </header>
    <div className="content"><div className="page-title"><div><p className="eyebrow">{section === 'Overview' ? 'YOUR INSTITUTE AT A GLANCE' : 'MANAGE RECORDS'}</p><h1>{section}</h1><p className="muted">{section === 'Overview' ? 'A clear view of students, programs, and daily operations.' : `Browse ${section.toLowerCase()} available to your account.`}</p></div>
      {section === 'Students' && user?.role === 'ADMIN' && <button className="btn btn-primary" onClick={() => setShowCreate(true)}>Add student</button>}
      {section === 'Faculty' && user?.role === 'ADMIN' && <button className="btn btn-primary" onClick={() => openFacultyForm()}>Add faculty</button>}
    </div>
    {section === 'Overview' ? <><div className="welcome-panel"><div><span className="welcome-tag">WELCOME BACK</span><h2>Your institute, in sync.</h2><p>Student records and academic operations in one shared workspace.</p></div><div className="welcome-orbit"><i /><i /><i /></div></div>
      <div className="stat-grid"><div className="stat-card"><span className="stat-icon blue">S</span><small>Students</small><strong>-</strong><span className="stat-note">Connected records</span></div><div className="stat-card"><span className="stat-icon green">B</span><small>Active batches</small><strong>-</strong><span className="stat-note">Across all courses</span></div><div className="stat-card"><span className="stat-icon orange">C</span><small>Courses</small><strong>-</strong><span className="stat-note">Programs offered</span></div><div className="stat-card"><span className="stat-icon violet">R</span><small>My role</small><strong className="role-value">{user?.role || '-'}</strong><span className="stat-note">Access is role based</span></div></div>
      <div className="lower-grid"><section className="panel"><div className="panel-head"><div><h3>Get started</h3><p>Choose a workspace to explore</p></div><span className="panel-badge">PHASE 1</span></div><div className="quick-links">{sections.slice(1).map((name, i) => <button key={name} onClick={() => setSection(name)}><span className={`quick-icon q${i}`}>{['S','F','C','B','E'][i]}</span><span><strong>{name}</strong><small>View and manage records</small></span><b>&gt;</b></button>)}</div></section><section className="panel note-panel"><div className="note-icon">*</div><p className="eyebrow">CONNECTED SYSTEM</p><h3>One API, every screen.</h3><p>The website and mobile app share the same records, permissions, and business rules through the Django API.</p><div className="api-status"><span className="online-dot" /> API workspace ready</div></section></div></>
      : <section className="panel records-panel"><div className="table-toolbar"><div><h3>{section} directory</h3><p>Records visible to your role</p></div><span className="panel-badge">{items.length} RECORD{items.length === 1 ? '' : 'S'}</span></div>{error && <div className="alert alert-warning">{error}</div>}{loading ? <div className="empty-state">Loading records...</div> : items.length === 0 ? <div className="empty-state"><span>?</span><strong>No records to show yet</strong><small>Records will appear here when they are added.</small></div> : <div className="table-responsive"><table className="table align-middle"><thead><tr>{Object.keys(items[0]).filter(k => !['id','user','schedule'].includes(k)).slice(0,5).map(k => <th key={k}>{k.replaceAll('_',' ')}</th>)}{section === 'Faculty' && user?.role === 'ADMIN' && <th>Actions</th>}</tr></thead><tbody>{items.map((row,i)=><tr key={row.id || i}>{Object.entries(row).filter(([k])=>!['id','user','schedule'].includes(k)).slice(0,5).map(([k,v])=><td key={k}>{typeof v==='object'?JSON.stringify(v):String(v ?? '-')}</td>)}{section === 'Faculty' && user?.role === 'ADMIN' && <td className="faculty-actions"><button className="btn btn-sm btn-outline-primary" onClick={() => openFacultyForm(row)}>Edit</button><button className="btn btn-sm btn-outline-secondary" onClick={() => setFacultyActive(row)}>{row.is_active ? 'Deactivate' : 'Activate'}</button></td>}</tr>)}</tbody></table></div>}</section>}
    </div>
    {showFacultyForm && <div className="modal-backdrop-custom" onMouseDown={e => { if (e.target === e.currentTarget) { setShowFacultyForm(false); setEditingFaculty(null); } }}><form className="create-card" onSubmit={saveFaculty}><div className="d-flex justify-content-between align-items-start"><div><p className="eyebrow">FACULTY DIRECTORY</p><h2>{editingFaculty ? 'Edit faculty profile' : 'Add faculty'}</h2><p className="muted">Manage faculty contact and department details.</p></div><button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => { setShowFacultyForm(false); setEditingFaculty(null); }}>Close</button></div><label className="form-label mt-3">Faculty name</label><input className="form-control" name="name" defaultValue={editingFaculty?.name || ''} required/><label className="form-label mt-3">Email</label><input className="form-control" name="email" type="email" defaultValue={editingFaculty?.email || ''}/><label className="form-label mt-3">Mobile</label><input className="form-control" name="mobile" defaultValue={editingFaculty?.mobile || ''}/><label className="form-label mt-3">Department or subject</label><input className="form-control" name="department" defaultValue={editingFaculty?.department || ''}/><label className="form-label mt-3">Profile status</label><select className="form-select" name="is_active" defaultValue={editingFaculty?.is_active === false ? 'false' : 'true'}><option value="true">Active</option><option value="false">Inactive</option></select>{error && <div className="alert alert-danger mt-3">{error}</div>}<div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => { setShowFacultyForm(false); setEditingFaculty(null); }}>Cancel</button><button className="btn btn-primary">{editingFaculty ? 'Save changes' : 'Create faculty profile'}</button></div></form></div>}
    {showCreate && <div className="modal-backdrop-custom" onMouseDown={e => { if (e.target === e.currentTarget) setShowCreate(false); }}><form className="create-card" onSubmit={createStudent}><div className="d-flex justify-content-between align-items-start"><div><p className="eyebrow">ADMISSIONS</p><h2>Add student</h2><p className="muted">Create a profile with its unique admission number.</p></div><button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setShowCreate(false)}>Close</button></div><label className="form-label mt-3">Admission number</label><input className="form-control" name="admission_number" required/><label className="form-label mt-3">Student name</label><input className="form-control" name="name" required/><div className="row"><div className="col-sm-6"><label className="form-label mt-3">Mobile</label><input className="form-control" name="mobile"/></div><div className="col-sm-6"><label className="form-label mt-3">Email</label><input className="form-control" name="email" type="email"/></div></div><label className="form-label mt-3">Admission date</label><input className="form-control" name="admission_date" type="date" required/>{error && <div className="alert alert-danger mt-3">{error}</div>}<div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => setShowCreate(false)}>Cancel</button><button className="btn btn-primary">Create student</button></div></form></div>}
    </main>
  </div>;
}
