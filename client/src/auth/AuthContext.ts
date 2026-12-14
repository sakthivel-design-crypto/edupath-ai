import { createContext } from 'react'

export type AuthProfile = {
  uid: string
  email: string | null
  displayName: string | null
  photoUrl: string | null
}

export type AuthContextValue = {
  user: AuthProfile | null
  loading: boolean
  error: string | null
  clearError: () => void
  signInWithGoogle: () => Promise<void>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
