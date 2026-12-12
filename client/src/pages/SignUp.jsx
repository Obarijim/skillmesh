import { useState } from 'react'
import AuthTopBar from '../components/AuthTopBar'
import { OAuthButton, Field, PasswordStrength } from '../components/AuthBits'
import { API_BASE_URL } from '../config'
import { signup, parseApiError } from '../api'

const EMAIL_HINT_KEY = 'skillmesh_email_hint'
const TERMS_ERROR = "Please confirm you're a student or professional looking for IT roles, and accept the terms of use, before signing up."

// Screen 02 — Sign up
function SignUp() {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [termsError, setTermsError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  // The terms checkbox is required before ANY signup method, including
  // Google. For the email form that's enforced for real server-side too
  // (the backend rejects a signup with accepted_terms=false). Google is a
  // full-page redirect with no request body, so there's no way to carry
  // "the box was checked" across it - this click-intercept is the most
  // this method can do, and it's a real limitation, not just belt-and-braces.
  function handleOAuthClick(e) {
    if (!acceptedTerms) {
      e.preventDefault()
      setTermsError(TERMS_ERROR)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (!acceptedTerms) {
      setTermsError(TERMS_ERROR)
      return
    }
    setTermsError('')
    setSubmitting(true)
    try {
      await signup({ name: fullName, email, password, acceptedTerms })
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
      <AuthTopBar prompt="Already registered?" linkLabel="Log in" linkTo="/login" />
      <main style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 'var(--space-xl)' }}>
        <div style={{ width: '100%', maxWidth: 420 }}>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--font-size-xl)', marginBottom: 'var(--space-xs)' }}>
            Create your account
          </h1>
          <p style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-lg)' }}>
            Two minutes, then you add your skills.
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
            <label
              style={{
                display: 'flex',
                gap: 'var(--space-sm)',
                fontSize: 'var(--font-size-xs)',
                color: 'var(--color-text-muted)',
                marginBottom: 'var(--space-md)',
              }}
            >
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => {
                  setAcceptedTerms(e.target.checked)
                  if (e.target.checked) setTermsError('')
                }}
                style={{ marginTop: 3 }}
              />
              I'm a student or professional looking for IT roles, and I accept the terms of use.
            </label>

            {termsError && (
              <p style={{ color: 'var(--color-danger, #c0392b)', fontSize: 'var(--font-size-sm)', marginBottom: 'var(--space-md)' }}>
                {termsError}
              </p>
            )}

            <OAuthButton
              label="Continue with Google"
              href={`${API_BASE_URL}/auth/google/login`}
              onClick={handleOAuthClick}
            />

            <div
              className="label-mono"
              style={{ textAlign: 'center', margin: 'var(--space-md) 0', color: 'var(--color-text-faint)' }}
            >
              or with email
            </div>

            <form onSubmit={handleSubmit}>
              <Field
                label="Full name"
                placeholder="Juan Reyes"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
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
              <PasswordStrength password={password} />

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
                {submitting ? 'Creating account\u2026' : 'Create account'}
              </button>
            </form>
          </div>

          <p style={{ textAlign: 'center', fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', marginTop: 'var(--space-md)' }}>
            Next: add your skills, then see matches.
          </p>
        </div>
      </main>
    </>
  )
}

export default SignUp