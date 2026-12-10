import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { getJobDetail, getMatches } from '../api'

// Screen 06 — Job detail, "why this matched you"
//
// The old per-skill similarity table (with invented 0.00-1.00 "sim" values)
// is gone - the backend only returns required_skills, nice_to_have_skills,
// and missing_skills, not a per-skill similarity number, so showing one
// would mean making it up. Same for the fixed "Keyword 57%" comparison box
// and the fake "Internship / Students welcome / Posted 3 days ago" pills -
// none of that is stored anywhere, so it's dropped rather than faked.
function JobDetail() {
  const { id } = useParams()
  const [job, setJob] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [sidebarMatches, setSidebarMatches] = useState(null) // null = loading, or no CV

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    getJobDetail(id)
      .then((data) => {
        if (!cancelled) setJob(data)
      })
      .catch((err) => {
        if (!cancelled) setError(err.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [id])

  useEffect(() => {
    getMatches({ limit: 200 })
      .then((data) => setSidebarMatches(data.matches))
      .catch(() => setSidebarMatches(null))
  }, [])

  if (loading) {
    return (
      <>
        <Navbar authed />
        <main style={{ padding: 'var(--space-xl)', maxWidth: 1200, margin: '0 auto' }}>
          <p>Loading job…</p>
        </main>
      </>
    )
  }

  if (error || !job) {
    return (
      <>
        <Navbar authed />
        <main style={{ padding: 'var(--space-xl)', maxWidth: 1200, margin: '0 auto' }}>
          <p style={{ color: 'var(--color-danger)' }}>Couldn't load this job{error ? `: ${error}` : '.'}</p>
        </main>
      </>
    )
  }

  const missingSet = new Set(job.match?.missing_skills || [])

  return (
    <>
      <Navbar authed />
      <main style={{ padding: 'var(--space-xl)', maxWidth: 1200, margin: '0 auto', display: 'flex', gap: 'var(--space-lg)', flexWrap: 'wrap' }}>
        <aside style={{ flex: '0 0 280px', backgroundColor: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius)', height: 'fit-content' }}>
          <div style={{ padding: 'var(--space-md)', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between' }}>
            <span className="label-mono">{sidebarMatches ? `${sidebarMatches.length} matches` : 'Matches'}</span>
            <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>by compatibility</span>
          </div>
          {sidebarMatches === null && (
            <p style={{ padding: 'var(--space-md)', fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
              Upload a resume on your{' '}
              <Link to="/profile" style={{ color: 'var(--color-primary)' }}>
                profile page
              </Link>{' '}
              to see your other matches here.
            </p>
          )}
          {sidebarMatches &&
            sidebarMatches.map((m) => (
              <Link
                key={m.job_id}
                to={`/matches/${m.job_id}`}
                style={{
                  display: 'block',
                  padding: 'var(--space-md)',
                  textDecoration: 'none',
                  color: 'var(--color-text)',
                  borderLeft: m.job_id === job.id ? '3px solid var(--color-primary)' : '3px solid transparent',
                  backgroundColor: m.job_id === job.id ? 'var(--color-bg-subtle)' : 'transparent',
                  borderBottom: '1px solid var(--color-border)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong style={{ fontSize: 'var(--font-size-sm)' }}>{m.title}</strong>
                  <strong style={{ color: 'var(--color-primary)', fontSize: 'var(--font-size-sm)' }}>{m.compatibility_percent}</strong>
                </div>
                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                  {m.company || 'Company not listed'} &middot; {(m.location || 'Location not listed').split(',')[0]}
                </div>
              </Link>
            ))}
        </aside>

        <section style={{ flex: '1 1 500px' }}>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--font-size-xl)', marginBottom: 4 }}>{job.title}</h1>
          <p style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-md)' }}>
            {job.company || 'Company not listed'} &middot; {job.location || 'Location not listed'}
          </p>

          {job.source && (
            <div style={{ display: 'flex', gap: 'var(--space-sm)', marginBottom: 'var(--space-lg)', flexWrap: 'wrap' }}>
              <Pill text={`Source: ${job.source}`} />
            </div>
          )}

          {job.description && (
            <div
              style={{
                backgroundColor: 'var(--color-bg)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius)',
                padding: 'var(--space-lg)',
                marginBottom: 'var(--space-lg)',
                whiteSpace: 'pre-wrap',
                fontSize: 'var(--font-size-sm)',
                color: 'var(--color-text-muted)',
              }}
            >
              {job.description}
            </div>
          )}

          <div
            style={{
              backgroundColor: 'var(--color-bg)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius)',
              padding: 'var(--space-lg)',
              display: 'flex',
              gap: 'var(--space-xl)',
              marginBottom: 'var(--space-lg)',
              flexWrap: 'wrap',
              alignItems: 'center',
            }}
          >
            {job.match ? (
              <div>
                <div style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--font-size-xl)', color: 'var(--color-primary)', fontWeight: 700 }}>
                  {job.match.compatibility_percent}
                  <span style={{ fontSize: 'var(--font-size-sm)' }}>%</span>
                </div>
                <div className="label-mono">Compatibility</div>
              </div>
            ) : (
              <p style={{ color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)', margin: 0 }}>
                Upload a resume on your{' '}
                <Link to="/profile" style={{ color: 'var(--color-primary)' }}>
                  profile page
                </Link>{' '}
                to see your compatibility score for this job.
              </p>
            )}
          </div>

          <div style={{ backgroundColor: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius)', padding: 'var(--space-lg)' }}>
            <strong>Skills for this role</strong>
            <p style={{ color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' }}>
              {job.match
                ? 'Skills crossed out are the ones your resume is missing.'
                : 'Upload a resume to see which of these you already cover.'}
            </p>

            <SkillGroup label="Required" skills={job.required_skills} missingSet={missingSet} neutral={!job.match} />
            <SkillGroup label="Nice to have" skills={job.nice_to_have_skills} missingSet={missingSet} neutral={!job.match} />

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'var(--space-lg)', flexWrap: 'wrap', gap: 'var(--space-md)' }}>
              <div style={{ display: 'flex', gap: 'var(--space-md)' }}>
                <button
                  disabled
                  title="Applying isn't available yet - no apply link is stored for this posting"
                  style={{
                    backgroundColor: 'var(--color-border)',
                    color: 'var(--color-text-muted)',
                    border: 'none',
                    padding: '10px 20px',
                    borderRadius: 'var(--radius-sm)',
                    fontWeight: 600,
                    cursor: 'not-allowed',
                  }}
                >
                  Apply
                </button>
                <button
                  disabled
                  title="Saved jobs aren't available yet"
                  style={{
                    backgroundColor: 'var(--color-bg)',
                    border: '1px solid var(--color-border)',
                    color: 'var(--color-text-muted)',
                    padding: '10px 20px',
                    borderRadius: 'var(--radius-sm)',
                    cursor: 'not-allowed',
                  }}
                >
                  Save
                </button>
              </div>
              {job.match && missingSet.size > 0 && (
                <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
                  Missing: {Array.from(missingSet).join(', ')}
                </span>
              )}
            </div>
          </div>
        </section>
      </main>
    </>
  )
}

function Pill({ text }) {
  return (
    <span style={{ padding: '6px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)', fontSize: 'var(--font-size-sm)' }}>
      {text}
    </span>
  )
}

function SkillGroup({ label, skills, missingSet, neutral }) {
  if (!skills || skills.length === 0) return null
  return (
    <div style={{ margin: '12px 0' }}>
      <div className="label-mono" style={{ color: 'var(--color-text-muted)', marginBottom: 6 }}>
        {label}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-sm)' }}>
        {skills.map((skill) => {
          const missing = !neutral && missingSet.has(skill)
          return (
            <span
              key={skill}
              style={{
                padding: '2px 10px',
                borderRadius: 999,
                border: `1px solid ${missing || neutral ? 'var(--color-border)' : 'var(--color-primary)'}`,
                color: missing ? 'var(--color-text-faint)' : 'var(--color-text)',
                fontSize: 'var(--font-size-xs)',
                textDecoration: missing ? 'line-through' : 'none',
              }}
            >
              {skill}
            </span>
          )
        })}
      </div>
    </div>
  )
}

export default JobDetail