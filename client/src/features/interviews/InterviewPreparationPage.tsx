import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  FileText,
  GraduationCap,
  LoaderCircle,
  MessageSquareText,
  RefreshCw,
  Sparkles,
  Target,
  Trash2,
  UserRound,
} from 'lucide-react'
import { fetchCareers, type CareerCatalogResponse } from '../../services/careers'
import {
  completeInterview,
  deleteInterview,
  fetchInterview,
  fetchInterviews,
  generateInterview,
  getInterviewErrorMessage,
  submitInterviewAnswer,
  type InterviewDifficulty,
  type InterviewGenerationMode,
  type InterviewSession,
  type InterviewSummary,
  type InterviewType,
} from '../../services/interviews'
import './InterviewPreparation.css'

const difficulties: InterviewDifficulty[] = ['Beginner', 'Intermediate', 'Advanced']
const interviewTypes: InterviewType[] = ['Technical', 'HR', 'Mixed']
const questionCategories = {
  technical: 'Technical knowledge',
  hr: 'HR and behavioral',
  scenario: 'Problem-solving scenario',
}

function formatDate(value: string) {
  const date = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function InterviewPreparationPage() {
  const [catalog, setCatalog] = useState<CareerCatalogResponse | null>(null)
  const [history, setHistory] = useState<InterviewSummary[]>([])
  const [activeInterview, setActiveInterview] = useState<InterviewSession | null>(null)
  const [profileType, setProfileType] = useState<'student' | 'manual'>('student')
  const [careerId, setCareerId] = useState('')
  const [studentId, setStudentId] = useState('')
  const [resumeAnalysisId, setResumeAnalysisId] = useState('')
  const [manualSkills, setManualSkills] = useState<string[]>([])
  const [skillQuery, setSkillQuery] = useState('')
  const [difficulty, setDifficulty] = useState<InterviewDifficulty>('Beginner')
  const [interviewType, setInterviewType] = useState<InterviewType>('Mixed')
  const [questionCount, setQuestionCount] = useState('8')
  const [generationMode, setGenerationMode] = useState<InterviewGenerationMode>('rules')
  const [consentToGemini, setConsentToGemini] = useState(false)
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [draftAnswers, setDraftAnswers] = useState<Record<number, string>>({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [retryCount, setRetryCount] = useState(0)
  const [generating, setGenerating] = useState(false)
  const [openingId, setOpeningId] = useState('')
  const [submittingAnswer, setSubmittingAnswer] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [deletingId, setDeletingId] = useState('')
  const [pageError, setPageError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      fetchCareers(controller.signal),
      fetchInterviews(controller.signal),
    ])
      .then(([careerCatalog, sessions]) => {
        setCatalog(careerCatalog)
        setHistory(sessions)
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(getInterviewErrorMessage(error, 'Interview preparation data could not be loaded.'))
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
  const currentQuestion = activeInterview?.questions[currentQuestionIndex] ?? null
  const currentDraft = currentQuestion
    ? draftAnswers[currentQuestion.id] ?? currentQuestion.answer ?? ''
    : ''
  const hasUnsubmittedEdits = Boolean(
    currentQuestion?.answerSubmitted &&
    currentDraft.trim() !== currentQuestion.answer?.trim(),
  )

  function retryInitialLoad() {
    setLoading(true)
    setLoadError('')
    setRetryCount((count) => count + 1)
  }

  async function refreshHistory() {
    try {
      setHistory(await fetchInterviews())
    } catch (error) {
      setPageError(getInterviewErrorMessage(error, 'Interview history could not be refreshed.'))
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
    const parsedQuestionCount = Number(questionCount)
    if (!careerId) {
      setPageError('Choose a target career from the backend catalog.')
      return
    }
    if (profileType === 'student' && !studentId) {
      setPageError('Select an existing student, or switch to a manual demo profile.')
      return
    }
    if (!Number.isInteger(parsedQuestionCount) || parsedQuestionCount < 3 || parsedQuestionCount > 20) {
      setPageError('Choose between 3 and 20 questions.')
      return
    }
    if (generationMode === 'gemini' && !consentToGemini) {
      setPageError('Confirm consent before using Gemini question generation.')
      return
    }

    setGenerating(true)
    try {
      const interview = await generateInterview({
        profileType,
        careerId,
        ...(profileType === 'student' ? { studentId } : { profile: { skills: manualSkills } }),
        ...(resumeAnalysisId ? { resumeAnalysisId } : {}),
        difficulty,
        interviewType,
        questionCount: parsedQuestionCount,
        generationMode,
        consentToGemini,
      })
      setActiveInterview(interview)
      setDraftAnswers({})
      setCurrentQuestionIndex(0)
      setSuccessMessage('Interview session created and saved. You can continue it later from your history.')
      await refreshHistory()
    } catch (error) {
      setPageError(getInterviewErrorMessage(error, 'The interview session could not be generated.'))
    } finally {
      setGenerating(false)
    }
  }

  function updateDraft(questionId: number, answer: string) {
    setDraftAnswers((current) => ({ ...current, [questionId]: answer }))
  }

  async function saveCurrentAnswer() {
    if (!activeInterview || !currentQuestion) return
    const answer = currentDraft.trim()
    if (!answer) {
      setPageError('Write an answer before submitting it.')
      return
    }
    setSubmittingAnswer(true)
    setPageError('')
    setSuccessMessage('')
    try {
      const updated = await submitInterviewAnswer(activeInterview.id, currentQuestion.id, answer)
      setActiveInterview(updated)
      setDraftAnswers((current) => ({ ...current, [currentQuestion.id]: answer }))
      setSuccessMessage('Answer saved and evaluated.')
      await refreshHistory()
    } catch (error) {
      setPageError(getInterviewErrorMessage(error, 'The answer could not be submitted. Please retry.'))
    } finally {
      setSubmittingAnswer(false)
    }
  }

  async function finishInterview() {
    if (!activeInterview || activeInterview.unansweredCount > 0) return
    setFinishing(true)
    setPageError('')
    setSuccessMessage('')
    try {
      const completed = await completeInterview(activeInterview.id)
      setActiveInterview(completed)
      setSuccessMessage('Interview completed. Your practice report is ready.')
      await refreshHistory()
    } catch (error) {
      setPageError(getInterviewErrorMessage(error, 'The interview could not be completed.'))
    } finally {
      setFinishing(false)
    }
  }

  async function openInterview(summary: InterviewSummary) {
    setOpeningId(summary.id)
    setPageError('')
    setSuccessMessage('')
    try {
      const interview = await fetchInterview(summary.id)
      setActiveInterview(interview)
      setDraftAnswers(Object.fromEntries(
        interview.questions
          .filter((question) => question.answerSubmitted)
          .map((question) => [question.id, question.answer ?? '']),
      ))
      const firstUnanswered = interview.questions.findIndex((question) => !question.answerSubmitted)
      setCurrentQuestionIndex(firstUnanswered < 0 ? 0 : firstUnanswered)
    } catch (error) {
      setPageError(getInterviewErrorMessage(error, 'The saved interview could not be opened.'))
    } finally {
      setOpeningId('')
    }
  }

  async function removeInterview(summary: InterviewSummary) {
    if (!window.confirm(`Delete this ${summary.careerName} interview session? This cannot be undone.`)) return
    setDeletingId(summary.id)
    setPageError('')
    setSuccessMessage('')
    try {
      await deleteInterview(summary.id)
      if (activeInterview?.id === summary.id) {
        setActiveInterview(null)
        setDraftAnswers({})
      }
      await refreshHistory()
      setSuccessMessage('Interview session deleted.')
    } catch (error) {
      setPageError(getInterviewErrorMessage(error, 'The interview session could not be deleted.'))
    } finally {
      setDeletingId('')
    }
  }

  if (loading) {
    return <div className="interview-loading"><LoaderCircle className="interview-spinner" size={20} /> Loading interview preparation…</div>
  }

  if (loadError || !catalog) {
    return (
      <div className="interview-page">
        <div className="interview-alert is-error" role="alert">
          <AlertCircle size={16} /><span>{loadError || 'Career information is unavailable.'}</span>
          <button className="interview-button secondary" onClick={retryInitialLoad} type="button"><RefreshCw size={14} /> Retry</button>
        </div>
      </div>
    )
  }

  return (
    <div className="interview-page">
      <section className="interview-hero">
        <div>
          <div className="interview-eyebrow"><span /> PRACTICE WITH PURPOSE</div>
          <h1>Interview Preparation<span>.</span></h1>
          <p>Practice role-specific questions, review transparent feedback, and keep your progress for next time.</p>
        </div>
        <div className="interview-hero-mark"><MessageSquareText size={25} /><span>Build confidence<br />one answer at a time</span></div>
      </section>

      <div className="interview-disclaimer">
        <Sparkles size={16} />
        <span><strong>Practice assessment only.</strong> Rule-based feedback uses simple text cues and does not verify facts, make hiring decisions, or predict employment success.</span>
      </div>
      {pageError && <div className="interview-alert is-error" role="alert"><AlertCircle size={16} />{pageError}</div>}
      {successMessage && <div className="interview-alert is-success" role="status"><CheckCircle2 size={16} />{successMessage}</div>}

      <div className="interview-layout">
        <section className="interview-panel interview-setup">
          <div className="interview-section-heading">
            <div><span className="interview-kicker">SESSION CONFIGURATION</span><h2>Start a practice interview</h2></div>
            <span className="interview-icon-bubble"><Target size={17} /></span>
          </div>
          <div className="interview-profile-tabs" role="group" aria-label="Profile source">
            <button aria-pressed={profileType === 'student'} className={profileType === 'student' ? 'is-selected' : ''} onClick={() => setProfileType('student')} type="button">
              <GraduationCap size={15} /> Existing student
            </button>
            <button aria-pressed={profileType === 'manual'} className={profileType === 'manual' ? 'is-selected' : ''} onClick={() => setProfileType('manual')} type="button">
              <UserRound size={15} /> Manual demo profile
            </button>
          </div>

          <form onSubmit={handleGenerate}>
            {profileType === 'student' ? (
              <label className="interview-field">
                <span>Student record</span>
                <select value={studentId} onChange={(event) => setStudentId(event.target.value)}>
                  <option value="">Select an existing student</option>
                  {catalog.students.map((student) => (
                    <option key={student.studentId} value={student.studentId}>{student.fullName} · {student.studentId}</option>
                  ))}
                </select>
                {catalog.students.length === 0 && <small>No stored students are available. Switch to a manual demo profile.</small>}
              </label>
            ) : (
              <div className="interview-manual-note">
                <UserRound size={15} /><span><strong>Manual demo profile.</strong> Only the skills you select are used; no student record, academic history, or achievement is assumed.</span>
              </div>
            )}

            <label className="interview-field">
              <span>Target career</span>
              <select value={careerId} onChange={(event) => setCareerId(event.target.value)} required>
                <option value="">Select a role from the career catalog</option>
                {catalog.careers.map((career) => <option key={career.id} value={career.id}>{career.name}</option>)}
              </select>
            </label>

            {profileType === 'manual' && (
              <div className="interview-field">
                <label htmlFor="interview-skill-search">Current self-reported skills <small>(optional)</small></label>
                <input
                  className="interview-text-input"
                  id="interview-skill-search"
                  onChange={(event) => setSkillQuery(event.target.value)}
                  placeholder="Search configured skills"
                  value={skillQuery}
                />
                {manualSkills.length > 0 && (
                  <div className="interview-selected-skills">
                    {manualSkills.map((skill) => (
                      <button key={skill} onClick={() => toggleManualSkill(skill)} type="button" aria-label={`Remove ${skill}`}><Check size={11} />{skill}<span aria-hidden="true">×</span></button>
                    ))}
                  </div>
                )}
                <div className="interview-skill-options">
                  {visibleSkills.map((skill) => <button key={skill} onClick={() => toggleManualSkill(skill)} type="button">{skill}</button>)}
                  {visibleSkills.length === 0 && <span>No matching skills.</span>}
                </div>
              </div>
            )}

            <label className="interview-field">
              <span>Resume analysis <small>(optional)</small></span>
              <select value={resumeAnalysisId} onChange={(event) => setResumeAnalysisId(event.target.value)}>
                <option value="">Do not use resume skills</option>
                {catalog.resumeAnalyses.map((resume) => (
                  <option key={resume.id} value={resume.id}>{resume.fileName} · {formatDate(resume.createdAt)}</option>
                ))}
              </select>
              <small>Choose a specific analysis. Resume records are not automatically linked to students.</small>
            </label>

            <div className="interview-form-row">
              <label className="interview-field">
                <span>Difficulty</span>
                <select value={difficulty} onChange={(event) => setDifficulty(event.target.value as InterviewDifficulty)}>
                  {difficulties.map((level) => <option key={level} value={level}>{level}</option>)}
                </select>
              </label>
              <label className="interview-field">
                <span>Interview type</span>
                <select value={interviewType} onChange={(event) => setInterviewType(event.target.value as InterviewType)}>
                  {interviewTypes.map((type) => <option key={type} value={type}>{type}</option>)}
                </select>
              </label>
            </div>

            <label className="interview-field">
              <span>Number of questions</span>
              <input
                className="interview-text-input"
                max={20}
                min={3}
                onChange={(event) => setQuestionCount(event.target.value)}
                type="number"
                value={questionCount}
              />
              <small>Choose 3–20 questions for one session.</small>
            </label>

            <fieldset className="interview-generation-mode">
              <legend>Question generation</legend>
              <label>
                <input checked={generationMode === 'rules'} onChange={() => { setGenerationMode('rules'); setConsentToGemini(false) }} type="radio" />
                <span><strong>Rule-based demo</strong><small>Explainable templates using the career catalog; recommended default.</small></span>
              </label>
              <label className={catalog.aiAvailable ? '' : 'is-disabled'}>
                <input
                  checked={generationMode === 'gemini'}
                  disabled={!catalog.aiAvailable}
                  onChange={() => setGenerationMode('gemini')}
                  type="radio"
                />
                <span><strong>Gemini-enhanced questions</strong><small>{catalog.aiAvailable ? 'Optional; requires your explicit consent.' : 'Unavailable: Gemini is not configured on the backend.'}</small></span>
              </label>
              {generationMode === 'gemini' && catalog.aiAvailable && (
                <label className="interview-consent">
                  <input checked={consentToGemini} onChange={(event) => setConsentToGemini(event.target.checked)} type="checkbox" />
                  <span>I consent to send the selected career name and configured role requirements to Gemini for question generation. No student ID, marks, attendance, or resume text will be sent.</span>
                </label>
              )}
            </fieldset>

            {selectedCareer && (
              <div className="interview-career-preview">
                <strong>{selectedCareer.name}</strong>
                <span>{selectedCareer.requiredTechnicalSkills.length} technical skills · {selectedCareer.requiredSoftSkills.length} soft skills from the catalog</span>
              </div>
            )}

            <button className="interview-button primary" disabled={generating || !careerId} type="submit">
              {generating ? <LoaderCircle className="interview-spinner" size={15} /> : <Sparkles size={15} />}
              {generating ? 'Preparing interview…' : 'Generate interview'}
              {!generating && <ArrowRight size={15} />}
            </button>
          </form>
        </section>

        <aside className="interview-history-panel">
          <section className="interview-panel">
            <div className="interview-section-heading">
              <div><span className="interview-kicker">SESSION LIBRARY</span><h2>Interview history</h2></div>
              <span className="interview-history-count">{history.length}</span>
            </div>
            {history.length === 0 ? (
              <div className="interview-history-empty">
                <FileText size={21} /><strong>No saved interviews yet</strong>
                <span>Your sessions and submitted answers will appear here.</span>
              </div>
            ) : (
              <div className="interview-history-list">
                {history.map((session) => (
                  <article className={`interview-history-item${activeInterview?.id === session.id ? ' is-active' : ''}`} key={session.id}>
                    <button className="interview-history-open" disabled={openingId === session.id} onClick={() => openInterview(session)} type="button">
                      <span className={`interview-history-status${session.status === 'completed' ? ' is-complete' : ''}`}>
                        {session.status === 'completed' ? <CheckCircle2 size={15} /> : <Clock3 size={15} />}
                      </span>
                      <span className="interview-history-copy">
                        <strong>{session.careerName}</strong>
                        <small>{session.profileType === 'student' ? `Student ${session.studentId}` : session.profileLabel} · {formatDate(session.createdAt)}</small>
                        <small>{session.difficulty} · {session.interviewType} · {session.answeredCount}/{session.questionCount} answered</small>
                        {session.status === 'completed' && <b>{session.overallScore}% demo score</b>}
                        <em>{session.status === 'completed' ? 'View report' : 'Continue interview'}</em>
                      </span>
                    </button>
                    <button
                      aria-label={`Delete ${session.careerName} interview`}
                      className="interview-delete-button"
                      disabled={deletingId === session.id}
                      onClick={() => removeInterview(session)}
                      type="button"
                    >
                      <Trash2 size={14} />
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
          <div className="interview-history-note">
            <MessageSquareText size={15} /><span>Unfinished sessions can be reopened. Completed reports remain available until deleted.</span>
          </div>
        </aside>
      </div>

      {activeInterview
        ? <InterviewWorkspace
            interview={activeInterview}
            currentIndex={currentQuestionIndex}
            draft={currentDraft}
            hasUnsubmittedEdits={hasUnsubmittedEdits}
            savingAnswer={submittingAnswer}
            finishing={finishing}
            onNavigate={setCurrentQuestionIndex}
            onDraftChange={updateDraft}
            onSubmitAnswer={saveCurrentAnswer}
            onFinish={finishInterview}
          />
        : (
          <section className="interview-empty-workspace">
            <div><MessageSquareText size={23} /></div>
            <h2>Your interview workspace</h2>
            <p>Configure a role-specific practice session, or reopen a saved session from your history.</p>
          </section>
        )}
    </div>
  )
}

function InterviewWorkspace({
  interview,
  currentIndex,
  draft,
  hasUnsubmittedEdits,
  savingAnswer,
  finishing,
  onNavigate,
  onDraftChange,
  onSubmitAnswer,
  onFinish,
}: {
  interview: InterviewSession
  currentIndex: number
  draft: string
  hasUnsubmittedEdits: boolean
  savingAnswer: boolean
  finishing: boolean
  onNavigate: (index: number) => void
  onDraftChange: (questionId: number, answer: string) => void
  onSubmitAnswer: () => void
  onFinish: () => void
}) {
  const question = interview.questions[currentIndex]
  if (!question) return null

  const answerIsCurrent = question.answerSubmitted && !hasUnsubmittedEdits
  const canFinish = interview.unansweredCount === 0 && interview.status === 'in_progress'

  return (
    <section className="interview-workspace">
      <div className="interview-workspace-heading">
        <div>
          <span className="interview-kicker">{interview.status === 'completed' ? 'COMPLETED PRACTICE SESSION' : 'ACTIVE PRACTICE SESSION'}</span>
          <h2>{interview.careerName}</h2>
          <p>{interview.difficulty} · {interview.interviewType} · {interview.generationMode === 'gemini' ? 'Gemini question set' : 'Rule-based demo questions'}</p>
        </div>
        <div className="interview-progress-summary">
          <strong>{interview.progressPercentage}%</strong>
          <span>{interview.answeredCount} of {interview.questionCount} answered</span>
          <div className="interview-progress-track" role="progressbar" aria-label="Interview completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={interview.progressPercentage}>
            <span style={{ width: `${interview.progressPercentage}%` }} />
          </div>
        </div>
      </div>

      <InterviewEvidenceSummary interview={interview} />

      <div className="interview-question-layout">
        <nav className="interview-question-nav" aria-label="Interview questions">
          <strong>Questions</strong>
          {interview.questions.map((item, index) => (
            <button
              aria-current={index === currentIndex ? 'step' : undefined}
              className={`${index === currentIndex ? 'is-current' : ''}${item.answerSubmitted ? ' is-answered' : ''}`}
              key={item.id}
              onClick={() => onNavigate(index)}
              type="button"
            >
              <span>{String(index + 1).padStart(2, '0')}</span>
              <small>{item.answerSubmitted ? 'Submitted' : 'Unanswered'}</small>
            </button>
          ))}
        </nav>

        <article className="interview-question-card">
          <div className="interview-question-meta">
            <span className={`interview-category-tag is-${question.category}`}>{questionCategories[question.category]}</span>
            <span>Question {currentIndex + 1} of {interview.questionCount}</span>
            <span className={`interview-answer-state${question.answerSubmitted ? ' is-submitted' : ''}`}>
              {question.answerSubmitted ? 'Answer submitted' : 'Not answered'}
            </span>
          </div>
          <h3>{question.prompt}</h3>
          <p className="interview-focus-skill"><Target size={13} /> Focus: {question.focusSkill}</p>

          <label className="interview-answer-field">
            <span>Your answer</span>
            <textarea
              disabled={interview.status === 'completed'}
              maxLength={5000}
              onChange={(event) => onDraftChange(question.id, event.target.value)}
              placeholder="Write an honest response. You can use examples from class, a personal project, volunteering, or work."
              value={draft}
            />
            <small>{draft.length}/5,000 characters · empty answers cannot be submitted</small>
          </label>

          {answerIsCurrent && question.evaluation && (
            <AnswerEvaluation question={question} />
          )}
          {hasUnsubmittedEdits && <p className="interview-unsaved-note">You have edits not yet submitted; the saved evaluation is hidden until you update your answer.</p>}

          {interview.status === 'in_progress' && (
            <div className="interview-question-actions">
              <button className="interview-button secondary" disabled={currentIndex === 0 || savingAnswer} onClick={() => onNavigate(currentIndex - 1)} type="button">
                <ArrowLeft size={14} /> Previous
              </button>
              <button className="interview-button primary submit-answer-button" disabled={savingAnswer || !draft.trim()} onClick={onSubmitAnswer} type="button">
                {savingAnswer ? <LoaderCircle className="interview-spinner" size={14} /> : <Check size={14} />}
                {savingAnswer ? 'Saving answer…' : question.answerSubmitted ? 'Update answer' : 'Submit answer'}
              </button>
              <button className="interview-button secondary" disabled={currentIndex >= interview.questions.length - 1 || savingAnswer} onClick={() => onNavigate(currentIndex + 1)} type="button">
                Next <ArrowRight size={14} />
              </button>
            </div>
          )}
        </article>
      </div>

      {interview.status === 'in_progress' ? (
        <div className="interview-finish-row">
          <span>{interview.unansweredCount > 0
            ? `${interview.unansweredCount} unanswered question${interview.unansweredCount === 1 ? '' : 's'} remain.`
            : 'All questions have submitted answers. You can finish and save your report.'}</span>
          <button className="interview-button primary" disabled={!canFinish || finishing || savingAnswer} onClick={onFinish} type="button">
            {finishing ? <LoaderCircle className="interview-spinner" size={14} /> : <CheckCircle2 size={14} />}
            {finishing ? 'Finishing…' : 'Finish interview'}
          </button>
        </div>
      ) : interview.report ? (
        <InterviewReport report={interview.report} />
      ) : null}
      <p className="interview-context-note">{interview.context.note}</p>
    </section>
  )
}

function InterviewEvidenceSummary({ interview }: { interview: InterviewSession }) {
  const { context } = interview
  const academic = context.academic
  return (
    <section className="interview-evidence-summary">
      <div className="interview-evidence-heading">
        <span className="interview-kicker">PROFILE EVIDENCE USED</span>
        <small>Evidence informs practice questions only; it is not treated as proof of ability.</small>
      </div>
      <div className="interview-evidence-grid">
        <article>
          <UserRound size={14} />
          <strong>Profile</strong>
          <span>{context.student
            ? `${context.student.studentId} · ${context.student.course}`
            : 'Manual demo profile'}</span>
          {context.selfReportedSkills.length > 0 && <small>Self-reported: {context.selfReportedSkills.join(', ')}</small>}
        </article>
        <article>
          <GraduationCap size={14} />
          <strong>Academic context</strong>
          <span>{academic.available
            ? `${academic.assessmentCount} stored assessments${academic.averageScore === null ? '' : ` · ${academic.averageScore}% average`}`
            : 'No stored academic marks used'}</span>
          {academic.relevantSubjects.length > 0 && <small>Career-relevant subjects: {academic.relevantSubjects.map((subject) => `${subject.subject} ${subject.averagePercentage}%`).join(' · ')}</small>}
          {academic.strengths.length > 0 && <small>Recorded strengths: {academic.strengths.join(', ')}</small>}
          {academic.areasForReview.length > 0 && <small>Areas for review: {academic.areasForReview.join(', ')}</small>}
        </article>
        <article>
          <Clock3 size={14} />
          <strong>Attendance context</strong>
          <span>{context.attendance.available
            ? `${context.attendance.percentage}% across ${context.attendance.totalDays} recorded days`
            : 'No stored attendance used'}</span>
          <small>Context only; attendance does not change answer scores.</small>
        </article>
        <article>
          <FileText size={14} />
          <strong>Resume skills</strong>
          <span>{context.resume
            ? `${context.resume.detectedSkills.length} skills from the selected analysis`
            : 'No resume analysis selected'}</span>
          {context.resume && context.resume.detectedSkills.length > 0 && <small>{context.resume.detectedSkills.join(', ')}</small>}
        </article>
      </div>
      <p>{context.note}</p>
    </section>
  )
}

function AnswerEvaluation({ question }: { question: InterviewSession['questions'][number] }) {
  const evaluation = question.evaluation
  if (!evaluation) return null
  return (
    <section className="interview-answer-evaluation">
      <div className="interview-evaluation-heading">
        <div><span className="interview-kicker">DEMO ANSWER FEEDBACK</span><h4>{evaluation.label}</h4></div>
        <strong>{evaluation.score}<small>/100</small></strong>
      </div>
      <div className="interview-criteria-grid">
        {evaluation.criteria.map((criterion) => (
          <article key={criterion.name}>
            <div><strong>{criterion.name}</strong><b>{criterion.score}%</b></div>
            <div className="interview-criterion-track"><span style={{ width: `${criterion.score}%` }} /></div>
            <p>{criterion.explanation}</p>
          </article>
        ))}
      </div>
      <div className="interview-feedback-columns">
        <div><h5>Strengths</h5><ul>{evaluation.strengths.map((item) => <li key={item}>{item}</li>)}</ul></div>
        <div><h5>Improve next</h5><ul>{evaluation.areasForImprovement.map((item) => <li key={item}>{item}</li>)}</ul></div>
      </div>
      <div className="interview-guidance"><strong>Suggested answer guidance</strong><p>{evaluation.answerGuidance}</p></div>
      <div className="interview-guidance"><strong>Further practice</strong><ul>{evaluation.learningRecommendations.map((item) => <li key={item}>{item}</li>)}</ul></div>
      <small className="interview-evaluation-disclaimer">{evaluation.disclaimer}</small>
    </section>
  )
}

function InterviewReport({ report }: { report: NonNullable<InterviewSession['report']> }) {
  return (
    <section className="interview-report">
      <div className="interview-report-score">
        <span className="interview-kicker">FINAL PRACTICE REPORT</span>
        <strong>{report.overallScore}<small>/100</small></strong>
        <span>{report.scoreLabel} · {report.answeredCount}/{report.questionCount} answers</span>
      </div>
      <div className="interview-report-columns">
        <article><h3><CheckCircle2 size={15} /> Strengths</h3>
          {report.strengths.length > 0 ? <ul>{report.strengths.map((item) => <li key={item}>{item}</li>)}</ul> : <p>No strengths were identified by the demo rubric.</p>}
        </article>
        <article><h3><Target size={15} /> Areas for improvement</h3>
          {report.areasForImprovement.length > 0 ? <ul>{report.areasForImprovement.map((item) => <li key={item}>{item}</li>)}</ul> : <p>No improvement notes were generated.</p>}
        </article>
      </div>
      <div className="interview-report-learning">
        <h3><GraduationCap size={15} /> Recommended further learning</h3>
        <ul>{report.learningRecommendations.map((item) => <li key={item}>{item}</li>)}</ul>
      </div>
      <p className="interview-report-disclosure">{report.criteriaDisclosure}<br />{report.disclaimer}</p>
    </section>
  )
}

export default InterviewPreparationPage
