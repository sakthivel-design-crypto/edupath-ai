import axios from 'axios'
import { apiClient } from './api'

export type LearningTaskStatus = 'Not Started' | 'In Progress' | 'Completed'

export type LearningPathTask = {
  id: string
  type: 'skill' | 'project' | 'milestone'
  title: string
  status: LearningTaskStatus
  evidenced?: boolean
  gap?: boolean
}

export type LearningPathProgress = {
  totalTasks: number
  completedTasks: number
  remainingTasks: number
  percentage: number
}

export type LearningPathStage = {
  id: string
  sequence: number
  title: string
  requiredSkills: string[]
  learningTopics: string[]
  project: string
  certifications: Array<{ name: string; label: string }>
  resources: Array<{ name: string; label: string }>
  estimatedDuration: string
  expectedOutcome: string
  milestone: string
  academicFocus: string[]
  tasks: LearningPathTask[]
  progress: LearningPathProgress
}

export type LearningPath = {
  id: string
  studentId: string | null
  careerId: string
  careerName: string
  profileType: 'student' | 'manual'
  profileLabel: string
  createdAt: string
  updatedAt: string
  student: {
    studentId: string
    course: string
    department: string
    academicYear: string
    semester: number
  } | null
  sources: {
    academic: { available: boolean; assessmentCount: number }
    attendance: { available: boolean; totalDays: number; percentage: number | null }
    resume: { available: boolean; analysisId?: string; detectedSkillCount: number }
    selfReportedSkills: string[]
  }
  learningGaps: {
    requiredSkills: string[]
    evidencedSkills: string[]
    matchingSkills: string[]
    missingSkills: string[]
    academicSubjectsForReview: string[]
  }
  academicContext: {
    available: boolean
    assessmentCount: number
    averageScore: number | null
    strengths: string[]
    weaknesses: string[]
    relevantSubjectSignals: Array<{
      subject: string
      averagePercentage: number
      assessmentCount: number
      signal: 'strength' | 'review' | 'recorded'
    }>
    learningGaps: string[]
    note: string
  }
  attendanceContext: {
    available: boolean
    totalDays: number
    attendedDays: number
    percentage: number | null
    pacingNote: string
  }
  stages: LearningPathStage[]
  progress: LearningPathProgress
  disclaimer: string
}

export type LearningPathSummary = Pick<
  LearningPath,
  'id' | 'studentId' | 'careerId' | 'careerName' | 'profileType' | 'profileLabel' |
  'createdAt' | 'updatedAt' | 'progress'
> & {
  missingSkillCount: number
}

export type LearningPathInput = {
  profileType: 'student' | 'manual'
  careerId: string
  studentId?: string
  resumeAnalysisId?: string
  profile?: { skills: string[] }
}

export async function fetchLearningPaths(signal?: AbortSignal) {
  const response = await apiClient.get<{ learningPaths: LearningPathSummary[] }>(
    '/learning-paths',
    { signal },
  )
  return response.data.learningPaths
}

export async function fetchLearningPath(id: string, signal?: AbortSignal) {
  const response = await apiClient.get<{ learningPath: LearningPath }>(
    `/learning-paths/${encodeURIComponent(id)}`,
    { signal },
  )
  return response.data.learningPath
}

export async function generateLearningPath(input: LearningPathInput) {
  const response = await apiClient.post<{ learningPath: LearningPath }>(
    '/learning-paths/generate',
    input,
  )
  return response.data.learningPath
}

export async function updateLearningPathProgress(
  id: string,
  updates: Array<{ taskId: string; status: LearningTaskStatus }>,
) {
  const response = await apiClient.put<{ learningPath: LearningPath }>(
    `/learning-paths/${encodeURIComponent(id)}/progress`,
    { updates },
  )
  return response.data.learningPath
}

export async function deleteLearningPath(id: string) {
  const response = await apiClient.delete<{ deleted: boolean; id: string }>(
    `/learning-paths/${encodeURIComponent(id)}`,
  )
  return response.data
}

export function getLearningPathErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError<{ error?: string }>(error)) {
    return error.response?.data?.error ?? fallback
  }
  if (error instanceof Error && error.message) return error.message
  return fallback
}
