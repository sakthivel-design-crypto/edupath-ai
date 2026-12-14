import axios from 'axios'
import { auth } from '../config/firebase'

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim()

if (import.meta.env.PROD) {
  if (!apiBaseUrl) {
    throw new Error('VITE_API_BASE_URL must point to the deployed API and include /api.')
  }

  let parsedApiUrl: URL
  try {
    parsedApiUrl = new URL(apiBaseUrl)
  } catch {
    throw new Error('VITE_API_BASE_URL must be an absolute HTTPS URL ending in /api.')
  }
  if (
    parsedApiUrl.protocol !== 'https:' ||
    !parsedApiUrl.pathname.replace(/\/+$/, '').endsWith('/api')
  ) {
    throw new Error('VITE_API_BASE_URL must be an absolute HTTPS URL ending in /api.')
  }
}

export const apiClient = axios.create({
  baseURL: apiBaseUrl || '/api',
  timeout: 40000,
})

apiClient.interceptors.request.use(async (config) => {
  const currentUser = auth.currentUser
  if (currentUser) {
    config.headers.set('Authorization', `Bearer ${await currentUser.getIdToken()}`)
  }
  return config
})
