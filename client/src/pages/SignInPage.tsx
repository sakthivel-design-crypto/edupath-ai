import { useState } from 'react'
import { GraduationCap, ShieldCheck, Sparkles } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import './SignInPage.css'

export default function SignInPage() {
  const { signInWithGoogle, loading, error, clearError } = useAuth()
  const [submitting, setSubmitting] = useState(false)

  async function handleGoogleSignIn() {
    clearError()
    setSubmitting(true)
    try {
      await signInWithGoogle()
    } catch {
      // The auth provider exposes a user-facing error message.
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-screen">
      <section className="auth-card" aria-labelledby="sign-in-title">
        <div className="auth-brand">
          <div className="auth-brand-mark"><GraduationCap size={24} /></div>
          <span>EduPath<span className="auth-brand-accent"> AI</span></span>
        </div>
        <div className="auth-orbit" aria-hidden="true">
          <div className="auth-orbit-center"><Sparkles size={26} /></div>
          <span className="auth-orbit-node auth-orbit-node-one" />
          <span className="auth-orbit-node auth-orbit-node-two" />
          <span className="auth-orbit-node auth-orbit-node-three" />
        </div>
        <p className="auth-eyebrow">YOUR NEXT STEP STARTS HERE</p>
        <h1 id="sign-in-title">A clearer path to your future.</h1>
        <p className="auth-description">
          Sign in to continue to your personalized education and career workspace.
        </p>
        <button
          className="google-sign-in"
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading || submitting}
        >
          {submitting || loading ? (
            <span className="auth-spinner" aria-hidden="true" />
          ) : (
            <span className="google-g" aria-hidden="true">G</span>
          )}
          {submitting || loading ? 'Verifying your account…' : 'Continue with Google'}
        </button>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <div className="auth-privacy">
          <ShieldCheck size={16} />
          <span>Your account is verified securely. Your Google password is never shared with EduPath AI.</span>
        </div>
        <p className="auth-footer">EDUPATH AI <span>·</span> LEARN · GROW · SUCCEED</p>
      </section>
    </main>
  )
}
