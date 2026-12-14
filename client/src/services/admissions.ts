import axios from 'axios'
import { apiClient } from './api'

export type EligibilityStatus = 'eligible' | 'not_eligible'

export type AdmissionEnquiry = {
  id: number
  studentName: string
  gradePercentage: number
  previousQualification: string
  preferredCourse: string
  preferredDepartment: string
  academicYear: string
  eligibilityStatus: EligibilityStatus
  eligibilityReason: string
  createdAt: string
}

export type EligibilityCriteria = {
  type: 'demo'
  minimumPercentage: number
  description: string
}

export type AdmissionEnquiryInput = {
  studentName: string
  email: string
  phoneNumber: string
  dateOfBirth: string
  gradePercentage: number
  previousQualification: string
  preferredCourse: string
  preferredDepartment: string
  academicYear: string
}

type AdmissionsResponse = {
  enquiries: AdmissionEnquiry[]
  eligibilityCriteria: EligibilityCriteria
}

type AdmissionResponse = {
  enquiry: AdmissionEnquiry
  eligibilityCriteria: EligibilityCriteria
}

export async function fetchAdmissions(signal?: AbortSignal) {
  const response = await apiClient.get<AdmissionsResponse>('/admissions', { signal })
  return response.data
}

export async function submitAdmission(input: AdmissionEnquiryInput) {
  const response = await apiClient.post<AdmissionResponse>('/admissions', input)
  return response.data
}

export function getAdmissionsErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError<{ error?: string }>(error)) {
    return error.response?.data?.error ?? fallback
  }

  return fallback
}
