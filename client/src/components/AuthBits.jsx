import { useState } from 'react'

export function OAuthButton({ label, href, onClick }) {
  // Tracks whether this click is actually going through, so the circle can
  // visibly turn green before the page navigates away - previously it
  // stayed white/neutral forever, which is why users couldn't tell their
  // click had registered at all.
  const [clicked, setClicked] = useState(false)

  function handleClick(e) {
    if (onClick) onClick(e)
    // The caller (e.g. SignUp's terms-of-use check) may have blocked this
    // click by calling preventDefault() itself - respect that and stop
    // here, same as before this change.
    if (e.defaultPrevented) return
    if (!href) {
      setClicked(true)
      return
    }
    // Let a modified click (open in new tab, etc.) behave normally rather
    // than forcing the delayed same-tab navigation below.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return

    e.preventDefault()
    setClicked(true)
    // Long enough for the green flash to actually be visible, short enough
    // that it doesn't feel like a delay before leaving for Google.
    window.setTimeout(() => {
      window.location.href = href
    }, 150)
  }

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
        backgroundColor: clicked ? 'var(--color-primary)' : 'var(--color-bg-subtle)',
        border: `1px solid ${clicked ? 'var(--color-primary)' : 'var(--color-border)'}`,
        transition: 'background-color 0.15s ease, border-color 0.15s ease',
      }}
    />
  )
  return href ? (
    <a href={href} onClick={handleClick} style={style}>{dot}{label}</a>
  ) : (
    <button type="button" onClick={handleClick} style={style}>{dot}{label}</button>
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