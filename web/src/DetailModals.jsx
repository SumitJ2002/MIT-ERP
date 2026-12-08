import React from 'react';
import {
  AppIcon,
  RoleBadge,
  SwipeModalBackdrop,
  formatINR,
  formatRecordValue,
  getBatchStatusMeta,
  getFeeStatusMeta,
  printCompletionCertificate,
} from './shared';

export function BatchDetailModal({
  selectedBatch,
  isManager,
  userRole,
  onClose,
  onDeleteBatch,
  onViewSessions,
  onAddSession,
  onEditBatch,
  onSelectStudentName,
}) {
  if (!selectedBatch) return null;
  const canEdit = ['ADMIN', 'STAFF', 'FACULTY'].includes(userRole);
  return (
    <SwipeModalBackdrop variant="drawer" onClose={onClose}>
      <section className="create-card" role="dialog" aria-modal="true" aria-labelledby="batch-detail-title">
        <div className="d-flex justify-content-between align-items-start gap-2">
          <div>
            <p className="eyebrow">BATCH DETAILS</p>
            <h2 id="batch-detail-title">{selectedBatch.name}</h2>
            <p className="muted">{selectedBatch.module_name || 'Module'} · {getBatchStatusMeta(selectedBatch.status).label}</p>
          </div>
          <button type="button" className="btn btn-sm btn-outline-secondary button-icon btn-mobile-icon" aria-label="Close" title="Close" onClick={onClose}>
            <AppIcon name="close" size={15} />
            <span className="mobile-btn-label">Close</span>
          </button>
        </div>
        <dl className="profile-details mt-2">
          <div className="profile-detail"><dt>Module</dt><dd>{selectedBatch.module_name || '-'}</dd></div>
          <div className="profile-detail"><dt>Status</dt><dd>{getBatchStatusMeta(selectedBatch.status).label}</dd></div>
          <div className="profile-detail"><dt>Start date</dt><dd>{formatRecordValue('start_date', selectedBatch.start_date)}</dd></div>
          <div className="profile-detail"><dt>End date</dt><dd>{selectedBatch.end_date ? formatRecordValue('end_date', selectedBatch.end_date) : 'Ongoing'}</dd></div>
        </dl>
        <div className="mt-3">
          <div className="cm-label mb-2">Assigned faculty</div>
          {(selectedBatch.faculty_names || []).length ? (
            <div className="d-flex flex-wrap gap-2">
              {selectedBatch.faculty_names.map((name, idx) => (
                <span key={idx} className="role-badge role-badge-faculty role-badge-lg">
                  <AppIcon name="Faculty" size={12} />{name}
                </span>
              ))}
            </div>
          ) : (
            <small className="muted">No faculty assigned yet.</small>
          )}
        </div>
        <div className="mt-3">
          <div className="cm-label mb-2">Students in this batch ({(selectedBatch.students || []).length})</div>
          {(selectedBatch.students || []).length ? (
            <div className="d-flex flex-wrap gap-2">
              {selectedBatch.students.map((name, idx) => (
                <button
                  type="button"
                  key={idx}
                  className="role-badge role-badge-student role-badge-lg border-0"
                  style={{ cursor: 'pointer' }}
                  title={`Click to view ${name}'s details`}
                  onClick={() => onSelectStudentName(name)}
                >
                  <AppIcon name="graduation" size={12} />{name}
                </button>
              ))}
            </div>
          ) : (
            <small className="muted">No students assigned to this batch yet.</small>
          )}
        </div>
        <div className="d-flex justify-content-end gap-2 mt-4 flex-wrap">
          {isManager && (
            <button type="button" className="btn btn-outline-danger button-icon" onClick={() => onDeleteBatch(selectedBatch)}>
              <AppIcon name="trash" size={15} />Delete
            </button>
          )}
          <button type="button" className="btn btn-outline-secondary button-icon" onClick={() => onViewSessions(selectedBatch.id)}>
            <AppIcon name="Sessions" size={15} />View sessions
          </button>
          {canEdit && (
            <button type="button" className="btn btn-outline-primary button-icon" onClick={() => onAddSession(selectedBatch.id)}>
              <AppIcon name="plus" size={14} />Add session
            </button>
          )}
          {canEdit && (
            <button type="button" className="btn btn-outline-primary button-icon" onClick={() => onEditBatch(selectedBatch)}>
              <AppIcon name="edit" size={15} />Edit batch
            </button>
          )}
          <button type="button" className="btn btn-primary button-icon" onClick={onClose}>
            <AppIcon name="checkCircle" size={14} />Done
          </button>
        </div>
      </section>
    </SwipeModalBackdrop>
  );
}

export function StudentDetailModal({
  selectedStudentDetail,
  studentExtras,
  userRole,
  isManager,
  onClose,
  onOpenStudentForm,
  onOpenBatchById,
}) {
  if (!selectedStudentDetail) return null;
  const st = selectedStudentDetail.student || {};
  const enrs = selectedStudentDetail.enrollments || [];
  const hasMultipleEnrollments = enrs.length > 1;
  const aggregateFee = enrs.reduce((acc, enr) => {
    const fee = enr.fee_summary || {
      base_fee: enr.agreed_fee ?? '0.00',
      total_fee: enr.agreed_fee ?? '0.00',
      total_paid: '0.00',
      balance: enr.agreed_fee ?? '0.00',
      discount_amount: '0.00',
      status: 'OPEN',
    };
    const base = Number(fee.base_fee ?? fee.total_fee ?? enr.agreed_fee ?? 0);
    const total = Number(fee.total_fee ?? enr.agreed_fee ?? 0);
    const paid = Number(fee.total_paid ?? 0);
    const bal = Number(fee.balance ?? Math.max(total - paid, 0));
    const disc = Number(fee.discount_amount ?? 0);
    acc.baseFee += base;
    acc.netPayable += total;
    acc.paid += paid;
    acc.balance += bal;
    acc.discount += disc;
    if (fee.status !== 'WAIVED') acc.allWaived = false;
    return acc;
  }, { baseFee: 0, netPayable: 0, paid: 0, balance: 0, discount: 0, allWaived: enrs.length > 0 });
  const aggregateStatus = aggregateFee.allWaived ? 'WAIVED' : aggregateFee.balance <= 0 ? 'PAID' : 'OPEN';
  const aggregateStatusMeta = getFeeStatusMeta(aggregateStatus);

  return (
    <SwipeModalBackdrop variant="drawer" onClose={onClose}>
      <section className="create-card create-card-scroll" role="dialog" aria-modal="true" aria-labelledby="student-detail-title">
        <div className="d-flex justify-content-between align-items-start gap-2">
          <div className="d-flex align-items-center gap-3">
            <span className="avatar avatar-xl avatar-student">{(st.name || 'S')[0]?.toUpperCase()}</span>
            <div>
              <p className="eyebrow">STUDENT DETAILS</p>
              <h2 id="student-detail-title">{st.name}</h2>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <RoleBadge role="STUDENT" />
                {st.admission_number && <span className="enr-count-chip">#{st.admission_number}</span>}
                {st.department_name && <span className="cm-subpill">{st.department_name}</span>}
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-sm btn-outline-secondary button-icon btn-mobile-icon" aria-label="Close" title="Close" onClick={onClose}>
            <AppIcon name="close" size={15} />
            <span className="mobile-btn-label">Close</span>
          </button>
        </div>
        <dl className="profile-details mt-2">
          <div className="profile-detail"><dt>Email</dt><dd>{st.email || 'Not provided'}</dd></div>
          <div className="profile-detail"><dt>Mobile</dt><dd>{st.mobile || 'Not provided'}</dd></div>
          {st.admission_date && <div className="profile-detail"><dt>Admission date</dt><dd>{formatRecordValue('admission_date', st.admission_date)}</dd></div>}
          {st.status && <div className="profile-detail"><dt>Account status</dt><dd>{st.status}</dd></div>}
        </dl>

        {hasMultipleEnrollments && userRole !== 'FACULTY' && (
          <div className="mt-3 pt-3 border-top">
            <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap mb-2">
              <div>
                <div className="cm-label m-0">Aggregate fee summary ({enrs.length} courses)</div>
                <small className="muted">Combined total across all enrolled courses and modules</small>
              </div>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <span className={`mod-assign-pill ${aggregateStatusMeta.cls}`}>{aggregateStatusMeta.label}</span>
                {isManager && st.id && st.status !== 'ARCHIVED' && (
                  <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onOpenStudentForm(st)}>
                    <AppIcon name="Fees" size={13} />Manage fee
                  </button>
                )}
              </div>
            </div>
            {aggregateFee.discount > 0 && (
              <div className="mb-2">
                <span className="mod-assign-pill is-completed">
                  Total discounts: -{formatINR(aggregateFee.discount)}
                </span>
              </div>
            )}
            <div className="enr-fee-grid mb-2">
              <div className="enr-fee-card"><small>Aggregate base fee</small><strong>{formatINR(aggregateFee.baseFee)}</strong></div>
              <div className="enr-fee-card"><small>Aggregate net payable</small><strong>{formatINR(aggregateFee.netPayable)}</strong></div>
              <div className="enr-fee-card is-paid"><small>Aggregate paid</small><strong>{formatINR(aggregateFee.paid)}</strong></div>
              <div className="enr-fee-card is-balance"><small>Aggregate balance</small><strong>{formatINR(aggregateFee.balance)}</strong></div>
            </div>
          </div>
        )}

        {enrs.length === 0 ? (
          <div className="enr-student-row mt-3 text-muted" style={{ fontSize: 13 }}>No course enrollments yet.</div>
        ) : enrs.map(enr => {
          const fee = enr.fee_summary || { total_fee: enr.agreed_fee ?? '0.00', total_paid: '0.00', balance: enr.agreed_fee ?? '0.00', status: 'OPEN' };
          return (
            <div className="mt-3 pt-3 border-top" key={enr.id}>
              <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap mb-2">
                <div>
                  <strong style={{ fontSize: 14 }}>{enr.course_name || 'Course'}</strong>
                  <small className="muted d-block">{enr.package_name || enr.selection_type} · Enrolled {formatRecordValue('enrolled_on', enr.enrolled_on)}</small>
                </div>
                <div className="d-flex align-items-center gap-2">
                  {!hasMultipleEnrollments && isManager && st.id && st.status !== 'ARCHIVED' && (
                    <button type="button" className="btn btn-sm btn-outline-primary button-icon" onClick={() => onOpenStudentForm(st, { targetEnrollmentId: enr.id })}>
                      <AppIcon name="Fees" size={13} />Manage fee
                    </button>
                  )}
                  <span className="ses-time">{enr.status}</span>
                </div>
              </div>
              {userRole !== 'FACULTY' && (
                <>
                  <div className="d-flex align-items-center justify-content-between mb-2">
                    <div className="cm-label m-0">Fee summary</div>
                    {(() => {
                      const feeMeta = getFeeStatusMeta(fee.status);
                      return (
                        <span className={`mod-assign-pill ${feeMeta.cls}`}>
                          {feeMeta.label}{fee.due_date ? ` · Due ${formatRecordValue('due_date', fee.due_date)}` : ''}
                        </span>
                      );
                    })()}
                  </div>
                  {Number(fee.discount_amount || 0) > 0 && (
                    <div className="mb-2">
                      <span className="mod-assign-pill is-completed">
                        Occasion discount: -{formatINR(fee.discount_amount)}{fee.discount_reason ? ` (${fee.discount_reason})` : ''}
                      </span>
                    </div>
                  )}
                  <div className="enr-fee-grid mb-3">
                    <div className="enr-fee-card"><small>Base fee</small><strong>{formatINR(fee.base_fee ?? fee.total_fee)}</strong></div>
                    <div className="enr-fee-card"><small>Net payable</small><strong>{formatINR(fee.total_fee)}</strong></div>
                    <div className="enr-fee-card is-paid"><small>Paid</small><strong>{formatINR(fee.total_paid)}</strong></div>
                    <div className="enr-fee-card is-balance"><small>Balance</small><strong>{formatINR(fee.balance)}</strong></div>
                  </div>
                </>
              )}
              <div className="cm-label mb-2">Enrolled modules &amp; batch status ({(enr.modules || []).length})</div>
              <div className="ses-items">
                {(enr.modules || []).map((m, idx) => {
                  const bMeta = m.batch_name ? getBatchStatusMeta(m.batch_status) : { label: 'Unassigned', cls: 'is-unassigned', icon: '○' };
                  return m.batch ? (
                    <button
                      type="button"
                      className="ses-item batch-clickable-row text-start w-100"
                      key={m.id || idx}
                      onClick={() => onOpenBatchById(m.batch)}
                      title={`Open batch details: ${m.batch_name}`}
                    >
                      <div className="ses-item-main">
                        <strong>{m.module_name || m.name}</strong>
                        <small className="muted d-block mt-1">Batch: {m.batch_name} · Click to view batch</small>
                      </div>
                      <span className={`mod-assign-pill ${bMeta.cls}`}>{bMeta.icon} {bMeta.label}</span>
                    </button>
                  ) : (
                    <div className="ses-item" key={m.id || idx}>
                      <div className="ses-item-main">
                        <strong>{m.module_name || m.name}</strong>
                        <small className="muted d-block mt-1">Not assigned to any batch yet</small>
                      </div>
                      <span className={`mod-assign-pill ${bMeta.cls}`}>{bMeta.icon} {bMeta.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {st.id && (
          <div className="mt-3 pt-3 border-top">
            <div className="cm-label mb-2">Completion certificates &amp; eligibility</div>
            {studentExtras.loading ? (
              <small className="muted">Checking attendance, assessment &amp; fee eligibility...</small>
            ) : studentExtras.certificates.length === 0 ? (
              <small className="muted">No enrollment eligibility data available yet.</small>
            ) : (
              <div className="d-flex flex-column gap-2">
                {studentExtras.certificates.map(cert => (
                  <div key={cert.enrollment_id} className="enr-student-row d-flex justify-content-between align-items-center gap-2 flex-wrap">
                    <div>
                      <strong style={{ fontSize: 13 }}>{cert.course_name}</strong>
                      <small className="muted d-block">
                        Attendance: {cert.attendance_rate ?? 0}% ({cert.attendance_sessions || 0} sessions) · Assessments passed: {cert.assessments_passed || 0}/{cert.assessments_total || 0} · Fee balance: {formatINR(cert.fee_balance || 0)}
                      </small>
                      {!cert.eligible && Array.isArray(cert.reasons) && cert.reasons.length > 0 && (
                        <small className="text-muted d-block">Pending: {cert.reasons.join(' · ')}</small>
                      )}
                    </div>
                    <div className="d-flex align-items-center gap-2">
                      <span className={`mod-assign-pill ${cert.eligible ? 'is-completed' : 'is-unassigned'}`}>
                        {cert.eligible ? 'Eligible' : 'In progress'}
                      </span>
                      {cert.eligible && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary button-icon"
                          onClick={() => printCompletionCertificate({
                            studentName: st.name,
                            admissionNumber: st.admission_number,
                            courseName: cert.course_name,
                            attendanceRate: cert.attendance_rate,
                          })}
                        >
                          <AppIcon name="printer" size={13} />
                          Certificate
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {st.id && studentExtras.scores.length > 0 && (
          <div className="mt-3 pt-3 border-top">
            <div className="cm-label mb-2">Exam &amp; assessment marks ({studentExtras.scores.length})</div>
            <div className="d-flex flex-column gap-1">
              {studentExtras.scores.map(sc => (
                <div key={sc.id} className="enr-student-row d-flex justify-content-between align-items-center gap-2">
                  <div>
                    <strong style={{ fontSize: 13 }}>{sc.assessment_title}</strong>
                    <small className="muted d-block">{sc.course_name}</small>
                  </div>
                  <div className="d-flex align-items-center gap-2">
                    <span className="fw-semibold" style={{ fontSize: 13 }}>{sc.marks_obtained} / {sc.max_marks}</span>
                    <span className={`mod-assign-pill ${sc.passed ? 'is-completed' : 'is-due'}`}>{sc.passed ? 'Pass' : 'Below pass'}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {st.id && studentExtras.statusHistory.length > 0 && (
          <div className="mt-3 pt-3 border-top">
            <div className="cm-label mb-2">Lifecycle status history ({studentExtras.statusHistory.length})</div>
            <div className="d-flex flex-column gap-1">
              {studentExtras.statusHistory.map(h => (
                <div key={h.id} className="enr-student-row d-flex justify-content-between align-items-start gap-2">
                  <div>
                    <span className="fw-semibold" style={{ fontSize: 12 }}>
                      {h.enrollment ? 'Enrollment' : 'Student'} · {h.previous_status || 'NEW'} → {h.new_status}
                    </span>
                    {(h.reason || h.changed_by_name) && (
                      <small className="muted d-block">{[h.reason, h.changed_by_name ? `by ${h.changed_by_name}` : ''].filter(Boolean).join(' · ')}</small>
                    )}
                  </div>
                  <small className="muted text-end">{formatRecordValue('created_at', h.changed_at)}</small>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="d-flex justify-content-end gap-2 mt-4 flex-wrap">
          {isManager && st.id && st.status !== 'ARCHIVED' && (
            <>
              <button type="button" className="btn btn-outline-primary button-icon" onClick={() => onOpenStudentForm(st, { enrollNew: true })}>
                <AppIcon name="plus" size={14} />Enroll in course
              </button>
              <button type="button" className="btn btn-outline-primary button-icon" onClick={() => onOpenStudentForm(st)}>
                <AppIcon name="edit" size={15} />Edit student
              </button>
            </>
          )}
          <button type="button" className="btn btn-primary button-icon" onClick={onClose}>
            <AppIcon name="checkCircle" size={14} />Done
          </button>
        </div>
      </section>
    </SwipeModalBackdrop>
  );
}
