import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { deleteMyData, getProfile, uploadResume } from '../api'

// Screen 04 — Profile, skills
function ProfileSkills() {
  const [resumeFile, setResumeFile] = useState(null)
  const [uploadStatus, setUploadStatus] = useState(null)
  const [consentChecked, setConsentChecked] = useState(false)
  const [profile, setProfile] = useState(null)
  const [profileLoading, setProfileLoading] = useState(true)
  const [findMatchesError, setFindMatchesError] = useState(null)
  const fileInputRef = useRef(null)
  const navigate = useNavigate()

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

  function handleFindMatches() {
    if (!profile?.has_cv) {
      setFindMatchesError('Upload a resume above before finding matches.')
      return
    }
    setFindMatchesError(null)
    navigate('/matches')
  }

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
              style={{
                display: 'inline-block',
                marginBottom: 'var(--space-md)',
                padding: '6px 12px',
                border: '1px solid var(--color-danger)',
                borderRadius: 'var(--radius-sm)',
                color: 'var(--color-danger)',
                fontSize: 'var(--font-size-xs)',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Delete my uploaded CV data
            </span>

            {uploadStatus === 'uploading' && (
              <StatusBox tone="neutral">Uploading and extracting text…</StatusBox>
            )}
            {uploadStatus === 'deleting' && (
              <StatusBox tone="neutral">Deleting your stored CV data…</StatusBox>
            )}
            {uploadStatus && uploadStatus.ok === true && (
              <StatusBox tone="success">
                Resume processed — {uploadStatus.characters} characters of text extracted. Your skills list on the
                right has been updated.
              </StatusBox>
            )}
            {uploadStatus && uploadStatus.ok === false && (
              <StatusBox tone="error">Couldn't process that file: {uploadStatus.error}</StatusBox>
            )}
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
              <button
                onClick={handleFindMatches}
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
              {findMatchesError && (
                <div style={{ marginTop: 'var(--space-sm)' }}>
                  <StatusBox tone="error">{findMatchesError}</StatusBox>
                </div>
              )}
            </div>
          </aside>
        </div>
      </main>
    </>
  )
}

// A boxed, bold status line for upload/delete feedback - plain unboxed text
// for a success/error message was easy to miss against the rest of the
// page, especially the error text, which looked like any other paragraph.
function StatusBox({ tone, children }) {
  const toneStyle = {
    success: { border: '1px solid var(--color-primary)', color: 'var(--color-primary)' },
    error: { border: '1px solid var(--color-danger)', color: 'var(--color-danger)' },
    neutral: { border: '1px solid var(--color-border)', color: 'var(--color-text-muted)' },
  }[tone]

  return (
    <p
      style={{
        fontSize: 'var(--font-size-sm)',
        fontWeight: 700,
        marginBottom: 'var(--space-md)',
        padding: '10px 12px',
        borderRadius: 'var(--radius-sm)',
        backgroundColor: 'var(--color-bg-subtle)',
        ...toneStyle,
      }}
    >
      {children}
    </p>
  )
}

export default ProfileSkills