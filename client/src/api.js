import { API_BASE_URL } from './config'

// --- Bearer-token auth -----------------------------------------------------
// Why a token in localStorage instead of the cookie this used to rely on:
// the frontend (vercel.app) and backend (onrender.com) are different
// origins, which made our old session cookie a third-party cookie from the
// browser's point of view. Browsers increasingly block those outright
// (Chrome does by default in Incognito, and is rolling it out more broadly) -
// when that happens, login/signup succeed on the server but the browser
// silently refuses to store or resend the cookie, so the user bounces back
// to the login page even with the correct password. A token sent as a
// normal `Authorization` header has no cookie policy applied to it at all.
// See server/app/auth_tokens.py for the matching server-side half of this.
const AUTH_TOKEN_KEY = 'skillmesh_auth_token'

export function getAuthToken() {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY)
  } catch {
    // Some private-browsing modes / lockdown settings throw on localStorage
    // access rather than simply being unavailable - treat that the same as
    // "no token stored" instead of crashing the app.
    return null
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token)
    } else {
      localStorage.removeItem(AUTH_TOKEN_KEY)
    }
  } catch {
    // Can't persist it - nothing more to do here; the rest of this page load
    // still works off the in-memory value that triggered this call.
  }
}

export function clearAuthToken() {
  setAuthToken(null)
}

async function request(path, options = {}) {
  const token = getAuthToken()
  const headers = { ...(options.headers || {}) }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  })

  if (!response.ok) {
    const body = await response.text().catch(() => '')
    throw new Error(`Request to ${path} failed (${response.status}): ${body}`)
  }

  const contentType = response.headers.get('content-type') || ''
  return contentType.includes('application/json') ? response.json() : response.text()
}

export function getMe() {
  return request('/api/me')
}

// The shared `request()` helper above throws a plain Error whose message is
// "Request to <path> failed (<status>): <raw body text>" for any non-2xx
// response. The backend's auth errors come back as JSON (e.g.
// {"detail": "Invalid email or password"}), so this pulls the real status
// code and message back out instead of showing that raw string to the user.
// Falls back to a generic message if the body isn't JSON or doesn't match
// the expected shape (e.g. a network failure, or the API being unreachable).
export function parseApiError(error) {
  const match = /\((\d+)\): ([\s\S]*)$/.exec((error && error.message) || '')
  if (!match) {
    return { status: null, detail: 'Something went wrong. Please try again.' }
  }
  const status = Number(match[1])
  let detail = match[2]
  try {
    const parsed = JSON.parse(detail)
    if (parsed && typeof parsed.detail === 'string') {
      detail = parsed.detail
    }
  } catch {
    // Body wasn't JSON - fall back to the raw text.
  }
  return { status, detail }
}

export function startAnonymousSession() {
  return request('/auth/session', { method: 'POST' }).then((data) => {
    if (data && data.token) setAuthToken(data.token)
    return data
  })
}

export function signup({ name, email, password, acceptedTerms }) {
  return request('/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      email,
      password,
      accepted_terms: acceptedTerms,
    }),
  }).then((data) => {
    if (data && data.token) setAuthToken(data.token)
    return data
  })
}

export function login({ email, password, remember }) {
  return request('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, remember }),
  }).then((data) => {
    if (data && data.token) setAuthToken(data.token)
    return data
  })
}

export function getReturningUserHint(email) {
  const query = new URLSearchParams({ email })
  return request(`/auth/returning-user-hint?${query.toString()}`)
}

export function uploadResume(file, consent) {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('consent', consent ? 'true' : 'false')
  return request('/api/cv/upload', {
    method: 'POST',
    body: formData,
  })
}

export function deleteMyData() {
  return request('/api/cv/delete', { method: 'DELETE' })
}

export function getProfile() {
  return request('/api/profile')
}

export function getMatches(params = {}) {
  const query = new URLSearchParams()
  if (params.minScore !== undefined && params.minScore !== null) {
    query.set('min_score', params.minScore)
  }
  if (params.q) {
    query.set('q', params.q)
  }
  if (params.limit !== undefined && params.limit !== null) {
    query.set('limit', params.limit)
  }
  const queryString = query.toString()
  return request(`/api/matches${queryString ? `?${queryString}` : ''}`)
}

export function getJobDetail(jobId) {
  return request(`/api/jobs/${jobId}`)
}

export function saveJob(jobId) {
  return request(`/api/jobs/${jobId}/save`, { method: 'POST' })
}

export function unsaveJob(jobId) {
  return request(`/api/jobs/${jobId}/save`, { method: 'DELETE' })
}

export function getSavedJobs() {
  return request('/api/saved')
}

export function logout() {
  // Tokens are stateless and can't be revoked server-side (see
  // server/app/auth_tokens.py), so signing out is really a client-side
  // action: forget the token so this browser stops sending it. Still ping
  // the backend for symmetry, but a network hiccup there should never stop
  // the user from actually being signed out locally.
  return request('/auth/logout', { method: 'POST' })
    .catch(() => {})
    .finally(() => clearAuthToken())
}

export function deleteAccount() {
  return request('/api/account', { method: 'DELETE' }).then((data) => {
    clearAuthToken()
    return data
  })
}