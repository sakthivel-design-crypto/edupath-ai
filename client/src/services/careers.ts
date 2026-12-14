import axios from 'axios'
import { apiClient } from './api'

export type CareerAnalysisMode = 'rules' | 'gemini'

export type CareerProfile = {
  interests: string[]
  preferredIndustries: string[]
  preferredDomains: string[]
  skills: string[]
  educationLevel: string
  qualification: string
  careerGoal: string
}

export type CareerRoadmapStep = {
  title: string
  skills: string[]
  project: string
  certifications: string[]
  resources: string[]
  milestone: string
}

export type Career = {
  id: string
  name: string
  industry: string[]
  domains: string[]
  interests: string[]
  goals: string[]
  description: string
  requiredTechnicalSkills: string[]
  requiredSoftSkills: string[]
  recommendedQualifications: string[]
  relatedCourses: string[]
  relevantSubjects: string[]
  responsibilities: string[]
  careerGrowth: string
  certifications: string[]
  roadmap: CareerRoadmapStep[]
}

export type CareerRecommendation = Career & {
  matchPercentage: number
  matchingSkills: string[]
  missingSkills: string[]
  explanation: string[]
  improvements: string[]
  criteria: Array<{
    name: string
    weight: number
    score: number | null
    contribution: number
    explanation: string
    included: boolean
  }>
  availableSignalWeight: number
  academicEvidence: {
    averagePercentage: number
    subjects: Array<{
      subject: string
      averagePercentage: number
      assessmentCount: number
    }>
  } | null
  resumeEvidence: { fileName: string; createdAt: string } | null
  personalizedRoadmap: Array<CareerRoadmapStep & {
    sequence: number
    skillStatus: Array<{ skill: string; alreadySelected: boolean }>
  }>
}

export type CareerStudentOption = {
  studentId: string
  fullName: string
  department: string
  course: string
}

export type CareerResumeOption = {
  id: string
  fileName: string
  createdAt: string
  skills: { technical: string[]; soft: string[] }
}

export type CareerOptions = {
  interests: string[]
  industries: string[]
  domains: string[]
  careerGoals: string[]
  educationLevels: string[]
  skills: string[]
}

export type CareerRecommendationResult = {
  id: string
  createdAt: string
  historySaved: boolean
  analysisMode: CareerAnalysisMode
  analysisLabel: string
  recommendations: CareerRecommendation[]
  sources: {
    student: {
      studentId: string
      department: string
      course: string
      academicYear: string
      semester: number
    } | null
    performance: { available: boolean; recordCount: number; subjectCount: number }
    attendance: {
      available: boolean
      totalDays: number
      attendedDays: number
      percentage: number | null
      scoringUsage: string
    }
    resume: {
      available: boolean
      id?: string
      fileName?: string
      detectedTechnicalSkills?: string[]
      detectedSoftSkills?: string[]
    }
    manualProfile: CareerProfile & { available: boolean }
  }
  scoringDisclosure: string
  aiInsights?: {
    analysisMode: 'gemini'
    analysisLabel: string
    careerInsights: Array<{
      careerId: string
      summary: string
      actions: string[]
    }>
  }
}

export type CareerHistoryItem = {
  id: string
  studentId: string
  resumeAnalysisId: string | null
  analysisMode: CareerAnalysisMode
  createdAt: string
  result: CareerRecommendationResult
}

export type CareerCatalogResponse = {
  careers: Career[]
  options: CareerOptions
  students: CareerStudentOption[]
  resumeAnalyses: CareerResumeOption[]
  demoData: boolean
  aiAvailable: boolean
  disclaimer: string
}

export async function fetchCareers(signal?: AbortSignal) {
  const response = await apiClient.get<CareerCatalogResponse>('/careers', { signal })
  const data = response.data
  if (
    !data ||
    !Array.isArray(data.careers) ||
    !data.options ||
    !Array.isArray(data.options.interests) ||
    !Array.isArray(data.options.industries) ||
    !Array.isArray(data.options.domains) ||
    !Array.isArray(data.options.careerGoals) ||
    !Array.isArray(data.options.educationLevels) ||
    !Array.isArray(data.options.skills) ||
    !Array.isArray(data.students) ||
    !Array.isArray(data.resumeAnalyses) ||
    typeof data.aiAvailable !== 'boolean'
  ) {
    throw new Error('Career catalog response is incomplete.')
  }
  return response.data
}

export async function fetchCareer(id: string, signal?: AbortSignal) {
  const response = await apiClient.get<{ career: Career }>(
    `/careers/${encodeURIComponent(id)}`,
    { signal },
  )
  return response.data.career
}

export async function createCareerRecommendation(input: {
  studentId?: string
  resumeAnalysisId?: string
  profile: CareerProfile
  analysisMode: CareerAnalysisMode
  consentToGemini: boolean
}) {
  const response = await apiClient.post<{ recommendation: CareerRecommendationResult }>(
    '/careers/recommend',
    input,
    { timeout: input.analysisMode === 'gemini' ? 35_000 : 10_000 },
  )
  return response.data.recommendation
}

export async function compareCareers(careerIds: string[]) {
  const response = await apiClient.post<{ careers: Career[]; disclaimer: string }>(
    '/careers/compare',
    { careerIds },
  )
  return response.data
}

export async function fetchCareerHistory(studentId: string, signal?: AbortSignal) {
  const response = await apiClient.get<{ recommendations: CareerHistoryItem[] }>(
    `/careers/recommendations/${encodeURIComponent(studentId)}`,
    { signal },
  )
  return response.data.recommendations
}

export function getCareerErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError<{ error?: string }>(error)) {
    return error.response?.data?.error ?? fallback
  }
  if (error instanceof Error && error.message) return error.message
  return fallback
}
