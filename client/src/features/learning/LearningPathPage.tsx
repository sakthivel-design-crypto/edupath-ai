import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock3,
  Compass,
  GraduationCap,
  LoaderCircle,
  RefreshCw,
  Sparkles,
  Target,
  Trash2,
  UserRound,
} from 'lucide-react'
import {
  fetchCareers,
  type CareerCatalogResponse,
} from '../../services/careers'
import {
  deleteLearningPath,
  fetchLearningPath,
  fetchLearningPaths,
  generateLearningPath,
  getLearningPathErrorMessage,
  updateLearningPathProgress,
  type LearningPath,
  type LearningPathSummary,
  type LearningTaskStatus,
} from '../../services/learningPaths'
import './LearningPath.css'

const taskStatuses: LearningTaskStatus[] = ['Not Started', 'In Progress', 'Completed']

function formatDate(value: string) {
  const date = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function ProgressBar({ percentage, label }: { percentage: number; label: string }) {
  return (
    <div className="learning-progress-wrap">
      <div
        className="learning-progress-track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percentage}
      >
        <span style={{ width: `${percentage}%` }} />
      </div>
      <strong>{percentage}%</strong>
    </div>
  )
}

function LearningPathPage() {
  const [catalog, setCatalog] = useState<CareerCatalogResponse | null>(null)
  const [savedPaths, setSavedPaths] = useState<LearningPathSummary[]>([])
  const [activePath, setActivePath] = useState<LearningPath | null>(null)
  const [profileType, setProfileType] = useState<'student' | 'manual'>('student')
  const [careerId, setCareerId] = useState('')
  const [studentId, setStudentId] = useState('')
  const [resumeAnalysisId, setResumeAnalysisId] = useState('')
  const [manualSkills, setManualSkills] = useState<string[]>([])
  const [skillQuery, setSkillQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [retryCount, setRetryCount] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [openingId, setOpeningId] = useState('')
  const [savingTaskId, setSavingTaskId] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [pageError, setPageError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      fetchCareers(controller.signal),
      fetchLearningPaths(controller.signal),
    ])
      .then(([careerCatalog, paths]) => {
        setCatalog(careerCatalog)
        setSavedPaths(paths)
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(getLearningPathErrorMessage(error, 'Learning path data could not be loaded.'))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [retryCount])

  const selectedCareer = useMemo(
    () => catalog?.careers.find((career) => career.id === careerId) ?? null,
    [catalog, careerId],
  )
  const visibleSkills = useMemo(() => {
    const query = skillQuery.trim().toLocaleLowerCase()
    return (catalog?.options.skills ?? [])
      .filter((skill) => !manualSkills.includes(skill) && skill.toLocaleLowerCase().includes(query))
      .slice(0, 12)
  }, [catalog, manualSkills, skillQuery])

  function retryInitialLoad() {
    setLoading(true)
    setLoadError('')
    setRetryCount((count) => count + 1)
  }

  async function refreshSavedPaths() {
    try {
      setSavedPaths(await fetchLearningPaths())
    } catch (error) {
      setPageError(getLearningPathErrorMessage(error, 'The saved path list could not be refreshed.'))
    }
  }

  function toggleManualSkill(skill: string) {
    setManualSkills((current) =>
      current.includes(skill)
        ? current.filter((entry) => entry !== skill)
        : current.length >= 20
          ? current
          : [...current, skill],
    )
  }

  async function handleGenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPageError('')
    setSuccessMessage('')
    if (!careerId) {
      setPageError('Choose a target career from the backend catalog.')
      return
    }
    if (profileType === 'student' && !studentId) {
      setPageError('Select an existing student, or switch to a manual demo profile.')
      return
    }

    setSubmitting(true)
    try {
      const learningPath = await generateLearningPath({
        profileType,
        careerId,
        ...(profileType === 'student' ? { studentId } : { profile: { skills: manualSkills } }),
        ...(resumeAnalysisId ? { resumeAnalysisId } : {}),
      })
      setActivePath(learningPath)
      setSuccessMessage('Learning path generated and saved. Your progress will persist when you return.')
      await refreshSavedPaths()
    } catch (error) {
      setPageError(getLearningPathErrorMessage(error, 'The learning path could not be generated.'))
    } finally {
      setSubmitting(false)
    }
  }

  async function openSavedPath(id: string) {
    setOpeningId(id)
    setPageError('')
    setSuccessMessage('')
    try {
      setActivePath(await fetchLearningPath(id))
    } catch (error) {
      setPageError(getLearningPathErrorMessage(error, 'The saved learning path could not be opened.'))
    } finally {
      setOpeningId('')
    }
  }

  async function updateTask(taskId: string, status: LearningTaskStatus) {
    if (!activePath) return
    setSavingTaskId(taskId)
    setPageError('')
    setSuccessMessage('')
    try {
      const updatedPath = await updateLearningPathProgress(activePath.id, [{ taskId, status }])
      setActivePath(updatedPath)
      setSuccessMessage('Progress saved.')
      await refreshSavedPaths()
    } catch (error) {
      setPageError(getLearningPathErrorMessage(error, 'Progress could not be saved. Please retry.'))
    } finally {
      setSavingTaskId('')
    }
  }

  async function removePath(path: LearningPathSummary) {
    if (!window.confirm(`Delete the saved learning path for ${path.careerName}? This cannot be undone.`)) return
    setDeleting(true)
    setPageError('')
    setSuccessMessage('')
    try {
      await deleteLearningPath(path.id)
      if (activePath?.id === path.id) setActivePath(null)
      await refreshSavedPaths()
      setSuccessMessage('Saved learning path deleted.')
    } catch (error) {
      setPageError(getLearningPathErrorMessage(error, 'The saved learning path could not be deleted.'))
    } finally {
      setDeleting(false)
    }
  }

  if (loading) {
    return <div className="learning-loading"><LoaderCircle className="learning-spinner" size={20} /> Loading learning path tools…</div>
  }

  if (loadError || !catalog) {
    return (
      <div className="learning-page">
        <section className="learning-alert is-error" role="alert">
          <AlertCircle size={17} />
          <span>{loadError || 'Career information is unavailable.'}</span>
          <button className="learning-button secondary" onClick={retryInitialLoad} type="button">
            <RefreshCw size={14} /> Retry
          </button>
        </section>
      </div>
    )
  }

  return (
    <div className="learning-page">
      <section className="learning-hero">
        <div>
          <div className="learning-eyebrow"><span /> PERSONALIZED DEVELOPMENT</div>
          <h1>Learning Path Generator<span>.</span></h1>
          <p>Turn a career goal into a practical, trackable roadmap using available evidence—not assumed records.</p>
        </div>
        <div className="learning-hero-icon"><BookOpen size={25} /><span>Learn<br />with purpose</span></div>
      </section>

      <div className="learning-disclaimer">
        <Sparkles size={16} />
        <span><strong>Transparent demo recommendations.</strong> Generation is rule-based and uses the existing career catalog. No student or resume information is sent to Gemini.</span>
      </div>

      {pageError && <div className="learning-alert is-error" role="alert"><AlertCircle size={16} />{pageError}</div>}
      {successMessage && <div className="learning-alert is-success" role="status"><CheckCircle2 size={16} />{successMessage}</div>}

      <div className="learning-main-grid">
        <section className="learning-panel learning-generator">
          <div className="learning-section-heading">
            <div><span className="learning-kicker">START WITH A PROFILE</span><h2>Build your learning plan</h2></div>
            <span className="learning-icon-bubble"><Target size={17} /></span>
          </div>
          <div className="learning-profile-tabs" role="group" aria-label="Profile source">
            <button
              aria-pressed={profileType === 'student'}
              className={profileType === 'student' ? 'is-selected' : ''}
              onClick={() => setProfileType('student')}
              type="button"
            >
              <GraduationCap size={15} /> Existing student
            </button>
            <button
              aria-pressed={profileType === 'manual'}
              className={profileType === 'manual' ? 'is-selected' : ''}
              onClick={() => setProfileType('manual')}
              type="button"
            >
              <UserRound size={15} /> Manual demo profile
            </button>
          </div>

          <form onSubmit={handleGenerate}>
            {profileType === 'student' ? (
              <label className="learning-field">
                <span>Student record</span>
                <select value={studentId} onChange={(event) => setStudentId(event.target.value)}>
                  <option value="">Select an existing student</option>
                  {catalog.students.map((student) => (
                    <option key={student.studentId} value={student.studentId}>
                      {student.fullName} · {student.studentId}
                    </option>
                  ))}
                </select>
                {catalog.students.length === 0 && <small>No stored student records are available. Choose the manual demo profile instead.</small>}
              </label>
            ) : (
              <div className="learning-manual-note">
                <UserRound size={16} />
                <span><strong>Manual demo profile</strong> — only the skills you select below are used. No academic history, attendance, or student record is assumed.</span>
              </div>
            )}

            <label className="learning-field">
              <span>Target career</span>
              <select value={careerId} onChange={(event) => setCareerId(event.target.value)} required>
                <option value="">Select from the career catalog</option>
                {catalog.careers.map((career) => <option key={career.id} value={career.id}>{career.name}</option>)}
              </select>
              <small>Career requirements and roadmap stages come from the backend catalog.</small>
            </label>

            {profileType === 'manual' && (
              <div className="learning-field">
                <label htmlFor="learning-skill-search">Current self-reported skills <small>(optional)</small></label>
                <div className="learning-skill-search">
                  <input
                    id="learning-skill-search"
                    onChange={(event) => setSkillQuery(event.target.value)}
                    placeholder="Search configured skills"
                    value={skillQuery}
                  />
                </div>
                {manualSkills.length > 0 && (
                  <div className="learning-selected-skills">
                    {manualSkills.map((skill) => (
                      <button key={skill} onClick={() => toggleManualSkill(skill)} type="button" aria-label={`Remove ${skill}`}>
                        <Check size={12} />{skill}<span aria-hidden="true">×</span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="learning-skill-options">
                  {visibleSkills.map((skill) => (
                    <button key={skill} onClick={() => toggleManualSkill(skill)} type="button">{skill}</button>
                  ))}
                  {visibleSkills.length === 0 && <span>No matching unselected skills.</span>}
                </div>
                <small>Self-reported skills are treated as evidence only, not as completed learning.</small>
              </div>
            )}

            <label className="learning-field">
              <span>Resume analysis <small>(optional)</small></span>
              <select value={resumeAnalysisId} onChange={(event) => setResumeAnalysisId(event.target.value)}>
                <option value="">Do not use a resume analysis</option>
                {catalog.resumeAnalyses.map((resume) => (
                  <option key={resume.id} value={resume.id}>{resume.fileName} · {formatDate(resume.createdAt)}</option>
                ))}
              </select>
              <small>Select a specific analysis to include its detected skills; resume records are not automatically linked to students.</small>
            </label>

            {selectedCareer && (
              <div className="learning-career-preview">
                <strong>{selectedCareer.name}</strong>
                <p>{selectedCareer.description}</p>
                <div>{selectedCareer.requiredTechnicalSkills.length + selectedCareer.requiredSoftSkills.length} configured skills · {selectedCareer.roadmap.length} stages</div>
              </div>
            )}

            <button className="learning-button primary" disabled={submitting || !careerId} type="submit">
              {submitting ? <LoaderCircle className="learning-spinner" size={16} /> : <Sparkles size={15} />}
              {submitting ? 'Generating your roadmap…' : 'Generate learning path'}
              {!submitting && <ArrowRight size={15} />}
            </button>
          </form>
        </section>

        <aside className="learning-saved-panel">
          <div className="learning-panel learning-saved">
            <div className="learning-section-heading">
              <div><span className="learning-kicker">YOUR LIBRARY</span><h2>Saved learning paths</h2></div>
              <span className="learning-saved-count">{savedPaths.length}</span>
            </div>
            {savedPaths.length === 0 ? (
              <div className="learning-empty-inline">
                <BookOpen size={21} />
                <strong>No saved paths yet</strong>
                <span>Generate a plan to keep it here and continue later.</span>
              </div>
            ) : (
              <div className="learning-saved-list">
                {savedPaths.map((path) => (
                  <article className={`learning-saved-item${activePath?.id === path.id ? ' is-active' : ''}`} key={path.id}>
                    <button
                      className="learning-saved-open"
                      disabled={openingId === path.id}
                      onClick={() => openSavedPath(path.id)}
                      type="button"
                    >
                      <span className="learning-saved-icon"><Compass size={15} /></span>
                      <span className="learning-saved-copy">
                        <strong>{path.careerName}</strong>
                        <small>{path.profileType === 'student' ? `Student ${path.studentId}` : path.profileLabel} · {formatDate(path.createdAt)}</small>
                        <ProgressBar percentage={path.progress.percentage} label={`${path.careerName} progress`} />
                      </span>
                    </button>
                    <button
                      aria-label={`Delete ${path.careerName} learning path`}
                      className="learning-delete-button"
                      disabled={deleting}
                      onClick={() => removePath(path)}
                      type="button"
                    >
                      <Trash2 size={14} />
                    </button>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="learning-side-note">
            <Clock3 size={16} />
            <div><strong>Suggested pace</strong><span>Durations are flexible demo estimates. Adjust them to your schedule and learning needs.</span></div>
          </div>
        </aside>
      </div>

      {activePath ? (
        <LearningPathDetails
          learningPath={activePath}
          savingTaskId={savingTaskId}
          onTaskStatusChange={updateTask}
        />
      ) : (
        <section className="learning-empty-plan">
          <div><BookOpen size={24} /></div>
          <h2>Your roadmap will appear here</h2>
          <p>Choose an existing student or manual demo profile, select a backend career, and generate a plan.</p>
        </section>
      )}
    </div>
  )
}

function LearningPathDetails({
  learningPath,
  savingTaskId,
  onTaskStatusChange,
}: {
  learningPath: LearningPath
  savingTaskId: string
  onTaskStatusChange: (taskId: string, status: LearningTaskStatus) => void
}) {
  const { progress } = learningPath
  return (
    <section className="learning-roadmap-section">
      <div className="learning-roadmap-heading">
        <div>
          <span className="learning-kicker">SAVED ROADMAP · {learningPath.profileLabel.toLocaleUpperCase()}</span>
          <h2>{learningPath.careerName}</h2>
          <p>{learningPath.student ? `${learningPath.student.studentId} · ${learningPath.student.course}` : 'Manual demo profile'} · Created {formatDate(learningPath.createdAt)}</p>
        </div>
        <div className="learning-overall-progress">
          <strong>{progress.percentage}%</strong>
          <span>overall complete</span>
          <ProgressBar percentage={progress.percentage} label="Overall learning path progress" />
          <small>{progress.completedTasks} completed · {progress.remainingTasks} remaining</small>
        </div>
      </div>

      <div className="learning-evidence-grid">
        <article className="learning-evidence-card">
          <GraduationCap size={16} />
          <strong>Academic evidence</strong>
          <span>{learningPath.academicContext.available
            ? `${learningPath.academicContext.assessmentCount} stored assessments${learningPath.academicContext.averageScore === null ? '' : ` · ${learningPath.academicContext.averageScore}% average`}`
            : 'No stored academic marks used'}</span>
          {learningPath.academicContext.relevantSubjectSignals.length > 0 && (
            <div className="learning-subject-signals">
              {learningPath.academicContext.relevantSubjectSignals.map((item) => (
                <span className={`is-${item.signal}`} key={item.subject}>{item.subject} · {item.averagePercentage}%</span>
              ))}
            </div>
          )}
          <small>{learningPath.academicContext.note}</small>
        </article>
        <article className="learning-evidence-card">
          <Target size={16} />
          <strong>Skill gaps</strong>
          <span>{learningPath.learningGaps.matchingSkills.length} evidenced · {learningPath.learningGaps.missingSkills.length} to explore</span>
          <div className="learning-gap-tags">
            {learningPath.learningGaps.missingSkills.length > 0
              ? learningPath.learningGaps.missingSkills.map((skill) => <span key={skill}>{skill}</span>)
              : <small>No configured role skill gaps identified from selected evidence.</small>}
          </div>
          {learningPath.learningGaps.academicSubjectsForReview.length > 0 && (
            <small>Relevant subjects flagged for review: {learningPath.learningGaps.academicSubjectsForReview.join(', ')}</small>
          )}
        </article>
        <article className="learning-evidence-card">
          <UserRound size={16} />
          <strong>Attendance context</strong>
          <span>{learningPath.attendanceContext.available
            ? `${learningPath.attendanceContext.percentage}% across ${learningPath.attendanceContext.totalDays} recorded days`
            : 'No stored attendance records used'}</span>
          <small>{learningPath.attendanceContext.pacingNote}</small>
        </article>
        <article className="learning-evidence-card">
          <BookOpen size={16} />
          <strong>Resume skills</strong>
          <span>{learningPath.sources.resume.available
            ? `${learningPath.sources.resume.detectedSkillCount} detected skill${learningPath.sources.resume.detectedSkillCount === 1 ? '' : 's'} used`
            : 'No resume analysis selected'}</span>
          {learningPath.sources.selfReportedSkills.length > 0 && <small>Manual self-report: {learningPath.sources.selfReportedSkills.join(', ')}</small>}
        </article>
      </div>

      <div className="learning-stages-heading">
        <div><span className="learning-kicker">STEP-BY-STEP ROADMAP</span><h2>Build skills in stages</h2></div>
        <span>{learningPath.stages.length} stages</span>
      </div>
      <div className="learning-stage-list">
        {learningPath.stages.map((stage) => (
          <article className="learning-stage-card" key={stage.id}>
            <div className="learning-stage-top">
              <span className="learning-stage-number">0{stage.sequence}</span>
              <div className="learning-stage-title">
                <h3>{stage.title}</h3>
                <span><Clock3 size={13} /> {stage.estimatedDuration}</span>
              </div>
              <div className="learning-stage-progress">
                <ProgressBar percentage={stage.progress.percentage} label={`${stage.title} progress`} />
                <small>{stage.progress.completedTasks}/{stage.progress.totalTasks} tasks complete</small>
              </div>
            </div>
            <div className="learning-stage-content">
              <section>
                <h4>Required skills</h4>
                <div className="learning-skill-tags">
                  {stage.requiredSkills.map((skill) => {
                    const task = stage.tasks.find((item) => item.type === 'skill' && item.title === `Practice ${skill}`)
                    return <span className={task?.evidenced ? 'is-evidenced' : task?.gap ? 'is-gap' : ''} key={skill}>{skill}{task?.evidenced ? ' · evidence' : task?.gap ? ' · gap' : ''}</span>
                  })}
                </div>
              </section>
              <section>
                <h4>Learning topics</h4>
                <ul className="learning-topic-list">{stage.learningTopics.map((topic) => <li key={topic}>{topic}</li>)}</ul>
              </section>
              <section className="learning-stage-project">
                <h4>Practical project</h4><p>{stage.project}</p>
              </section>
              <section>
                <h4>Suggested resources</h4>
                <ul className="learning-resource-list">{stage.resources.map((resource) => <li key={resource.name}><span>{resource.name}</span><small>{resource.label}</small></li>)}</ul>
              </section>
              <section>
                <h4>Certifications to consider</h4>
                {stage.certifications.length > 0
                  ? <ul className="learning-resource-list">{stage.certifications.map((certification) => <li key={certification.name}><span>{certification.name}</span><small>{certification.label}</small></li>)}</ul>
                  : <p className="learning-muted">No certification suggestion for this stage.</p>}
              </section>
              <section className="learning-stage-outcome">
                <h4>Expected outcome</h4><p>{stage.expectedOutcome}</p>
                {stage.academicFocus.length > 0 && <small>Academic review context: {stage.academicFocus.join(', ')}</small>}
              </section>
            </div>
            <div className="learning-task-list">
              <div className="learning-task-heading"><h4>Milestones and progress</h4><span>Progress saves automatically</span></div>
              {stage.tasks.map((task) => (
                <div className="learning-task-row" key={task.id}>
                  <span className={`learning-task-icon${task.status === 'Completed' ? ' is-complete' : ''}`}>
                    {task.status === 'Completed' ? <CheckCircle2 size={15} /> : <Target size={14} />}
                  </span>
                  <div className="learning-task-copy">
                    <strong>{task.title}</strong>
                    <small>{task.type === 'skill' ? task.gap ? 'Identified skill gap' : task.evidenced ? 'Evidence in selected profile; completion is not assumed' : 'Configured career skill' : task.type === 'project' ? 'Practical project' : 'Stage milestone'}</small>
                  </div>
                  <label className="learning-status-select">
                    <span className="sr-only">Status for {task.title}</span>
                    <select
                      disabled={Boolean(savingTaskId)}
                      onChange={(event) => onTaskStatusChange(task.id, event.target.value as LearningTaskStatus)}
                      value={task.status}
                    >
                      {taskStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                  </label>
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>
      <p className="learning-final-disclaimer">{learningPath.disclaimer}</p>
    </section>
  )
}

export default LearningPathPage
