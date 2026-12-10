import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { getSavedJobs, unsaveJob } from '../api'

// Screen — Saved jobs
//
// The original mockup's "status" field (APPLIED / NOT APPLIED / CLOSING IN
// N DAYS) and copy like "Score rose from 74 after you added CSS detail" were
// invented - there is no application-tracking, job-closing-date, or
// match-score-history data anywhere in the backend, so that filter dropdown
// and that copy are both gone rather than faked. Sorting by date saved is
// real (saved_at is a real timestamp from the database), so that control is
// kept and wired for real.
function SavedJobs() {
  const [saved, setSaved] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [sortOrder, setSortOrder] = useState('newest')

  function refresh() {
    setLoading(true)
    setError(null)
    getSavedJobs()
      .then((data) => setSaved(data.saved))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    refresh()
  }, [])

  async function handleRemove(jobId) {
    try {
      await unsaveJob(jobId)
      setSaved((prev) => prev.filter((job) => job.job_id !== jobId))
    } catch (err) {
      setError(err.message)
    }
  }

  const sorted = [...saved].sort((a, b) => {
    const diff = new Date(b.saved_at) - new Date(a.saved_at)
    return sortOrder === 'newest' ? diff : -diff
  })

  return (
    <>
      <Navbar authed />
      <main style={{ padding: 'var(--space-xl)', maxWidth: 1200, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-md)' }}>
          <div>
            <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--font-size-xl)', margin: 0 }}>
              Saved jobs
            </h1>
            <p style={{ color: 'var(--color-text-muted)' }}>
              {loading ? 'Loading…' : `${sorted.length} saved.`}
            </p>
          </div>
          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            style={{
              padding: '6px 14px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--color-border)',
              fontSize: 'var(--font-size-sm)',
              color: 'var(--color-text-muted)',
            }}
          >
            <option value="newest">Sort: newest saved first</option>
            <option value="oldest">Sort: oldest saved first</option>
          </select>
        </div>

        {error && (
          <p style={{ color: 'var(--color-danger)', marginTop: 'var(--space-lg)' }}>
            Couldn't load saved jobs: {error}
          </p>
        )}

        {!loading && !error && sorted.length === 0 && (
          <p style={{ marginTop: 'var(--space-lg)', color: 'var(--color-text-muted)' }}>
            Nothing saved yet. Save a job from the{' '}
            <Link to="/matches" style={{ color: 'var(--color-primary)' }}>
              Matches page
            </Link>{' '}
            to see it here.
          </p>
        )}

        {!loading && !error && sorted.length > 0 && (
          <div style={{ marginTop: 'var(--space-lg)', display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
            {sorted.map((job) => (
              <div
                key={job.job_id}
                style={{
                  backgroundColor: 'var(--color-bg)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius)',
                  padding: 'var(--space-lg)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 'var(--space-md)',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                    <strong>{job.title}</strong>
                    {job.match && (
                      <span style={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                        {job.match.compatibility_percent}%
                      </span>
                    )}
                  </div>
                  <div style={{ color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' }}>
                    {job.company || 'Company not listed'} &middot; {job.location || 'Location not listed'}
                  </div>
                  <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                    saved {new Date(job.saved_at).toLocaleDateString()}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 'var(--space-sm)' }}>
                  <Link to={`/matches/${job.job_id}`}>
                    <button
                      style={{
                        backgroundColor: 'var(--color-text)',
                        color: 'white',
                        border: 'none',
                        padding: '8px 16px',
                        borderRadius: 'var(--radius-sm)',
                        cursor: 'pointer',
                      }}
                    >
                      View
                    </button>
                  </Link>
                  <button
                    onClick={() => handleRemove(job.job_id)}
                    style={{
                      backgroundColor: 'var(--color-bg)',
                      border: '1px solid var(--color-border)',
                      padding: '8px 16px',
                      borderRadius: 'var(--radius-sm)',
                      cursor: 'pointer',
                    }}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </>
  )
}

export default SavedJobs