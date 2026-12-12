import { useEffect } from 'react'
import { setAuthToken } from '../api'

const EMAIL_HINT_KEY = 'skillmesh_email_hint'

// Where /auth/google/login sends the browser back to after a successful
// Google sign-in. The backend can't set our auth cookie here (see
// server/app/auth_tokens.py / client/src/api.js for why we moved off
// cookies entirely) so instead it puts the new bearer token - and the
// user's email, for the "N new jobs since you last signed in" hint on the
// login page - directly on this URL as query params. This page's only job
// is to pick those up, store the token the same way a normal email/password
// login or signup would, and then get the user straight to their profile
// without ever showing them a login form they don't need to fill in.
function AuthCallback() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const token = params.get('token')
    const email = params.get('email')

    if (!token) {
      // Something went wrong upstream (expired/declined Google auth, a
      // backend error before the token could be issued, or someone landing
      // on this URL directly with no params). There's nothing to sign in
      // with, so send them to the normal login screen instead of leaving
      // them stuck on a blank page.
      window.location.href = '/login'
      return
    }

    setAuthToken(token)
    if (email) {
      localStorage.setItem(EMAIL_HINT_KEY, email)
    }
    window.location.href = '/profile'
  }, [])

  // This page is only ever on screen for the instant it takes the effect
  // above to run - render nothing rather than a flash of unstyled content.
  return null
}

export default AuthCallback