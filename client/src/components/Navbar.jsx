import { Link, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import AccountMenu from './AccountMenu'
import { getProfile } from '../api'

// Full navbar used by the Welcome page (logged out) and by every page once
// the user is signed in. The Sign up and Log in pages do NOT use this —
// they use AuthTopBar instead, which matches the mockup's slimmer header
// for those two screens.

// Derives avatar initials from whatever real identity data we have. Google
// logins have a real name; anonymous sessions have neither a name nor an
// email, so this falls back to '?' rather than ever showing fake initials.
function getInitials(name, email) {
  if (name && name.trim()) {
    const parts = name.trim().split(/\s+/)
    const first = parts[0][0] || ''
    const last = parts.length > 1 ? parts[parts.length - 1][0] : ''
    const initials = (first + last).toUpperCase()
    return initials || '?'
  }
  if (email && email.trim()) {
    return email.trim()[0].toUpperCase()
  }
  return '?'
}

function Navbar({ authed = false }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [profile, setProfile] = useState(null)

  useEffect(() => {
    if (!authed) {
      setProfile(null)
      return
    }
    let cancelled = false
    getProfile()
      .then((data) => {
        if (!cancelled) setProfile(data)
      })
      .catch(() => {
        // Not fatal to the navbar itself - just falls back to the '?'
        // placeholder below rather than breaking navigation.
        if (!cancelled) setProfile(null)
      })
    return () => {
      cancelled = true
    }
  }, [authed])

  const name = profile?.name || null
  const email = profile?.email || null
  const initials = getInitials(name, email)

  return (
    <nav
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 'var(--space-md) var(--space-xl)',
        backgroundColor: 'var(--color-bg)',
        borderBottom: '1px solid var(--color-border)',
        position: 'relative',
      }}
    >
      <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', textDecoration: 'none' }}>
        <span
          style={{
            width: 20,
            height: 20,
            borderRadius: 5,
            backgroundColor: 'var(--color-primary)',
            display: 'inline-block',
          }}
        />
        <span
          style={{
            fontFamily: 'var(--font-heading)',
            fontWeight: 600,
            color: 'var(--color-text)',
            fontSize: 'var(--font-size-lg)',
          }}
        >
          SkillMesh
        </span>
      </Link>

      {authed ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-lg)' }}>
          <NavLink to="/profile">Profile</NavLink>
          <NavLink to="/matches">Matches</NavLink>
          <NavLink to="/saved">Saved</NavLink>
          <button
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="Account menu"
            style={{
              width: 32,
              height: 32,
              borderRadius: '50%',
              backgroundColor: 'var(--color-primary)',
              color: 'white',
              border: 'none',
              fontSize: 'var(--font-size-xs)',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {initials}
          </button>
          {menuOpen && (
            <AccountMenu
              onClose={() => setMenuOpen(false)}
              name={name}
              email={email}
              initials={initials}
            />
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-lg)' }}>
          <Link to="/login" style={{ color: 'var(--color-text)', textDecoration: 'none' }}>
            Log in
          </Link>
          <Link to="/signup">
            <button
              style={{
                backgroundColor: 'var(--color-primary)',
                color: 'white',
                border: 'none',
                padding: '8px 16px',
                borderRadius: 'var(--radius-sm)',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              Sign up
            </button>
          </Link>
        </div>
      )}
    </nav>
  )
}

function NavLink({ to, children }) {
  const { pathname } = useLocation()
  const active = pathname === to || pathname.startsWith(to + '/')
  return (
    <Link
      to={to}
      style={{
        color: 'var(--color-text)',
        textDecoration: active ? 'underline' : 'none',
        fontWeight: active ? 600 : 400,
        fontSize: 'var(--font-size-sm)',
      }}
    >
      {children}
    </Link>
  )
}

export default Navbar