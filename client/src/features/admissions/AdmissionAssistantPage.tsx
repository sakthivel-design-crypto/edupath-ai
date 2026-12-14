import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import axios from 'axios'
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  GraduationCap,
  LoaderCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import {
  fetchAdmissions,
  getAdmissionsErrorMessage,
  submitAdmission,
  type AdmissionEnquiry,
  type AdmissionEnquiryInput,
  type EligibilityCriteria,
  type EligibilityStatus,
} from '../../services/admissions'
import './AdmissionAssistant.css'

type AdmissionFormValues = Omit<AdmissionEnquiryInput, 'gradePercentage'> & {
  gradePercentage: string
}

type AdmissionFormErrors = Partial<Record<keyof AdmissionFormValues, string>>

const emptyForm: AdmissionFormValues = {
  studentName: '',
  email: '',
  phoneNumber: '',
  dateOfBirth: '',
  gradePercentage: '',
  previousQualification: '',
  preferredCourse: '',
  preferredDepartment: '',
  academicYear: '',
}

const currentYear = new Date().getFullYear()
const today = new Date().toISOString().slice(0, 10)
const academicYears = Array.from({ length: 3 }, (_, index) => {
  const start = currentYear + index
  return `${start}-${start + 1}`
})

function validateForm(form: AdmissionFormValues): AdmissionFormErrors {
  const errors: AdmissionFormErrors = {}
  const requiredFields: Array<[keyof AdmissionFormValues, string]> = [
    ['studentName', 'Student Name'],
    ['email', 'Email'],
    ['phoneNumber', 'Phone Number'],
    ['dateOfBirth', 'Date of Birth'],
    ['gradePercentage', '12th Grade Percentage'],
    ['previousQualification', 'Previous Qualification'],
    ['preferredCourse', 'Preferred Course'],
    ['preferredDepartment', 'Preferred Department'],
    ['academicYear', 'Academic Year'],
  ]

  for (const [field, label] of requiredFields) {
    if (!form[field].trim()) {
      errors[field] = `${label} is required.`
    }
  }

  if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) {
    errors.email = 'Enter a valid email address.'
  }

  if (form.phoneNumber) {
    const digits = form.phoneNumber.replace(/\D/g, '')
    if (!/^\+?[\d\s().-]+$/.test(form.phoneNumber) || digits.length < 7 || digits.length > 15) {
      errors.phoneNumber = 'Enter a valid phone number with 7 to 15 digits.'
    }
  }

  if (form.dateOfBirth) {
    const date = new Date(`${form.dateOfBirth}T00:00:00.000Z`)
    const validDate = !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === form.dateOfBirth

    if (!validDate) {
      errors.dateOfBirth = 'Enter a valid date of birth.'
    } else if (form.dateOfBirth > new Date().toISOString().slice(0, 10)) {
      errors.dateOfBirth = 'Date of birth cannot be in the future.'
    }
  }

  if (form.gradePercentage) {
    const percentage = Number(form.gradePercentage)
    if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
      errors.gradePercentage = 'Enter a percentage from 0 to 100.'
    }
  }

  return errors
}

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string
  label: string
  error?: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div className={`admission-field${error ? ' admission-field-error' : ''}`}>
      <label htmlFor={id}>{label}<span aria-hidden="true"> *</span></label>
      {children}
      {error && <span className="field-message" id={`${id}-error`}>{error}</span>}
      {!error && hint && <span className="field-hint" id={`${id}-hint`}>{hint}</span>}
    </div>
  )
}

function EligibilityBadge({ status }: { status: EligibilityStatus }) {
  const eligible = status === 'eligible'

  return (
    <span className={`admission-status ${eligible ? 'admission-status-eligible' : 'admission-status-ineligible'}`}>
      {eligible ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
      {eligible ? 'Eligible · demo rule' : 'Not eligible · demo rule'}
    </span>
  )
}

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function AdmissionAssistantPage() {
  const [form, setForm] = useState<AdmissionFormValues>(emptyForm)
  const [fieldErrors, setFieldErrors] = useState<AdmissionFormErrors>({})
  const [enquiries, setEnquiries] = useState<AdmissionEnquiry[]>([])
  const [criteria, setCriteria] = useState<EligibilityCriteria | null>(null)
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submitSuccess, setSubmitSuccess] = useState('')
  const [lastSubmitted, setLastSubmitted] = useState<AdmissionEnquiry | null>(null)
  const [search, setSearch] = useState('')
  const [courseFilter, setCourseFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | EligibilityStatus>('all')

  const loadEnquiries = useCallback(
    (signal?: AbortSignal) => fetchAdmissions(signal),
    [],
  )

  useEffect(() => {
    const controller = new AbortController()
    void loadEnquiries(controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return
        setEnquiries(response.enquiries)
        setCriteria(response.eligibilityCriteria)
      })
      .catch((error: unknown) => {
        if (!axios.isCancel(error) && !controller.signal.aborted) {
          setListError(getAdmissionsErrorMessage(error, 'Could not load admission enquiries.'))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [loadEnquiries])

  const refreshEnquiries = useCallback(async () => {
    setListError('')
    setLoading(true)
    try {
      const response = await loadEnquiries()
      setEnquiries(response.enquiries)
      setCriteria(response.eligibilityCriteria)
    } catch (error) {
      setListError(getAdmissionsErrorMessage(error, 'Could not load admission enquiries.'))
    } finally {
      setLoading(false)
    }
  }, [loadEnquiries])

  const courses = useMemo(
    () => [...new Set(enquiries.map((enquiry) => enquiry.preferredCourse))].sort(),
    [enquiries],
  )

  const filteredEnquiries = useMemo(() => {
    const query = search.trim().toLowerCase()

    return enquiries.filter((enquiry) => {
      const matchesSearch = !query || [
        enquiry.studentName,
        enquiry.preferredCourse,
        enquiry.preferredDepartment,
        enquiry.academicYear,
      ].some((value) => value.toLowerCase().includes(query))
      const matchesCourse = courseFilter === 'all' || enquiry.preferredCourse === courseFilter
      const matchesStatus = statusFilter === 'all' || enquiry.eligibilityStatus === statusFilter
      return matchesSearch && matchesCourse && matchesStatus
    })
  }, [courseFilter, enquiries, search, statusFilter])

  function updateField(field: keyof AdmissionFormValues, value: string) {
    setForm((current) => ({ ...current, [field]: value }))
    setFieldErrors((current) => ({ ...current, [field]: undefined }))
    setSubmitError('')
    setSubmitSuccess('')
    setLastSubmitted(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitSuccess('')
    setSubmitError('')

    const errors = validateForm(form)
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return

    setSubmitting(true)
    try {
      const response = await submitAdmission({
        ...form,
        studentName: form.studentName.trim(),
        email: form.email.trim(),
        phoneNumber: form.phoneNumber.trim(),
        previousQualification: form.previousQualification.trim(),
        preferredCourse: form.preferredCourse.trim(),
        preferredDepartment: form.preferredDepartment.trim(),
        gradePercentage: Number(form.gradePercentage),
      })

      setLastSubmitted(response.enquiry)
      setCriteria(response.eligibilityCriteria)
      setSubmitSuccess('Your admission enquiry was submitted successfully.')
      setForm(emptyForm)
      setFieldErrors({})
      await refreshEnquiries()
    } catch (error) {
      setSubmitError(getAdmissionsErrorMessage(error, 'Could not submit the enquiry. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="admissions-page">
      <header className="admissions-page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-dot" /> ADMISSIONS WORKSPACE</div>
          <h1>Admission Assistant<span className="heading-period">.</span></h1>
          <p>Capture student enquiries and explore a clear, demo-only eligibility result.</p>
        </div>
        <span className="admissions-demo-label"><ShieldCheck size={14} /> Demo rules · not official criteria</span>
      </header>

      <div className="admissions-workspace">
        <section className="admissions-card enquiry-card">
          <div className="admissions-section-heading">
            <div className="admissions-title-icon"><GraduationCap size={19} /></div>
            <div>
              <h2>New admission enquiry</h2>
              <p>Enter student details to check the configured demo rule.</p>
            </div>
          </div>

          {submitSuccess && lastSubmitted && (
            <div className={`admission-result${lastSubmitted.eligibilityStatus === 'not_eligible' ? ' admission-result-ineligible' : ''}`} role="status" aria-live="polite">
              <div className={`result-icon ${lastSubmitted.eligibilityStatus === 'eligible' ? 'result-icon-success' : 'result-icon-warning'}`}>
                {lastSubmitted.eligibilityStatus === 'eligible' ? <CheckCircle2 size={19} /> : <AlertCircle size={19} />}
              </div>
              <div className="result-content">
                <strong>{submitSuccess}</strong>
                <EligibilityBadge status={lastSubmitted.eligibilityStatus} />
                <p>{lastSubmitted.eligibilityReason}</p>
                <small>This result uses demo criteria only and is not an official admission decision.</small>
              </div>
            </div>
          )}

          {submitError && (
            <div className="admission-form-alert" role="alert">
              <AlertCircle size={16} /> {submitError}
            </div>
          )}

          <form className="admission-form" onSubmit={handleSubmit} noValidate>
            <div className="admission-form-grid">
              <Field id="studentName" label="Student Name" error={fieldErrors.studentName}>
                <input
                  id="studentName"
                  name="studentName"
                  autoComplete="name"
                  maxLength={100}
                  value={form.studentName}
                  onChange={(event) => updateField('studentName', event.target.value)}
                  aria-invalid={Boolean(fieldErrors.studentName)}
                  aria-describedby={fieldErrors.studentName ? 'studentName-error' : undefined}
                  placeholder="e.g. Maya Chen"
                  required
                />
              </Field>
              <Field id="email" label="Email" error={fieldErrors.email}>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  value={form.email}
                  onChange={(event) => updateField('email', event.target.value)}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? 'email-error' : undefined}
                  placeholder="student@example.com"
                  required
                />
              </Field>
              <Field id="phoneNumber" label="Phone Number" error={fieldErrors.phoneNumber}>
                <input
                  id="phoneNumber"
                  name="phoneNumber"
                  type="tel"
                  autoComplete="tel"
                  maxLength={30}
                  value={form.phoneNumber}
                  onChange={(event) => updateField('phoneNumber', event.target.value)}
                  aria-invalid={Boolean(fieldErrors.phoneNumber)}
                  aria-describedby={fieldErrors.phoneNumber ? 'phoneNumber-error' : undefined}
                  placeholder="+1 (555) 010-1234"
                  required
                />
              </Field>
              <Field id="dateOfBirth" label="Date of Birth" error={fieldErrors.dateOfBirth}>
                <input
                  id="dateOfBirth"
                  name="dateOfBirth"
                  type="date"
                  autoComplete="bday"
                  max={today}
                  value={form.dateOfBirth}
                  onChange={(event) => updateField('dateOfBirth', event.target.value)}
                  aria-invalid={Boolean(fieldErrors.dateOfBirth)}
                  aria-describedby={fieldErrors.dateOfBirth ? 'dateOfBirth-error' : undefined}
                  required
                />
              </Field>
              <Field id="gradePercentage" label="12th Grade Percentage" error={fieldErrors.gradePercentage} hint="Use a value from 0 to 100.">
                <div className="percentage-input">
                  <input
                    id="gradePercentage"
                    name="gradePercentage"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    inputMode="decimal"
                    value={form.gradePercentage}
                    onChange={(event) => updateField('gradePercentage', event.target.value)}
                    aria-invalid={Boolean(fieldErrors.gradePercentage)}
                    aria-describedby={fieldErrors.gradePercentage ? 'gradePercentage-error' : 'gradePercentage-hint'}
                    placeholder="e.g. 82.5"
                    required
                  />
                  <span>%</span>
                </div>
              </Field>
              <Field id="previousQualification" label="Previous Qualification" error={fieldErrors.previousQualification}>
                <div className="select-wrap">
                  <select
                    id="previousQualification"
                    name="previousQualification"
                    value={form.previousQualification}
                    onChange={(event) => updateField('previousQualification', event.target.value)}
                    aria-invalid={Boolean(fieldErrors.previousQualification)}
                    aria-describedby={fieldErrors.previousQualification ? 'previousQualification-error' : undefined}
                    required
                  >
                    <option value="">Choose qualification</option>
                    <option value="12th / Higher Secondary">12th / Higher Secondary</option>
                    <option value="Diploma">Diploma</option>
                    <option value="Equivalent qualification">Equivalent qualification</option>
                  </select>
                  <ChevronDown size={15} />
                </div>
              </Field>
              <Field id="preferredCourse" label="Preferred Course" error={fieldErrors.preferredCourse}>
                <input
                  id="preferredCourse"
                  name="preferredCourse"
                  maxLength={120}
                  value={form.preferredCourse}
                  onChange={(event) => updateField('preferredCourse', event.target.value)}
                  aria-invalid={Boolean(fieldErrors.preferredCourse)}
                  aria-describedby={fieldErrors.preferredCourse ? 'preferredCourse-error' : undefined}
                  placeholder="e.g. Bachelor of Science"
                  required
                />
              </Field>
              <Field id="preferredDepartment" label="Preferred Department" error={fieldErrors.preferredDepartment}>
                <input
                  id="preferredDepartment"
                  name="preferredDepartment"
                  maxLength={120}
                  value={form.preferredDepartment}
                  onChange={(event) => updateField('preferredDepartment', event.target.value)}
                  aria-invalid={Boolean(fieldErrors.preferredDepartment)}
                  aria-describedby={fieldErrors.preferredDepartment ? 'preferredDepartment-error' : undefined}
                  placeholder="e.g. Computer Science"
                  required
                />
              </Field>
              <Field id="academicYear" label="Academic Year" error={fieldErrors.academicYear}>
                <div className="select-wrap">
                  <select
                    id="academicYear"
                    name="academicYear"
                    value={form.academicYear}
                    onChange={(event) => updateField('academicYear', event.target.value)}
                    aria-invalid={Boolean(fieldErrors.academicYear)}
                    aria-describedby={fieldErrors.academicYear ? 'academicYear-error' : undefined}
                    required
                  >
                    <option value="">Choose academic year</option>
                    {academicYears.map((year) => <option key={year} value={year}>{year}</option>)}
                  </select>
                  <ChevronDown size={15} />
                </div>
              </Field>
            </div>
            <div className="admission-form-footer">
              <span><CircleHelp size={14} /> All fields are required. Contact details are not shown in the enquiry list.</span>
              <button className="submit-enquiry-button" type="submit" disabled={submitting}>
                {submitting ? <LoaderCircle size={16} className="admission-spinner" /> : <ShieldCheck size={16} />}
                {submitting ? 'Submitting…' : 'Submit Enquiry'}
              </button>
            </div>
          </form>
        </section>

        <aside className="admissions-side-column">
          <section className="admissions-card eligibility-card">
            <div className="side-card-heading">
              <div className="criteria-icon"><ShieldCheck size={17} /></div>
              <div><h2>Eligibility criteria</h2><span className="criteria-tag">DEMO RULE</span></div>
            </div>
            {criteria ? (
              <>
                <div className="criteria-threshold">
                  <span>12th Grade Percentage</span>
                  <strong>≥ {criteria.minimumPercentage}%</strong>
                </div>
                <p className="criteria-description">{criteria.description}</p>
                <div className="criteria-disclaimer"><AlertCircle size={15} /> No institutional criteria are configured. This sample rule must not be used for real admission decisions.</div>
              </>
            ) : (
              <p className="criteria-description">Connect to the backend to load the configurable demo rule. No official admission criteria are assumed.</p>
            )}
          </section>

          <section className="admissions-card how-it-works-card">
            <span className="how-step">HOW IT WORKS</span>
            <h2>One clear next step</h2>
            <p>Submit an enquiry to compare the student’s grade against the current demo threshold.</p>
            <div className="how-step-line"><span>01</span><div><strong>Share the details</strong><small>Complete the enquiry form</small></div></div>
            <div className="how-step-line"><span>02</span><div><strong>See the demo result</strong><small>Review the rule and explanation</small></div></div>
            <div className="how-step-line"><span>03</span><div><strong>Follow up thoughtfully</strong><small>Confirm real criteria with your institution</small></div></div>
          </section>
        </aside>
      </div>

      <section className="admissions-card enquiry-list-card">
        <div className="enquiry-list-heading">
          <div>
            <div className="enquiry-list-title"><h2>Submitted enquiries</h2><span>{enquiries.length}</span></div>
            <p>Student and course details · contact information is excluded for privacy</p>
          </div>
          <button className="refresh-enquiries" type="button" onClick={() => void refreshEnquiries()} disabled={loading} aria-label="Refresh enquiries">
            <RefreshCw size={15} className={loading ? 'admission-spinner' : ''} /> Refresh
          </button>
        </div>

        <div className="enquiry-filters">
          <label className="enquiry-search">
            <Search size={16} />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search students or courses"
              aria-label="Search enquiries"
            />
          </label>
          <label className="filter-select-wrap">
            <span>Course</span>
            <select value={courseFilter} onChange={(event) => setCourseFilter(event.target.value)} aria-label="Filter by course">
              <option value="all">All courses</option>
              {courses.map((course) => <option key={course} value={course}>{course}</option>)}
            </select>
            <ChevronDown size={14} />
          </label>
          <label className="filter-select-wrap">
            <span>Status</span>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as 'all' | EligibilityStatus)}
              aria-label="Filter by admission status"
            >
              <option value="all">All statuses</option>
              <option value="eligible">Eligible</option>
              <option value="not_eligible">Not eligible</option>
            </select>
            <ChevronDown size={14} />
          </label>
        </div>

        {listError && (
          <div className="enquiry-list-error" role="alert">
            <AlertCircle size={17} /><span>{listError}</span>
            <button type="button" onClick={() => void refreshEnquiries()}>Try again</button>
          </div>
        )}

        {loading && enquiries.length === 0 ? (
          <div className="enquiry-state"><LoaderCircle size={19} className="admission-spinner" /><span>Loading enquiries…</span></div>
        ) : listError && enquiries.length === 0 ? null : !listError && enquiries.length === 0 ? (
          <div className="enquiry-state enquiry-empty">
            <div><CalendarDays size={20} /></div>
            <strong>No enquiries yet</strong>
            <span>Submitted enquiries will appear here.</span>
          </div>
        ) : enquiries.length > 0 && filteredEnquiries.length === 0 ? (
          <div className="enquiry-state enquiry-empty">
            <div><Search size={19} /></div>
            <strong>No matching enquiries</strong>
            <span>Try changing your search or filters.</span>
          </div>
        ) : (
          <div className="enquiry-table-scroll">
            <table className="enquiry-table">
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">Preferred course</th>
                  <th scope="col">Grade</th>
                  <th scope="col">Academic year</th>
                  <th scope="col">Demo eligibility</th>
                  <th scope="col">Submitted</th>
                </tr>
              </thead>
              <tbody>
                {filteredEnquiries.map((enquiry) => (
                  <tr key={enquiry.id}>
                    <td><strong className="enquiry-student">{enquiry.studentName}</strong><span className="enquiry-department">{enquiry.preferredDepartment}</span></td>
                    <td>{enquiry.preferredCourse}</td>
                    <td><span className="grade-value">{enquiry.gradePercentage}%</span></td>
                    <td>{enquiry.academicYear}</td>
                    <td><EligibilityBadge status={enquiry.eligibilityStatus} /></td>
                    <td>{formatDate(enquiry.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="table-caption">Showing {filteredEnquiries.length} of {enquiries.length} enquiries. Results are illustrative and not official admissions decisions.</div>
          </div>
        )}
      </section>

      <footer className="admissions-footer">Admission decisions must always follow verified institutional policies and published requirements.</footer>
    </div>
  )
}
