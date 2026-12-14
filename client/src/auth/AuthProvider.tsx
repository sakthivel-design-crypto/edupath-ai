import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth'
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { auth, googleProvider } from '../config/firebase'
import { apiClient } from '../services/api'
import { AuthContext, type AuthProfile } from './AuthContext'

function getErrorMessage(error: unknown) {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String(error.code)
      : ''

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in was cancelled. You can try again when ready.'
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the sign-in popup. Allow popups for this site and try again.'
  }
  if (code.startsWith('auth/')) {
    return 'Google sign-in could not be completed. Check your account and try again.'
  }

  return 'Could not verify your session with EduPath AI. Check the backend connection and try again.'
}

async function verifyUser(firebaseUser: FirebaseUser) {
  await firebaseUser.getIdToken()
  const response = await apiClient.post<{ user: AuthProfile }>('/auth/session')
  return response.data.user
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        if (active) {
          setUser(null)
          setLoading(false)
        }
        return
      }

      if (active) setLoading(true)
      try {
        const verifiedUser = await verifyUser(firebaseUser)
        if (active) {
          setUser(verifiedUser)
          setError(null)
        }
      } catch (verificationError) {
        if (active) {
          setUser(null)
          setError(getErrorMessage(verificationError))
        }
        await firebaseSignOut(auth)
      } finally {
        if (active) setLoading(false)
      }
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const signInWithGoogle = useCallback(async () => {
    setError(null)
    setLoading(true)
    try {
      const credential = await signInWithPopup(auth, googleProvider)
      const verifiedUser = await verifyUser(credential.user)
      setUser(verifiedUser)
    } catch (signInError) {
      setError(getErrorMessage(signInError))
      throw signInError
    } finally {
      setLoading(false)
    }
  }, [])

  const signOut = useCallback(async () => {
    setError(null)
    try {
      await firebaseSignOut(auth)
      setUser(null)
    } catch (signOutError) {
      setError(getErrorMessage(signOutError))
    }
  }, [])

  const value = useMemo(
    () => ({
      user,
      loading,
      error,
      clearError: () => setError(null),
      signInWithGoogle,
      signOut,
    }),
    [user, loading, error, signInWithGoogle, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
