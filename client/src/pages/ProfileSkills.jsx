import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { deleteMyData, getProfile, uploadResume } from '../api'

const SKILL_SUGGESTIONS = [
  { name: 'Typescript', note: 'typed superset of Javascript' },
  { name: 'Type hinting (Python)', note: 'different ecosystem' },
]
const QUICK_ADD = ['Git', 'Tailwind CSS', 'Next.js']

// Screen 04 — Profile, skills
//
// The "Add a skill" search box and QUICK_ADD chips below are still
// decorative/local-only, same as before - there is no backend endpoint to
// manually add a skill outside of what gets extracted from an uploaded
// resume, so typing or clicking those doesn't persist anything yet.
function ProfileSkills() {
  const [query, setQuery] = useState('')
  const [resumeFile, setResumeFile] = useState(null)
  const [uploadStatus, setUploadStatus] = useState(null)
  const [consentChecked, setConsentChecked] = useState(false)
  const [profile, setProfile] = useState(null)
  const [profileLoading, setProfileLoading] = useState(true)
  const fileInputRef = useRef(null)

  function refreshProfile() {
    setProfileLoading(true)
    getProfile()
      .then((data) => setProfile(data))
      .catch(() => setProfile(null))
      .finally(() => setProfileLoading(false))
  }

  useEffect(() => {
    refreshProfile()
  }, [])

  const suggestions =
    query.trim().length > 0
      ? SKILL_SUGGESTIONS.filter((s) => s.name.toLowerCase().includes(query.toLowerCase()))
      : []

  function handleReplaceClick() {
    if (!consentChecked) {
      setUploadStatus({ ok: false, error: 'Check the consent box below before uploading.' })
      return
    }
    fileInputRef.current?.click()
  }

  async function handleFileChange(e) {
    const file = e.target.files[0]
    if (!file) return

    setResumeFile(file)
    setUploadStatus('uploading')

    try {
      const result = await uploadResume(file, consentChecked)
      setUploadStatus({ ok: true, characters: result.characters_extracted })
      refreshProfile()
    } catch (err) {
      setUploadStatus({ ok: false, error: err.message })
    }
  }

  async function handleDeleteData() {
    setUploadStatus('deleting')
    try {
      await deleteMyData()
      setResumeFile(null)
      setUploadStatus(null)
      refreshProfile()
    } catch (err) {
      setUploadStatus({ ok: false, error: err.message })
    }
  }

  const hasCv = profile?.has_cv || false
  const skills = profile?.skills || []
  const displayName = profile?.filename || resumeFile?.name || 'No resume uploaded yet'
  const parsedBadge = profileLoading
    ? 'Loading…'
    : hasCv
      ? `Parsed · ${skills.length} skill${skills.length === 1 ? '' : 's'}`
      : 'No resume parsed yet'

  return (
    <>
      <Navbar authed />
      <main style={{ padding: 'var(--space-xl)', maxWidth: 1200, margin: '0 auto' }}>
        <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--font-size-xl)', marginBottom: 'var(--space-xs)' }}>
          What can you build?
        </h1>
        <p style={{ color: 'var(--color-text-muted)', maxWidth: 600, marginBottom: 'var(--space-lg)' }}>
          Upload a resume and we read the skills out of it, or type them in. You don't need to list every variant
          of a technology — related tools are recognised for you.
        </p>

        <div style={{ display: 'flex', gap: 'var(--space-lg)', flexWrap: 'wrap' }}>
          <section
            style={{
              flex: '1 1 480px',
              backgroundColor: 'var(--color-bg)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius)',
              padding: 'var(--space-lg)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--space-sm)' }}>
              <strong>Resume Docx or Pdf files only</strong>
              <span className="label-mono">{parsedBadge}</span>
            </div>
            <div
              style={{
                border: '1px dashed var(--color-border)',
                borderRadius: 'var(--radius-sm)',
                padding: 'var(--space-md)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 'var(--space-sm)',
              }}
            >
              <div>
                <div style={{ fontWeight: 600 }}>{displayName}</div>
                {profile?.uploaded_at && (
                  <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                    uploaded {new Date(profile.uploaded_at).toLocaleDateString()}
                  </div>
                )}
              </div>
              <span onClick={handleReplaceClick} style={{ color: 'var(--color-primary)', fontSize: 'var(--font-size-sm)', cursor: 'pointer' }}>
                {hasCv || resumeFile ? 'Replace' : 'Upload'}
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx"
                onChange={handleFileChange}
                style={{ display: 'none' }}
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', marginBottom: 'var(--space-sm)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                style={{ marginTop: 2 }}
              />
              I consent to SkillMesh storing the text extracted from my CV, used only to generate job matches. I
              can delete it at any time below.
            </label>

            <span
              onClick={handleDeleteData}
              style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)', cursor: 'pointer', display: 'inline-block', marginBottom: 'var(--space-md)' }}
            >
              Delete my uploaded CV data
            </span>

            {uploadStatus === 'uploading' && (
              <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', marginBottom: 'var(--space-md)' }}>
                Uploading and extracting text…
              </p>
            )}
            {uploadStatus === 'deleting' && (
              <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', marginBottom: 'var(--space-md)' }}>
                Deleting your stored CV data…
              </p>
            )}
            {uploadStatus && uploadStatus.ok === true && (
              <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-primary)', marginBottom: 'var(--space-md)' }}>
                Resume processed — {uploadStatus.characters} characters of text extracted. Your skills list on the
                right has been updated.
              </p>
            )}
            {uploadStatus && uploadStatus.ok === false && (
              <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-danger)', marginBottom: 'var(--space-md)' }}>
                Couldn't process that file: {uploadStatus.error}
              </p>
            )}

            <label style={{ display: 'block', fontSize: 'var(--font-size-sm)', fontWeight: 600, marginBottom: 6 }}>
              Add a skill
            </label>
            <div style={{ position: 'relative' }}>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Start typing a technology..."
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--color-primary)',
                  fontSize: 'var(--font-size-base)',
                }}
              />
              {suggestions.length > 0 && (
                <div
                  style={{
                    position: 'absolute',
                    top: '100%',
                    left: 0,
                    right: 0,
                    backgroundColor: 'var(--color-bg)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-sm)',
                    zIndex: 5,
                    boxShadow: 'var(--shadow-card)',
                  }}
                >
                  {suggestions.map((s) => (
                    <div key={s.name} style={{ padding: '10px 12px', fontSize: 'var(--font-size-sm)', cursor: 'pointer' }}>
                      <strong>{s.name}</strong> <span style={{ color: 'var(--color-text-muted)' }}>{s.note}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 'var(--space-sm)', marginTop: 'var(--space-md)', flexWrap: 'wrap', alignItems: 'center' }}>
              {QUICK_ADD.map((skill) => (
                <span
                  key={skill}
                  style={{
                    padding: '4px 12px',
                    borderRadius: 999,
                    border: '1px solid var(--color-border)',
                    fontSize: 'var(--font-size-sm)',
                    cursor: 'pointer',
                  }}
                >
                  + {skill}
                </span>
              ))}
              <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>near your existing skills</span>
            </div>
          </section>

          <aside style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
            <div
              style={{
                backgroundColor: 'var(--color-bg)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius)',
                padding: 'var(--space-lg)',
              }}
            >
              <strong>Skills read from your resume</strong>
              <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', marginTop: 2 }}>
                {hasCv
                  ? 'Extracted automatically when you uploaded your resume.'
                  : 'Upload a resume to the left to see your extracted skills here.'}
              </p>
              {hasCv && skills.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-sm)', marginTop: 'var(--space-sm)' }}>
                  {skills.map((skill) => (
                    <span
                      key={skill}
                      style={{
                        padding: '4px 12px',
                        borderRadius: 999,
                        border: '1px solid var(--color-border)',
                        fontSize: 'var(--font-size-sm)',
                      }}
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}
              {hasCv && skills.length === 0 && (
                <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
                  No recognisable skills were found in that resume.
                </p>
              )}
            </div>

            <div
              style={{
                backgroundColor: 'var(--color-bg)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius)',
                padding: 'var(--space-lg)',
              }}
            >
              <label style={{ display: 'block', fontWeight: 600, marginBottom: 8 }}>Target role</label>
              <select
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--color-border)',
                  marginBottom: 'var(--space-md)',
                }}
              >
                <option>Intern Frontend Developer</option>
                <option>Junior Web Developer</option>
                <option>QA Engineer</option>
              </select>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
                <Link to="/matches">
                  <button
                    style={{
                      backgroundColor: 'var(--color-primary)',
                      color: 'white',
                      border: 'none',
                      padding: '10px 18px',
                      borderRadius: 'var(--radius-sm)',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Find matches
                  </button>
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </>
  )
}

export default ProfileSkills