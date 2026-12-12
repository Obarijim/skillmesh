import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { deleteAccount, logout } from '../api'

function AccountMenu({ onClose, name, email, initials }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const navigate = useNavigate()

  const displayInitials = initials || '?'
  const displayName = name || 'Account'
  const displayEmail = email || 'No email on file'

  async function handleLogout() {
    setBusy(true)
    setError(null)
    try {
      await logout()
      onClose()
      navigate('/')
      window.location.href = '/'
    } catch (err) {
      setBusy(false)
      setError(err.message)
    }
  }

  async function handleDeleteAccount() {
    const confirmed = window.confirm(
      'Delete your account? This permanently removes your resume data, ' +
        'saved jobs, and match history. This cannot be undone.'
    )
    if (!confirmed) return

    setBusy(true)
    setError(null)
    try {
      await deleteAccount()
      onClose()
      window.location.href = '/'
    } catch (err) {
      setBusy(false)
      setError(err.message)
    }
  }

  return (
    <div
      style={{
        position: 'absolute',
        top: '100%',
        right: 0,
        marginTop: 8,
        width: 280,
        backgroundColor: 'var(--color-bg)',
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius)',
        boxShadow: 'var(--shadow-card)',
        zIndex: 10,
        padding: 'var(--space-md)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-sm)',
          paddingBottom: 'var(--space-md)',
          borderBottom: '1px solid var(--color-border)',
        }}
      >
        <span
          style={{
            width: 32,
            height: 32,
            borderRadius: '50%',
            backgroundColor: 'var(--color-primary)',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 'var(--font-size-xs)',
            fontWeight: 600,
          }}
        >
          {displayInitials}
        </span>
        <div>
          <div style={{ fontWeight: 600 }}>{displayName}</div>
          <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>{displayEmail}</div>
        </div>
      </div>

      <MenuItem to="/profile" onClick={onClose}>
        Edit skills &amp; resume
      </MenuItem>

      <div style={{ borderTop: '1px solid var(--color-border)', margin: 'var(--space-sm) 0' }} />

      <MenuItem onClick={handleLogout} disabled={busy}>
        Log out
      </MenuItem>
      <MenuItem onClick={handleDeleteAccount} disabled={busy} danger>
        Delete account
      </MenuItem>

      {error && (
        <p style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)', marginTop: 'var(--space-sm)', marginBottom: 0 }}>
          {error}
        </p>
      )}
    </div>
  )
}

function MenuItem({ to, children, onClick, danger, disabled }) {
  const style = {
    display: 'block',
    padding: '8px 4px',
    fontSize: 'var(--font-size-sm)',
    color: danger ? 'var(--color-danger)' : 'var(--color-text)',
    textDecoration: 'none',
    cursor: disabled ? 'default' : 'pointer',
    opacity: disabled ? 0.5 : 1,
    background: 'none',
    border: 'none',
    width: '100%',
    textAlign: 'left',
  }
  if (to) {
    return (
      <Link to={to} style={style} onClick={onClick}>
        {children}
      </Link>
    )
  }
  return (
    <button type="button" style={style} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}

export default AccountMenu