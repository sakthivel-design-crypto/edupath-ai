import axios from 'axios'
import { apiClient } from './api'

export type StudentStatus = 'active' | 'inactive'
export type Gender = 'Female' | 'Male' | 'Non-binary' | 'Other' | 'Prefer not to say'
export type AttendanceStatus = 'Present' | 'Absent' | 'Late'

export type StudentInput = {
  studentId: string
  fullName: string
  email: string
  phoneNumber: string
  dateOfBirth: string
  gender: Gender
  department: string
  course: string
  academicYear: string
  semester: number
  enrollmentDate: string
  status: StudentStatus
}

export type AttendanceSummary = {
  totalDays: number
  attendedDays: number
  presentDays: number
  lateDays: number
  absentDays: number
  percentage: number | null
}

export type AttendanceRecord = {
  id: number
  date: string
  status: AttendanceStatus
  createdAt: string
  updatedAt: string
}

export type StudentRecord = {
  id: number
  studentId: string
  fullName: string
  department: string
  course: string
  academicYear: string
  semester: number
  status: StudentStatus
  attendanceDays: number
  attendedDays: number
  attendancePercentage: number | null
}

export type StudentProfile = StudentRecord & {
  email: string
  phoneNumber: string
  dateOfBirth: string
  gender: Gender
  enrollmentDate: string
  createdAt: string
  updatedAt: string
  attendanceSummary: AttendanceSummary
  attendanceRecords: AttendanceRecord[]
}

export type StudentDashboardSummary = {
  totalStudents: number
  departmentCount: number
  activeStudents: number
  attendanceDays: number
  averageAttendance: number | null
}

type StudentsResponse = {
  students: StudentRecord[]
  summary: StudentDashboardSummary
}

type StudentResponse = { student: StudentProfile }
type StudentMutationResponse = {
  student: StudentRecord
  summary: StudentDashboardSummary
}
type AttendanceResponse = {
  attendanceRecord: AttendanceRecord
  wasUpdated: boolean
  attendanceSummary: AttendanceSummary
}

export async function fetchStudents(signal?: AbortSignal) {
  const response = await apiClient.get<StudentsResponse>('/students', { signal })
  return response.data
}

export async function fetchStudent(id: number, signal?: AbortSignal) {
  const response = await apiClient.get<StudentResponse>(`/students/${id}`, { signal })
  return response.data.student
}

export async function createStudent(input: StudentInput) {
  const response = await apiClient.post<StudentMutationResponse>('/students', input)
  return response.data
}

export async function updateStudent(id: number, input: StudentInput) {
  const response = await apiClient.put<StudentMutationResponse>(`/students/${id}`, input)
  return response.data
}

export async function deleteStudent(id: number) {
  const response = await apiClient.delete<{ deleted: boolean; studentId: string }>(`/students/${id}`)
  return response.data
}

export async function recordAttendance(
  id: number,
  input: { date: string; status: AttendanceStatus },
) {
  const response = await apiClient.post<AttendanceResponse>(`/students/${id}/attendance`, input)
  return response.data
}

export function getStudentErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError<{ error?: string }>(error)) {
    return error.response?.data?.error ?? fallback
  }

  return fallback
}
