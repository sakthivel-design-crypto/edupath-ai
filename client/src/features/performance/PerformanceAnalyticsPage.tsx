import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  Activity,
  AlertCircle,
  Award,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  LoaderCircle,
  RefreshCw,
  Save,
  ShieldAlert,
  Sparkles,
  Target,
  Trash2,
  Users,
  type LucideIcon,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import {
  createPerformanceRecord,
  deletePerformanceRecord,
  fetchPerformanceOverview,
  fetchPerformanceRecords,
  fetchStudentAnalytics,
  getPerformanceErrorMessage,
  updatePerformanceRecord,
  type AnalyticsOverview,
  type PerformanceClassification,
  type PerformanceRecord,
  type PerformanceRecordInput,
  type PerformanceRules,
  type StudentAnalytics,
} from '../../services/performance'
import './PerformanceAnalytics.css'

type PerformanceForm = {
  studentId: string
  subject: string
  semester: string
  internalAssessmentMarks: string
  assignmentMarks: string
  examinationMarks: string
  assessmentDate: string
}

type FormErrors = Partial<Record<keyof PerformanceForm, string>>

const today = new Date().toISOString().slice(0, 10)
const distributionColors = ['#6c5ce7', '#37a779', '#5195d1', '#e7a443', '#dc6674']
const classificationClasses: Record<PerformanceClassification, string> = {
  'Excellent Performance': 'performance-badge-excellent',
  'Good Performance': 'performance-badge-good',
  'Average Performance': 'performance-badge-average',
  'Needs Improvement': 'performance-badge-improve',
  'At Academic Risk': 'performance-badge-risk',
}

const emptyForm: PerformanceForm = {
  studentId: '',
  subject: '',
  semester: '',
  internalAssessmentMarks: '',
  assignmentMarks: '',
  examinationMarks: '',
  assessmentDate: today,
}

function percentage(value: number | null | undefined) {
  return value === null || value === undefined ? '—' : `${value.toFixed(1)}%`
}

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function SummaryCard({
  title,
  value,
  caption,
  icon: Icon,
  color,
}: {
  title: string
  value: string
  caption: string
  icon: LucideIcon
  color: string
}) {
  return (
    <article className="performance-summary-card">
      <div className="performance-summary-top">
        <span>{title}</span>
        <span className={`performance-summary-icon ${color}`}><Icon size={17} /></span>
      </div>
      <strong className="performance-summary-value">{value}</strong>
      <span className="performance-summary-caption">{caption}</span>
    </article>
  )
}

function ClassificationBadge({ value }: { value: PerformanceClassification | null }) {
  if (!value) return <span className="performance-muted">No prediction yet</span>
  return <span className={`performance-classification-badge ${classificationClasses[value]}`}>{value}</span>
}

function Panel({
  title,
  description,
  icon: Icon,
  children,
  className = '',
}: {
  title: string
  description: string
  icon: LucideIcon
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`performance-panel ${className}`}>
      <div className="performance-panel-heading">
        <div className="performance-panel-icon"><Icon size={17} /></div>
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
      </div>
      {children}
    </section>
  )
}

function validateForm(form: PerformanceForm, rules: PerformanceRules | null): FormErrors {
  const errors: FormErrors = {}
  if (!form.studentId) errors.studentId = 'Select a registered student.'
  if (!form.subject.trim()) errors.subject = 'Subject is required.'
  else if (form.subject.trim().length > 120) errors.subject = 'Subject must be 120 characters or fewer.'

  const semester = Number(form.semester)
  if (!form.semester || !Number.isInteger(semester) || semester < 1 || semester > 12) {
    errors.semester = 'Semester must be a whole number from 1 to 12.'
  }

  const markFields: Array<[keyof PerformanceForm, string, number | undefined]> = [
    ['internalAssessmentMarks', 'Internal assessment marks', rules?.componentMaximums.internalAssessment],
    ['assignmentMarks', 'Assignment marks', rules?.componentMaximums.assignment],
    ['examinationMarks', 'Examination marks', rules?.componentMaximums.examination],
  ]

  for (const [field, label, maximum] of markFields) {
    const raw = form[field]
    const value = Number(raw)
    if (!raw.trim() || !Number.isFinite(value)) {
      errors[field] = `${label} are required and must be numeric.`
    } else if (value < 0 || (maximum !== undefined && value > maximum)) {
      errors[field] = `${label} must be between 0 and ${maximum}.`
    }
  }

  const date = new Date(`${form.assessmentDate}T00:00:00.000Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.assessmentDate) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== form.assessmentDate) {
    errors.assessmentDate = 'Enter a valid assessment date.'
  } else if (form.assessmentDate > today) {
    errors.assessmentDate = 'Assessment date cannot be in the future.'
  }

  return errors
}

function recordToForm(record: PerformanceRecord): PerformanceForm {
  return {
    studentId: record.studentId,
    subject: record.subject,
    semester: String(record.semester),
    internalAssessmentMarks: String(record.internalAssessmentMarks),
    assignmentMarks: String(record.assignmentMarks),
    examinationMarks: String(record.examinationMarks),
    assessmentDate: record.assessmentDate,
  }
}

function toInput(form: PerformanceForm): PerformanceRecordInput {
  return {
    studentId: form.studentId,
    subject: form.subject.trim(),
    semester: Number(form.semester),
    internalAssessmentMarks: Number(form.internalAssessmentMarks),
    assignmentMarks: Number(form.assignmentMarks),
    examinationMarks: Number(form.examinationMarks),
    assessmentDate: form.assessmentDate,
  }
}

export default function PerformanceAnalyticsPage() {
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null)
  const [records, setRecords] = useState<PerformanceRecord[]>([])
  const [rules, setRules] = useState<PerformanceRules | null>(null)
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [studentAnalytics, setStudentAnalytics] = useState<StudentAnalytics | null>(null)
  const [loadedStudentId, setLoadedStudentId] = useState('')
  const [form, setForm] = useState<PerformanceForm>(emptyForm)
  const [formErrors, setFormErrors] = useState<FormErrors>({})
  const [editingId, setEditingId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [pageError, setPageError] = useState('')
  const [formError, setFormError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  const fetchPageData = useCallback(async (signal?: AbortSignal) => {
    const [nextOverview, nextRecordsResponse] = await Promise.all([
      fetchPerformanceOverview(signal),
      fetchPerformanceRecords(signal),
    ])
    return { overview: nextOverview, records: nextRecordsResponse.records, rules: nextRecordsResponse.gradingRules }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    fetchPageData(controller.signal)
      .then(({ overview: nextOverview, records: nextRecords, rules: nextRules }) => {
        if (controller.signal.aborted) return
        setOverview(nextOverview)
        setRecords(nextRecords)
        setRules(nextRules)
        const defaultStudentId = nextOverview.students[0]?.studentId || ''
        setSelectedStudentId((current) => current || defaultStudentId)
        setForm((current) => ({
          ...current,
          studentId: current.studentId || defaultStudentId,
        }))
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setPageError(getPerformanceErrorMessage(error, 'Could not load performance analytics.'))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [fetchPageData])

  useEffect(() => {
    if (!selectedStudentId) return
    const controller = new AbortController()
    fetchStudentAnalytics(selectedStudentId, controller.signal)
      .then((analytics) => {
        setStudentAnalytics(analytics)
        setLoadedStudentId(selectedStudentId)
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setFormError(getPerformanceErrorMessage(error, 'Could not load the selected student details.'))
          setLoadedStudentId(selectedStudentId)
        }
      })
    return () => controller.abort()
  }, [selectedStudentId])

  const summary = overview?.summary
  const hasStudents = (overview?.students.length ?? 0) > 0
  const detailLoading = Boolean(selectedStudentId) && loadedStudentId !== selectedStudentId
  const selectedAnalytics = studentAnalytics?.student.studentId === selectedStudentId
    ? studentAnalytics
    : null
  const chartDistribution = useMemo(
    () => overview?.distribution.filter((entry) => entry.count > 0) ?? [],
    [overview],
  )

  async function refreshAfterMutation(studentId: string) {
    const nextData = await fetchPageData()
    setOverview(nextData.overview)
    setRecords(nextData.records)
    setRules(nextData.rules)
    setSelectedStudentId((current) => current || nextData.overview.students[0]?.studentId || '')
    if (studentId) {
      const analytics = await fetchStudentAnalytics(studentId)
      setStudentAnalytics(analytics)
    }
  }

  async function submitPerformance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSuccessMessage('')
    setFormError('')
    const errors = validateForm(form, rules)
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return

    setSaving(true)
    try {
      const input = toInput(form)
      const studentId = input.studentId
      if (editingId === null) {
        await createPerformanceRecord(input)
        setSuccessMessage('Performance record saved.')
      } else {
        await updatePerformanceRecord(editingId, input)
        setSuccessMessage('Performance record updated.')
      }
      setEditingId(null)
      setForm({ ...emptyForm, studentId, assessmentDate: today })
      setFormErrors({})
      await refreshAfterMutation(studentId)
    } catch (error) {
      setFormError(getPerformanceErrorMessage(error, 'Could not save this performance record.'))
    } finally {
      setSaving(false)
    }
  }

  function startEditing(record: PerformanceRecord) {
    setEditingId(record.id)
    setForm(recordToForm(record))
    setSelectedStudentId(record.studentId)
    setFormErrors({})
    setFormError('')
    setSuccessMessage('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelEditing() {
    setEditingId(null)
    setForm({
      ...emptyForm,
      studentId: selectedStudentId || overview?.students[0]?.studentId || '',
    })
    setFormErrors({})
    setFormError('')
  }

  async function removeRecord(record: PerformanceRecord) {
    if (!window.confirm(`Delete the ${record.subject} assessment for ${record.fullName}?`)) return
    setDeletingId(record.id)
    setFormError('')
    setSuccessMessage('')
    try {
      await deletePerformanceRecord(record.id)
      if (editingId === record.id) cancelEditing()
      setSuccessMessage('Performance record deleted.')
      await refreshAfterMutation(record.studentId)
    } catch (error) {
      setFormError(getPerformanceErrorMessage(error, 'Could not delete this performance record.'))
    } finally {
      setDeletingId(null)
    }
  }

  if (loading) {
    return (
      <div className="performance-loading" role="status">
        <LoaderCircle size={20} className="performance-spinner" />
        Loading performance analytics…
      </div>
    )
  }

  if (pageError && !overview) {
    return (
      <div className="performance-page">
        <div className="performance-alert performance-alert-error" role="alert">
          <AlertCircle size={18} />
          <span>{pageError}</span>
          <button type="button" className="performance-button performance-button-secondary" onClick={() => window.location.reload()}>
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="performance-page">
      <div className="performance-welcome">
        <div>
          <div className="performance-eyebrow"><span /> STUDENT SUCCESS · ANALYTICS</div>
          <h1>Performance Analytics</h1>
          <p>Understand academic progress using recorded marks and attendance.</p>
        </div>
        <span className="performance-demo-label"><Sparkles size={14} /> Rule-based demo insights</span>
      </div>

      <div className="performance-demo-notice">
        <ShieldAlert size={18} />
        <p><strong>Demo rules, not official criteria.</strong> Grades and predictions use configurable sample thresholds and are not scientifically validated. No student or attendance data is generated.</p>
      </div>

      {pageError && (
        <div className="performance-alert performance-alert-error" role="alert">
          <AlertCircle size={17} />{pageError}
        </div>
      )}
      {successMessage && (
        <div className="performance-alert performance-alert-success" role="status">
          <CheckCircle2 size={17} />{successMessage}
        </div>
      )}
      {formError && (
        <div className="performance-alert performance-alert-error" role="alert">
          <AlertCircle size={17} />{formError}
        </div>
      )}

      <div className="performance-summary-grid">
        <SummaryCard title="Students Analyzed" value={String(summary?.totalStudentsAnalyzed ?? 0)} caption="With stored academic records" icon={Users} color="purple" />
        <SummaryCard title="Average Academic Score" value={percentage(summary?.averageAcademicScore)} caption={`${summary?.assessmentCount ?? 0} recorded assessments`} icon={BarChart3} color="blue" />
        <SummaryCard title="Attendance" value={percentage(summary?.attendancePercentage)} caption={`${summary?.attendanceDaysAnalyzed ?? 0} recorded days · Late counts as attended`} icon={Activity} color="green" />
        <SummaryCard title="At Academic Risk" value={String(summary?.studentsAtAcademicRisk ?? 0)} caption="Based on current demo rules" icon={ShieldAlert} color="rose" />
        <SummaryCard title="Excellent Performers" value={String(summary?.excellentPerformers ?? 0)} caption="Based on current demo rules" icon={Award} color="amber" />
        <SummaryCard title="Improvement Rate" value={percentage(summary?.performanceImprovementRate)} caption={`${summary?.studentsComparedForImprovement ?? 0} students with 2+ assessed semesters`} icon={Target} color="teal" />
      </div>

      <div className="performance-chart-grid">
        <Panel title="Semester-wise trends" description="Average normalized scores by recorded academic year and semester." icon={Activity}>
          {overview?.semesterTrends.length ? (
            <div className="performance-chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={overview.semesterTrends} margin={{ top: 12, right: 12, left: -18, bottom: 4 }}>
                  <CartesianGrid stroke="#f0eef6" strokeDasharray="4 4" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#9996a9', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#9996a9', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(value) => [`${Number(value).toFixed(1)}%`, 'Average score']} />
                  <Line type="monotone" dataKey="averagePercentage" stroke="#6b5ce7" strokeWidth={3} dot={{ r: 4, fill: '#6b5ce7' }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : <EmptyChart>No assessment history is available yet.</EmptyChart>}
        </Panel>

        <Panel title="Performance distribution" description="Students grouped by explainable demo classifications." icon={BarChart3}>
          {chartDistribution.length ? (
            <div className="performance-chart performance-chart-donut">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={chartDistribution} dataKey="count" nameKey="classification" innerRadius={56} outerRadius={88} paddingAngle={3}>
                    {chartDistribution.map((entry) => {
                      const colorIndex = overview?.distribution.findIndex((item) => item.classification === entry.classification) ?? 0
                      return <Cell key={entry.classification} fill={distributionColors[colorIndex]} />
                    })}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : <EmptyChart>No students have performance classifications.</EmptyChart>}
          {chartDistribution.length > 0 && (
            <div className="performance-legend">
              {chartDistribution.map((item) => <span key={item.classification}><i style={{ backgroundColor: distributionColors[overview?.distribution.findIndex((entry) => entry.classification === item.classification) ?? 0] }} />{item.classification}<b>{item.count}</b></span>)}
            </div>
          )}
        </Panel>

        <Panel title="Subject averages" description="Average percentage across recorded assessments per subject." icon={BookOpenCheck}>
          {overview?.subjectAverages.length ? (
            <div className="performance-chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overview.subjectAverages} margin={{ top: 10, right: 10, left: -18, bottom: 4 }}>
                  <CartesianGrid stroke="#f0eef6" strokeDasharray="4 4" vertical={false} />
                  <XAxis dataKey="subject" tick={{ fill: '#9996a9', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#9996a9', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(value) => [`${Number(value).toFixed(1)}%`, 'Average score']} />
                  <Bar dataKey="averagePercentage" fill="#6b5ce7" radius={[5, 5, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <EmptyChart>No subject averages to display.</EmptyChart>}
        </Panel>

        <Panel title="Attendance vs academic performance" description="Each point represents one student with recorded attendance." icon={Target}>
          {overview?.attendanceVsPerformance.length ? (
            <div className="performance-chart">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 12, right: 16, left: -10, bottom: 4 }}>
                  <CartesianGrid stroke="#f0eef6" strokeDasharray="4 4" />
                  <XAxis type="number" dataKey="attendancePercentage" name="Attendance" unit="%" domain={[0, 100]} tick={{ fill: '#9996a9', fontSize: 10 }} />
                  <YAxis type="number" dataKey="averageScore" name="Average score" unit="%" domain={[0, 100]} tick={{ fill: '#9996a9', fontSize: 10 }} />
                  <ZAxis range={[50, 130]} />
                  <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                  <Scatter data={overview.attendanceVsPerformance} fill="#36a77a" />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          ) : <EmptyChart>No students have both marks and attendance records.</EmptyChart>}
        </Panel>
      </div>

      <div className="performance-insights-grid">
        <Panel title="Top-performing students" description="Ranked by average score across recorded assessments." icon={Award}>
          {overview?.topPerformers.length ? (
            <div className="performance-list">
              {overview.topPerformers.map((student, index) => (
                <button className="performance-list-row" type="button" key={student.studentId} onClick={() => setSelectedStudentId(student.studentId)}>
                  <span className="performance-rank">{index + 1}</span>
                  <span className="performance-list-person"><strong>{student.fullName}</strong><small>{student.studentId} · {student.department}</small></span>
                  <span className="performance-list-score">{percentage(student.averageScore)}</span>
                </button>
              ))}
            </div>
          ) : <EmptyChart>No recorded assessments to rank.</EmptyChart>}
        </Panel>
        <Panel title="Students needing academic support" description="Demo rule flags with factors derived from marks and attendance." icon={ShieldAlert}>
          {overview?.studentsNeedingSupport.length ? (
            <div className="performance-list">
              {overview.studentsNeedingSupport.map((student) => (
                <button className="performance-list-row performance-support-row" type="button" key={student.studentId} onClick={() => setSelectedStudentId(student.studentId)}>
                  <span className="performance-list-person"><strong>{student.fullName}</strong><small>{student.studentId} · {percentage(student.attendancePercentage)} attendance</small></span>
                  <ClassificationBadge value={student.classification} />
                </button>
              ))}
            </div>
          ) : <EmptyChart>No students are currently flagged by the demo rules.</EmptyChart>}
        </Panel>
      </div>

      <div className="performance-work-grid">
        <Panel title={editingId === null ? 'Record academic performance' : 'Edit performance record'} description="Totals and grades are calculated by the server using configured demo rules." icon={ClipboardList} className="performance-form-panel">
          {rules && (
            <div className="performance-rule-note">
              <Sparkles size={14} />
              Demo grading: {rules.componentMaximums.internalAssessment} + {rules.componentMaximums.assignment} + {rules.componentMaximums.examination} marks. Grade thresholds are configurable.
            </div>
          )}
          {!hasStudents && (
            <div className="performance-empty-state">
              <Users size={20} />
              <p>No registered students yet. Add a student in Student Management before recording assessment results.</p>
            </div>
          )}
          <form className="performance-form" onSubmit={submitPerformance} noValidate>
            <Field label="Student ID" name="studentId" error={formErrors.studentId}>
              <select id="performance-studentId" value={form.studentId} onChange={(event) => setForm({ ...form, studentId: event.target.value })} disabled={!hasStudents || saving}>
                <option value="">Select a student</option>
                {overview?.students.map((student) => <option value={student.studentId} key={student.id}>{student.studentId} · {student.fullName}</option>)}
              </select>
            </Field>
            <Field label="Subject" name="subject" error={formErrors.subject}>
              <input id="performance-subject" value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} maxLength={120} placeholder="e.g. Mathematics" disabled={!hasStudents || saving} />
            </Field>
            <Field label="Semester" name="semester" error={formErrors.semester}>
              <input id="performance-semester" type="number" min={1} max={12} step={1} value={form.semester} onChange={(event) => setForm({ ...form, semester: event.target.value })} placeholder="1–12" disabled={!hasStudents || saving} />
            </Field>
            <Field label={`Internal assessment (max ${rules?.componentMaximums.internalAssessment ?? '—'})`} name="internalAssessmentMarks" error={formErrors.internalAssessmentMarks}>
              <input id="performance-internalAssessmentMarks" type="number" min={0} max={rules?.componentMaximums.internalAssessment} step="0.01" value={form.internalAssessmentMarks} onChange={(event) => setForm({ ...form, internalAssessmentMarks: event.target.value })} disabled={!hasStudents || saving} />
            </Field>
            <Field label={`Assignments (max ${rules?.componentMaximums.assignment ?? '—'})`} name="assignmentMarks" error={formErrors.assignmentMarks}>
              <input id="performance-assignmentMarks" type="number" min={0} max={rules?.componentMaximums.assignment} step="0.01" value={form.assignmentMarks} onChange={(event) => setForm({ ...form, assignmentMarks: event.target.value })} disabled={!hasStudents || saving} />
            </Field>
            <Field label={`Examination (max ${rules?.componentMaximums.examination ?? '—'})`} name="examinationMarks" error={formErrors.examinationMarks}>
              <input id="performance-examinationMarks" type="number" min={0} max={rules?.componentMaximums.examination} step="0.01" value={form.examinationMarks} onChange={(event) => setForm({ ...form, examinationMarks: event.target.value })} disabled={!hasStudents || saving} />
            </Field>
            <Field label="Assessment date" name="assessmentDate" error={formErrors.assessmentDate}>
              <input id="performance-assessmentDate" type="date" max={today} value={form.assessmentDate} onChange={(event) => setForm({ ...form, assessmentDate: event.target.value })} disabled={!hasStudents || saving} />
            </Field>
            <div className="performance-form-actions">
              <button type="submit" className="performance-button performance-button-primary" disabled={!hasStudents || saving || !rules}>
                {saving ? <LoaderCircle size={15} className="performance-spinner" /> : <Save size={15} />}
                {editingId === null ? 'Save performance' : 'Update performance'}
              </button>
              {editingId !== null && <button type="button" className="performance-button performance-button-secondary" onClick={cancelEditing} disabled={saving}>Cancel</button>}
            </div>
          </form>
        </Panel>

        <Panel title="Student performance details" description="Academic history, attendance, explainable factors, and recommendations." icon={Users} className="performance-detail-panel">
          <label className="performance-select-label" htmlFor="performance-student-detail">Select student</label>
          <select id="performance-student-detail" value={selectedStudentId} onChange={(event) => setSelectedStudentId(event.target.value)} disabled={!hasStudents}>
            {!hasStudents && <option value="">No registered students</option>}
            {overview?.students.map((student) => <option value={student.studentId} key={student.id}>{student.fullName} · {student.studentId}</option>)}
          </select>
          {detailLoading ? (
            <div className="performance-inline-loading"><LoaderCircle size={16} className="performance-spinner" /> Loading student analytics…</div>
          ) : selectedAnalytics ? (
            <StudentDetail analytics={selectedAnalytics} />
          ) : (
            <EmptyChart>{hasStudents ? 'Choose a student to inspect their academic history.' : 'Student details will appear when students are registered.'}</EmptyChart>
          )}
        </Panel>
      </div>

      <Panel title="Performance records" description="Assessment records stored in the shared SQLite database." icon={ClipboardList} className="performance-records-panel">
        {records.length === 0 ? (
          <EmptyChart>No performance records yet. Existing registered students can be selected above to add the first assessment.</EmptyChart>
        ) : (
          <div className="performance-table-wrap">
            <table className="performance-table">
              <thead>
                <tr><th>Student</th><th>Subject</th><th>Year / Semester</th><th>Score</th><th>Grade</th><th>Assessment date</th><th><span className="visually-hidden">Actions</span></th></tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.id}>
                    <td><strong>{record.fullName}</strong><small>{record.studentId}</small></td>
                    <td>{record.subject}</td>
                    <td>{record.academicYear}<small>Semester {record.semester}</small></td>
                    <td>{record.totalMarks}/{record.totalPossible}<small>{percentage(record.scorePercentage)}</small></td>
                    <td><span className="performance-grade">{record.grade}</span></td>
                    <td>{formatDate(record.assessmentDate)}</td>
                    <td className="performance-row-actions">
                      <button type="button" onClick={() => startEditing(record)} aria-label={`Edit ${record.subject} record for ${record.fullName}`}>Edit</button>
                      <button type="button" className="performance-delete-button" onClick={() => void removeRecord(record)} disabled={deletingId === record.id} aria-label={`Delete ${record.subject} record for ${record.fullName}`}>
                        {deletingId === record.id ? <LoaderCircle size={14} className="performance-spinner" /> : <Trash2 size={14} />}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <p className="performance-footer-note"><ShieldAlert size={13} /> Predictions are explainable demo rules applied to actual saved marks and attendance only. {overview?.predictionRules.lateCountsAsAttended ? 'Late attendance counts as attended, consistent with Student Management.' : ''}</p>
    </div>
  )
}

function Field({
  label,
  name,
  error,
  children,
}: {
  label: string
  name: keyof PerformanceForm
  error?: string
  children: ReactNode
}) {
  const id = `performance-${name}`
  return (
    <div className={`performance-field${error ? ' performance-field-error' : ''}`}>
      <label htmlFor={id}>{label}<span aria-hidden="true"> *</span></label>
      {children}
      {error && <span className="performance-field-error-message">{error}</span>}
    </div>
  )
}

function EmptyChart({ children }: { children: ReactNode }) {
  return <div className="performance-empty-chart">{children}</div>
}

function StudentDetail({ analytics }: { analytics: StudentAnalytics }) {
  return (
    <div className="performance-student-detail">
      <div className="performance-detail-head">
        <div className="performance-detail-avatar">{analytics.student.fullName.slice(0, 1).toUpperCase()}</div>
        <div><strong>{analytics.student.fullName}</strong><small>{analytics.student.studentId} · {analytics.student.department}</small></div>
      </div>
      <div className="performance-detail-stats">
        <div><span>Average score</span><strong>{percentage(analytics.averageScore)}</strong></div>
        <div>
          <span>Attendance</span>
          <strong>{percentage(analytics.attendanceSummary.percentage)}</strong>
          <small>{analytics.attendanceSummary.attendedDays}/{analytics.attendanceSummary.totalDays} recorded days</small>
        </div>
      </div>
      {analytics.prediction && (
        <div className="performance-prediction">
          <div className="performance-prediction-title"><span>Rule-based demo classification</span><ClassificationBadge value={analytics.prediction.classification} /></div>
          <ul>{analytics.prediction.factors.map((factor) => <li key={factor}>{factor}</li>)}</ul>
        </div>
      )}
      {analytics.semesterTrends.length > 0 && (
        <div className="performance-detail-chart">
          <h3>Recorded performance trend</h3>
          <div className="performance-chart performance-chart-small">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics.semesterTrends} margin={{ top: 10, right: 8, left: -25, bottom: 0 }}>
                <CartesianGrid stroke="#f0eef6" strokeDasharray="4 4" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#9996a9', fontSize: 9 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: '#9996a9', fontSize: 9 }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(value) => [`${Number(value).toFixed(1)}%`, 'Average score']} />
                <Line type="monotone" dataKey="averagePercentage" stroke="#6b5ce7" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
      <div className="performance-subject-list">
        <h3>Subject-wise marks</h3>
        {analytics.subjectAverages.length ? (
          <ul>{analytics.subjectAverages.map((subject) => (
            <li key={subject.subject}>
              <span>{subject.subject}<small>{subject.assessmentCount} assessment{subject.assessmentCount === 1 ? '' : 's'}</small></span>
              <strong>{percentage(subject.averagePercentage)}</strong>
              <span className="performance-subject-bar"><i style={{ width: `${Math.min(100, Math.max(0, subject.averagePercentage))}%` }} /></span>
            </li>
          ))}</ul>
        ) : <p className="performance-muted">No subject marks recorded.</p>}
      </div>
      <div className="performance-insight-columns">
        <div><h3>Strengths</h3>{analytics.strengths.length ? <ul>{analytics.strengths.map((item) => <li key={item.subject}>{item.subject} · {percentage(item.averagePercentage)}</li>)}</ul> : <p className="performance-muted">No subject currently meets the demo strength threshold.</p>}</div>
        <div><h3>Areas to improve</h3>{analytics.weaknesses.length ? <ul>{analytics.weaknesses.map((item) => <li key={item.subject}>{item.subject} · {percentage(item.averagePercentage)}</li>)}</ul> : <p className="performance-muted">No recorded subject is below the demo threshold.</p>}</div>
      </div>
      <div className="performance-recommendations">
        <h3><Sparkles size={14} /> {analytics.recommendationLabel}</h3>
        <ul>{analytics.recommendations.map((recommendation) => <li key={recommendation}>{recommendation}</li>)}</ul>
      </div>
      <div className="performance-history">
        <h3>Recent academic history</h3>
        {analytics.academicHistory.length ? (
          <ul>{analytics.academicHistory.slice(0, 5).map((record) => <li key={record.id}><span>{record.subject} · Sem {record.semester}<small>{formatDate(record.assessmentDate)}</small></span><strong>{percentage(record.scorePercentage)} · {record.grade}</strong></li>)}</ul>
        ) : <p className="performance-muted">No assessments recorded for this student.</p>}
      </div>
    </div>
  )
}
