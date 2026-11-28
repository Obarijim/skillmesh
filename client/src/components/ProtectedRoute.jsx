import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { getMe } from '../api'

function ProtectedRoute({ children }) {
  const [status, setStatus] = useState('checking') // 'checking' | 'authed' | 'unauthed'

  useEffect(() => {
    let active = true
    getMe()
      .then((data) => {
        if (active) setStatus(data.authenticated ? 'authed' : 'unauthed')
      })
      .catch(() => {
        if (active) setStatus('unauthed')
      })
    return () => {
      active = false
    }
  }, [])

  if (status === 'checking') return null
  if (status === 'unauthed') return <Navigate to="/login" replace />
  return children
}

export default ProtectedRoute