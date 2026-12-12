import { API_BASE_URL } from './config'

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    ...options,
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
  return request('/auth/session', { method: 'POST' })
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
  })
}

export function login({ email, password, remember }) {
  return request('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, remember }),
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
  return request('/auth/logout', { method: 'POST' })
}

export function deleteAccount() {
  return request('/api/account', { method: 'DELETE' })
}