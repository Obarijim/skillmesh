import { useState } from 'react'

export function OAuthButton({ label, href, onClick }) {
  const style = {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    gap: 'var(--space-sm)',
    backgroundColor: 'var(--color-bg)',
    border: '1px solid var(--color-border)',
    borderRadius: 'var(--radius-sm)',
    padding: '10px var(--space-md)',
    marginBottom: 'var(--space-sm)',
    cursor: 'pointer',
    fontSize: 'var(--font-size-sm)',
    textDecoration: 'none',
    color: 'var(--color-text)',
  }
  const dot = (
    <span
      style={{
        width: 18,
        height: 18,
        borderRadius: '50%',
        backgroundColor: 'var(--color-bg-subtle)',
        border: '1px solid var(--color-border)',
      }}
    />
  )
  return href ? (
    <a href={href} onClick={onClick} style={style}>{dot}{label}</a>
  ) : (
    <button type="button" onClick={onClick} style={style}>{dot}{label}</button>
  )
}

export function Field({ label, type = 'text', placeholder, value, onChange, action, topRight }) {
  // Password fields get a real show/hide toggle. Any `action` text passed in
  // for a password field is ignored in favor of this - it used to be a
  // static "Show" label with no onClick at all. Non-password fields keep
  // the old behavior exactly (whatever `action` text the caller passes,
  // rendered as plain text with no click handler).
  const [visible, setVisible] = useState(false)
  const isPassword = type === 'password'
  const effectiveType = isPassword ? (visible ? 'text' : 'password') : type
  const effectiveAction = isPassword ? (visible ? 'Hide' : 'Show') : action

  return (
    <div style={{ marginBottom: 'var(--space-md)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <label style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>{label}</label>
        {topRight}
      </div>
      <div style={{ position: 'relative' }}>
        <input
          type={effectiveType}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          style={{
            width: '100%',
            boxSizing: 'border-box',
            padding: '10px 12px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--color-border)',
            fontSize: 'var(--font-size-base)',
          }}
        />
        {effectiveAction && (
          <span
            onClick={isPassword ? () => setVisible((v) => !v) : undefined}
            style={{
              position: 'absolute',
              right: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              fontSize: 'var(--font-size-xs)',
              color: 'var(--color-primary)',
              cursor: isPassword ? 'pointer' : 'default',
              userSelect: 'none',
            }}
          >
            {effectiveAction}
          </span>
        )}
      </div>
    </div>
  )
}

export function PasswordStrength({ password }) {
  const pct = Math.min(password.length / 10, 1) * 100
  const label = password.length === 0 ? '' : password.length < 6 ? 'weak' : password.length < 10 ? 'okay' : 'strong'
  return (
    <div style={{ marginBottom: 'var(--space-sm)' }}>
      <div style={{ height: 4, backgroundColor: 'var(--color-border)', borderRadius: 2 }}>
        <div
          style={{
            width: `${pct}%`,
            height: '100%',
            backgroundColor: 'var(--color-primary)',
            borderRadius: 2,
            transition: 'width 0.2s',
          }}
        />
      </div>
      {label && (
        <div style={{ textAlign: 'right', fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', marginTop: 2 }}>
          {label} &middot; 8+ chars
        </div>
      )}
    </div>
  )
}