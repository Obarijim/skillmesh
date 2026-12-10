import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { getMatches, saveJob, unsaveJob } from '../api'

const MIN_SCORE_OPTIONS = [
  { label: 'Any match %', value: 0 },
  { label: '≥ 40%', value: 40 },
  { label: '≥ 60%', value: 60 },
  { label: '≥ 80%', value: 80 },
]

const PAGE_SIZE = 15

const ROW_GRID_COLUMNS = 'minmax(0, 2.1fr) minmax(0, 1.6fr) 150px 100px'

function Matches() {
  const [minScore, setMinScore] = useState(0)
  const [locationFilter, setLocationFilter] = useState('')
  const [matches, setMatches] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [noCv, setNoCv] = useState(false)
  const [error, setError] = useState(null)
  const [page, setPage] = useState(1)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setNoCv(false)
    getMatches({ minScore: minScore / 100, limit: 200 })
      .then((data) => {
        if (cancelled) return
        setMatches(data.matches)
        setTotal(data.total)
      })
      .catch((err) => {
        if (cancelled) return
        if (err.message.includes('404')) {
          setNoCv(true)
        } else {
          setError(err.message)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [minScore])

  const visibleMatches = locationFilter.trim()
    ? matches.filter((job) =>
        (job.location || '').toLowerCase().includes(locationFilter.trim().toLowerCase())
      )
    : matches

  useEffect(() => {
    setPage(1)
  }, [minScore, locationFilter])

  const totalPages = Math.max(1, Math.ceil(visibleMatches.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageStart = (currentPage - 1) * PAGE_SIZE
  const pageMatches = visibleMatches.slice(pageStart, pageStart + PAGE_SIZE)

  async function handleToggleSave(jobId, isSaved) {
    try {
      if (isSaved) {
        await unsaveJob(jobId)
      } else {
        await saveJob(jobId)
      }
      setMatches((prev) =>
        prev.map((job) => (job.job_id === jobId ? { ...job, is_saved: !isSaved } : job))
      )
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <>
      <Navbar authed />
      <main style={{ padding: 'var(--space-xl)', maxWidth: 1200, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-md)' }}>
          <div>
            <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--font-size-xl)', margin: 0 }}>
              {loading
                ? 'Loading matches…'
                : `${visibleMatches.length} match${visibleMatches.length === 1 ? '' : 'es'} for your skills`}
            </h1>
            <p style={{ color: 'var(--color-text-muted)' }}>Ranked by compatibility with your uploaded resume.</p>
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-sm)', alignItems: 'center' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-sm)',
                overflow: 'hidden',
              }}
            >
              <span
                title="All current postings are United States-based; this isn't editable."
                style={{
                  padding: '6px 10px',
                  fontSize: 'var(--font-size-sm)',
                  color: 'var(--color-text-muted)',
                  backgroundColor: 'var(--color-bg-subtle)',
                  borderRight: '1px solid var(--color-border)',
                  whiteSpace: 'nowrap',
                }}
              >
                United States
              </span>
              <input
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                placeholder="State or city, e.g. Washington, DC"
                style={{
                  padding: '6px 14px',
                  border: 'none',
                  fontSize: 'var(--font-size-sm)',
                }}
              />
            </div>
            <select
              value={minScore}
              onChange={(e) => setMinScore(Number(e.target.value))}
              style={{
                padding: '6px 14px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--color-border)',
                fontSize: 'var(--font-size-sm)',
                color: 'var(--color-text-muted)',
              }}
            >
              {MIN_SCORE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {noCv && (
          <div
            style={{
              marginTop: 'var(--space-lg)',
              padding: 'var(--space-lg)',
              backgroundColor: 'var(--color-bg)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius)',
            }}
          >
            <p style={{ margin: 0 }}>
              Upload a resume on your{' '}
              <Link to="/profile" style={{ color: 'var(--color-primary)' }}>
                profile page
              </Link>{' '}
              before viewing job matches.
            </p>
          </div>
        )}

        {error && !noCv && (
          <p style={{ color: 'var(--color-danger)', marginTop: 'var(--space-lg)' }}>Couldn't load matches: {error}</p>
        )}

        {!loading && !noCv && !error && (
          <div
            style={{
              marginTop: 'var(--space-lg)',
              backgroundColor: 'var(--color-bg)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius)',
              overflow: 'hidden',
            }}
          >
            {visibleMatches.length === 0 && (
              <p style={{ padding: 'var(--space-lg)', margin: 0, color: 'var(--color-text-muted)' }}>
                No matches found with these filters.
              </p>
            )}

            {visibleMatches.length > 0 && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: ROW_GRID_COLUMNS,
                  gap: 'var(--space-md)',
                  padding: '10px var(--space-lg)',
                  borderBottom: '1px solid var(--color-border)',
                  backgroundColor: 'var(--color-bg-subtle)',
                }}
                className="label-mono"
              >
                <span>Role</span>
                <span>Missing skills</span>
                <span>Compatibility</span>
                <span style={{ textAlign: 'right' }}>Actions</span>
              </div>
            )}

            {pageMatches.map((job, i) => (
              <div
                key={job.job_id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: ROW_GRID_COLUMNS,
                  alignItems: 'center',
                  gap: 'var(--space-md)',
                  padding: 'var(--space-lg)',
                  borderBottom: i < pageMatches.length - 1 ? '1px solid var(--color-border)' : 'none',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <strong>{job.title}</strong>
                  <div style={{ color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' }}>
                    {job.company || 'Company not listed'} &middot; {job.location || 'Location not listed'}
                  </div>
                </div>

                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', minWidth: 0 }}>
                  {job.missing_skills.length > 0 ? `Missing: ${job.missing_skills.join(', ')}` : 'All required skills covered'}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                  <div style={{ flex: 1, height: 6, backgroundColor: 'var(--color-border)', borderRadius: 3 }}>
                    <div
                      style={{
                        width: `${job.compatibility_percent}%`,
                        height: '100%',
                        backgroundColor: 'var(--color-primary)',
                        borderRadius: 3,
                      }}
                    />
                  </div>
                  <strong style={{ width: 36, textAlign: 'right' }}>{job.compatibility_percent}</strong>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, fontSize: 'var(--font-size-sm)' }}>
                  <span
                    onClick={() => handleToggleSave(job.job_id, job.is_saved)}
                    style={{
                      color: job.is_saved ? 'var(--color-primary)' : 'var(--color-text)',
                      fontWeight: job.is_saved ? 600 : 400,
                      cursor: 'pointer',
                    }}
                  >
                    {job.is_saved ? 'Saved' : 'Save'}
                  </span>
                  <Link to={`/matches/${job.job_id}`} style={{ color: 'var(--color-text)', fontWeight: 600 }}>
                    View
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && !noCv && !error && visibleMatches.length > 0 && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 'var(--space-sm)',
              marginTop: 'var(--space-md)',
            }}
          >
            <span className="label-mono">
              Showing {pageStart + 1}&ndash;{Math.min(pageStart + PAGE_SIZE, visibleMatches.length)} of {visibleMatches.length}
              {locationFilter.trim() ? '' : ` (${total} total)`}
            </span>

            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                style={{
                  padding: '6px 14px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--color-border)',
                  backgroundColor: 'var(--color-bg)',
                  cursor: currentPage === 1 ? 'default' : 'pointer',
                  opacity: currentPage === 1 ? 0.5 : 1,
                  fontSize: 'var(--font-size-sm)',
                }}
              >
                &larr; Prev
              </button>

              <strong
                style={{
                  fontSize: 'var(--font-size-sm)',
                  padding: '4px 12px',
                  border: '1px solid var(--color-primary)',
                  borderRadius: 'var(--radius-sm)',
                  color: 'var(--color-primary)',
                }}
              >
                Page {currentPage} of {totalPages}
              </strong>

              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                style={{
                  padding: '6px 14px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--color-border)',
                  backgroundColor: 'var(--color-bg)',
                  cursor: currentPage === totalPages ? 'default' : 'pointer',
                  opacity: currentPage === totalPages ? 0.5 : 1,
                  fontSize: 'var(--font-size-sm)',
                }}
              >
                Next &rarr;
              </button>
            </div>
          </div>
        )}
      </main>
    </>
  )
}

export default Matches