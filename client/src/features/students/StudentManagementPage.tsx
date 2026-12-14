import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import axios from 'axios'
import {
  AlertCircle,
  BookOpen,
  Building2,
  CalendarDays,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  Eye,
  GraduationCap,
  LoaderCircle,
  Mail,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  createStudent,
  deleteStudent,
  fetchStudent,
  fetchStudents,
  getStudentErrorMessage,
  recordAttendance,
  updateStudent,
  type AttendanceStatus,
  type Gender,
  type StudentDashboardSummary,
  type StudentInput,
  type StudentProfile,
  type StudentRecord,
  type StudentStatus,
} from '../../services/students'
import './StudentManagement.css'

type StudentFormValues = Omit<StudentInput, 'semester' | 'gender' | 'status'> & {
  semester: string
  gender: string
  status: string
}

type StudentFormErrors = Partial<Record<keyof StudentFormValues, string>>
type StudentDialog = { mode: 'create' } | { mode: 'edit'; student: StudentProfile }

const today = new Date().toISOString().slice(0, 10)
const genders: Gender[] = ['Female', 'Male', 'Non-binary', 'Other', 'Prefer not to say']
const attendanceStatuses: AttendanceStatus[] = ['Present', 'Absent', 'Late']
const academicYears = Array.from({ length: 6 }, (_, index) => {
  const start = new Date().getFullYear() - 2 + index
  return `${start}-${start + 1}`
})

const emptySummary: StudentDashboardSummary = {
  totalStudents: 0,
  departmentCount: 0,
  activeStudents: 0,
  attendanceDays: 0,
  averageAttendance: null,
}

const emptyForm: StudentFormValues = {
  studentId: '',
  fullName: '',
  email: '',
  phoneNumber: '',
  dateOfBirth: '',
  gender: '',
  department: '',
  course: '',
  academicYear: '',
  semester: '',
  enrollmentDate: today,
  status: 'active',
}

function isValidDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`)
  return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
}

function isGender(value: string): value is Gender {
  return genders.some((gender) => gender === value)
}

function isStudentStatus(value: string): value is StudentStatus {
  return value === 'active' || value === 'inactive'
}

function validateStudentForm(form: StudentFormValues): StudentFormErrors {
  const errors: StudentFormErrors = {}
  const requiredFields: Array<[keyof StudentFormValues, string]> = [
    ['studentId', 'Student ID'],
    ['fullName', 'Full Name'],
    ['email', 'Email'],
    ['phoneNumber', 'Phone Number'],
    ['dateOfBirth', 'Date of Birth'],
    ['gender', 'Gender'],
    ['department', 'Department'],
    ['course', 'Course'],
    ['academicYear', 'Academic Year'],
    ['semester', 'Semester'],
    ['enrollmentDate', 'Enrollment Date'],
  ]

  for (const [field, label] of requiredFields) {
    if (!form[field].trim()) errors[field] = `${label} is required.`
  }

  if (form.studentId.trim().length > 50) {
    errors.studentId = 'Student ID must be 50 characters or fewer.'
  }
  if (form.fullName.trim().length > 120) {
    errors.fullName = 'Full Name must be 120 characters or fewer.'
  }
  if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) {
    errors.email = 'Enter a valid email address.'
  }
  if (form.gender && !isGender(form.gender)) {
    errors.gender = 'Select a valid gender.'
  }
  if (form.phoneNumber) {
    const digits = form.phoneNumber.replace(/\D/g, '')
    if (!/^\+?[\d\s().-]+$/.test(form.phoneNumber) || digits.length < 7 || digits.length > 15) {
      errors.phoneNumber = 'Enter a valid phone number with 7 to 15 digits.'
    }
  }
  if (form.dateOfBirth) {
    if (!isValidDate(form.dateOfBirth)) {
      errors.dateOfBirth = 'Enter a valid date of birth.'
    } else if (form.dateOfBirth > today) {
      errors.dateOfBirth = 'Date of birth cannot be in the future.'
    }
  }
  if (form.department.trim().length > 120) {
    errors.department = 'Department must be 120 characters or fewer.'
  }
  if (form.course.trim().length > 120) {
    errors.course = 'Course must be 120 characters or fewer.'
  }
  if (form.academicYear && !/^\d{4}-\d{4}$/.test(form.academicYear)) {
    errors.academicYear = 'Use the academic year format YYYY-YYYY.'
  } else if (form.academicYear) {
    const [start, end] = form.academicYear.split('-').map(Number)
    if (end !== start + 1) errors.academicYear = 'Academic years must be consecutive.'
  }
  const semester = Number(form.semester)
  if (form.semester && (!Number.isInteger(semester) || semester < 1 || semester > 12)) {
    errors.semester = 'Semester must be a whole number from 1 to 12.'
  }
  if (form.enrollmentDate && !isValidDate(form.enrollmentDate)) {
    errors.enrollmentDate = 'Enter a valid enrollment date.'
  }

  return errors
}

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string
  label: string
  error?: string
  children: ReactNode
}) {
  return (
    <div className={`student-field${error ? ' student-field-error' : ''}`}>
      <label htmlFor={id}>{label}<span aria-hidden="true"> *</span></label>
      {children}
      {error && <span className="student-field-error-message" id={`${id}-error`}>{error}</span>}
    </div>
  )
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
    <article className="student-summary-card">
      <div className="student-summary-top">
        <span>{title}</span>
        <span className={`student-summary-icon ${color}`}><Icon size={17} /></span>
      </div>
      <strong className="student-summary-value">{value}</strong>
      <span className="student-summary-caption">{caption}</span>
    </article>
  )
}

function StatusBadge({ status }: { status: StudentStatus }) {
  const active = status === 'active'

  return (
    <span className={`student-status-badge ${active ? 'student-status-active' : 'student-status-inactive'}`}>
      <span />{active ? 'Active' : 'Inactive'}
    </span>
  )
}

function AttendanceBadge({ percentage }: { percentage: number | null }) {
  return (
    <span className={`student-attendance-value${percentage !== null && percentage < 75 ? ' student-attendance-low' : ''}`}>
      {percentage === null ? 'No records' : `${percentage.toFixed(1)}%`}
    </span>
  )
}

function StudentFormDialog({
  mode,
  student,
  saving,
  error,
  onClose,
  onSave,
}: {
  mode: 'create' | 'edit'
  student?: StudentProfile
  saving: boolean
  error: string
  onClose: () => void
  onSave: (form: StudentInput) => void
}) {
  const [form, setForm] = useState<StudentFormValues>(() => student
    ? {
        studentId: student.studentId,
        fullName: student.fullName,
        email: student.email,
        phoneNumber: student.phoneNumber,
        dateOfBirth: student.dateOfBirth,
        gender: student.gender,
        department: student.department,
        course: student.course,
        academicYear: student.academicYear,
        semester: String(student.semester),
        enrollmentDate: student.enrollmentDate,
        status: student.status,
      }
    : emptyForm)
  const [errors, setErrors] = useState<StudentFormErrors>({})
  const yearOptions = useMemo(
    () => [...new Set([...academicYears, ...(student ? [student.academicYear] : [])])].sort(),
    [student],
  )

  function updateField(field: keyof StudentFormValues, value: string) {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors = validateStudentForm(form)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0 || !isGender(form.gender) || !isStudentStatus(form.status)) return

    onSave({
      ...form,
      gender: form.gender,
      status: form.status,
      studentId: form.studentId.trim(),
      fullName: form.fullName.trim(),
      email: form.email.trim(),
      phoneNumber: form.phoneNumber.trim(),
      department: form.department.trim(),
      course: form.course.trim(),
      semester: Number(form.semester),
    })
  }

  return (
    <div className="student-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose()
    }}>
      <section className="student-modal student-form-modal" role="dialog" aria-modal="true" aria-labelledby="student-form-title">
        <div className="student-modal-heading">
          <div className="student-modal-title-icon"><GraduationCap size={19} /></div>
          <div>
            <h2 id="student-form-title">{mode === 'create' ? 'Register a student' : 'Edit student record'}</h2>
            <p>{mode === 'create' ? 'Add a student to the EduPath roster.' : `Update academic and contact details for ${student?.fullName}.`}</p>
          </div>
          <button type="button" className="student-icon-button" onClick={onClose} disabled={saving} aria-label="Close student form"><X size={18} /></button>
        </div>

        {error && <div className="student-form-alert" role="alert"><AlertCircle size={16} />{error}</div>}

        <form className="student-form" onSubmit={handleSubmit} noValidate>
          <div className="student-form-grid">
            <Field id="studentId" label="Student ID" error={errors.studentId}>
              <input id="studentId" maxLength={50} value={form.studentId} onChange={(event) => updateField('studentId', event.target.value)} aria-invalid={Boolean(errors.studentId)} aria-describedby={errors.studentId ? 'studentId-error' : undefined} placeholder="e.g. STU-2026-001" required />
            </Field>
            <Field id="fullName" label="Full Name" error={errors.fullName}>
              <input id="fullName" autoComplete="name" maxLength={120} value={form.fullName} onChange={(event) => updateField('fullName', event.target.value)} aria-invalid={Boolean(errors.fullName)} aria-describedby={errors.fullName ? 'fullName-error' : undefined} placeholder="Student's full name" required />
            </Field>
            <Field id="studentEmail" label="Email" error={errors.email}>
              <input id="studentEmail" type="email" autoComplete="email" maxLength={254} value={form.email} onChange={(event) => updateField('email', event.target.value)} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'studentEmail-error' : undefined} placeholder="student@example.com" required />
            </Field>
            <Field id="studentPhone" label="Phone Number" error={errors.phoneNumber}>
              <input id="studentPhone" type="tel" autoComplete="tel" maxLength={30} value={form.phoneNumber} onChange={(event) => updateField('phoneNumber', event.target.value)} aria-invalid={Boolean(errors.phoneNumber)} aria-describedby={errors.phoneNumber ? 'studentPhone-error' : undefined} placeholder="+1 (555) 010-1234" required />
            </Field>
            <Field id="studentDob" label="Date of Birth" error={errors.dateOfBirth}>
              <input id="studentDob" type="date" autoComplete="bday" max={today} value={form.dateOfBirth} onChange={(event) => updateField('dateOfBirth', event.target.value)} aria-invalid={Boolean(errors.dateOfBirth)} aria-describedby={errors.dateOfBirth ? 'studentDob-error' : undefined} required />
            </Field>
            <Field id="studentGender" label="Gender" error={errors.gender}>
              <div className="student-select-wrap">
                <select id="studentGender" value={form.gender} onChange={(event) => updateField('gender', event.target.value)} aria-invalid={Boolean(errors.gender)} aria-describedby={errors.gender ? 'studentGender-error' : undefined} required>
                  <option value="">Select gender</option>
                  {genders.map((gender) => <option key={gender} value={gender}>{gender}</option>)}
                </select>
                <ChevronDown size={15} />
              </div>
            </Field>
            <Field id="studentDepartment" label="Department" error={errors.department}>
              <input id="studentDepartment" maxLength={120} value={form.department} onChange={(event) => updateField('department', event.target.value)} aria-invalid={Boolean(errors.department)} aria-describedby={errors.department ? 'studentDepartment-error' : undefined} placeholder="e.g. Computer Science" required />
            </Field>
            <Field id="studentCourse" label="Course" error={errors.course}>
              <input id="studentCourse" maxLength={120} value={form.course} onChange={(event) => updateField('course', event.target.value)} aria-invalid={Boolean(errors.course)} aria-describedby={errors.course ? 'studentCourse-error' : undefined} placeholder="e.g. B.Sc. Computer Science" required />
            </Field>
            <Field id="studentAcademicYear" label="Academic Year" error={errors.academicYear}>
              <div className="student-select-wrap">
                <select id="studentAcademicYear" value={form.academicYear} onChange={(event) => updateField('academicYear', event.target.value)} aria-invalid={Boolean(errors.academicYear)} aria-describedby={errors.academicYear ? 'studentAcademicYear-error' : undefined} required>
                  <option value="">Select academic year</option>
                  {yearOptions.map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
                <ChevronDown size={15} />
              </div>
            </Field>
            <Field id="studentSemester" label="Semester" error={errors.semester}>
              <div className="student-select-wrap">
                <select id="studentSemester" value={form.semester} onChange={(event) => updateField('semester', event.target.value)} aria-invalid={Boolean(errors.semester)} aria-describedby={errors.semester ? 'studentSemester-error' : undefined} required>
                  <option value="">Select semester</option>
                  {Array.from({ length: 12 }, (_, index) => String(index + 1)).map((semester) => <option key={semester} value={semester}>Semester {semester}</option>)}
                </select>
                <ChevronDown size={15} />
              </div>
            </Field>
            <Field id="studentEnrollmentDate" label="Enrollment Date" error={errors.enrollmentDate}>
              <input id="studentEnrollmentDate" type="date" value={form.enrollmentDate} onChange={(event) => updateField('enrollmentDate', event.target.value)} aria-invalid={Boolean(errors.enrollmentDate)} aria-describedby={errors.enrollmentDate ? 'studentEnrollmentDate-error' : undefined} required />
            </Field>
            {mode === 'edit' && (
              <Field id="studentStatus" label="Enrollment Status">
                <div className="student-select-wrap">
                  <select id="studentStatus" value={form.status} onChange={(event) => updateField('status', event.target.value)}>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                  <ChevronDown size={15} />
                </div>
              </Field>
            )}
          </div>
          <div className="student-form-footer">
            <span><ShieldCheck size={14} /> Contact details appear only in an individual student profile.</span>
            <div>
              <button type="button" className="student-cancel-button" onClick={onClose} disabled={saving}>Cancel</button>
              <button type="submit" className="student-primary-button" disabled={saving}>
                {saving ? <LoaderCircle className="student-spinner" size={15} /> : mode === 'create' ? <Plus size={15} /> : <CheckCircle2 size={15} />}
                {saving ? 'Saving…' : mode === 'create' ? 'Register Student' : 'Save Changes'}
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  )
}

function StudentProfileDialog({
  student: initialStudent,
  onClose,
  onEdit,
  onDelete,
  onAttendanceUpdated,
}: {
  student: StudentProfile
  onClose: () => void
  onEdit: (student: StudentProfile) => void
  onDelete: (student: StudentRecord) => void
  onAttendanceUpdated: () => Promise<void>
}) {
  const [student, setStudent] = useState(initialStudent)
  const [attendanceDate, setAttendanceDate] = useState(today)
  const [attendanceStatus, setAttendanceStatus] = useState<AttendanceStatus>('Present')
  const [savingAttendance, setSavingAttendance] = useState(false)
  const [attendanceError, setAttendanceError] = useState('')
  const [attendanceMessage, setAttendanceMessage] = useState('')

  async function submitAttendance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAttendanceError('')
    setAttendanceMessage('')
    if (!isValidDate(attendanceDate) || attendanceDate > today) {
      setAttendanceError('Choose a valid attendance date that is not in the future.')
      return
    }

    setSavingAttendance(true)
    try {
      const response = await recordAttendance(student.id, {
        date: attendanceDate,
        status: attendanceStatus,
      })
      const nextRecords = [
        response.attendanceRecord,
        ...student.attendanceRecords.filter((record) => record.date !== response.attendanceRecord.date),
      ].sort((left, right) => right.date.localeCompare(left.date))
      setStudent((current) => ({
        ...current,
        attendanceRecords: nextRecords,
        attendanceDays: response.attendanceSummary.totalDays,
        attendedDays: response.attendanceSummary.attendedDays,
        attendancePercentage: response.attendanceSummary.percentage,
        attendanceSummary: response.attendanceSummary,
      }))
      setAttendanceMessage(response.wasUpdated
        ? `Attendance for ${formatDate(attendanceDate)} was updated.`
        : `Attendance for ${formatDate(attendanceDate)} was recorded.`)
      await onAttendanceUpdated()
    } catch (error) {
      setAttendanceError(getStudentErrorMessage(error, 'Could not save attendance. Please try again.'))
    } finally {
      setSavingAttendance(false)
    }
  }

  const summary = student.attendanceSummary

  return (
    <div className="student-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="student-modal student-profile-modal" role="dialog" aria-modal="true" aria-labelledby="student-profile-title">
        <div className="student-profile-heading">
          <div className="student-profile-avatar">{student.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</div>
          <div className="student-profile-title">
            <div className="student-profile-id">{student.studentId}</div>
            <h2 id="student-profile-title">{student.fullName}</h2>
            <span>{student.course} · {student.department}</span>
          </div>
          <StatusBadge status={student.status} />
          <button type="button" className="student-icon-button" onClick={onClose} aria-label="Close student profile"><X size={18} /></button>
        </div>

        <div className="student-profile-actions">
          <button type="button" className="student-secondary-button" onClick={() => onEdit(student)}><Pencil size={14} /> Edit profile</button>
          <button type="button" className="student-danger-quiet-button" onClick={() => onDelete(student)}><Trash2 size={14} /> Delete student</button>
        </div>

        <div className="student-profile-content">
          <section className="profile-section">
            <h3>Personal details</h3>
            <div className="profile-details-grid">
              <ProfileDetail icon={Mail} label="Email" value={student.email} />
              <ProfileDetail icon={Phone} label="Phone" value={student.phoneNumber} />
              <ProfileDetail icon={CalendarDays} label="Date of birth" value={formatDate(student.dateOfBirth)} />
              <ProfileDetail icon={Users} label="Gender" value={student.gender} />
            </div>
          </section>

          <section className="profile-section">
            <h3>Academic information</h3>
            <div className="profile-academic-grid">
              <ProfileDetail icon={Building2} label="Department" value={student.department} />
              <ProfileDetail icon={BookOpen} label="Course" value={student.course} />
              <ProfileDetail icon={CalendarDays} label="Academic year" value={student.academicYear} />
              <ProfileDetail icon={GraduationCap} label="Semester" value={`Semester ${student.semester}`} />
              <ProfileDetail icon={CalendarCheck} label="Enrollment date" value={formatDate(student.enrollmentDate)} />
            </div>
          </section>

          <section className="profile-section attendance-profile-section">
            <div className="attendance-profile-heading">
              <div><h3>Attendance</h3><p>Present and Late count as attended days.</p></div>
              <div className="attendance-profile-rate">
                <strong>{summary.percentage === null ? '—' : `${summary.percentage.toFixed(1)}%`}</strong>
                <span>{summary.attendedDays} of {summary.totalDays} recorded days</span>
              </div>
            </div>
            <div className="attendance-breakdown">
              <span><i className="attendance-dot attendance-dot-present" /> Present <strong>{summary.presentDays}</strong></span>
              <span><i className="attendance-dot attendance-dot-late" /> Late <strong>{summary.lateDays}</strong></span>
              <span><i className="attendance-dot attendance-dot-absent" /> Absent <strong>{summary.absentDays}</strong></span>
            </div>
            <form className="attendance-entry-form" onSubmit={submitAttendance}>
              <label>
                <span>Attendance date</span>
                <input type="date" value={attendanceDate} max={today} onChange={(event) => setAttendanceDate(event.target.value)} required />
              </label>
              <label>
                <span>Status</span>
                <select value={attendanceStatus} onChange={(event) => setAttendanceStatus(event.target.value as AttendanceStatus)}>
                  {attendanceStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
                </select>
              </label>
              <button type="submit" className="student-primary-button" disabled={savingAttendance}>
                {savingAttendance ? <LoaderCircle className="student-spinner" size={14} /> : <CalendarCheck size={14} />}
                {savingAttendance ? 'Saving…' : 'Record attendance'}
              </button>
            </form>
            <p className="attendance-upsert-note">Recording another status for the same date updates that date’s record.</p>
            {attendanceError && <div className="student-inline-error" role="alert"><AlertCircle size={14} />{attendanceError}</div>}
            {attendanceMessage && <div className="student-inline-success" role="status"><CheckCircle2 size={14} />{attendanceMessage}</div>}

            <div className="attendance-records">
              <div className="attendance-records-heading"><strong>Recent attendance</strong><span>{student.attendanceRecords.length} records</span></div>
              {student.attendanceRecords.length === 0 ? (
                <div className="attendance-empty">No attendance recorded for this student yet.</div>
              ) : (
                <div className="attendance-record-list">
                  {student.attendanceRecords.slice(0, 8).map((record) => (
                    <div className="attendance-record-row" key={record.id}>
                      <span><CalendarDays size={13} />{formatDate(record.date)}</span>
                      <AttendanceStatusBadge status={record.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </section>
    </div>
  )
}

function ProfileDetail({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="profile-detail">
      <span className="profile-detail-icon"><Icon size={14} /></span>
      <div><span>{label}</span><strong>{value}</strong></div>
    </div>
  )
}

function AttendanceStatusBadge({ status }: { status: AttendanceStatus }) {
  return <span className={`attendance-status attendance-status-${status.toLowerCase()}`}>{status}</span>
}

function DeleteStudentDialog({
  student,
  deleting,
  error,
  onClose,
  onConfirm,
}: {
  student: StudentRecord
  deleting: boolean
  error: string
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <div className="student-modal-backdrop">
      <section className="student-modal student-delete-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-student-title">
        <div className="delete-student-icon"><Trash2 size={20} /></div>
        <h2 id="delete-student-title">Delete student record?</h2>
        <p>Delete <strong>{student.fullName}</strong> ({student.studentId})? This also permanently removes their attendance records.</p>
        {error && <div className="student-form-alert" role="alert"><AlertCircle size={15} />{error}</div>}
        <div className="student-delete-actions">
          <button type="button" className="student-cancel-button" onClick={onClose} disabled={deleting}>Cancel</button>
          <button type="button" className="student-delete-confirm-button" onClick={onConfirm} disabled={deleting}>
            {deleting ? <LoaderCircle className="student-spinner" size={15} /> : <Trash2 size={15} />}
            {deleting ? 'Deleting…' : 'Delete student'}
          </button>
        </div>
      </section>
    </div>
  )
}

export default function StudentManagementPage() {
  const [students, setStudents] = useState<StudentRecord[]>([])
  const [summary, setSummary] = useState<StudentDashboardSummary>(emptySummary)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('all')
  const [courseFilter, setCourseFilter] = useState('all')
  const [yearFilter, setYearFilter] = useState('all')
  const [formDialog, setFormDialog] = useState<StudentDialog | null>(null)
  const [formSaving, setFormSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [profileOpen, setProfileOpen] = useState(false)
  const [profile, setProfile] = useState<StudentProfile | null>(null)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [loadingStudentId, setLoadingStudentId] = useState<number | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<StudentRecord | null>(null)
  const [deleteError, setDeleteError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')
  const profileRequest = useRef(0)

  const loadStudents = useCallback((signal?: AbortSignal) => fetchStudents(signal), [])

  useEffect(() => {
    const controller = new AbortController()
    void loadStudents(controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return
        setStudents(response.students)
        setSummary(response.summary)
      })
      .catch((error: unknown) => {
        if (!axios.isCancel(error) && !controller.signal.aborted) {
          setLoadError(getStudentErrorMessage(error, 'Could not load student records.'))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [loadStudents])

  const refreshStudents = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const response = await loadStudents()
      setStudents(response.students)
      setSummary(response.summary)
    } catch (error) {
      setLoadError(getStudentErrorMessage(error, 'Could not load student records.'))
    } finally {
      setLoading(false)
    }
  }, [loadStudents])

  const departments = useMemo(() => [...new Set(students.map((student) => student.department))].sort(), [students])
  const courses = useMemo(() => [...new Set(students.map((student) => student.course))].sort(), [students])
  const years = useMemo(() => [...new Set(students.map((student) => student.academicYear))].sort(), [students])
  const filteredStudents = useMemo(() => {
    const query = search.trim().toLowerCase()
    return students.filter((student) => {
      const matchesSearch = !query ||
        student.fullName.toLowerCase().includes(query) ||
        student.studentId.toLowerCase().includes(query)
      return matchesSearch &&
        (departmentFilter === 'all' || student.department === departmentFilter) &&
        (courseFilter === 'all' || student.course === courseFilter) &&
        (yearFilter === 'all' || student.academicYear === yearFilter)
    })
  }, [courseFilter, departmentFilter, search, students, yearFilter])

  function openCreateDialog() {
    setFormError('')
    setFormDialog({ mode: 'create' })
  }

  async function openProfile(studentId: number) {
    const requestId = ++profileRequest.current
    setProfileOpen(true)
    setProfile(null)
    setProfileError('')
    setProfileLoading(true)
    try {
      const student = await fetchStudent(studentId)
      if (requestId === profileRequest.current) setProfile(student)
    } catch (error) {
      if (requestId === profileRequest.current) {
        setProfileError(getStudentErrorMessage(error, 'Could not load this student profile.'))
      }
    } finally {
      if (requestId === profileRequest.current) setProfileLoading(false)
    }
  }

  async function openEditDialog(studentId: number) {
    setLoadingStudentId(studentId)
    setLoadError('')
    try {
      const student = await fetchStudent(studentId)
      setFormError('')
      setFormDialog({ mode: 'edit', student })
    } catch (error) {
      setLoadError(getStudentErrorMessage(error, 'Could not load the student for editing.'))
    } finally {
      setLoadingStudentId(null)
    }
  }

  function closeProfile() {
    profileRequest.current += 1
    setProfileOpen(false)
    setProfile(null)
    setProfileError('')
  }

  function beginEdit(student: StudentProfile) {
    closeProfile()
    setFormError('')
    setFormDialog({ mode: 'edit', student })
  }

  function beginDelete(student: StudentRecord) {
    closeProfile()
    setDeleteTarget(student)
    setDeleteError('')
  }

  async function saveStudent(input: StudentInput) {
    if (!formDialog) return
    setFormSaving(true)
    setFormError('')
    try {
      if (formDialog.mode === 'create') {
        await createStudent(input)
        setSuccessMessage('Student registered successfully.')
      } else {
        await updateStudent(formDialog.student.id, input)
        setSuccessMessage('Student record updated successfully.')
      }
      setFormDialog(null)
      await refreshStudents()
    } catch (error) {
      setFormError(getStudentErrorMessage(error, 'Could not save the student record.'))
    } finally {
      setFormSaving(false)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    setDeleteError('')
    try {
      await deleteStudent(deleteTarget.id)
      setSuccessMessage(`${deleteTarget.fullName} was deleted.`)
      setDeleteTarget(null)
      await refreshStudents()
    } catch (error) {
      setDeleteError(getStudentErrorMessage(error, 'Could not delete the student record.'))
    } finally {
      setDeleting(false)
    }
  }

  async function handleAttendanceUpdated() {
    setSuccessMessage('Attendance saved. Attendance rates have been recalculated.')
    await refreshStudents()
  }

  return (
    <div className="students-page">
      <header className="students-page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-dot" /> STUDENT WORKSPACE</div>
          <h1>Student Management<span className="heading-period">.</span></h1>
          <p>Keep student records, academic details, and attendance in one place.</p>
        </div>
        <button type="button" className="student-primary-button students-add-button" onClick={openCreateDialog}>
          <Plus size={16} /> Register Student
        </button>
      </header>

      {successMessage && (
        <div className="students-success-banner" role="status">
          <CheckCircle2 size={16} /><span>{successMessage}</span>
          <button type="button" onClick={() => setSuccessMessage('')} aria-label="Dismiss success message"><X size={15} /></button>
        </div>
      )}
      {loadError && (
        <div className="students-error-banner" role="alert">
          <AlertCircle size={16} /><span>{loadError}</span>
          <button type="button" onClick={() => void refreshStudents()}>Try again</button>
        </div>
      )}

      <section className="student-summary-grid" aria-label="Student management summary">
        <SummaryCard title="Total Students" value={String(summary.totalStudents)} caption="Registered records" icon={Users} color="student-icon-purple" />
        <SummaryCard title="Departments" value={String(summary.departmentCount)} caption="Across the roster" icon={Building2} color="student-icon-blue" />
        <SummaryCard title="Active Students" value={String(summary.activeStudents)} caption="Currently marked active" icon={UserCheck} color="student-icon-green" />
        <SummaryCard
          title="Average Attendance"
          value={summary.averageAttendance === null ? '—' : `${summary.averageAttendance.toFixed(1)}%`}
          caption={summary.attendanceDays === 0 ? 'No attendance recorded' : `Across ${summary.attendanceDays} recorded days`}
          icon={CalendarCheck}
          color="student-icon-orange"
        />
      </section>

      <section className="student-roster-card">
        <div className="student-roster-heading">
          <div>
            <div className="student-roster-title"><h2>Student roster</h2><span>{students.length}</span></div>
            <p>Search by student name or ID · contact details stay private in the roster</p>
          </div>
          <button type="button" className="student-refresh-button" onClick={() => void refreshStudents()} disabled={loading} aria-label="Refresh student records">
            <RefreshCw size={15} className={loading ? 'student-spinner' : ''} /> Refresh
          </button>
        </div>

        <div className="student-roster-filters">
          <label className="student-search">
            <Search size={16} />
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or student ID" aria-label="Search by student name or ID" />
          </label>
          <FilterSelect label="Department" value={departmentFilter} options={departments} onChange={setDepartmentFilter} />
          <FilterSelect label="Course" value={courseFilter} options={courses} onChange={setCourseFilter} />
          <FilterSelect label="Academic year" value={yearFilter} options={years} onChange={setYearFilter} />
        </div>

        {loading && students.length === 0 ? (
          <div className="students-state"><LoaderCircle size={19} className="student-spinner" /><span>Loading student records…</span></div>
        ) : loadError && students.length === 0 ? null : students.length === 0 ? (
          <div className="students-state students-empty">
            <div><Users size={20} /></div>
            <strong>No students registered</strong>
            <span>Register a student to build your roster. Student records come from the connected database.</span>
            <button type="button" className="student-secondary-button" onClick={openCreateDialog}><Plus size={14} /> Register first student</button>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="students-state students-empty">
            <div><Search size={19} /></div>
            <strong>No matching students</strong>
            <span>Try changing your search or filters.</span>
          </div>
        ) : (
          <div className="students-table-scroll">
            <table className="students-table">
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">Department</th>
                  <th scope="col">Course</th>
                  <th scope="col">Academic year</th>
                  <th scope="col">Semester</th>
                  <th scope="col">Attendance</th>
                  <th scope="col">Status</th>
                  <th scope="col" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((student) => (
                  <tr key={student.id}>
                    <td>
                      <button type="button" className="student-name-link" onClick={() => void openProfile(student.id)}>
                        <span className="student-row-avatar">{student.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span>
                        <span><strong>{student.fullName}</strong><small>{student.studentId}</small></span>
                      </button>
                    </td>
                    <td>{student.department}</td>
                    <td>{student.course}</td>
                    <td>{student.academicYear}</td>
                    <td>Semester {student.semester}</td>
                    <td><AttendanceBadge percentage={student.attendancePercentage} /></td>
                    <td><StatusBadge status={student.status} /></td>
                    <td>
                      <div className="student-row-actions">
                        <button type="button" className="student-row-action" aria-label={`View ${student.fullName} profile`} onClick={() => void openProfile(student.id)}><Eye size={14} /></button>
                        <button type="button" className="student-row-action" aria-label={`Edit ${student.fullName}`} onClick={() => void openEditDialog(student.id)} disabled={loadingStudentId === student.id}>
                          {loadingStudentId === student.id ? <LoaderCircle size={14} className="student-spinner" /> : <Pencil size={14} />}
                        </button>
                        <button type="button" className="student-row-action student-row-delete" aria-label={`Delete ${student.fullName}`} onClick={() => beginDelete(student)}><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="students-table-caption">
              Showing {filteredStudents.length} of {students.length} students. Attendance rate counts Present and Late as attended days.
            </div>
          </div>
        )}
      </section>

      {formDialog && (
        <StudentFormDialog
          key={`${formDialog.mode}-${formDialog.mode === 'edit' ? formDialog.student.id : 'new'}`}
          mode={formDialog.mode}
          student={formDialog.mode === 'edit' ? formDialog.student : undefined}
          saving={formSaving}
          error={formError}
          onClose={() => setFormDialog(null)}
          onSave={(form) => void saveStudent(form)}
        />
      )}

      {profileOpen && (
        <div className="student-profile-container">
          {profileLoading && <div className="student-modal-backdrop"><div className="student-modal-loading"><LoaderCircle className="student-spinner" size={22} />Loading student profile…</div></div>}
          {profileError && (
            <div className="student-modal-backdrop">
              <section className="student-modal student-profile-error" role="alertdialog" aria-modal="true">
                <AlertCircle size={22} /><strong>Could not load student profile</strong><p>{profileError}</p>
                <button type="button" className="student-secondary-button" onClick={closeProfile}>Close</button>
              </section>
            </div>
          )}
          {profile && !profileLoading && (
            <StudentProfileDialog
              key={profile.id}
              student={profile}
              onClose={closeProfile}
              onEdit={beginEdit}
              onDelete={beginDelete}
              onAttendanceUpdated={handleAttendanceUpdated}
            />
          )}
        </div>
      )}

      {deleteTarget && (
        <DeleteStudentDialog
          student={deleteTarget}
          deleting={deleting}
          error={deleteError}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => void confirmDelete()}
        />
      )}
    </div>
  )
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: string[]
  onChange: (value: string) => void
}) {
  const id = `student-filter-${label.toLowerCase().replace(/\s+/g, '-')}`

  return (
    <label className="student-filter-select" htmlFor={id}>
      <span>{label}</span>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="all">All</option>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
      <ChevronDown size={14} />
    </label>
  )
}

export { StudentManagementPage }
