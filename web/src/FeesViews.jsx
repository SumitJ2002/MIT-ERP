import React, { useEffect, useMemo, useState } from 'react';
import { useDebouncedValue } from './timing';
import { FilterChipsBar, buildScopeFilterChips, sortFeeStudentGroups } from './UiPatterns';
import {
  AnimatedTabs,
  AppIcon,
  AttendanceFilterControl,
  CalendarDateFilter,
  ThemedSelect,
  WindowSentinel,
  buildFeeFilterContext,
  cardActionProps,
  downloadCsv,
  formatINR,
  formatRecordValue,
  getFeeStatusMeta,
  matchesDateFilter,
  printPaymentReceipt,
  toIstDateIso,
  useWindowedItems,
} from './shared';

function groupPaymentsByDate(payments = []) {
  const groups = new Map();
  for (const p of payments) {
    const dt = p.paid_at ? new Date(p.paid_at) : null;
    const valid = dt && !Number.isNaN(dt.getTime());
    const dateKey = valid ? dt.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : 'Unknown';
    const dateLabel = valid
      ? dt.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
      : 'Unknown date';
    const timeLabel = valid
      ? dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })
      : '';
    if (!groups.has(dateKey)) groups.set(dateKey, { dateKey, dateLabel, rows: [], subtotal: 0 });
    const grp = groups.get(dateKey);
    grp.rows.push({ ...p, timeLabel });
    if (!p.reversed_at) grp.subtotal += Number(p.amount || 0);
  }
  return Array.from(groups.values()).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

const PAYMENT_METHOD_META = {
  CASH: { label: 'Cash', cls: 'is-cash', icon: 'cash' },
  BANK: { label: 'Bank transfer', cls: 'is-bank', icon: 'bank' },
  CARD: { label: 'Card', cls: 'is-card', icon: 'creditCard' },
  OTHER: { label: 'Other', cls: 'is-other', icon: 'wallet' },
};

function FeesViewImpl({ items = [], enrollments = [], batches = [], isAdmin, onEditFee, onEditPayment, onDeletePayment, onSelectStudent }) {
  const [selectedDepartment, setSelectedDepartment] = useState('ALL');
  const [selectedFaculty, setSelectedFaculty] = useState('ALL');
  const [selectedBatch, setSelectedBatch] = useState('ALL');
  const [selectedModule, setSelectedModule] = useState('ALL');
  const [selectedStudent, setSelectedStudent] = useState('ALL');
  const [sortBy, setSortBy] = useState('name');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState({});
  const [selectedStudentKey, setSelectedStudentKey] = useState(null);
  const [expandedFeePayments, setExpandedFeePayments] = useState({});
  const [dateFilter, setDateFilter] = useState({ mode: 'ALL', year: new Date().getFullYear(), month: new Date().getMonth() + 1, date: '' });
  const debouncedSearch = useDebouncedValue(search, 200);
  const toggleFeePayments = feeId => setExpandedFeePayments(prev => ({ ...prev, [feeId]: !prev[feeId] }));
  const q = debouncedSearch.trim().toLowerCase();

  const enrolledOnByEnrId = useMemo(() => {
    const map = new Map();
    for (const enr of enrollments || []) {
      const iso = toIstDateIso(enr.enrolled_on);
      if (enr.id != null && iso) map.set(String(enr.id), iso);
    }
    return map;
  }, [enrollments]);

  const getFeeDates = fee => {
    const out = [];
    for (const p of fee.payments || []) {
      const d = toIstDateIso(p.paid_at);
      if (d) out.push(d);
    }
    const due = toIstDateIso(fee.due_date);
    if (due) out.push(due);
    const enrolled = fee.enrollment != null ? enrolledOnByEnrId.get(String(fee.enrollment)) : '';
    if (enrolled) out.push(enrolled);
    return Array.from(new Set(out));
  };

  const filterCtx = useMemo(() => buildFeeFilterContext({
    items,
    feeRecords: items,
    enrollments,
    batches,
    selectedDepartment,
    selectedFaculty,
    selectedBatch,
    selectedModule,
    selectedStudent,
  }), [items, enrollments, batches, selectedDepartment, selectedFaculty, selectedBatch, selectedModule, selectedStudent]);

  useEffect(() => {
    if (selectedFaculty !== 'ALL' && !filterCtx.faculties.includes(selectedFaculty)) setSelectedFaculty('ALL');
    if (selectedBatch !== 'ALL' && !filterCtx.filteredBatchOptions.some(b => b.key === selectedBatch)) setSelectedBatch('ALL');
    if (selectedModule !== 'ALL' && !filterCtx.modules.includes(selectedModule)) setSelectedModule('ALL');
    if (selectedStudent !== 'ALL' && !filterCtx.students.includes(selectedStudent)) setSelectedStudent('ALL');
  }, [selectedDepartment, selectedFaculty, selectedBatch, selectedModule]);

  const searchFiltered = useMemo(() => {
    if (!q) return filterCtx.filtered;
    return filterCtx.filtered.filter(fee => {
      const dept = fee.department_name || 'Unassigned';
      const hay = [fee.student_name, fee.admission_number, fee.course_name, dept, fee.discount_reason];
      return hay.some(v => String(v || '').toLowerCase().includes(q));
    });
  }, [filterCtx.filtered, q]);

  const calendarDates = useMemo(
    () => searchFiltered.flatMap(fee => getFeeDates(fee)),
    [searchFiltered, enrolledOnByEnrId]
  );

  const preStatusFiltered = useMemo(
    () => searchFiltered.filter(fee => matchesDateFilter(getFeeDates(fee), dateFilter)),
    [searchFiltered, enrolledOnByEnrId, dateFilter]
  );

  const overdueCount = useMemo(
    () => preStatusFiltered.filter(fee => fee.is_overdue).length,
    [preStatusFiltered]
  );

  const filtered = useMemo(() => (
    statusFilter === 'ALL'
      ? preStatusFiltered
      : statusFilter === 'OVERDUE'
        ? preStatusFiltered.filter(fee => fee.is_overdue)
        : preStatusFiltered.filter(fee => fee.status === statusFilter)
  ), [preStatusFiltered, statusFilter]);

  const totals = useMemo(() => filtered.reduce(
    (acc, f) => {
      acc.totalFee += Number(f.total_fee || 0);
      acc.totalPaid += Number(f.total_paid || 0);
      acc.balance += Number(f.balance || 0);
      if (f.status === 'PAID') acc.paidCount += 1;
      else if (f.status === 'WAIVED') acc.waivedCount += 1;
      else acc.openCount += 1;
      return acc;
    },
    { totalFee: 0, totalPaid: 0, balance: 0, paidCount: 0, waivedCount: 0, openCount: 0 }
  ), [filtered]);

  const deptList = useMemo(() => {
    const deptMap = new Map();
    for (const fee of filtered) {
      const deptName = fee.department_name || 'Unassigned';
      if (!deptMap.has(deptName)) deptMap.set(deptName, new Map());
      const studentMap = deptMap.get(deptName);
      const stuKey = fee.student_id ? `id:${fee.student_id}` : `adm:${fee.admission_number || fee.student_name || fee.enrollment}`;
      if (!studentMap.has(stuKey)) {
        studentMap.set(stuKey, {
          key: stuKey,
          studentId: fee.student_id || null,
          name: fee.student_name || 'Student',
          admissionNumber: fee.admission_number || '',
          departmentName: deptName,
          courses: [],
        });
      }
      studentMap.get(stuKey).courses.push(fee);
    }

    return Array.from(deptMap.entries())
      .map(([deptName, studentMap]) => {
        const rawStudents = Array.from(studentMap.values())
          .map(stu => {
            const courses = [...stu.courses].sort((a, b) => String(a.course_name || '').localeCompare(String(b.course_name || '')) || (a.id - b.id));
            const stuTotalFee = courses.reduce((s, c) => s + Number(c.total_fee || 0), 0);
            const stuPaid = courses.reduce((s, c) => s + Number(c.total_paid || 0), 0);
            const stuBal = courses.reduce((s, c) => s + Number(c.balance || 0), 0);
            return { ...stu, courses, totalFee: stuTotalFee, totalPaid: stuPaid, balance: stuBal };
          });
        const students = sortFeeStudentGroups(rawStudents, sortBy);
        const deptTotalFee = students.reduce((s, st) => s + st.totalFee, 0);
        const deptPaid = students.reduce((s, st) => s + st.totalPaid, 0);
        const deptBal = students.reduce((s, st) => s + st.balance, 0);
        const courseCount = students.reduce((s, st) => s + st.courses.length, 0);
        return { name: deptName, students, courseCount, totalFee: deptTotalFee, totalPaid: deptPaid, balance: deptBal };
      })
      .sort((a, b) => (sortBy === 'balance' ? (b.balance - a.balance) || a.name.localeCompare(b.name) : sortBy === 'paid' ? (b.totalPaid - a.totalPaid) || a.name.localeCompare(b.name) : a.name.localeCompare(b.name)));
  }, [filtered, sortBy]);

  return (
    <div className="fees-wrap">
      <div className="fees-toolbar">
        <div className="fees-filters">
          <div className="search-input-wrap fees-search">
            <AppIcon name="search" size={14} className="search-input-icon" />
            <input
              type="search"
              className="form-control form-control-sm"
              placeholder="Search student, admission #, or course..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label="Search fee records"
            />
          </div>
          <div className="fees-status-pills" role="group" aria-label="Filter fees by status">
            {[
              { value: 'ALL', label: `All (${preStatusFiltered.length})`, icon: 'Fees' },
              { value: 'OPEN', label: 'Pending', icon: 'clock' },
              { value: 'OVERDUE', label: `Overdue (${overdueCount})`, icon: 'alertCircle' },
              { value: 'PAID', label: 'Paid', icon: 'checkCircle' },
              { value: 'WAIVED', label: 'Waived', icon: 'award' },
            ].map(opt => (
              <button
                key={opt.value}
                type="button"
                className={`btn btn-sm button-icon ${statusFilter === opt.value ? 'btn-primary' : 'btn-outline-secondary'}`}
                onClick={() => setStatusFilter(opt.value)}
              >
                <AppIcon name={opt.icon} size={12} />
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="ses-toolbar-actions">
          <ThemedSelect className="form-select form-select-sm" aria-label="Sort fee records" value={sortBy} onChange={e => setSortBy(e.target.value)}>
            <option value="name">Sort: Name (A–Z)</option>
            <option value="balance">Sort: Highest balance</option>
            <option value="paid">Sort: Highest paid</option>
          </ThemedSelect>
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary button-icon"
            onClick={() => downloadCsv(
              'mit-erp-fees.csv',
              ['Student', 'Admission #', 'Department', 'Course', 'Base Fee', 'Discount', 'Net Payable', 'Paid', 'Balance', 'Status', 'Due Date', 'Overdue'],
              filtered.map(f => [f.student_name, f.admission_number, f.department_name, f.course_name, f.base_fee ?? f.total_fee, f.discount_amount || 0, f.total_fee, f.total_paid, f.balance, f.status, f.due_date || '', f.is_overdue ? 'YES' : 'NO'])
            )}
            title="Export filtered fee records as CSV"
          >
            <AppIcon name="download" size={13} />
            Export CSV
          </button>
          <CalendarDateFilter
            value={dateFilter}
            onChange={setDateFilter}
            dates={calendarDates}
            ariaLabel="Filter fees by date"
          />
          <AttendanceFilterControl
            ariaLabel="Fee filters"
            title="Filter fees"
            departments={filterCtx.departments}
            faculties={filterCtx.faculties}
            filteredBatchOptions={filterCtx.filteredBatchOptions}
            modules={filterCtx.modules}
            students={filterCtx.students}
            selectedDepartment={selectedDepartment}
            setSelectedDepartment={setSelectedDepartment}
            selectedFaculty={selectedFaculty}
            setSelectedFaculty={setSelectedFaculty}
            selectedBatch={selectedBatch}
            setSelectedBatch={setSelectedBatch}
            selectedModule={selectedModule}
            setSelectedModule={setSelectedModule}
            selectedStudent={selectedStudent}
            setSelectedStudent={setSelectedStudent}
            activeFilterCount={filterCtx.activeFilterCount}
          />
        </div>
      </div>

      {(() => {
        const feeChips = buildScopeFilterChips({
          search,
          setSearch,
          statusFilter,
          setStatusFilter,
          statusLabels: { OPEN: 'Pending', OVERDUE: 'Overdue', PAID: 'Paid', WAIVED: 'Waived' },
          selectedDepartment,
          setSelectedDepartment,
          selectedFaculty,
          setSelectedFaculty,
          selectedBatch,
          setSelectedBatch,
          batchOptions: filterCtx.filteredBatchOptions,
          selectedModule,
          setSelectedModule,
          selectedStudent,
          setSelectedStudent,
          extraChips: [
            dateFilter && dateFilter.mode !== 'ALL'
              ? { key: 'date', label: `Due date: ${dateFilter.date || dateFilter.mode}`, onRemove: () => setDateFilter({ mode: 'ALL', year: new Date().getFullYear(), month: new Date().getMonth() + 1, date: '' }) }
              : null,
            sortBy !== 'name'
              ? { key: 'sort', label: `Sort: ${sortBy === 'balance' ? 'Highest balance' : 'Highest paid'}`, onRemove: () => setSortBy('name') }
              : null,
          ].filter(Boolean),
        });
        const resetFeeFilters = () => {
          setSearch('');
          setStatusFilter('ALL');
          setDateFilter({ mode: 'ALL', year: new Date().getFullYear(), month: new Date().getMonth() + 1, date: '' });
          setSelectedDepartment('ALL');
          setSelectedFaculty('ALL');
          setSelectedBatch('ALL');
          setSelectedModule('ALL');
          setSelectedStudent('ALL');
          setSortBy('name');
        };
        return (
          <>
            <FilterChipsBar chips={feeChips} onClearAll={resetFeeFilters} />
            <div className="fees-summary-strip">
              <div className="fees-summary-pill">
                <small>Total payable</small>
                <strong>{formatINR(totals.totalFee)}</strong>
              </div>
              <div className="fees-summary-pill is-paid">
                <small>Collected</small>
                <strong>{formatINR(totals.totalPaid)}</strong>
              </div>
              <div className={`fees-summary-pill ${totals.balance > 0 ? 'is-due' : 'is-paid'}`}>
                <small>Pending balance</small>
                <strong>{formatINR(totals.balance)}</strong>
              </div>
              <div className="fees-summary-pill">
                <small>Records</small>
                <strong>{totals.paidCount} paid · {totals.openCount} pending</strong>
              </div>
            </div>

            {deptList.length === 0 ? (
              <div className="empty-state">
                <span className="empty-state-icon"><AppIcon name="Fees" size={22} /></span>
                <strong>No fee records match this filter</strong>
                <small>Adjust the search, department, or status filter above.</small>
                {feeChips.length > 0 && (
                  <button type="button" className="btn btn-sm btn-outline-primary mt-2" onClick={resetFeeFilters}>
                    Clear all filters
                  </button>
                )}
              </div>
            ) : (
        <div className="fees-dept-list">
          {deptList.map(dept => {
            const deptCollapsed = Boolean(collapsed[dept.name]);
            return (
              <article className="cm-card" key={dept.name}>
                <button
                  type="button"
                  className="cm-card-head cm-collapse-btn"
                  aria-expanded={!deptCollapsed}
                  onClick={() => setCollapsed(prev => ({ ...prev, [dept.name]: !prev[dept.name] }))}
                  style={deptCollapsed ? { borderBottom: 0, paddingBottom: 0 } : undefined}
                >
                  <div className="d-flex align-items-center gap-2 text-start">
                    <span className="avatar avatar-faculty" style={{ width: 32, height: 32, fontSize: 12, flex: '0 0 32px' }}><AppIcon name="Departments" size={16} /></span>
                    <div>
                      <h4>{dept.name}</h4>
                      <span className="cm-dept">
                        {dept.students.length} student{dept.students.length === 1 ? '' : 's'} · {dept.courseCount} course{dept.courseCount === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>
                  <div className="fees-dept-rollup">
                    <span className="fees-mini-chip">Payable {formatINR(dept.totalFee)}</span>
                    <span className="fees-mini-chip is-paid">Paid {formatINR(dept.totalPaid)}</span>
                    <span className={`fees-mini-chip ${dept.balance > 0 ? 'is-due' : 'is-paid'}`}>
                      Due {formatINR(dept.balance)}
                    </span>
                    <span className={`cm-chevron ${deptCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true">&#9662;</span>
                  </div>
                </button>

                {!deptCollapsed && (
                  <div className="fees-student-list">
                    {dept.students.map(stu => {
                      const isStuSelected = selectedStudentKey === stu.key;
                      const toggleStuCard = () => setSelectedStudentKey(curr => (curr === stu.key ? null : stu.key));
                      return (
                      <section className={`fees-student-card ${isStuSelected ? 'is-selected' : ''}`} key={stu.key}>
                        <div
                          className="fees-student-head is-clickable"
                          {...cardActionProps(true, isStuSelected, toggleStuCard, 'Click to view course fees, payment history, and actions')}
                        >
                          <div className="fees-student-ident">
                            <span className="avatar avatar-student" style={{ width: 30, height: 30, fontSize: 11, flex: '0 0 30px' }}>
                              {String(stu.name || 'S')[0]?.toUpperCase() || 'S'}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <strong className="fees-student-name text-break">{stu.name}</strong>
                              <small className="d-block muted">
                                {stu.admissionNumber ? `${stu.admissionNumber} · ` : ''}{stu.courses.length} course{stu.courses.length === 1 ? '' : 's'}
                              </small>
                            </div>
                          </div>
                          <div className="fees-student-head-right">
                            <div className="fees-student-totals">
                              <span>Paid: <b>{formatINR(stu.totalPaid)}</b></span>
                              <span className={stu.balance > 0 ? 'text-danger fw-bold' : 'text-success fw-bold'}>
                                {stu.balance > 0 ? `Balance: ${formatINR(stu.balance)}` : 'Settled'}
                              </span>
                            </div>
                            <span className={`cm-chevron ${isStuSelected ? '' : 'is-collapsed'}`} aria-hidden="true">&#9662;</span>
                          </div>
                        </div>

                        {isStuSelected && (
                        <div className="fees-course-list ui-reveal-down" onClick={e => e.stopPropagation()}>
                          {onSelectStudent && (
                            <div className="fees-student-action-strip">
                              <small className="muted">{stu.courses.length} enrolled course ledger{stu.courses.length === 1 ? '' : 's'}</small>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary button-icon"
                                onClick={() => onSelectStudent(stu)}
                              >
                                <AppIcon name="Students" size={13} />
                                Student details
                              </button>
                            </div>
                          )}
                          {stu.courses.map(fee => {
                            const feeMeta = getFeeStatusMeta(fee.status);
                            const bal = Number(fee.balance || 0);
                            const disc = Number(fee.discount_amount || 0);
                            const paymentsList = Array.isArray(fee.payments) ? fee.payments : [];
                            const payCount = Number(fee.payment_count ?? paymentsList.length);
                            const isPayOpen = Boolean(expandedFeePayments[fee.id]);
                            const paymentsByDate = isPayOpen ? groupPaymentsByDate(paymentsList) : [];
                            return (
                              <div className="fees-course-block" key={fee.id}>
                                <div className="fees-course-row">
                                  <div className="fees-course-main">
                                    <div className="fees-course-title">
                                      <strong>{fee.course_name || 'Course enrollment'}</strong>
                                      <span className={`mod-assign-pill ${feeMeta.cls}`}>{feeMeta.label}</span>
                                      {fee.is_overdue && <span className="mod-assign-pill is-unassigned text-danger">Overdue</span>}
                                      {fee.due_date && <small className="muted">Due {formatRecordValue('due_date', fee.due_date)}</small>}
                                    </div>
                                    <div className="fees-course-math">
                                      <span>Base <b>{formatINR(fee.base_fee ?? fee.total_fee)}</b></span>
                                      {disc > 0 && (
                                        <span className="text-success">
                                          Discount <b>-{formatINR(disc)}</b>{fee.discount_reason ? ` (${fee.discount_reason})` : ''}
                                        </span>
                                      )}
                                      <span>Payable <b>{formatINR(fee.total_fee)}</b></span>
                                      <span>Paid <b className="text-success">{formatINR(fee.total_paid)}</b></span>
                                      <span className={bal > 0 ? 'text-danger' : 'text-success'}>
                                        Balance <b>{formatINR(bal)}</b>
                                      </span>
                                    </div>
                                  </div>
                                  <div className="fees-course-actions">
                                    <button
                                      type="button"
                                      className={`btn btn-sm fees-pay-record-btn button-icon ${isPayOpen ? 'is-open' : ''}`}
                                      aria-expanded={isPayOpen}
                                      onClick={() => toggleFeePayments(fee.id)}
                                    >
                                      <AppIcon name="wallet" size={13} />
                                      Payment record ({payCount}) <span aria-hidden="true">{isPayOpen ? '▴' : '▾'}</span>
                                    </button>
                                    {isAdmin && (
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-outline-primary button-icon"
                                        onClick={() => onEditFee?.(fee)}
                                      >
                                        <AppIcon name="edit" size={13} />
                                        Edit / Discount
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {isPayOpen && (
                                  <div className="fees-payment-history ses-tab-panel" role="region" aria-label={`Payment records for ${stu.name} - ${fee.course_name || 'Course'}`}>
                                    <div className="fees-pay-history-head">
                                      <strong>Payment records by date</strong>
                                      <span>{payCount} payment{payCount === 1 ? '' : 's'} · Total paid {formatINR(fee.total_paid)}</span>
                                    </div>
                                    {paymentsByDate.length === 0 ? (
                                      <div className="fees-pay-empty">
                                        <span>No payments have been recorded for this course fee yet.</span>
                                      </div>
                                    ) : (
                                      <div className="fees-pay-date-list">
                                        {paymentsByDate.map(dayGroup => (
                                            <div className="fees-pay-date-group" key={dayGroup.dateKey}>
                                              <div className="fees-pay-date-head">
                                                <span className="d-inline-flex align-items-center gap-1"><AppIcon name="calendar" size={12} />{dayGroup.dateLabel}</span>
                                                <b>{formatINR(dayGroup.subtotal)}</b>
                                              </div>
                                              <div className="fees-pay-tx-list">
                                                {dayGroup.rows.map(tx => {
                                                  const mMeta = PAYMENT_METHOD_META[tx.method] || { label: tx.method || 'PAYMENT', cls: 'is-other', icon: 'wallet' };
                                                  return (
                                                    <div className="fees-pay-tx-row" key={tx.id}>
                                                      <div className="fees-pay-tx-meta">
                                                        <span className={`fees-method-pill ${mMeta.cls}`}><AppIcon name={mMeta.icon} size={11} />{mMeta.label}</span>
                                                        {tx.timeLabel && <small className="muted">{tx.timeLabel}</small>}
                                                        {tx.reference && <span className="fees-ref-text">Ref: {tx.reference}</span>}
                                                        {tx.remarks && <span className="fees-tx-remark">{tx.remarks}</span>}
                                                      </div>
                                                      <div className="fees-pay-tx-actions d-inline-flex align-items-center gap-2 flex-wrap">
                                                        <strong className="tx-amount text-success">+{formatINR(tx.amount)}</strong>
                                                        <div className="d-inline-flex align-items-center gap-1 flex-wrap">
                                                          <button
                                                            type="button"
                                                            className="btn btn-sm btn-outline-secondary button-icon fees-tx-btn"
                                                            onClick={() => printPaymentReceipt({
                                                              ...tx,
                                                              student_name: stu.name,
                                                              admission_number: stu.admissionNumber,
                                                              course_name: fee.course_name,
                                                              fee_balance: fee.balance,
                                                            })}
                                                            title="Print / Save PDF receipt"
                                                          >
                                                            <AppIcon name="receipt" size={13} />
                                                            Receipt
                                                          </button>
                                                          {isAdmin && (
                                                            <>
                                                              <button
                                                                type="button"
                                                                className="btn btn-sm btn-outline-primary button-icon fees-tx-btn"
                                                                onClick={() => onEditPayment?.(tx, fee)}
                                                                title="Edit payment details"
                                                                aria-label="Edit payment details"
                                                              >
                                                                <AppIcon name="edit" size={13} />
                                                                Edit
                                                              </button>
                                                              <button
                                                                type="button"
                                                                className="btn btn-sm btn-outline-danger button-icon fees-tx-btn"
                                                                onClick={() => onDeletePayment?.(tx, fee)}
                                                                title="Delete payment entry"
                                                                aria-label="Delete payment entry"
                                                              >
                                                                <AppIcon name="trash" size={13} />
                                                                Delete
                                                              </button>
                                                            </>
                                                          )}
                                                        </div>
                                                      </div>
                                                    </div>
                                                  );
                                                })}
                                              </div>
                                            </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        )}
                      </section>
                      );
                    })}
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
    </div>
  );
}

function TransactionsViewImpl({ items = [], feeRecords = [], enrollments = [], batches = [], isAdmin, onEditPayment, onDeletePayment, onReversePayment }) {
  const [selectedDepartment, setSelectedDepartment] = useState('ALL');
  const [selectedFaculty, setSelectedFaculty] = useState('ALL');
  const [selectedBatch, setSelectedBatch] = useState('ALL');
  const [selectedModule, setSelectedModule] = useState('ALL');
  const [selectedStudent, setSelectedStudent] = useState('ALL');
  const [sortBy, setSortBy] = useState('name');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState({ mode: 'ALL', year: new Date().getFullYear(), month: new Date().getMonth() + 1, date: '' });
  const debouncedSearch = useDebouncedValue(search, 200);
  const q = debouncedSearch.trim().toLowerCase();

  const filterCtx = useMemo(() => buildFeeFilterContext({
    items: items || [],
    feeRecords,
    enrollments,
    batches,
    selectedDepartment,
    selectedFaculty,
    selectedBatch,
    selectedModule,
    selectedStudent,
  }), [items, feeRecords, enrollments, batches, selectedDepartment, selectedFaculty, selectedBatch, selectedModule, selectedStudent]);

  useEffect(() => {
    if (selectedFaculty !== 'ALL' && !filterCtx.faculties.includes(selectedFaculty)) setSelectedFaculty('ALL');
    if (selectedBatch !== 'ALL' && !filterCtx.filteredBatchOptions.some(b => b.key === selectedBatch)) setSelectedBatch('ALL');
    if (selectedModule !== 'ALL' && !filterCtx.modules.includes(selectedModule)) setSelectedModule('ALL');
    if (selectedStudent !== 'ALL' && !filterCtx.students.includes(selectedStudent)) setSelectedStudent('ALL');
  }, [selectedDepartment, selectedFaculty, selectedBatch, selectedModule]);

  const searchFiltered = useMemo(() => {
    if (!q) return filterCtx.filtered;
    return filterCtx.filtered.filter(tx => {
      const hay = [tx.student_name, tx.course_name, tx.reference, tx.remarks, tx.method];
      return hay.some(v => String(v || '').toLowerCase().includes(q));
    });
  }, [filterCtx.filtered, q]);

  const calendarDates = useMemo(
    () => searchFiltered.map(tx => toIstDateIso(tx.paid_at)).filter(Boolean),
    [searchFiltered]
  );

  const preMethodFiltered = useMemo(
    () => searchFiltered.filter(tx => matchesDateFilter([toIstDateIso(tx.paid_at)], dateFilter)),
    [searchFiltered, dateFilter]
  );

  const filtered = useMemo(
    () => (methodFilter === 'ALL' ? preMethodFiltered : preMethodFiltered.filter(tx => tx.method === methodFilter)),
    [preMethodFiltered, methodFilter]
  );

  const totals = useMemo(() => filtered.reduce(
    (acc, tx) => {
      if (tx.reversed_at) return acc;
      const amt = Number(tx.amount || 0);
      acc.total += amt;
      if (tx.method === 'CASH') acc.cash += amt;
      else acc.digital += amt;
      return acc;
    },
    { total: 0, cash: 0, digital: 0 }
  ), [filtered]);

  const dateGroups = useMemo(() => groupPaymentsByDate(filtered), [filtered]);
  const txWindow = useWindowedItems(dateGroups, 25);

  return (
    <div className="fees-wrap">
      <div className="fees-toolbar">
        <div className="fees-filters">
          <div className="search-input-wrap fees-search">
            <AppIcon name="search" size={14} className="search-input-icon" />
            <input
              type="search"
              className="form-control form-control-sm"
              placeholder="Search student, course, receipt..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label="Search payment transactions"
            />
          </div>
          <div className="fees-status-pills" role="group" aria-label="Filter transactions by payment method">
            {[
              { value: 'ALL', label: `All (${preMethodFiltered.length})`, icon: 'receipt' },
              { value: 'CASH', label: 'Cash', icon: 'cash' },
              { value: 'BANK', label: 'Bank', icon: 'bank' },
              { value: 'CARD', label: 'Card', icon: 'creditCard' },
              { value: 'OTHER', label: 'Other', icon: 'wallet' },
            ].map(opt => (
              <button
                key={opt.value}
                type="button"
                className={`btn btn-sm button-icon ${methodFilter === opt.value ? 'btn-primary' : 'btn-outline-secondary'}`}
                onClick={() => setMethodFilter(opt.value)}
              >
                <AppIcon name={opt.icon} size={12} />
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="ses-toolbar-actions">
          <ThemedSelect className="form-select form-select-sm" aria-label="Sort fee records" value={sortBy} onChange={e => setSortBy(e.target.value)}>
            <option value="name">Sort: Name (A–Z)</option>
            <option value="balance">Sort: Highest balance</option>
            <option value="paid">Sort: Highest paid</option>
          </ThemedSelect>
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary button-icon"
            onClick={() => downloadCsv(
              'mit-erp-transactions.csv',
              ['Receipt #', 'Date', 'Student', 'Admission #', 'Course', 'Amount', 'Method', 'Reference', 'Remarks', 'Status'],
              filtered.map(tx => [`PAY-${tx.id}`, formatRecordValue('paid_at', tx.paid_at), tx.student_name, tx.admission_number || '', tx.course_name || '', tx.amount, tx.method, tx.reference || '', tx.remarks || '', tx.reversed_at ? 'REVERSED' : 'ACTIVE'])
            )}
            title="Export transactions as CSV"
          >
            <AppIcon name="download" size={13} />
            Export CSV
          </button>
          <CalendarDateFilter
            value={dateFilter}
            onChange={setDateFilter}
            dates={calendarDates}
            ariaLabel="Filter transactions by date"
          />
          <AttendanceFilterControl
            ariaLabel="Transaction filters"
            title="Filter transactions"
            departments={filterCtx.departments}
            faculties={filterCtx.faculties}
            filteredBatchOptions={filterCtx.filteredBatchOptions}
            modules={filterCtx.modules}
            students={filterCtx.students}
            selectedDepartment={selectedDepartment}
            setSelectedDepartment={setSelectedDepartment}
            selectedFaculty={selectedFaculty}
            setSelectedFaculty={setSelectedFaculty}
            selectedBatch={selectedBatch}
            setSelectedBatch={setSelectedBatch}
            selectedModule={selectedModule}
            setSelectedModule={setSelectedModule}
            selectedStudent={selectedStudent}
            setSelectedStudent={setSelectedStudent}
            activeFilterCount={filterCtx.activeFilterCount}
          />
        </div>
      </div>

      <div className="fees-summary-strip tx-summary-strip">
        <div className="fees-summary-pill is-paid">
          <small>Total collected</small>
          <strong>{formatINR(totals.total)}</strong>
        </div>
        <div className="fees-summary-pill">
          <small>Transactions</small>
          <strong>{filtered.length} receipt{filtered.length === 1 ? '' : 's'}</strong>
        </div>
        <div className="fees-summary-pill">
          <small>Cash vs Bank / Card</small>
          <strong>{formatINR(totals.cash)} · {formatINR(totals.digital)}</strong>
        </div>
      </div>

      {dateGroups.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon"><AppIcon name="receipt" size={22} /></span>
          <strong>No payment transactions found</strong>
          <small>Payments logged during student enrollment or fee updates appear here automatically.</small>
        </div>
      ) : (
        <div className="tx-date-groups">
          {txWindow.visibleItems.map(dayGroup => (
            <article className="cm-card tx-date-card" key={dayGroup.dateKey}>
              <div className="tx-date-card-head">
                <div>
                  <h4 className="d-inline-flex align-items-center gap-2"><AppIcon name="calendar" size={14} />{dayGroup.dateLabel}</h4>
                  <small className="d-block">{dayGroup.rows.length} payment{dayGroup.rows.length === 1 ? '' : 's'}</small>
                </div>
                <span className="fees-mini-chip is-paid">Total {formatINR(dayGroup.subtotal)}</span>
              </div>
              <div className="tx-card-rows">
                {dayGroup.rows.map(tx => {
                  const mMeta = PAYMENT_METHOD_META[tx.method] || { label: tx.method || 'Payment', cls: 'is-other', icon: 'wallet' };
                  return (
                    <div className="tx-row" key={tx.id}>
                      <div className="tx-row-left">
                        <span className="avatar avatar-student" style={{ width: 30, height: 30, fontSize: 11, flex: '0 0 30px' }}>
                          {String(tx.student_name || 'S')[0]?.toUpperCase() || 'S'}
                        </span>
                        <div className="tx-row-info">
                          <div className="tx-row-title">
                            <strong>{tx.student_name || `Fee #${tx.fee_record}`}</strong>
                            {tx.course_name && <span className="tx-row-course">{tx.course_name}</span>}
                            {tx.reversed_at && <span className="mod-assign-pill is-unassigned text-danger ms-1">Reversed</span>}
                          </div>
                          <div className="fees-pay-tx-meta mt-1">
                            <span className={`fees-method-pill ${mMeta.cls}`}><AppIcon name={mMeta.icon} size={11} />{mMeta.label}</span>
                            {tx.timeLabel && <small className="muted">{tx.timeLabel}</small>}
                            {tx.reference && <span className="fees-ref-text">Ref: {tx.reference}</span>}
                            {tx.remarks && <span className="fees-tx-remark">{tx.remarks}</span>}
                          </div>
                        </div>
                      </div>
                      <div className="tx-row-right">
                        <strong className={`tx-amount ${tx.reversed_at ? 'text-muted text-decoration-line-through' : 'text-success'}`}>+{formatINR(tx.amount)}</strong>
                        <div className="d-inline-flex align-items-center gap-1 flex-wrap justify-content-end">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary button-icon"
                            onClick={() => printPaymentReceipt(tx)}
                            title="Print / Save PDF receipt"
                          >
                            <AppIcon name="receipt" size={13} />
                            Receipt
                          </button>
                          {isAdmin && !tx.reversed_at && (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary button-icon"
                                onClick={() => onEditPayment?.(tx)}
                                title="Edit payment"
                                aria-label="Edit payment"
                              >
                                <AppIcon name="edit" size={13} />
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary button-icon"
                                onClick={() => onReversePayment?.(tx)}
                                title="Reverse / void payment cleanly"
                                aria-label="Reverse payment"
                              >
                                <AppIcon name="reverse" size={13} />
                                Reverse
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger button-icon"
                                onClick={() => onDeletePayment?.(tx)}
                                title="Delete payment"
                                aria-label="Delete payment"
                              >
                                <AppIcon name="trash" size={13} />
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </article>
          ))}
          <WindowSentinel hasMore={txWindow.hasMore} remainingCount={txWindow.remainingCount} batchSize={25} onShowMore={txWindow.showMore} sentinelRef={txWindow.sentinelRef} />
        </div>
      )}
    </div>
  );
}

export const FeesView = React.memo(FeesViewImpl);

export const TransactionsView = React.memo(TransactionsViewImpl);
