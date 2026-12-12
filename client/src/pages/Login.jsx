import { useEffect, useState } from 'react'
import AuthTopBar from '../components/AuthTopBar'
import { OAuthButton, Field } from '../components/AuthBits'
import { API_BASE_URL } from '../config'
import { login, getReturningUserHint, parseApiError } from '../api'

const EMAIL_HINT_KEY = 'skillmesh_email_hint'

// Screen 03 — Log in
function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  // Real version of the "N new matches since you last signed in" line. It
  // only has something to show for a visitor who has signed in on this
  // browser before (their email is stashed in localStorage on successful
  // login/signup, below) - anyone else gets a generic line instead of a
  // made-up number.
  const [hint, setHint] = useState('Sign in to see what\u2019s new since your last visit.')

  useEffect(() => {
    const storedEmail = localStorage.getItem(EMAIL_HINT_KEY)
    if (!storedEmail) return

    let cancelled = false
    getReturningUserHint(storedEmail)
      .then((data) => {
        if (cancelled) return
        const count = data.new_jobs_count
        setHint(
          count > 0
            ? `${count} new job posting${count === 1 ? '' : 's'} since you last signed in.`
            : 'No new job postings since you last signed in.'
        )
      })
      .catch(() => {
        // Non-critical - leave the generic line in place.
      })

    return () => {
      cancelled = true
    }
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await login({ email, password, remember })
      localStorage.setItem(EMAIL_HINT_KEY, email)
      window.location.href = '/profile'
    } catch (err) {
      const { detail } = parseApiError(err)
      setError(detail)
      setSubmitting(false)
    }
  }

  return (
    <>
      <AuthTopBar prompt="New here?" linkLabel="Sign up" linkTo="/signup" />
      <main style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 'var(--space-xl)' }}>
        <div style={{ width: '100%', maxWidth: 420 }}>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--font-size-xl)', marginBottom: 'var(--space-xs)' }}>
            Welcome back
          </h1>
          <p style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-lg)' }}>
            {hint}
          </p>

          <div
            style={{
              backgroundColor: 'var(--color-bg)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius)',
              padding: 'var(--space-lg)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <OAuthButton label="Continue with Google" href={`${API_BASE_URL}/auth/google/login`} />

            <div
              className="label-mono"
              style={{ textAlign: 'center', margin: 'var(--space-md) 0', color: 'var(--color-text-faint)' }}
            >
              or with email
            </div>

            <form onSubmit={handleSubmit}>
              <Field
                label="Email"
                type="email"
                placeholder="j.reyes@student.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Field
                label="Password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />

              <label
                style={{
                  display: 'flex',
                  gap: 'var(--space-sm)',
                  fontSize: 'var(--font-size-sm)',
                  color: 'var(--color-text-muted)',
                  margin: 'var(--space-md) 0',
                }}
              >
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                Keep me signed in on this device
              </label>

              {error && (
                <p style={{ color: 'var(--color-danger, #c0392b)', fontSize: 'var(--font-size-sm)', marginBottom: 'var(--space-md)' }}>
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                style={{
                  width: '100%',
                  backgroundColor: 'var(--color-primary)',
                  color: 'white',
                  border: 'none',
                  padding: '12px',
                  borderRadius: 'var(--radius-sm)',
                  fontWeight: 600,
                  cursor: submitting ? 'default' : 'pointer',
                  opacity: submitting ? 0.7 : 1,
                }}
              >
                {submitting ? 'Logging in\u2026' : 'Log in'}
              </button>
            </form>
          </div>
        </div>
      </main>
    </>
  )
}

export default Login