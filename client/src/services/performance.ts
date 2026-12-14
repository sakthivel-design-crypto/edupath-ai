import axios from 'axios'
import { apiClient } from './api'

export type PerformanceClassification =
  | 'Excellent Performance'
  | 'Good Performance'
  | 'Average Performance'
  | 'Needs Improvement'
  | 'At Academic Risk'

export type PerformanceRecordInput = {
  studentId: string
  subject: string
  semester: number
  internalAssessmentMarks: number
  assignmentMarks: number
  examinationMarks: number
  assessmentDate: string
}

export type PerformanceRecord = PerformanceRecordInput & {
  id: number
  fullName: string
  department: string
  course: string
  academicYear: string
  internalMaximum: number
  assignmentMaximum: number
  examinationMaximum: number
  totalMarks: number
  totalPossible: number
  grade: string
  scorePercentage: number
  createdAt: string
  updatedAt: string
}

export type PerformanceRules = {
  type: 'demo'
  totalMaximum: number
  componentMaximums: {
    internalAssessment: number
    assignment: number
    examination: number
  }
  gradeMinimums: {
    A: number
    B: number
    C: number
    D: number
  }
  prediction: {
    riskScoreBelow: number
    riskAttendanceBelow: number
    attendanceTarget: number
    excellentAttendanceMinimum: number
  }
  disclaimer: string
}

export type AnalyticsStudentOption = {
  id: number
  studentId: string
  fullName: string
  department: string
  course: string
  assessmentCount: number
}

export type AnalyticsOverview = {
  summary: {
    totalStudentsAnalyzed: number
    assessmentCount: number
    averageAcademicScore: number | null
    attendancePercentage: number | null
    studentsAtAcademicRisk: number
    excellentPerformers: number
    performanceImprovementRate: number | null
    studentsComparedForImprovement: number
    attendanceDaysAnalyzed: number
  }
  students: AnalyticsStudentOption[]
  semesterTrends: Array<{
    academicYear: string
    semester: number
    label: string
    averagePercentage: number
    assessmentCount: number
  }>
  subjectAverages: Array<{
    subject: string
    averagePercentage: number
    assessmentCount: number
  }>
  distribution: Array<{
    classification: PerformanceClassification
    count: number
  }>
  attendanceVsPerformance: Array<{
    studentId: string
    fullName: string
    attendancePercentage: number
    averageScore: number
    classification: PerformanceClassification
  }>
  topPerformers: Array<{
    studentId: string
    fullName: string
    department: string
    averageScore: number
    classification: PerformanceClassification
  }>
  studentsNeedingSupport: Array<{
    studentId: string
    fullName: string
    department: string
    averageScore: number
    attendancePercentage: number | null
    classification: PerformanceClassification
    factors: string[]
  }>
  predictionRules: {
    gradeMinimums: {
      excellent: number
      good: number
      average: number
      atRiskScoreBelow: number
    }
    riskAttendanceBelow: number
    attendanceTarget: number
    excellentAttendanceMinimum: number
    lateCountsAsAttended: boolean
    disclaimer: string
  }
  recommendationLabel: string
}

export type StudentAnalytics = {
  student: {
    id: number
    studentId: string
    fullName: string
    department: string
    course: string
    academicYear: string
    semester: number
  }
  assessmentCount: number
  averageScore: number | null
  attendanceSummary: {
    totalDays: number
    attendedDays: number
    presentDays: number
    lateDays: number
    absentDays: number
    percentage: number | null
  }
  prediction: {
    classification: PerformanceClassification | null
    factors: string[]
  } | null
  academicHistory: PerformanceRecord[]
  subjectAverages: Array<{
    subject: string
    averagePercentage: number
    assessmentCount: number
  }>
  semesterTrends: AnalyticsOverview['semesterTrends']
  strengths: Array<{
    subject: string
    averagePercentage: number
  }>
  weaknesses: Array<{
    subject: string
    averagePercentage: number
  }>
  recommendations: string[]
  recommendationLabel: string
}

type RecordsResponse = {
  records: PerformanceRecord[]
  gradingRules: PerformanceRules
}

type RecordResponse = {
  record: PerformanceRecord
  gradingRules: PerformanceRules
}

type StudentRecordsResponse = {
  student: { studentId: string; fullName: string }
  records: PerformanceRecord[]
  gradingRules: PerformanceRules
}

export async function fetchPerformanceOverview(signal?: AbortSignal) {
  const response = await apiClient.get<AnalyticsOverview>('/analytics/overview', { signal })
  return response.data
}

export async function fetchPerformanceRecords(signal?: AbortSignal) {
  const response = await apiClient.get<RecordsResponse>('/performance', { signal })
  return response.data
}

export async function fetchStudentPerformance(studentId: string, signal?: AbortSignal) {
  const response = await apiClient.get<StudentRecordsResponse>(
    `/performance/student/${encodeURIComponent(studentId)}`,
    { signal },
  )
  return response.data
}

export async function fetchStudentAnalytics(studentId: string, signal?: AbortSignal) {
  const response = await apiClient.get<StudentAnalytics>(
    `/analytics/student/${encodeURIComponent(studentId)}`,
    { signal },
  )
  return response.data
}

export async function createPerformanceRecord(input: PerformanceRecordInput) {
  const response = await apiClient.post<RecordResponse>('/performance', input)
  return response.data
}

export async function updatePerformanceRecord(id: number, input: PerformanceRecordInput) {
  const response = await apiClient.put<RecordResponse>(`/performance/${id}`, input)
  return response.data
}

export async function deletePerformanceRecord(id: number) {
  const response = await apiClient.delete<{ deleted: boolean; id: number }>(`/performance/${id}`)
  return response.data
}

export function getPerformanceErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError<{ error?: string }>(error)) {
    return error.response?.data?.error ?? fallback
  }
  return fallback
}
