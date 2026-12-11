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

export function startAnonymousSession() {
  return request('/auth/session', { method: 'POST' })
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