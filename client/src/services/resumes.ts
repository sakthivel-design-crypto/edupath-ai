import axios from 'axios'
import { apiClient } from './api'

export type ResumeAnalysisMode = 'rules' | 'gemini'

export type ResumeRole = {
  id: string
  name: string
  requiredSkills: string[]
}

export type ResumeCriterion = {
  name: string
  weight: number
  points: number
  explanation: string
}

export type ResumeAnalysis = {
  analysisMode: ResumeAnalysisMode
  analysisLabel: string
  summary: string
  atsReadiness: {
    score: number
    label: string
    criteria: ResumeCriterion[]
    disclaimer: string
  }
  targetRole: { id: string; name: string }
  roleMatch: {
    percentage: number
    matchedSkills: string[]
    missingSkills: string[]
    requiredSkills: string[]
    suggestedKeywords: string[]
    recommendations: string[]
  }
  skills: {
    technical: string[]
    soft: string[]
    targetRoleMatched: string[]
    targetRoleMissing: string[]
  }
  education: { present: boolean; degreeTypes: string[] }
  experience: { present: boolean; quantifiedAchievementSignals: number }
  projects: { present: boolean; estimatedProjectCount: number }
  certifications: { present: boolean; detectedCount: number }
  achievements: { quantifiedAchievementSignals: number; sectionDetected: boolean }
  structure: {
    sections: string[]
    hasContact: boolean
    completeness: number
    missingSections: string[]
    wordCount: number
  }
  aiInsights?: {
    provider: 'Gemini'
    summary: string
    strengths: string[]
    recommendations: string[]
    textSentToProvider: string
  }
}

export type ResumeRecord = {
  id: string
  fileName: string
  extension: '.pdf' | '.docx'
  sizeBytes: number
  targetRoleId: string
  targetRoleName: string
  analysisMode: ResumeAnalysisMode
  createdAt: string
  analysis: ResumeAnalysis
}

type ResumeListResponse = {
  resumes: ResumeRecord[]
  roles: ResumeRole[]
  aiAvailable: boolean
  maxUploadBytes: number
  maxUploadMegabytes: number
}

type ResumeResponse = { resume: ResumeRecord }

export type ResumeUploadProgress = (progress: number) => void

export async function fetchResumes(signal?: AbortSignal) {
  const response = await apiClient.get<ResumeListResponse>('/resumes', { signal })
  return response.data
}

export async function fetchResume(id: string, signal?: AbortSignal) {
  const response = await apiClient.get<ResumeResponse>(`/resumes/${encodeURIComponent(id)}`, { signal })
  return response.data.resume
}

export async function analyzeResume(
  file: File,
  targetRoleId: string,
  analysisMode: ResumeAnalysisMode,
  consentToGemini: boolean,
  onProgress: ResumeUploadProgress,
) {
  const formData = new FormData()
  formData.append('resume', file)
  formData.append('targetRoleId', targetRoleId)
  formData.append('analysisMode', analysisMode)
  formData.append('consentToGemini', String(consentToGemini))
  const response = await apiClient.post<{ resume: ResumeRecord }>(
    '/resumes/analyze',
    formData,
    {
      onUploadProgress(event) {
        if (event.total) onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)))
      },
    },
  )
  return response.data.resume
}

export async function deleteResume(id: string) {
  const response = await apiClient.delete<{ deleted: boolean; id: string }>(
    `/resumes/${encodeURIComponent(id)}`,
  )
  return response.data
}

export function getResumeErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError<{ error?: string }>(error)) {
    return error.response?.data?.error ?? fallback
  }
  return fallback
}
