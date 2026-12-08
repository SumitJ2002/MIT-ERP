import React, { useMemo, useRef, useState } from 'react';
import { api, createIdempotencyKey } from './api';
import {
  AppIcon,
  SwipeModalBackdrop,
  ThemedSelect,
  confirmDialog,
  formatRecordValue,
  useRowActionLock,
  useSubmitLock,
} from './shared';

export function CourseSyllabusView({ courses = [], topics = [], progress = [], batches = [], canEditProgress, isManager, onRefresh, notifyToast }) {
  const [selectedCourse, setSelectedCourse] = useState('ALL');
  const [selectedBatch, setSelectedBatch] = useState('');
  const [showAddTopic, setShowAddTopic] = useState(false);
  const [saving, runLocked] = useSubmitLock();
  const [isRowBusy, runRowAction] = useRowActionLock();
  const idemKeyRef = useRef('');

  const visibleTopics = useMemo(
    () => (topics || []).filter(t => selectedCourse === 'ALL' || String(t.course) === String(selectedCourse)),
    [topics, selectedCourse]
  );

  const activeBatch = useMemo(() => {
    const courseFilteredBatches = selectedCourse === 'ALL'
      ? batches
      : batches.filter(b => String(b.course) === String(selectedCourse));
    if (selectedBatch) {
      const explicit = courseFilteredBatches.find(b => String(b.id) === String(selectedBatch));
      if (explicit) return explicit;
    }
    return (
      courseFilteredBatches.find(b => topics.some(t => String(t.course) === String(b.course)))
      || courseFilteredBatches[0]
      || null
    );
  }, [batches, topics, selectedBatch, selectedCourse]);

  const progressMap = useMemo(() => {
    const map = new Map();
    if (!activeBatch) return map;
    for (const row of progress || []) {
      if (String(row.batch) === String(activeBatch.id)) {
        map.set(String(row.topic), row);
      }
    }
    return map;
  }, [progress, activeBatch]);

  const batchTopics = useMemo(
    () => (activeBatch ? visibleTopics.filter(t => String(t.course) === String(activeBatch.course)) : visibleTopics),
    [visibleTopics, activeBatch]
  );

  const completedCount = batchTopics.filter(t => progressMap.get(String(t.id))?.completed).length;
  const pct = batchTopics.length ? Math.round((completedCount / batchTopics.length) * 100) : 0;

  const createTopic = async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await runLocked(async () => {
      try {
        await api('/syllabus-topics/', {
          method: 'POST',
          headers: idemKeyRef.current ? { 'X-Idempotency-Key': idemKeyRef.current } : undefined,
          body: JSON.stringify({
            course: Number(form.get('course')),
            title: String(form.get('title') || '').trim(),
            position: Number(form.get('position') || 0),
            planned_date: form.get('planned_date') || null,
          }),
        });
        idemKeyRef.current = '';
        notifyToast?.('Topic added', 'Syllabus topic saved.');
        setShowAddTopic(false);
        await onRefresh?.();
      } catch (e) {
        notifyToast?.('Error adding topic', e.message, 'error');
      }
    });
  };

  const toggleTopicCompletion = topic => {
    if (!activeBatch || !canEditProgress) return undefined;
    return runRowAction(`topic-${topic.id}`, async () => {
      const existing = progressMap.get(String(topic.id));
      try {
        if (existing) {
          await api(`/syllabus-progress/${existing.id}/`, {
            method: 'PATCH',
            body: JSON.stringify({ completed: !existing.completed }),
          });
        } else {
          await api('/syllabus-progress/', {
            method: 'POST',
            body: JSON.stringify({
              topic: topic.id,
              batch: activeBatch.id,
              completed: true,
            }),
          });
        }
        await onRefresh?.();
      } catch (e) {
        notifyToast?.('Error updating progress', e.message, 'error');
      }
    });
  };

  const deleteTopic = async topic => {
    const confirmed = await confirmDialog({
      title: 'Delete syllabus topic',
      message: `Delete syllabus topic "${topic.title}"?`,
      confirmLabel: 'Delete topic',
    });
    if (!confirmed) return undefined;
    return runRowAction(`topic-del-${topic.id}`, async () => {
      try {
        await api(`/syllabus-topics/${topic.id}/`, { method: 'DELETE' });
        await onRefresh?.();
      } catch (e) {
        notifyToast?.('Cannot delete topic', e.message, 'error');
      }
    });
  };

  return (
    <div className="ses-wrap">
      <div className="enr-top-bar">
        <div className="d-flex gap-2 flex-wrap align-items-center">
          <div style={{ minWidth: 220 }}>
            <ThemedSelect value={selectedCourse} onChange={e => setSelectedCourse(e.target.value)} aria-label="Filter syllabus by course">
              <option value="ALL">All courses ({courses.length})</option>
              {courses.map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
            </ThemedSelect>
          </div>
          {batches.length > 0 && (
            <div style={{ minWidth: 230 }}>
              <ThemedSelect value={String(activeBatch?.id || '')} onChange={e => setSelectedBatch(e.target.value)} aria-label="Track batch progress">
                {batches.map(b => <option key={b.id} value={String(b.id)}>Batch: {b.name} ({b.course_name})</option>)}
              </ThemedSelect>
            </div>
          )}
        </div>
        {isManager && (
          <button type="button" className="btn btn-sm btn-primary button-icon" onClick={() => { idemKeyRef.current = createIdempotencyKey(); setShowAddTopic(true); }}>
            <AppIcon name="plus" size={13} />Add syllabus topic
          </button>
        )}
      </div>

      {activeBatch && batchTopics.length > 0 && (
        <div className="panel p-3 mb-3">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <strong>{activeBatch.name} syllabus progress</strong>
            <span className="mod-assign-pill is-completed">{completedCount}/{batchTopics.length} topics ({pct}%)</span>
          </div>
          <div style={{ height: 8, background: 'var(--mit-line)', borderRadius: 999, overflow: 'hidden' }}>
            <div style={{ width: `${pct}%`, height: '100%', background: 'var(--mit-orange)', transition: 'width .2s ease' }} />
          </div>
        </div>
      )}

      {visibleTopics.length === 0 ? (
        <div className="empty-state"><strong>No syllabus topics added yet</strong><small>{isManager ? 'Add course syllabus topics to track lesson completion per batch.' : 'Syllabus topics defined for your course will appear here.'}</small></div>
      ) : (activeBatch ? batchTopics : visibleTopics).length === 0 ? (
        <div className="empty-state"><strong>No syllabus topics for {activeBatch?.name || 'this batch'} yet</strong><small>Choose another batch above or add syllabus topics for {activeBatch?.course_name || 'this course'}.</small></div>
      ) : (
        <div className="ses-items">
          {(activeBatch ? batchTopics : visibleTopics).map(topic => {
            const prog = progressMap.get(String(topic.id));
            const done = Boolean(prog?.completed);
            return (
              <div className="ses-item" key={topic.id}>
                <div className="ses-item-main">
                  <strong>{topic.title}</strong>
                  <small className="muted d-block">
                    {topic.course_name}
                    {topic.planned_date ? ` · Planned ${formatRecordValue('date', topic.planned_date)}` : ''}
                    {done && prog?.updated_by_name ? ` · Completed by ${prog.updated_by_name}` : ''}
                  </small>
                </div>
                <div className="d-flex align-items-center gap-2">
                  {activeBatch && (
                    <button
                      type="button"
                      className={`btn btn-sm ${done ? 'btn-primary' : 'btn-outline-secondary'}`}
                      disabled={!canEditProgress || isRowBusy(`topic-${topic.id}`)}
                      onClick={() => toggleTopicCompletion(topic)}
                    >
                      {done ? '✓ Covered' : 'Mark covered'}
                    </button>
                  )}
                  {isManager && (
                    <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => deleteTopic(topic)} title="Delete topic">
                      <AppIcon name="trash" size={13} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showAddTopic && (
        <SwipeModalBackdrop onClose={() => setShowAddTopic(false)}>
          <form className="create-card" role="dialog" aria-modal="true" aria-labelledby="syl-topic-modal-title" onSubmit={createTopic}>
            <div className="d-flex justify-content-between align-items-start">
              <div><p className="eyebrow">COURSE SYLLABUS</p><h2 id="syl-topic-modal-title">Add syllabus topic</h2></div>
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setShowAddTopic(false)}>Close</button>
            </div>
            <label className="form-label mt-3" htmlFor="syl-topic-course">Course</label>
            <ThemedSelect id="syl-topic-course" name="course" required defaultValue={selectedCourse !== 'ALL' ? selectedCourse : ''}>
              <option value="" disabled>Select course</option>
              {courses.map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
            </ThemedSelect>
            <label className="form-label mt-3" htmlFor="syl-topic-title">Topic title</label>
            <input id="syl-topic-title" className="form-control" name="title" placeholder="e.g. REST APIs & Authentication" required />
            <div className="row g-2">
              <div className="col-sm-6"><label className="form-label mt-3" htmlFor="syl-topic-order">Order #</label><input id="syl-topic-order" className="form-control" name="position" type="number" min="0" defaultValue={visibleTopics.length + 1} /></div>
              <div className="col-sm-6"><label className="form-label mt-3" htmlFor="syl-topic-date">Target date</label><input id="syl-topic-date" className="form-control" name="planned_date" type="date" /></div>
            </div>
            <div className="d-flex justify-content-end gap-2 mt-4">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShowAddTopic(false)}>Cancel</button>
              <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Add topic'}</button>
            </div>
          </form>
        </SwipeModalBackdrop>
      )}
    </div>
  );
}

export function ExamsAssessmentsView({ courses = [], modules = [], batches = [], students = [], assessments = [], scores = [], canManage, onRefresh, notifyToast }) {
  const [selectedAssessment, setSelectedAssessment] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [saving, runLocked] = useSubmitLock();
  const idemKeyRef = useRef('');

  const filtered = useMemo(
    () => (assessments || []).filter(a => courseFilter === 'ALL' || String(a.course) === String(courseFilter)),
    [assessments, courseFilter]
  );

  const assessmentScores = useMemo(
    () => (selectedAssessment ? (scores || []).filter(s => String(s.assessment) === String(selectedAssessment.id)) : []),
    [scores, selectedAssessment]
  );

  const createAssessment = async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await runLocked(async () => {
      try {
        await api('/assessments/', {
          method: 'POST',
          headers: idemKeyRef.current ? { 'X-Idempotency-Key': idemKeyRef.current } : undefined,
          body: JSON.stringify({
            course: Number(form.get('course')),
            module: form.get('module') ? Number(form.get('module')) : null,
            batch: form.get('batch') ? Number(form.get('batch')) : null,
            title: String(form.get('title') || '').trim(),
            kind: form.get('kind') || 'TEST',
            max_marks: Number(form.get('max_marks') || 100),
            passing_marks: Number(form.get('passing_marks') || 40),
            held_on: form.get('held_on'),
          }),
        });
        idemKeyRef.current = '';
        notifyToast?.('Assessment created', 'Test/exam is ready for grading.');
        setShowCreateModal(false);
        await onRefresh?.();
      } catch (e) {
        notifyToast?.('Error', e.message, 'error');
      }
    });
  };

  const saveScore = async event => {
    event.preventDefault();
    if (!selectedAssessment) return;
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const stuId = Number(form.get('student'));
    const existing = assessmentScores.find(s => Number(s.student) === stuId);
    await runLocked(async () => {
      try {
        await api(existing ? `/assessment-scores/${existing.id}/` : '/assessment-scores/', {
          method: existing ? 'PATCH' : 'POST',
          body: JSON.stringify({
            assessment: selectedAssessment.id,
            student: stuId,
            marks_obtained: Number(form.get('marks_obtained')),
            remarks: String(form.get('remarks') || '').trim(),
          }),
        });
        notifyToast?.('Marks saved', 'Student score updated.');
        formEl.reset();
        await onRefresh?.();
      } catch (e) {
        notifyToast?.('Error saving marks', e.message, 'error');
      }
    });
  };

  return (
    <div className="ses-wrap">
      <div className="enr-top-bar">
        <div style={{ minWidth: 230 }}>
          <ThemedSelect value={courseFilter} onChange={e => setCourseFilter(e.target.value)} aria-label="Filter assessments by course">
            <option value="ALL">All courses ({courses.length})</option>
            {courses.map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
          </ThemedSelect>
        </div>
        {canManage && (
          <button type="button" className="btn btn-sm btn-primary button-icon" onClick={() => { idemKeyRef.current = createIdempotencyKey(); setShowCreateModal(true); }}>
            <AppIcon name="plus" size={13} />Create exam / test
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state"><strong>No exams or assessments yet</strong><small>{canManage ? 'Create unit tests, projects, or final exams to grade students and verify certificate eligibility.' : 'Your scheduled exams and assessment grades appear here.'}</small></div>
      ) : (
        <div className="dir-grid">
          {filtered.map(a => {
            const myScores = (scores || []).filter(s => String(s.assessment) === String(a.id));
            return (
              <article className="dir-card" key={a.id}>
                <div className="d-flex justify-content-between align-items-start gap-2">
                  <div>
                    <h4 className="m-0">{a.title}</h4>
                    <span className="cm-dept">{a.course_name}{a.batch_name ? ` · ${a.batch_name}` : ''}</span>
                  </div>
                  <span className="enr-count-chip" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>{a.kind.replace('_', ' ')}</span>
                </div>
                <div className="card-meta-stack">
                  <span className="card-meta-item"><AppIcon name="calendar" size={12} />Held: {formatRecordValue('date', a.held_on)}</span>
                  <span className="card-meta-item"><AppIcon name="award" size={12} />Pass: {a.passing_marks} / {a.max_marks} · {a.score_count} graded</span>
                </div>
                {!canManage && myScores.length > 0 && (
                  <div className="mt-1">
                    {myScores.map(sc => (
                      <span key={sc.id} className={`mod-assign-pill ${sc.passed ? 'is-completed' : 'is-unassigned'}`}>
                        Score: {sc.marks_obtained}/{a.max_marks} ({sc.passed ? 'Passed' : 'Needs review'})
                      </span>
                    ))}
                  </div>
                )}
                {canManage && (
                  <div className="dir-card-actions">
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setSelectedAssessment(a)}>
                      Grade / View marks ({a.score_count})
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {showCreateModal && (
        <SwipeModalBackdrop onClose={() => setShowCreateModal(false)}>
          <form className="create-card" role="dialog" aria-modal="true" aria-labelledby="exam-modal-title" onSubmit={createAssessment}>
            <div className="d-flex justify-content-between align-items-start">
              <div><p className="eyebrow">ASSESSMENTS</p><h2 id="exam-modal-title">Create exam / test</h2></div>
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setShowCreateModal(false)}>Close</button>
            </div>
            <label className="form-label mt-3" htmlFor="exam-title">Title</label>
            <input id="exam-title" className="form-control" name="title" placeholder="e.g. Final Practical Assessment" required />
            <div className="row g-2">
              <div className="col-sm-6">
                <label className="form-label mt-3" htmlFor="exam-course">Course</label>
                <ThemedSelect id="exam-course" name="course" required defaultValue="">
                  <option value="" disabled>Select course</option>
                  {courses.map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
                </ThemedSelect>
              </div>
              <div className="col-sm-6">
                <label className="form-label mt-3" htmlFor="exam-kind">Type</label>
                <ThemedSelect id="exam-kind" name="kind" defaultValue="TEST">
                  <option value="TEST">Unit Test</option>
                  <option value="ASSIGNMENT">Assignment</option>
                  <option value="PROJECT">Project</option>
                  <option value="FINAL_EXAM">Final Exam</option>
                </ThemedSelect>
              </div>
            </div>
            <div className="row g-2">
              <div className="col-sm-6">
                <label className="form-label mt-3" htmlFor="exam-module">Module (optional)</label>
                <ThemedSelect id="exam-module" name="module" defaultValue="">
                  <option value="">All modules</option>
                  {modules.map(m => <option key={m.id} value={String(m.id)}>{m.name}</option>)}
                </ThemedSelect>
              </div>
              <div className="col-sm-6">
                <label className="form-label mt-3" htmlFor="exam-batch">Batch (optional)</label>
                <ThemedSelect id="exam-batch" name="batch" defaultValue="">
                  <option value="">All batches</option>
                  {batches.map(b => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
                </ThemedSelect>
              </div>
            </div>
            <div className="row g-2">
              <div className="col-sm-4"><label className="form-label mt-3" htmlFor="exam-max">Max marks</label><input id="exam-max" className="form-control" name="max_marks" type="number" step="0.5" defaultValue="100" required /></div>
              <div className="col-sm-4"><label className="form-label mt-3" htmlFor="exam-pass">Passing marks</label><input id="exam-pass" className="form-control" name="passing_marks" type="number" step="0.5" defaultValue="40" required /></div>
              <div className="col-sm-4"><label className="form-label mt-3" htmlFor="exam-date">Held on</label><input id="exam-date" className="form-control" name="held_on" type="date" required /></div>
            </div>
            <div className="d-flex justify-content-end gap-2 mt-4">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShowCreateModal(false)}>Cancel</button>
              <button className="btn btn-primary" disabled={saving}>{saving ? 'Creating...' : 'Create'}</button>
            </div>
          </form>
        </SwipeModalBackdrop>
      )}

      {selectedAssessment && (
        <SwipeModalBackdrop onClose={() => setSelectedAssessment(null)}>
          <section className="create-card" role="dialog" aria-modal="true" aria-labelledby="gradebook-modal-title">
            <div className="d-flex justify-content-between align-items-start">
              <div><p className="eyebrow">GRADEBOOK</p><h2 id="gradebook-modal-title">{selectedAssessment.title}</h2><p className="muted">Pass: {selectedAssessment.passing_marks} / {selectedAssessment.max_marks}</p></div>
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setSelectedAssessment(null)}>Close</button>
            </div>
            <form onSubmit={saveScore} className="mt-3 pt-2 border-top">
              <div className="row g-2">
                <div className="col-sm-7">
                  <label className="form-label" htmlFor="grade-student">Student</label>
                  <ThemedSelect id="grade-student" name="student" required defaultValue="">
                    <option value="" disabled>Select student</option>
                    {students.map(s => <option key={s.id} value={String(s.id)}>{s.name} ({s.admission_number})</option>)}
                  </ThemedSelect>
                </div>
                <div className="col-sm-5">
                  <label className="form-label" htmlFor="grade-marks">Marks obtained</label>
                  <input id="grade-marks" className="form-control" name="marks_obtained" type="number" step="0.5" min="0" max={selectedAssessment.max_marks} required />
                </div>
              </div>
              <label className="form-label mt-2" htmlFor="grade-remarks">Remarks</label>
              <input id="grade-remarks" className="form-control" name="remarks" placeholder="Optional feedback" />
              <button className="btn btn-sm btn-primary mt-2" disabled={saving}>{saving ? 'Saving...' : 'Save / Update score'}</button>
            </form>
            <div className="ses-items mt-3">
              {assessmentScores.length === 0 ? <small className="muted">No marks entered yet.</small> : assessmentScores.map(sc => (
                <div className="ses-item" key={sc.id}>
                  <div className="ses-item-main">
                    <strong>{sc.student_name}</strong>
                    <small className="muted d-block">{sc.admission_number}{sc.remarks ? ` · ${sc.remarks}` : ''}</small>
                  </div>
                  <span className={`mod-assign-pill ${sc.passed ? 'is-completed' : 'is-unassigned'}`}>{sc.marks_obtained} / {sc.max_marks}</span>
                </div>
              ))}
            </div>
          </section>
        </SwipeModalBackdrop>
      )}
    </div>
  );
}
