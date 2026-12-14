import axios from 'axios'
import { apiClient } from './api'

export type InterviewDifficulty = 'Beginner' | 'Intermediate' | 'Advanced'
export type InterviewType = 'Technical' | 'HR' | 'Mixed'
export type InterviewGenerationMode = 'rules' | 'gemini'
export type InterviewQuestionCategory = 'technical' | 'hr' | 'scenario'

export type InterviewEvaluation = {
  score: number
  criteria: Array<{
    name: string
    score: number
    explanation: string
  }>
  strengths: string[]
  areasForImprovement: string[]
  answerGuidance: string
  learningRecommendations: string[]
  label: string
  disclaimer: string
}

export type InterviewQuestion = {
  id: number
  sequence: number
  category: InterviewQuestionCategory
  focusSkill: string
  prompt: string
  answer: string | null
  answerSubmitted: boolean
  answerGuidance: string | null
  evaluation: InterviewEvaluation | null
  answeredAt: string | null
}

export type InterviewReport = {
  overallScore: number
  scoreLabel: string
  answeredCount: number
  questionCount: number
  strengths: string[]
  areasForImprovement: string[]
  learningRecommendations: string[]
  criteriaDisclosure: string
  disclaimer: string
}

export type InterviewContext = {
  student: {
    studentId: string
    course: string
    department: string
  } | null
  academic: {
    available: boolean
    assessmentCount: number
    averageScore: number | null
    strengths: string[]
    areasForReview: string[]
    relevantSubjects: Array<{
      subject: string
      averagePercentage: number
      assessmentCount: number
      signal: 'strength' | 'review' | 'recorded'
    }>
  }
  attendance: {
    available: boolean
    totalDays: number
    attendedDays: number
    percentage: number | null
  }
  resume: { analysisId: string; detectedSkills: string[] } | null
  selfReportedSkills: string[]
  evidenceSkills: string[]
  note: string
}

export type InterviewSession = {
  id: string
  studentId: string | null
  careerId: string
  careerName: string
  profileType: 'student' | 'manual'
  profileLabel: string
  difficulty: InterviewDifficulty
  interviewType: InterviewType
  generationMode: InterviewGenerationMode
  status: 'in_progress' | 'completed'
  questionCount: number
  answeredCount: number
  unansweredCount: number
  progressPercentage: number
  overallScore: number | null
  context: InterviewContext
  report: InterviewReport | null
  questions: InterviewQuestion[]
  createdAt: string
  updatedAt: string
  completedAt: string | null
}

export type InterviewSummary = Omit<InterviewSession, 'context' | 'report' | 'questions' | 'unansweredCount' | 'progressPercentage'> & {
  unansweredCount?: number
  progressPercentage: number
}

export type InterviewGenerationInput = {
  profileType: 'student' | 'manual'
  careerId: string
  studentId?: string
  resumeAnalysisId?: string
  profile?: { skills: string[] }
  difficulty: InterviewDifficulty
  interviewType: InterviewType
  questionCount: number
  generationMode: InterviewGenerationMode
  consentToGemini: boolean
}

export async function fetchInterviews(signal?: AbortSignal) {
  const response = await apiClient.get<{ interviews: InterviewSummary[] }>(
    '/interviews',
    { signal },
  )
  return response.data.interviews
}

export async function fetchInterview(id: string, signal?: AbortSignal) {
  const response = await apiClient.get<{ interview: InterviewSession }>(
    `/interviews/${encodeURIComponent(id)}`,
    { signal },
  )
  return response.data.interview
}

export async function generateInterview(input: InterviewGenerationInput) {
  const response = await apiClient.post<{ interview: InterviewSession }>(
    '/interviews/generate',
    input,
    { timeout: input.generationMode === 'gemini' ? 35_000 : 10_000 },
  )
  return response.data.interview
}

export async function submitInterviewAnswer(id: string, questionId: number, answer: string) {
  const response = await apiClient.post<{ interview: InterviewSession }>(
    `/interviews/${encodeURIComponent(id)}/answers`,
    { questionId, answer },
  )
  return response.data.interview
}

export async function completeInterview(id: string) {
  const response = await apiClient.post<{ interview: InterviewSession }>(
    `/interviews/${encodeURIComponent(id)}/complete`,
  )
  return response.data.interview
}

export async function deleteInterview(id: string) {
  const response = await apiClient.delete<{ deleted: boolean; id: string }>(
    `/interviews/${encodeURIComponent(id)}`,
  )
  return response.data
}

export function getInterviewErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError<{ error?: string }>(error)) {
    return error.response?.data?.error ?? fallback
  }
  if (error instanceof Error && error.message) return error.message
  return fallback
}
