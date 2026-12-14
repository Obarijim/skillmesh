import { Fragment, useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { getJobDetail, getMatches, saveJob, unsaveJob } from '../api'

// Common section-header words/phrases seen in real JSearch postings
// ("Responsibilities:", "What you'll do:", "Nice to have:", ...). Used only
// as a last-resort reflow for descriptions that have no real paragraph
// breaks left in them at all (see reflowDescription below).
const SECTION_HEADER_RE =
  /\b(Responsibilities|What you.?ll do|What you will do|Requirements|Qualifications|Preferred Qualifications|Minimum Qualifications|Nice to have|Nice-to-have|Benefits|Who you are|About you|About the role|Skills|Status)\s*:/gi

// Turns a job's raw description into an array of paragraph strings.
//
// Postings loaded before this fix shipped had every line break stripped at
// load time (the backend's old clean_description() collapsed ALL
// whitespace, including real newlines, into single spaces) - that's the
// actual cause of the squeezed, run-on text. load_jobs.py has been fixed
// to stop doing that for anything loaded from here on, but it can't
// retroactively recover line breaks that were already thrown away for
// postings already in the database.
//
// For a description that already has real paragraph breaks (\n\n), this
// just honors them. For one that doesn't (the legacy, already-flattened
// case), it falls back to inserting a paragraph break before common
// section-header words as a best-effort reflow - this cannot recreate the
// posting's actual original structure (that information is gone), but
// reads far better than one undifferentiated block of text.
function reflowDescription(raw) {
  if (!raw) return []
  let text = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  if (!text.includes('\n\n')) {
    text = text.replace(SECTION_HEADER_RE, '\n\n$&')
  }
  return text
    .split(/\n{2,}/)
    .map((para) => para.trim())
    .filter(Boolean)
}

// Screen 06 — Job detail, "why this matched you"
//
// The old per-skill similarity table (with invented 0.00-1.00 "sim" values)
// is gone - the backend only returns required_skills, nice_to_have_skills,
// and missing_skills, not a per-skill similarity number, so showing one
// would mean making it up. Same for the fixed "Keyword 57%" comparison box
// and the fake "Internship / Students welcome / Posted 3 days ago" pills -
// none of that is stored anywhere, so it's dropped rather than faked.
const SIDEBAR_PAGE_SIZE = 10

function JobDetail() {
  const { id } = useParams()
  const [job, setJob] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [sidebarMatches, setSidebarMatches] = useState(null) // null = loading, or no CV
  const [sidebarPage, setSidebarPage] = useState(1)
  // Hover state for the Apply/Save buttons - declared up here with every
  // other hook, not after the loading/error early returns below, since
  // conditionally skipping a hook on some renders but not others is what
  // trips React's "rendered fewer hooks than expected" error.
  const [applyHovered, setApplyHovered] = useState(false)
  const [saveHovered, setSaveHovered] = useState(false)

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

  const sidebarTotalPages = sidebarMatches
    ? Math.max(1, Math.ceil(sidebarMatches.length / SIDEBAR_PAGE_SIZE))
    : 1
  const sidebarCurrentPage = Math.min(sidebarPage, sidebarTotalPages)
  const sidebarStart = (sidebarCurrentPage - 1) * SIDEBAR_PAGE_SIZE
  const sidebarPageMatches = sidebarMatches
    ? sidebarMatches.slice(sidebarStart, sidebarStart + SIDEBAR_PAGE_SIZE)
    : []

  async function handleToggleSave() {
    try {
      if (job.is_saved) {
        await unsaveJob(job.id)
      } else {
        await saveJob(job.id)
      }
      setJob((prev) => ({ ...prev, is_saved: !prev.is_saved }))
    } catch (err) {
      setError(err.message)
    }
  }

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
            sidebarPageMatches.map((m) => (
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

          {sidebarMatches && sidebarMatches.length > SIDEBAR_PAGE_SIZE && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: 'var(--space-md)',
              }}
            >
              <button
                type="button"
                onClick={() => setSidebarPage((p) => Math.max(1, p - 1))}
                disabled={sidebarCurrentPage === 1}
                style={{
                  padding: '4px 10px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--color-border)',
                  backgroundColor: 'var(--color-bg)',
                  cursor: sidebarCurrentPage === 1 ? 'default' : 'pointer',
                  opacity: sidebarCurrentPage === 1 ? 0.5 : 1,
                  fontSize: 'var(--font-size-xs)',
                }}
              >
                &larr;
              </button>
              <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                Page {sidebarCurrentPage} of {sidebarTotalPages}
              </span>
              <button
                type="button"
                onClick={() => setSidebarPage((p) => Math.min(sidebarTotalPages, p + 1))}
                disabled={sidebarCurrentPage === sidebarTotalPages}
                style={{
                  padding: '4px 10px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--color-border)',
                  backgroundColor: 'var(--color-bg)',
                  cursor: sidebarCurrentPage === sidebarTotalPages ? 'default' : 'pointer',
                  opacity: sidebarCurrentPage === sidebarTotalPages ? 0.5 : 1,
                  fontSize: 'var(--font-size-xs)',
                }}
              >
                &rarr;
              </button>
            </div>
          )}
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
                fontSize: 'var(--font-size-sm)',
                lineHeight: 1.65,
                color: 'var(--color-text)',
              }}
            >
              {reflowDescription(job.description).map((paragraph, i) => (
                <p key={i} style={{ margin: i === 0 ? 0 : '14px 0 0' }}>
                  {paragraph.split('\n').map((line, j, arr) => (
                    <Fragment key={j}>
                      {line}
                      {j < arr.length - 1 && <br />}
                    </Fragment>
                  ))}
                </p>
              ))}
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
                <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', margin: '6px 0 0' }}>
                  {missingSet.size > 0
                    ? `Missing skills/tech stack for this role: ${Array.from(missingSet).join(', ')}`
                    : 'You have no missing skills for this role.'}
                </p>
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
            <SkillGroup label="Required" skills={job.required_skills} missingSet={missingSet} neutral={!job.match} />
            <SkillGroup label="Nice to have" skills={job.nice_to_have_skills} missingSet={missingSet} neutral={!job.match} />

            <div style={{ display: 'flex', gap: 'var(--space-md)', marginTop: 'var(--space-lg)', flexWrap: 'wrap' }}>
              {job.apply_link ? (
                <a
                  href={job.apply_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  onMouseEnter={() => setApplyHovered(true)}
                  onMouseLeave={() => setApplyHovered(false)}
                  style={{
                    backgroundColor: 'var(--color-primary)',
                    color: 'white',
                    border: 'none',
                    padding: '10px 20px',
                    borderRadius: 'var(--radius-sm)',
                    fontWeight: 600,
                    textDecoration: 'none',
                    display: 'inline-block',
                    cursor: 'pointer',
                    filter: applyHovered ? 'brightness(0.9)' : 'none',
                    boxShadow: applyHovered ? '0 2px 6px rgba(0, 0, 0, 0.18)' : 'none',
                    transition: 'filter 0.15s ease, box-shadow 0.15s ease',
                  }}
                >
                  Apply
                </a>
              ) : (
                // Postings land here only while they're still waiting on a
                // cleanup pass (see scripts/remove_jobs_without_apply_link.py)
                // or a fresh load - GET /api/matches no longer returns any
                // job with no apply_link at all, so this should only ever
                // be reachable via an old bookmark/direct link.
                <button
                  disabled
                  title="No apply link was stored for this posting"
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
              )}
              <button
                onClick={handleToggleSave}
                onMouseEnter={() => setSaveHovered(true)}
                onMouseLeave={() => setSaveHovered(false)}
                style={{
                  backgroundColor: job.is_saved
                    ? 'var(--color-bg)'
                    : 'var(--color-info, #2563eb)',
                  border: job.is_saved
                    ? '1px solid var(--color-info, #2563eb)'
                    : '1px solid var(--color-info, #2563eb)',
                  color: job.is_saved ? 'var(--color-info, #2563eb)' : 'white',
                  padding: '10px 20px',
                  borderRadius: 'var(--radius-sm)',
                  fontWeight: 600,
                  cursor: 'pointer',
                  filter: saveHovered ? 'brightness(0.92)' : 'none',
                  boxShadow: saveHovered ? '0 2px 6px rgba(0, 0, 0, 0.18)' : 'none',
                  transition: 'filter 0.15s ease, box-shadow 0.15s ease, background-color 0.15s ease',
                }}
              >
                {job.is_saved ? 'Saved ✓' : 'Save'}
              </button>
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

  // With no CV/match info at all, there's no basis to call anything
  // "missing" - every skill just renders plainly, same as before.
  const haveSkills = neutral ? skills : skills.filter((skill) => !missingSet.has(skill))
  const missingSkills = neutral ? [] : skills.filter((skill) => missingSet.has(skill))

  return (
    <div style={{ margin: '12px 0' }}>
      <div className="label-mono" style={{ color: 'var(--color-text-muted)', marginBottom: 6 }}>
        {label}
      </div>
      {haveSkills.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-sm)' }}>
          {haveSkills.map((skill) => (
            <SkillPill key={skill} skill={skill} variant={neutral ? 'neutral' : 'have'} />
          ))}
        </div>
      )}

      {missingSkills.length > 0 && (
        <div style={{ marginTop: 'var(--space-sm)' }}>
          <div
            className="label-mono"
            style={{ color: 'var(--color-danger, #c0392b)', fontSize: 'var(--font-size-xs)', marginBottom: 6 }}
          >
            {label} you do not have
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-sm)' }}>
            {missingSkills.map((skill) => (
              <SkillPill key={skill} skill={skill} variant="missing" />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function SkillPill({ skill, variant }) {
  const variantStyle = {
    have: {
      backgroundColor: 'transparent',
      border: '1px solid var(--color-primary)',
      color: 'var(--color-text)',
    },
    missing: {
      backgroundColor: 'var(--color-danger, #c0392b)',
      border: '1px solid var(--color-danger, #c0392b)',
      color: 'white',
    },
    neutral: {
      backgroundColor: 'transparent',
      border: '1px solid var(--color-border)',
      color: 'var(--color-text)',
    },
  }[variant]

  return (
    <span
      style={{
        padding: '2px 10px',
        borderRadius: 999,
        fontSize: 'var(--font-size-xs)',
        fontWeight: variant === 'missing' ? 600 : 400,
        ...variantStyle,
      }}
    >
      {skill}
    </span>
  )
}

export default JobDetail