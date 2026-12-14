import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  CircleAlert,
  Compass,
  GraduationCap,
  History,
  Lightbulb,
  LoaderCircle,
  Map,
  Search,
  Sparkles,
  Target,
  Users,
} from 'lucide-react'
import {
  compareCareers,
  createCareerRecommendation,
  fetchCareerHistory,
  fetchCareers,
  getCareerErrorMessage,
  type Career,
  type CareerCatalogResponse,
  type CareerHistoryItem,
  type CareerOptions,
  type CareerProfile,
  type CareerRecommendation,
  type CareerRecommendationResult,
} from '../../services/careers'
import './CareerRecommendations.css'

const emptyProfile: CareerProfile = {
  interests: [],
  preferredIndustries: [],
  preferredDomains: [],
  skills: [],
  educationLevel: '',
  qualification: '',
  careerGoal: '',
}

function formatDate(value: string) {
  const date = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function ToggleChoices({
  label,
  values,
  selected,
  onToggle,
}: {
  label: string
  values: string[]
  selected: string[]
  onToggle: (value: string) => void
}) {
  return (
    <fieldset className="career-choice-group">
      <legend>{label}</legend>
      <div className="career-choice-list">
        {values.map((value) => {
          const isSelected = selected.includes(value)
          return (
            <button
              aria-pressed={isSelected}
              className={`career-choice${isSelected ? ' is-selected' : ''}`}
              key={value}
              onClick={() => onToggle(value)}
              type="button"
            >
              {isSelected && <Check size={13} />}
              {value}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

function SkillSelector({
  values,
  selected,
  onToggle,
}: {
  values: string[]
  selected: string[]
  onToggle: (value: string) => void
}) {
  const [query, setQuery] = useState('')
  const filtered = values
    .filter((skill) => !selected.includes(skill) && skill.toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, 12)

  return (
    <div className="career-skill-selector">
      <label htmlFor="career-skill-search">Skills</label>
      <div className="career-skill-search">
        <Search size={15} />
        <input
          id="career-skill-search"
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search demo skill options"
          value={query}
        />
      </div>
      {selected.length > 0 && (
        <div className="career-selected-skills">
          {selected.map((skill) => (
            <button key={skill} onClick={() => onToggle(skill)} type="button" aria-label={`Remove ${skill}`}>
              {skill}<span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      )}
      <div className="career-skill-suggestions">
        {filtered.map((skill) => (
          <button key={skill} onClick={() => onToggle(skill)} type="button">{skill}</button>
        ))}
        {filtered.length === 0 && <span>{query ? 'No matching options.' : 'All configured skills are selected.'}</span>}
      </div>
      <small>Choose only skills the student can currently evidence. Resume-detected skills are shown separately.</small>
    </div>
  )
}

function SkillTags({ skills, tone = 'default' }: { skills: string[]; tone?: 'default' | 'missing' }) {
  if (skills.length === 0) return <p className="career-empty-inline">None identified from the selected profile.</p>
  return (
    <div className={`career-skill-tags${tone === 'missing' ? ' is-missing' : ''}`}>
      {skills.map((skill) => <span key={skill}>{skill}</span>)}
    </div>
  )
}

function RecommendationCard({
  career,
  index,
  onCompare,
  compared,
  aiInsight,
}: {
  career: CareerRecommendation
  index: number
  onCompare: (careerId: string) => void
  compared: boolean
  aiInsight?: { summary: string; actions: string[] }
}) {
  return (
    <article className="career-recommendation-card">
      <div className="career-recommendation-top">
        <span className="career-rank">0{index + 1}</span>
        <div className="career-match-score" aria-label={`${career.matchPercentage}% demo match`}>
          <strong>{career.matchPercentage}<small>%</small></strong>
          <span>demo match</span>
        </div>
      </div>
      <div className="career-match-track" aria-hidden="true"><i style={{ width: `${career.matchPercentage}%` }} /></div>
      <div className="career-recommendation-title">
        <div>
          <h3>{career.name}</h3>
          <p>{career.description}</p>
        </div>
        <label className="career-compare-check">
          <input checked={compared} onChange={() => onCompare(career.id)} type="checkbox" />
          Compare
        </label>
      </div>

      <div className="career-meta-tags">
        {career.domains.map((domain) => <span key={domain}>{domain}</span>)}
      </div>

      <div className="career-card-section">
        <h4><Target size={14} /> Why this role appears</h4>
        <ul className="career-explanation-list">
          {career.explanation.map((item) => <li key={item}>{item}</li>)}
        </ul>
      </div>

      <div className="career-skill-columns">
        <div>
          <h4>Matching skills <span>{career.matchingSkills.length}</span></h4>
          <SkillTags skills={career.matchingSkills} />
        </div>
        <div>
          <h4>Skills to explore <span>{career.missingSkills.length}</span></h4>
          <SkillTags skills={career.missingSkills} tone="missing" />
        </div>
      </div>

      {career.academicEvidence && (
        <div className="career-academic-evidence">
          <GraduationCap size={15} />
          <span>Stored subject evidence: {career.academicEvidence.subjects.map((subject) => `${subject.subject} ${subject.averagePercentage}%`).join(' · ')}</span>
        </div>
      )}

      {aiInsight && (
        <div className="career-ai-insight">
          <strong><Sparkles size={14} /> Gemini-generated exploration insight</strong>
          <p>{aiInsight.summary}</p>
          {aiInsight.actions.length > 0 && <ul>{aiInsight.actions.map((action) => <li key={action}>{action}</li>)}</ul>}
        </div>
      )}

      <div className="career-improvements">
        <h4><Lightbulb size={14} /> Suggested next steps</h4>
        <ul>{career.improvements.map((item) => <li key={item}>{item}</li>)}</ul>
      </div>

      <details className="career-details">
        <summary><Map size={15} /> Personalized roadmap <ChevronDown size={14} /></summary>
        <div className="career-roadmap">
          {career.personalizedRoadmap.map((step) => (
            <article key={step.sequence} className="career-roadmap-step">
              <span className="career-roadmap-number">{step.sequence}</span>
              <div>
                <h4>{step.title}</h4>
                <p>{step.project}</p>
                <div className="career-roadmap-skills">
                  {step.skillStatus.map(({ skill, alreadySelected }) => (
                    <span className={alreadySelected ? 'is-known' : ''} key={skill}>
                      {alreadySelected && <Check size={11} />}{skill}
                    </span>
                  ))}
                </div>
                <p><strong>Milestone:</strong> {step.milestone}</p>
                {step.certifications.length > 0 && <p><strong>Optional certifications:</strong> {step.certifications.join(', ')}</p>}
                <p><strong>Learning resources:</strong> {step.resources.join(' · ')}</p>
              </div>
            </article>
          ))}
        </div>
      </details>

      <details className="career-details career-score-details">
        <summary><BarChartIcon /> Scoring breakdown <ChevronDown size={14} /></summary>
        <div className="career-criteria-list">
          {career.criteria.map((criterion) => (
            <div className={`career-criterion${criterion.included ? '' : ' is-excluded'}`} key={criterion.name}>
              <div><strong>{criterion.name}</strong><span>{criterion.included ? `${criterion.score}% · ${criterion.weight}% weight` : 'Not available'}</span></div>
              <p>{criterion.explanation}</p>
            </div>
          ))}
          <p className="career-disclaimer">Score uses {career.availableSignalWeight} of 100 possible signal-weight points. Missing sources are excluded.</p>
        </div>
      </details>
    </article>
  )
}

function BarChartIcon() {
  return <Target size={15} />
}

function ComparisonPanel({
  careers,
  disclaimer,
  onClose,
}: {
  careers: Career[]
  disclaimer: string
  onClose: () => void
}) {
  const rows: Array<{ label: string; value: (career: Career) => string }> = [
    { label: 'Required technical skills', value: (career) => career.requiredTechnicalSkills.join(', ') },
    { label: 'Required soft skills', value: (career) => career.requiredSoftSkills.join(', ') },
    { label: 'Recommended education', value: (career) => career.recommendedQualifications.join(' ') },
    { label: 'Responsibilities', value: (career) => career.responsibilities.join(' · ') },
    { label: 'Career growth (demo)', value: (career) => career.careerGrowth },
    { label: 'Certifications to consider', value: (career) => career.certifications.join(', ') },
    { label: 'Learning milestones', value: (career) => career.roadmap.map((step) => step.milestone).join(' · ') },
  ]

  return (
    <section className="career-comparison-panel">
      <div className="career-section-heading">
        <div><span className="career-section-kicker">CAREER COMPARISON</span><h2>Compare selected paths</h2></div>
        <button className="career-text-button" onClick={onClose} type="button">Close comparison</button>
      </div>
      <div className="career-comparison-scroll">
        <table>
          <thead><tr><th>Criteria</th>{careers.map((career) => <th key={career.id}>{career.name}</th>)}</tr></thead>
          <tbody>{rows.map((row) => (
            <tr key={row.label}><th scope="row">{row.label}</th>{careers.map((career) => <td key={career.id}>{row.value(career)}</td>)}</tr>
          ))}</tbody>
        </table>
      </div>
      <p className="career-disclaimer">{disclaimer}</p>
    </section>
  )
}

function SourceSummary({ result }: { result: CareerRecommendationResult }) {
  const { sources } = result
  return (
    <section className="career-source-summary">
      <div className="career-section-heading">
        <div><span className="career-section-kicker">EVIDENCE USED</span><h2>Recommendation sources</h2></div>
        <span className={`career-mode-badge ${result.analysisMode === 'gemini' ? 'is-ai' : ''}`}>
          {result.analysisMode === 'gemini' ? <Sparkles size={13} /> : <Compass size={13} />}
          {result.analysisLabel}
        </span>
      </div>
      <div className="career-source-grid">
        <article><Users size={16} /><strong>Student record</strong><span>{sources.student ? `${sources.student.studentId} · ${sources.student.course}` : 'No student record linked'}</span></article>
        <article><GraduationCap size={16} /><strong>Academic results</strong><span>{sources.performance.available ? `${sources.performance.recordCount} stored assessments · ${sources.performance.subjectCount} subjects` : 'No stored academic results'}</span></article>
        <article><History size={16} /><strong>Attendance</strong><span>{sources.attendance.available ? `${sources.attendance.percentage}% across ${sources.attendance.totalDays} recorded days` : 'No stored attendance records'}</span><small>{sources.attendance.scoringUsage}</small></article>
        <article><BookOpen size={16} /><strong>Resume analysis</strong><span>{sources.resume.available ? `${sources.resume.fileName} · ${sources.resume.detectedTechnicalSkills?.length ?? 0} technical skills detected` : 'No resume selected'}</span></article>
      </div>
      <p className="career-disclaimer">{result.scoringDisclosure}</p>
    </section>
  )
}

function CareerCatalogCard({ career }: { career: Career }) {
  return (
    <article className="career-catalog-card">
      <div className="career-catalog-card-heading">
        <span><BriefcaseBusiness size={15} /></span>
        <div>
          <h3>{career.name}</h3>
          <p>{career.description}</p>
        </div>
      </div>
      <div className="career-meta-tags">
        {career.domains.map((domain) => <span key={domain}>{domain}</span>)}
      </div>
      <div className="career-catalog-skills">
        <strong>Configured skills</strong>
        <SkillTags skills={career.requiredTechnicalSkills} />
      </div>
      <details className="career-details">
        <summary>Role details and roadmap <ChevronDown size={14} /></summary>
        <div className="career-catalog-details">
          <div><strong>Soft skills</strong><SkillTags skills={career.requiredSoftSkills} /></div>
          <div><strong>Recommended qualifications</strong><p>{career.recommendedQualifications.join(' ')}</p></div>
          <div><strong>Responsibilities</strong><ul>{career.responsibilities.map((item) => <li key={item}>{item}</li>)}</ul></div>
          <div><strong>Certifications to consider</strong><p>{career.certifications.join(', ')}</p></div>
          <div><strong>Learning milestones</strong><ol>{career.roadmap.map((step) => <li key={step.title}>{step.milestone}</li>)}</ol></div>
        </div>
      </details>
    </article>
  )
}

export default function CareerRecommendationsPage() {
  const [catalog, setCatalog] = useState<CareerCatalogResponse | null>(null)
  const [profile, setProfile] = useState<CareerProfile>(emptyProfile)
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [selectedResumeId, setSelectedResumeId] = useState('')
  const [analysisMode, setAnalysisMode] = useState<'rules' | 'gemini'>('rules')
  const [consentToGemini, setConsentToGemini] = useState(false)
  const [result, setResult] = useState<CareerRecommendationResult | null>(null)
  const [history, setHistory] = useState<CareerHistoryItem[]>([])
  const [historyError, setHistoryError] = useState('')
  const [compareIds, setCompareIds] = useState<string[]>([])
  const [comparison, setComparison] = useState<{ careers: Career[]; disclaimer: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [catalogReload, setCatalogReload] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [comparing, setComparing] = useState(false)
  const [pageError, setPageError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetchCareers(controller.signal)
      .then(setCatalog)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setPageError(getCareerErrorMessage(error, 'Career information could not be loaded.'))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [catalogReload])

  useEffect(() => {
    if (!selectedStudentId) return
    const controller = new AbortController()
    fetchCareerHistory(selectedStudentId, controller.signal)
      .then((items) => {
        setHistory(items)
        setHistoryError('')
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setHistoryError(getCareerErrorMessage(error, 'Recommendation history could not be loaded.'))
        }
      })
    return () => controller.abort()
  }, [selectedStudentId])

  const selectedResume = useMemo(
    () => catalog?.resumeAnalyses?.find((resume) => resume.id === selectedResumeId),
    [catalog, selectedResumeId],
  )
  const compareLimitReached = compareIds.length >= 5

  function toggleListValue(key: 'interests' | 'preferredIndustries' | 'preferredDomains' | 'skills', value: string) {
    setProfile((current) => ({
      ...current,
      [key]: current[key].includes(value)
        ? current[key].filter((item) => item !== value)
        : [...current[key], value],
    }))
  }

  function toggleComparedCareer(careerId: string) {
    setCompareIds((current) => {
      if (current.includes(careerId)) {
        setComparison(null)
        return current.filter((id) => id !== careerId)
      }
      if (current.length >= 5) {
        setPageError('Compare up to five careers at a time.')
        return current
      }
      setPageError('')
      setComparison(null)
      return [...current, careerId]
    })
  }

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPageError('')
    setSuccessMessage('')
    const hasProfile = Boolean(
      profile.interests.length ||
      profile.preferredIndustries.length ||
      profile.preferredDomains.length ||
      profile.skills.length ||
      profile.educationLevel ||
      profile.qualification.trim() ||
      profile.careerGoal,
    )
    if (!hasProfile && !selectedStudentId && !selectedResumeId) {
      setPageError('Choose at least one interest, skill, goal, education detail, student record, or resume analysis.')
      return
    }
    if (analysisMode === 'gemini' && !consentToGemini) {
      setPageError('Confirm consent before sending profile preferences to Gemini.')
      return
    }

    setSubmitting(true)
    try {
      const recommendation = await createCareerRecommendation({
        ...(selectedStudentId ? { studentId: selectedStudentId } : {}),
        ...(selectedResumeId ? { resumeAnalysisId: selectedResumeId } : {}),
        profile,
        analysisMode,
        consentToGemini,
      })
      setResult(recommendation)
      setSuccessMessage(recommendation.historySaved
        ? 'Recommendations generated and saved to this student’s history.'
        : 'Recommendations generated. No student record was linked, so this result is not saved to student history.')
      setCompareIds([])
      setComparison(null)
      if (selectedStudentId) {
        try {
          setHistory(await fetchCareerHistory(selectedStudentId))
        } catch (error) {
          setHistoryError(getCareerErrorMessage(error, 'Recommendation was saved, but history could not be refreshed.'))
        }
      }
    } catch (error) {
      setPageError(getCareerErrorMessage(error, 'Recommendations could not be generated.'))
    } finally {
      setSubmitting(false)
    }
  }

  async function runComparison() {
    if (compareIds.length < 2) {
      setPageError('Select at least two recommended careers to compare.')
      return
    }
    setComparing(true)
    setPageError('')
    try {
      setComparison(await compareCareers(compareIds))
    } catch (error) {
      setPageError(getCareerErrorMessage(error, 'Career comparison could not be loaded.'))
    } finally {
      setComparing(false)
    }
  }

  function openHistory(item: CareerHistoryItem) {
    setResult(item.result)
    setCompareIds([])
    setComparison(null)
    setSuccessMessage(`Showing saved recommendations from ${formatDate(item.createdAt)}.`)
  }

  function updateProfile<K extends keyof CareerProfile>(key: K, value: CareerProfile[K]) {
    setProfile((current) => ({ ...current, [key]: value }))
  }

  if (loading) {
    return <div className="career-loading"><LoaderCircle className="career-spinner" size={20} /> Loading career discovery...</div>
  }

  if (!catalog) {
    return (
      <div className="career-page">
        <div className="career-alert is-error" role="alert">
          <CircleAlert size={17} />
          <span>{pageError || 'Career information is unavailable.'}</span>
          <button
            className="career-text-button"
            onClick={() => {
              setPageError('')
              setLoading(true)
              setCatalogReload((current) => current + 1)
            }}
            type="button"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  const displayedCareers = result?.recommendations ?? []
  const activeProfileOptions: CareerOptions = catalog.options

  return (
    <div className="career-page">
      <section className="career-welcome">
        <div>
          <span className="career-eyebrow"><span /> CAREER INTELLIGENCE · DEMO DATA</span>
          <h1>Career Recommendations</h1>
          <p>Explore career paths using selected interests, skills, and available student records.</p>
        </div>
        <div className="career-hero-mark"><BriefcaseBusiness size={26} /><span>Explainable<br />career discovery</span></div>
      </section>

      <div className="career-demo-note"><CircleAlert size={16} /><p><strong>Demo dataset and scoring.</strong> Role details and match percentages are illustrative, not official hiring requirements, scientifically validated predictions, or job-market forecasts.</p></div>

      {pageError && <div className="career-alert is-error" role="alert"><CircleAlert size={16} />{pageError}</div>}
      {successMessage && <div className="career-alert is-success" role="status"><Check size={16} />{successMessage}</div>}

      <div className="career-layout">
        <section className="career-form-panel">
          <div className="career-section-heading">
            <div><span className="career-section-kicker">BUILD A PROFILE</span><h2>What matters to you?</h2></div>
            <Compass size={20} />
          </div>
          <p className="career-panel-intro">Choose a student record or provide a manual profile. No student, academic, attendance, or resume data is invented.</p>

          <form onSubmit={submitProfile}>
            <div className="career-data-selects">
              <label>
                Link a student record <span>Optional</span>
                <select
                  value={selectedStudentId}
                  onChange={(event) => {
                    setSelectedStudentId(event.target.value)
                    setHistory([])
                    setHistoryError('')
                  }}
                >
                  <option value="">Manual profile only</option>
                  {catalog.students.map((student) => (
                    <option key={student.studentId} value={student.studentId}>
                      {student.fullName} · {student.studentId} · {student.course}
                    </option>
                  ))}
                </select>
                {catalog.students.length === 0 && <small>No registered student records are available. Manual input remains available.</small>}
              </label>
              <label>
                Use a saved resume analysis <span>Optional</span>
                <select value={selectedResumeId} onChange={(event) => setSelectedResumeId(event.target.value)}>
                  <option value="">No resume analysis</option>
                  {catalog.resumeAnalyses.map((resume) => (
                    <option key={resume.id} value={resume.id}>
                      {resume.fileName} · {formatDate(resume.createdAt)}
                    </option>
                  ))}
                </select>
                {catalog.resumeAnalyses.length === 0 && <small>No saved resume analyses are available.</small>}
              </label>
            </div>

            {selectedStudentId && (
              <div className="career-linked-record">
                <Users size={15} />
                <span>Stored performance and attendance for this student will be used when available.</span>
              </div>
            )}
            {selectedResume && (
              <div className="career-linked-record">
                <BookOpen size={15} />
                <span>Resume analysis selected · {[...selectedResume.skills.technical, ...selectedResume.skills.soft].length} extracted skills. Resume text is not accessed or sent.</span>
              </div>
            )}

            <ToggleChoices
              label="Career interests"
              values={activeProfileOptions.interests}
              selected={profile.interests}
              onToggle={(value) => toggleListValue('interests', value)}
            />
            <ToggleChoices
              label="Preferred industries"
              values={activeProfileOptions.industries}
              selected={profile.preferredIndustries}
              onToggle={(value) => toggleListValue('preferredIndustries', value)}
            />
            <ToggleChoices
              label="Preferred work domains"
              values={activeProfileOptions.domains}
              selected={profile.preferredDomains}
              onToggle={(value) => toggleListValue('preferredDomains', value)}
            />
            <SkillSelector
              values={activeProfileOptions.skills}
              selected={profile.skills}
              onToggle={(value) => toggleListValue('skills', value)}
            />

            <div className="career-education-fields">
              <label>
                Education level
                <select value={profile.educationLevel} onChange={(event) => updateProfile('educationLevel', event.target.value)}>
                  <option value="">Not specified</option>
                  {activeProfileOptions.educationLevels.map((level) => <option key={level}>{level}</option>)}
                </select>
              </label>
              <label>
                Qualification or subject area
                <input
                  maxLength={120}
                  onChange={(event) => updateProfile('qualification', event.target.value)}
                  placeholder="e.g. Information Systems"
                  value={profile.qualification}
                />
              </label>
            </div>
            <label className="career-goal-field">
              Career goal
              <select value={profile.careerGoal} onChange={(event) => updateProfile('careerGoal', event.target.value)}>
                <option value="">Select a goal (optional)</option>
                {activeProfileOptions.careerGoals.map((goal) => <option key={goal}>{goal}</option>)}
              </select>
            </label>

            <div className="career-engine-choice">
              <div>
                <strong>Recommendation mode</strong>
                <small>Scores stay rule-based in both modes. Gemini, when configured, adds optional text insights only.</small>
              </div>
              <label className="career-mode-select">
                <select
                  value={analysisMode}
                  onChange={(event) => {
                    setAnalysisMode(event.target.value as 'rules' | 'gemini')
                    setConsentToGemini(false)
                  }}
                >
                  <option value="rules">Rule-based demo</option>
                  <option disabled={!catalog.aiAvailable} value="gemini">Gemini insights {!catalog.aiAvailable ? '(not configured)' : ''}</option>
                </select>
              </label>
              {analysisMode === 'gemini' && (
                <label className="career-consent">
                  <input checked={consentToGemini} onChange={(event) => setConsentToGemini(event.target.checked)} type="checkbox" />
                  I consent to send my selected profile preferences and aggregate match factors to Gemini. No student ID, contact details, or resume text is sent.
                </label>
              )}
            </div>

            <button className="career-primary-button" disabled={submitting} type="submit">
              {submitting ? <LoaderCircle className="career-spinner" size={16} /> : <Sparkles size={16} />}
              {submitting ? 'Generating recommendations...' : 'Get career recommendations'}
              {!submitting && <ArrowRight size={15} />}
            </button>
          </form>
        </section>

        <aside className="career-side-column">
          <section className="career-info-card">
            <span className="career-info-icon"><Target size={17} /></span>
            <h3>How the demo score works</h3>
            <p>Interests, industry, work domain, goals, skills, resume skills, relevant stored marks, and education context are weighted. Only available signals count toward each match.</p>
            <ul>
              <li>Unknown data is excluded, not treated as a zero.</li>
              <li>Attendance is displayed as context and does not change career fit.</li>
              <li>Recommendations are suggestions, not hiring predictions.</li>
            </ul>
          </section>
          <section className="career-info-card career-source-card">
            <span className="career-info-icon"><GraduationCap size={17} /></span>
            <h3>Available project records</h3>
            <div><strong>{catalog.students.length}</strong><span>registered students</span></div>
            <div><strong>{catalog.resumeAnalyses.length}</strong><span>saved resume analyses</span></div>
            <p>Academic and attendance data are read only. Recommendation inputs never create student records.</p>
          </section>
          {selectedStudentId && (
            <section className="career-history-card">
              <div className="career-history-heading"><History size={16} /><h3>Recommendation history</h3></div>
              {historyError && <p className="career-history-error">{historyError}</p>}
              {history.length === 0 && !historyError && <p>No saved recommendations for this student yet.</p>}
              {history.map((item) => (
                <button className="career-history-item" key={item.id} onClick={() => openHistory(item)} type="button">
                  <span><strong>{item.result.recommendations[0]?.name ?? 'Career exploration'}</strong><small>{formatDate(item.createdAt)} · {item.analysisMode === 'gemini' ? 'Gemini insights' : 'Rule-based'}</small></span>
                  <span className="career-history-score">{item.result.recommendations[0]?.matchPercentage ?? 0}%</span>
                </button>
              ))}
            </section>
          )}
        </aside>
      </div>

      <section className="career-catalog-section">
        <div className="career-section-heading">
          <div>
            <span className="career-section-kicker">CAREER CATALOG · BACKEND DATA</span>
            <h2>Explore all {catalog.careers.length} configured careers</h2>
          </div>
          <span className="career-result-count"><BriefcaseBusiness size={14} /> {catalog.careers.length} roles</span>
        </div>
        {catalog.careers.length === 0 ? (
          <div className="career-catalog-empty">
            <Compass size={19} />
            <strong>No careers are configured yet</strong>
            <p>The backend returned an empty career catalog. Configure roles on the server to display them here.</p>
          </div>
        ) : (
          <div className="career-catalog-grid">
            {catalog.careers.map((career) => <CareerCatalogCard career={career} key={career.id} />)}
          </div>
        )}
        <p className="career-disclaimer">{catalog.disclaimer}</p>
      </section>

      {result && (
        <section className="career-results-section">
          <div className="career-section-heading career-results-heading">
            <div><span className="career-section-kicker">TOP FIVE PATHS</span><h2>Explore your career matches</h2><p>Generated {formatDate(result.createdAt)} · {result.analysisLabel}</p></div>
            <span className="career-result-count"><BriefcaseBusiness size={15} /> {displayedCareers.length} demo roles</span>
          </div>

          <SourceSummary result={result} />

          <div className="career-compare-toolbar">
            <span>{compareIds.length}/5 selected for comparison{compareLimitReached ? ' · limit reached' : ''}</span>
            <button className="career-secondary-button" disabled={comparing || compareIds.length < 2} onClick={runComparison} type="button">
              {comparing ? <LoaderCircle className="career-spinner" size={14} /> : <BriefcaseBusiness size={14} />}
              Compare selected
            </button>
          </div>

          <div className="career-recommendation-grid">
            {displayedCareers.map((career, index) => {
              const aiInsight = result.aiInsights?.careerInsights.find((item) => item.careerId === career.id)
              return (
                <RecommendationCard
                  aiInsight={aiInsight}
                  career={career}
                  compared={compareIds.includes(career.id)}
                  index={index}
                  key={career.id}
                  onCompare={toggleComparedCareer}
                />
              )
            })}
          </div>

          {comparison && <ComparisonPanel careers={comparison.careers} disclaimer={comparison.disclaimer} onClose={() => setComparison(null)} />}
        </section>
      )}

      {!result && (
        <section className="career-empty-state">
          <span><Compass size={22} /></span>
          <h2>Career discovery starts with your profile</h2>
          <p>Select interests and skills, then generate explainable recommendations. Stored records are optional and used only when selected.</p>
        </section>
      )}
    </div>
  )
}
