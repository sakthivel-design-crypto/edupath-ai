import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react'
import axios from 'axios'
import {
  AlertCircle,
  Award,
  BadgeCheck,
  BriefcaseBusiness,
  CheckCircle2,
  ChevronRight,
  FileCheck2,
  FileText,
  FolderKanban,
  GraduationCap,
  History,
  LoaderCircle,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Upload,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  analyzeResume,
  deleteResume,
  fetchResume,
  fetchResumes,
  getResumeErrorMessage,
  type ResumeAnalysis,
  type ResumeAnalysisMode,
  type ResumeRecord,
  type ResumeRole,
} from '../../services/resumes'
import './ResumeAnalyzer.css'

const allowedExtensions = ['.pdf', '.docx']

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(value: string) {
  const date = new Date(`${value.replace(' ', 'T')}Z`)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function getFileValidationError(file: File, maxBytes: number) {
  const extension = file.name.toLowerCase().slice(file.name.lastIndexOf('.'))
  if (!allowedExtensions.includes(extension)) return 'Choose a PDF or DOCX file.'
  if (file.size === 0) return 'This file is empty. Choose a readable resume.'
  if (file.size > maxBytes) return `File exceeds the ${formatBytes(maxBytes)} upload limit.`
  return ''
}

function TagList({ values, tone = 'default', emptyText }: { values: string[]; tone?: 'default' | 'match' | 'missing'; emptyText: string }) {
  if (values.length === 0) return <p className="resume-muted">{emptyText}</p>
  return (
    <div className={`resume-tags resume-tags-${tone}`}>
      {values.map((value) => <span key={value}>{value}</span>)}
    </div>
  )
}

function SectionStatus({
  title,
  present,
  detail,
  icon: Icon,
}: {
  title: string
  present: boolean
  detail: string
  icon: LucideIcon
}) {
  return (
    <article className="resume-section-status">
      <span className={`resume-section-status-icon${present ? ' is-present' : ''}`}><Icon size={15} /></span>
      <span><strong>{title}</strong><small>{detail}</small></span>
      {present ? <CheckCircle2 size={15} className="resume-section-check" /> : <span className="resume-section-missing">Missing</span>}
    </article>
  )
}

function AnalysisPanel({ record }: { record: ResumeRecord }) {
  const analysis: ResumeAnalysis = record.analysis
  const criteriaTotal = analysis.atsReadiness.criteria.reduce((sum, item) => sum + item.weight, 0)
  return (
    <section className="resume-analysis-panel">
      <div className="resume-result-header">
        <div>
          <div className="resume-result-kicker"><BadgeCheck size={14} /> {analysis.analysisLabel}</div>
          <h2>{record.fileName}</h2>
          <p>{record.targetRoleName} · Analyzed {formatDate(record.createdAt)}</p>
        </div>
        <span className="resume-private-label"><LockKeyhole size={13} /> Private file</span>
      </div>

      <div className="resume-score-grid">
        <article className="resume-score-card resume-score-ats">
          <div className="resume-score-number">{analysis.atsReadiness.score}<small>/100</small></div>
          <div className="resume-score-copy"><strong>Demo ATS readiness</strong><span>{analysis.atsReadiness.label}</span></div>
          <div className="resume-score-track"><i style={{ width: `${analysis.atsReadiness.score}%` }} /></div>
          <p>{analysis.atsReadiness.disclaimer}</p>
        </article>
        <article className="resume-score-card resume-score-match">
          <div className="resume-score-number">{analysis.roleMatch.percentage}<small>%</small></div>
          <div className="resume-score-copy"><strong>Role skill match</strong><span>{record.targetRoleName}</span></div>
          <div className="resume-score-track"><i style={{ width: `${analysis.roleMatch.percentage}%` }} /></div>
          <p>{analysis.roleMatch.matchedSkills.length} of {analysis.roleMatch.requiredSkills.length} configured role skills detected.</p>
        </article>
      </div>

      <div className="resume-summary-box">
        <Sparkles size={16} />
        <p>{analysis.summary}</p>
      </div>

      {analysis.aiInsights && (
        <div className="resume-ai-insights">
          <h3><Sparkles size={15} /> Gemini-generated insights</h3>
          <p className="resume-ai-disclosure">{analysis.aiInsights.textSentToProvider}</p>
          {analysis.aiInsights.strengths.length > 0 && (
            <div className="resume-ai-block"><strong>Strengths</strong><ul>{analysis.aiInsights.strengths.map((item) => <li key={item}>{item}</li>)}</ul></div>
          )}
          {analysis.aiInsights.recommendations.length > 0 && (
            <div className="resume-ai-block"><strong>Recommendations</strong><ul>{analysis.aiInsights.recommendations.map((item) => <li key={item}>{item}</li>)}</ul></div>
          )}
        </div>
      )}

      <div className="resume-result-grid">
        <div className="resume-result-column">
          <div className="resume-result-section">
            <div className="resume-section-heading"><h3>Technical skills</h3><span>{analysis.skills.technical.length} detected</span></div>
            <TagList values={analysis.skills.technical} emptyText="No listed technical skills detected." />
          </div>
          <div className="resume-result-section">
            <div className="resume-section-heading"><h3>Soft skills</h3><span>{analysis.skills.soft.length} detected</span></div>
            <TagList values={analysis.skills.soft} emptyText="No listed soft skills detected." />
          </div>
          <div className="resume-result-section">
            <div className="resume-section-heading"><h3>Role skill match</h3><span>{analysis.roleMatch.percentage}%</span></div>
            <strong className="resume-small-label">Matching</strong>
            <TagList values={analysis.roleMatch.matchedSkills} tone="match" emptyText="No configured role skills were detected." />
            <strong className="resume-small-label">Skills not found in the document</strong>
            <TagList values={analysis.roleMatch.missingSkills} tone="missing" emptyText="All configured role skills were detected." />
          </div>
        </div>

        <div className="resume-result-column">
          <div className="resume-result-section">
            <div className="resume-section-heading"><h3>Resume sections</h3><span>{analysis.structure.completeness}% complete</span></div>
            <div className="resume-section-status-list">
              <SectionStatus title="Education" present={analysis.education.present} detail={analysis.education.degreeTypes.join(', ') || 'Education details'} icon={GraduationCap} />
              <SectionStatus title="Experience" present={analysis.experience.present} detail={`${analysis.experience.quantifiedAchievementSignals} quantified achievement signals`} icon={BriefcaseBusiness} />
              <SectionStatus title="Projects" present={analysis.projects.present} detail={`${analysis.projects.estimatedProjectCount} project detail lines`} icon={FolderKanban} />
              <SectionStatus title="Certifications" present={analysis.certifications.present} detail={`${analysis.certifications.detectedCount} certification signals`} icon={Award} />
              <SectionStatus title="Achievements" present={analysis.achievements.sectionDetected || analysis.achievements.quantifiedAchievementSignals > 0} detail={`${analysis.achievements.quantifiedAchievementSignals} achievement signals`} icon={Target} />
            </div>
            <p className="resume-structure-footnote">{analysis.structure.wordCount} words · {analysis.structure.hasContact ? 'Email and phone detected' : 'Contact details may be incomplete'} · Sections: {analysis.structure.sections.join(', ') || 'none detected'}</p>
          </div>
          <div className="resume-result-section">
            <div className="resume-section-heading"><h3>ATS demo score breakdown</h3><span>{criteriaTotal} points possible</span></div>
            <div className="resume-criteria-list">
              {analysis.atsReadiness.criteria.map((criterion) => (
                <div className="resume-criterion" key={criterion.name}>
                  <div><strong>{criterion.name}</strong><span>{criterion.points}/{criterion.weight}</span></div>
                  <p>{criterion.explanation}</p>
                  <div className="resume-criterion-track"><i style={{ width: `${criterion.weight ? (criterion.points / criterion.weight) * 100 : 0}%` }} /></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="resume-recommendation-grid">
        <div className="resume-recommendation-card">
          <h3><Sparkles size={15} /> Recommended improvements</h3>
          <ul>{analysis.roleMatch.recommendations.map((item) => <li key={item}>{item}</li>)}</ul>
        </div>
        <div className="resume-recommendation-card resume-keywords-card">
          <h3><Target size={15} /> Suggested role keywords</h3>
          <TagList values={analysis.roleMatch.suggestedKeywords} tone="missing" emptyText="No missing configured keywords for this role." />
          <p>Only add keywords that honestly describe the candidate's experience.</p>
        </div>
      </div>
    </section>
  )
}

export default function ResumeAnalyzerPage() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [history, setHistory] = useState<ResumeRecord[]>([])
  const [roles, setRoles] = useState<ResumeRole[]>([])
  const [aiAvailable, setAiAvailable] = useState(false)
  const [maxUploadBytes, setMaxUploadBytes] = useState(5 * 1024 * 1024)
  const [selectedRole, setSelectedRole] = useState('')
  const [analysisMode, setAnalysisMode] = useState<ResumeAnalysisMode>('rules')
  const [consentToGemini, setConsentToGemini] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState('')
  const [listLoading, setListLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [processingStatus, setProcessingStatus] = useState('')
  const [deletingId, setDeletingId] = useState('')
  const [selectedResume, setSelectedResume] = useState<ResumeRecord | null>(null)
  const [pageError, setPageError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetchResumes(controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return
        setHistory(response.resumes)
        setRoles(response.roles)
        setAiAvailable(response.aiAvailable)
        setMaxUploadBytes(response.maxUploadBytes)
        setSelectedRole((current) => current || response.roles[0]?.id || '')
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted && !axios.isCancel(error)) {
          setPageError(getResumeErrorMessage(error, 'Could not load resume history.'))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setListLoading(false)
      })
    return () => controller.abort()
  }, [])

  function chooseFile(nextFile?: File) {
    if (!nextFile) return
    setSuccessMessage('')
    setPageError('')
    const error = getFileValidationError(nextFile, maxUploadBytes)
    setFileError(error)
    setFile(error ? null : nextFile)
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    chooseFile(event.target.files?.[0])
    event.target.value = ''
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    chooseFile(event.dataTransfer.files[0])
  }

  async function submitResume(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSuccessMessage('')
    setPageError('')
    if (!file) {
      setFileError('Choose a PDF or DOCX resume first.')
      return
    }
    if (!selectedRole) {
      setPageError('No target job roles are configured on the server.')
      return
    }
    if (analysisMode === 'gemini' && !consentToGemini) {
      setPageError('Confirm that you want to send extracted resume text to Google Gemini.')
      return
    }

    setUploading(true)
    setUploadProgress(0)
    setProcessingStatus('Uploading resume…')
    try {
      const resume = await analyzeResume(
        file,
        selectedRole,
        analysisMode,
        consentToGemini,
        (progress) => {
          setUploadProgress(progress)
          if (progress >= 100) setProcessingStatus('Extracting text and analyzing…')
        },
      )
      setHistory((current) => [resume, ...current.filter((item) => item.id !== resume.id)])
      setSelectedResume(resume)
      setSuccessMessage(`${resume.fileName} was analyzed and saved to private history.`)
      setFile(null)
      setFileError('')
    } catch (error) {
      setPageError(getResumeErrorMessage(error, 'The resume could not be analyzed.'))
    } finally {
      setUploading(false)
      setProcessingStatus('')
    }
  }

  async function openResume(id: string) {
    setPageError('')
    try {
      const resume = await fetchResume(id)
      setSelectedResume(resume)
    } catch (error) {
      setPageError(getResumeErrorMessage(error, 'Could not load this resume analysis.'))
    }
  }

  async function removeResume(resume: ResumeRecord) {
    if (!window.confirm(`Delete "${resume.fileName}" and its private file? This cannot be undone.`)) return
    setDeletingId(resume.id)
    setPageError('')
    setSuccessMessage('')
    try {
      await deleteResume(resume.id)
      setHistory((current) => current.filter((item) => item.id !== resume.id))
      if (selectedResume?.id === resume.id) setSelectedResume(null)
      setSuccessMessage('Resume analysis and associated private file deleted.')
    } catch (error) {
      setPageError(getResumeErrorMessage(error, 'Could not delete this resume.'))
    } finally {
      setDeletingId('')
    }
  }

  const selectedRoleData = roles.find((role) => role.id === selectedRole)

  if (listLoading) {
    return <div className="resume-loading" role="status"><LoaderCircle size={20} className="resume-spinner" /> Loading resume analyzer…</div>
  }

  if (pageError && roles.length === 0) {
    return (
      <div className="resume-page">
        <div className="resume-alert resume-alert-error" role="alert"><AlertCircle size={17} />{pageError}</div>
        <button type="button" className="resume-button resume-button-secondary" onClick={() => window.location.reload()}>Retry</button>
      </div>
    )
  }

  return (
    <div className="resume-page">
      <div className="resume-welcome">
        <div>
          <div className="resume-eyebrow"><span /> CAREER INTELLIGENCE · DOCUMENT INSIGHTS</div>
          <h1>AI Resume Analyzer</h1>
          <p>Review resume structure, skills, and role alignment with clear demo criteria.</p>
        </div>
        <span className="resume-demo-badge"><ShieldCheck size={14} /> Transparent analysis</span>
      </div>

      <div className="resume-privacy-note">
        <LockKeyhole size={18} />
        <p><strong>Private by design.</strong> Original files are stored outside public directories. Extracted text is not stored in the database, included in API responses, or written to application logs.</p>
      </div>

      {pageError && <div className="resume-alert resume-alert-error" role="alert"><AlertCircle size={17} />{pageError}<button type="button" aria-label="Dismiss error" onClick={() => setPageError('')}><X size={15} /></button></div>}
      {successMessage && <div className="resume-alert resume-alert-success" role="status"><CheckCircle2 size={17} />{successMessage}</div>}

      <div className="resume-main-grid">
        <section className="resume-panel resume-upload-panel">
          <div className="resume-panel-heading">
            <span className="resume-panel-icon"><Upload size={17} /></span>
            <div><h2>Upload a resume</h2><p>PDF or DOCX · Maximum {formatBytes(maxUploadBytes)}</p></div>
          </div>

          <form onSubmit={submitResume}>
            <div
              className={`resume-dropzone${file ? ' resume-dropzone-selected' : ''}${fileError ? ' resume-dropzone-error' : ''}`}
              onDragOver={(event) => event.preventDefault()}
              onDrop={onDrop}
            >
              <input ref={inputRef} className="resume-file-input" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={onFileChange} aria-label="Choose a PDF or DOCX resume" />
              <span className="resume-drop-icon">{file ? <FileCheck2 size={21} /> : <Upload size={21} />}</span>
              <strong>{file ? file.name : 'Drop your resume here'}</strong>
              <span>{file ? formatBytes(file.size) : 'or browse PDF and DOCX files'}</span>
              <button type="button" className="resume-browse-button" onClick={() => inputRef.current?.click()} disabled={uploading}>Browse files</button>
              {file && <button type="button" className="resume-remove-file" aria-label="Remove selected resume" onClick={() => { setFile(null); setFileError('') }} disabled={uploading}><X size={14} /></button>}
            </div>
            {fileError && <p className="resume-field-error" role="alert">{fileError}</p>}

            <label className="resume-field-label" htmlFor="resume-target-role">Target job role</label>
            <select id="resume-target-role" value={selectedRole} onChange={(event) => setSelectedRole(event.target.value)} disabled={uploading || roles.length === 0}>
              {roles.map((role) => <option value={role.id} key={role.id}>{role.name}</option>)}
            </select>
            {selectedRoleData && (
              <div className="resume-role-requirements">
                <span>Configured requirements</span>
                <div>{selectedRoleData.requiredSkills.map((skill) => <i key={skill}>{skill}</i>)}</div>
              </div>
            )}

            <label className="resume-field-label" htmlFor="resume-analysis-mode">Analysis mode</label>
            <select id="resume-analysis-mode" value={analysisMode} onChange={(event) => {
              const nextMode = event.target.value as ResumeAnalysisMode
              setAnalysisMode(nextMode)
              if (nextMode === 'rules') setConsentToGemini(false)
            }} disabled={uploading}>
              <option value="rules">Rule-based demo (server-side, no external AI)</option>
              <option value="gemini" disabled={!aiAvailable}>Gemini-assisted insights{aiAvailable ? '' : ' (not configured)'}</option>
            </select>
            {analysisMode === 'gemini' ? (
              <label className="resume-consent">
                <input type="checkbox" checked={consentToGemini} onChange={(event) => setConsentToGemini(event.target.checked)} disabled={uploading} />
                <span>I consent to send up to 30,000 characters of extracted resume text to Google Gemini for AI-generated insights. Rule-based ATS and role scores remain deterministic; text is not stored in history.</span>
              </label>
            ) : (
              <p className="resume-mode-note"><ShieldCheck size={13} /> Rule-based mode uses the server's skill patterns and score criteria. {aiAvailable ? 'Gemini is configured but is never used unless selected and consented to.' : 'Gemini is not configured; no AI request will be made.'}</p>
            )}

            {uploading && (
              <div className="resume-upload-progress" role="status">
                <div><span>{processingStatus}</span><strong>{uploadProgress}%</strong></div>
                <progress value={uploadProgress} max="100" aria-label="Resume upload progress" />
              </div>
            )}
            <button type="submit" className="resume-button resume-button-primary" disabled={uploading || !file || roles.length === 0}>
              {uploading ? <LoaderCircle size={15} className="resume-spinner" /> : <Sparkles size={15} />}
              {uploading ? 'Analyzing resume…' : 'Analyze resume'}
              {!uploading && <ChevronRight size={15} />}
            </button>
          </form>
          <p className="resume-upload-footnote">Analysis reports only detected signals. It does not verify claims or predict hiring outcomes.</p>
        </section>

        <section className="resume-explainer-panel">
          <div className="resume-panel-heading">
            <span className="resume-panel-icon resume-icon-purple"><Target size={17} /></span>
            <div><h2>How the demo score works</h2><p>Transparent weights · Maximum 100 points</p></div>
          </div>
          <div className="resume-score-weights">
            {[['Role-relevant skills', 30], ['Education details', 15], ['Experience', 20], ['Projects', 15], ['Certifications', 10], ['Resume structure', 10]].map(([label, points]) => (
              <div className="resume-weight-row" key={label}><span>{label}</span><strong>{points} pts</strong></div>
            ))}
          </div>
          <div className="resume-ats-disclaimer"><AlertCircle size={15} /><p>ATS readiness is a transparent demo heuristic, not a result from a commercial ATS. Role requirements are configurable in the server configuration.</p></div>
          <div className="resume-text-handling"><LockKeyhole size={15} /><p>PDF/DOCX extraction runs on the backend. Invalid, image-only, empty, or corrupted files are rejected instead of receiving a false success.</p></div>
        </section>
      </div>

      {selectedResume && <AnalysisPanel record={selectedResume} />}

      <section className="resume-panel resume-history-panel">
        <div className="resume-panel-heading resume-history-heading">
          <span className="resume-panel-icon"><History size={17} /></span>
          <div><h2>Analysis history</h2><p>Stored resume summaries; original documents remain private.</p></div>
          <span className="resume-history-count">{history.length}</span>
        </div>
        {history.length === 0 ? (
          <div className="resume-empty-history"><FileText size={22} /><strong>No resume analyses yet</strong><span>Upload a PDF or DOCX to start a private analysis.</span></div>
        ) : (
          <div className="resume-history-list">
            {history.map((resume) => (
              <article className={`resume-history-item${selectedResume?.id === resume.id ? ' is-selected' : ''}`} key={resume.id}>
                <span className="resume-history-file-icon"><FileText size={17} /></span>
                <button type="button" className="resume-history-open" onClick={() => void openResume(resume.id)}>
                  <strong>{resume.fileName}</strong>
                  <small>{resume.targetRoleName} · {formatDate(resume.createdAt)} · {resume.analysisMode === 'gemini' ? 'Gemini-assisted' : 'Rule-based'}</small>
                </button>
                <span className="resume-history-score"><strong>{resume.analysis.atsReadiness.score}</strong><small>ATS demo</small></span>
                <button type="button" className="resume-history-delete" aria-label={`Delete ${resume.fileName}`} onClick={() => void removeResume(resume)} disabled={deletingId === resume.id}>
                  {deletingId === resume.id ? <LoaderCircle size={15} className="resume-spinner" /> : <Trash2 size={15} />}
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
