import io
import os
import uuid
from datetime import datetime, timedelta
from urllib.parse import quote

import pdfplumber
from authlib.integrations.starlette_client import OAuth
from docx import Document
from fastapi import (
    Depends,
    FastAPI,
    File,
    Form,
    Header,
    HTTPException,
    Query,
    Request,
    UploadFile,
)
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from starlette.middleware.sessions import SessionMiddleware
from starlette.responses import RedirectResponse

from app.auth_tokens import decode_token, issue_token, make_serializer
from app.matching import (
    get_job_skills_with_requirement,
    get_or_create_match,
    get_or_create_matches_bulk,
)
from app.models import (
    CVUpload,
    Job,
    Match,
    SavedJob,
    SessionLocal,
    Skill,
    User,
    cv_skills,
)
from app.passwords import hash_password, verify_password
from app.skill_extraction import extract_skills

SESSION_SECRET = os.environ.get("SESSION_SECRET", "dev-only-secret-change-me")
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID")
GOOGLE_CLIENT_SECRET = os.environ.get("GOOGLE_CLIENT_SECRET")
FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:5173")
ENV = os.environ.get("ENV", "development")

REDACTED_RAW_TEXT_PLACEHOLDER = (
    "[CV text processed for skill extraction; "
    "not retained per data-minimization policy]"
)

# "Keep me signed in" is enforced the same way it always was: every issued
# token lives for SESSION_COOKIE_MAX_AGE (long) no matter what, and on top
# of that, get_current_user() applies a second, shorter expiry
# (SHORT_SESSION_MAX_AGE) for logins where "remember" wasn't checked. Google
# and anonymous sessions always issue remember=True tokens, so this doesn't
# change their behavior at all.
SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 30  # 30 days
SHORT_SESSION_MAX_AGE = timedelta(hours=24)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_URL, "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
# Kept for Authlib's Google OAuth flow ONLY - it stores CSRF state in
# request.session between the redirect to Google and the callback, and that
# round trip happens entirely via full-page navigations on THIS backend's
# own domain, so that cookie is first-party in that context and was never
# part of the cross-origin cookie problem below. Our own app's auth
# (user_id, "remember", etc.) no longer touches request.session at all -
# see app/auth_tokens.py for why and what replaced it.
app.add_middleware(
    SessionMiddleware,
    secret_key=SESSION_SECRET,
    max_age=SESSION_COOKIE_MAX_AGE,
    same_site="none",
    https_only=True,
)

oauth = OAuth()
if GOOGLE_CLIENT_ID:
    oauth.register(
        name="google",
        client_id=GOOGLE_CLIENT_ID,
        client_secret=GOOGLE_CLIENT_SECRET,
        server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
        client_kwargs={"scope": "openid email profile"},
    )

auth_serializer = make_serializer(SESSION_SECRET)


def get_current_user(authorization: str | None = Header(default=None)) -> User:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not signed in")

    decoded = decode_token(auth_serializer, authorization[len("Bearer "):])
    if decoded is None:
        raise HTTPException(status_code=401, detail="Not signed in")
    user_id, remember, issued_at = decoded

    age = datetime.utcnow() - issued_at
    if age > timedelta(seconds=SESSION_COOKIE_MAX_AGE) or (
        not remember and age > SHORT_SESSION_MAX_AGE
    ):
        raise HTTPException(
            status_code=401, detail="Session expired, please sign in again"
        )

    db = SessionLocal()
    user = db.query(User).filter(User.id == user_id).first()
    db.close()

    if not user:
        raise HTTPException(status_code=401, detail="Not signed in")
    return user


def get_current_user_optional(
    authorization: str | None = Header(default=None),
) -> User | None:
    """Same checks as get_current_user, but returns None instead of raising
    - used only by /api/me, which has to answer gracefully for a signed-out
    visitor rather than error out."""
    try:
        return get_current_user(authorization)
    except HTTPException:
        return None


@app.get("/")
def root():
    return {"message": "SkillMesh API is running. See /docs for the API reference."}


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.get("/auth/google/login")
async def google_login(request: Request):
    redirect_uri = request.url_for("google_callback")
    return await oauth.google.authorize_redirect(request, redirect_uri)


@app.get("/auth/google/callback")
async def google_callback(request: Request):
    token = await oauth.google.authorize_access_token(request)
    userinfo = token["userinfo"]

    db = SessionLocal()
    user = db.query(User).filter(User.google_sub == userinfo["sub"]).first()
    if not user:
        user = User(
            email=userinfo["email"],
            name=userinfo.get("name"),
            google_sub=userinfo["sub"],
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    elif userinfo.get("name") and user.name != userinfo.get("name"):
        # Keep the stored name in sync with Google's, and backfill it for
        # users created before this column existed.
        user.name = userinfo.get("name")
        db.commit()
        db.refresh(user)
    user_id, user_email = user.id, user.email
    db.close()

    # Google logins never had the "short session" concept even under the
    # old cookie scheme, so remember=True always, matching prior behavior.
    # This whole flow is a full-page redirect with no JSON response body, so
    # the token can't come back as JSON the way email/password login does -
    # it rides along as a URL query param instead, and /auth/callback on the
    # frontend picks it up and stores it before continuing to /profile.
    auth_token = issue_token(auth_serializer, user_id, remember=True)
    redirect_url = (
        f"{FRONTEND_URL}/auth/callback"
        f"?token={quote(auth_token)}&email={quote(user_email or '')}"
    )
    return RedirectResponse(url=redirect_url)


@app.post("/auth/session")
def create_anonymous_session():
    db = SessionLocal()
    user = User(session_id=str(uuid.uuid4()))
    db.add(user)
    db.commit()
    db.refresh(user)
    user_id = user.id
    db.close()

    # Anonymous sessions never had the "short session" concept either, same
    # reasoning as Google logins above.
    auth_token = issue_token(auth_serializer, user_id, remember=True)
    return {"ok": True, "token": auth_token}


@app.get("/api/me")
def me(current_user: User | None = Depends(get_current_user_optional)):
    return {
        "authenticated": current_user is not None,
        "user_id": current_user.id if current_user else None,
    }


class SignupBody(BaseModel):
    name: str = ""
    email: str
    password: str
    accepted_terms: bool = False


class LoginBody(BaseModel):
    email: str
    password: str
    remember: bool = False


MIN_PASSWORD_LENGTH = 8


@app.post("/auth/signup")
def signup(body: SignupBody):
    email = body.email.strip().lower()
    name = body.name.strip()

    # Mirrors the frontend's own check (SignUp.jsx blocks submission client
    # side too), but a backend that only trusts the client isn't really
    # enforcing anything - this is the real, unbypassable copy of that rule.
    if not body.accepted_terms:
        raise HTTPException(
            status_code=400, detail="You must accept the terms of use to sign up"
        )
    if "@" not in email or len(email) < 3:
        raise HTTPException(status_code=400, detail="Enter a valid email address")
    if len(body.password) < MIN_PASSWORD_LENGTH:
        raise HTTPException(
            status_code=400,
            detail=f"Password must be at least {MIN_PASSWORD_LENGTH} characters",
        )

    db = SessionLocal()
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        db.close()
        raise HTTPException(
            status_code=409, detail="An account with this email already exists"
        )

    user = User(
        email=email,
        name=name or None,
        password_hash=hash_password(body.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    user_id, user_name, user_email = user.id, user.name, user.email
    db.close()

    # remember=True here - signing up is not the "remember me" checkbox's
    # concern, so a brand-new account gets the same full-length session
    # Google/anonymous logins already get.
    auth_token = issue_token(auth_serializer, user_id, remember=True)
    return {"ok": True, "name": user_name, "email": user_email, "token": auth_token}


@app.post("/auth/login")
def login(body: LoginBody):
    email = body.email.strip().lower()

    db = SessionLocal()
    user = db.query(User).filter(User.email == email).first()

    # Deliberately the same vague message whether the email doesn't exist,
    # belongs to a Google-only account with no password set, or the
    # password is just wrong - not confirming which case it is is standard
    # practice, not an oversight.
    if not user or not user.password_hash or not verify_password(body.password, user.password_hash):
        db.close()
        raise HTTPException(status_code=401, detail="Invalid email or password")

    # Count jobs added since this user's previous login (or since their
    # account was created, if this is their first login ever) BEFORE
    # overwriting last_login_at with "now" - this is the real number behind
    # the login page's "N new job postings since you last signed in" line.
    baseline = user.last_login_at or user.created_at
    new_jobs_count = db.query(Job).filter(Job.last_refreshed > baseline).count() if baseline else 0

    user.last_login_at = datetime.utcnow()
    db.commit()
    db.refresh(user)
    user_id, user_name, user_email = user.id, user.name, user.email
    db.close()

    auth_token = issue_token(auth_serializer, user_id, remember=body.remember)

    return {
        "ok": True,
        "name": user_name,
        "email": user_email,
        "new_jobs_since_last_login": new_jobs_count,
        "token": auth_token,
    }


@app.get("/auth/returning-user-hint")
def returning_user_hint(email: str = Query(...)):
    """
    Powers the login page's "N new job postings since you last signed in"
    line, which has to show BEFORE this request's own visitor has signed
    in. The frontend stores (in localStorage, not a cookie - this is not an
    auth mechanism) which email last completed a login/signup on this
    browser, and asks here, unauthenticated, "how many jobs appeared since
    that email's last login." Returns only a count, never the account's
    name or any other field - a near-zero-stakes, low-detail answer even
    for an email with no account at all (returns 0 either way), rather than
    a real per-user feed behind no authentication at all.
    """
    db = SessionLocal()
    user = db.query(User).filter(User.email == email.strip().lower()).first()
    if not user:
        db.close()
        return {"new_jobs_count": 0}

    baseline = user.last_login_at or user.created_at
    count = db.query(Job).filter(Job.last_refreshed > baseline).count() if baseline else 0
    db.close()
    return {"new_jobs_count": count}


@app.post("/auth/logout")
def logout():
    # Tokens are stateless (signed and verified client-side storage, not a
    # server-held session), so there's nothing server-side to invalidate -
    # logging out means the frontend deletes its own stored token (see
    # logout() in api.js). This endpoint is kept so the frontend always has
    # a consistent call to make, but it will always succeed.
    return {"ok": True}


@app.delete("/api/account")
def delete_account(
    current_user: User = Depends(get_current_user),  # noqa: B008
):
    db = SessionLocal()
    user_id = current_user.id

    # Same foreign-key ordering fix as delete_cv: clear every row that
    # references this user's data before removing the parent rows, so this
    # works against the real Postgres database (which enforces foreign
    # keys), not just against local SQLite (which doesn't by default).
    cv_ids = [
        row.id for row in db.query(CVUpload.id).filter(CVUpload.user_id == user_id).all()
    ]
    if cv_ids:
        db.execute(cv_skills.delete().where(cv_skills.c.cv_upload_id.in_(cv_ids)))
        db.query(Match).filter(Match.cv_upload_id.in_(cv_ids)).delete(synchronize_session=False)
        db.query(CVUpload).filter(CVUpload.id.in_(cv_ids)).delete(synchronize_session=False)

    db.query(SavedJob).filter(SavedJob.user_id == user_id).delete(synchronize_session=False)
    db.query(User).filter(User.id == user_id).delete(synchronize_session=False)
    db.commit()
    db.close()

    return {"ok": True}


def extract_text_from_pdf(file_bytes: bytes) -> str:
    text_parts = []
    with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
        for page in pdf.pages:
            page_text = page.extract_text()
            if page_text:
                text_parts.append(page_text)
    return "\n".join(text_parts)


def extract_text_from_docx(file_bytes: bytes) -> str:
    document = Document(io.BytesIO(file_bytes))
    return "\n".join(paragraph.text for paragraph in document.paragraphs)


CV_SECTION_KEYWORDS = [
    "experience", "education", "skills", "profile", "summary",
    "projects", "certifications", "employment", "objective",
    "work history", "qualifications", "references",
]


def looks_like_cv(content: str) -> bool:
    if len(content.strip()) < 200:
        return False
    lower_content = content.lower()
    return any(keyword in lower_content for keyword in CV_SECTION_KEYWORDS)


@app.post("/api/cv/upload")
async def upload_cv(
    file: UploadFile = File(...),  # noqa: B008
    consent: str = Form(...),
    current_user: User = Depends(get_current_user),  # noqa: B008
):
    if consent.lower() not in ("true", "on", "yes", "1"):
        raise HTTPException(
            status_code=400, detail="Consent is required to upload a CV"
        )

    filename = file.filename or ""
    lower_name = filename.lower()
    file_bytes = await file.read()

    if lower_name.endswith(".pdf"):
        raw_text = extract_text_from_pdf(file_bytes)
    elif lower_name.endswith(".docx"):
        raw_text = extract_text_from_docx(file_bytes)
    else:
        raise HTTPException(
            status_code=400, detail="Only .pdf and .docx files are supported"
        )

    if not raw_text.strip():
        raise HTTPException(
            status_code=422, detail="No readable text found in this file"
        )

    if not looks_like_cv(raw_text):
        raise HTTPException(
            status_code=422,
            detail=(
                "This doesn't look like a CV/resume. "
                "Please upload your actual CV."
            ),
        )

    # raw_text is used here, in memory, to find the candidate's skills...
    skill_names = extract_skills(raw_text)

    db = SessionLocal()
    cv_upload = CVUpload(
        user_id=current_user.id,
        filename=filename,
        # ...but the real extracted text is never written to the database.
        # GDPR data-minimization: only the structured skill profile below is
        # kept long-term, not the raw CV content itself.
        raw_text=REDACTED_RAW_TEXT_PLACEHOLDER,
        consent_given=datetime.utcnow(),
    )

    skill_rows = []
    for name in skill_names:
        skill = db.query(Skill).filter(Skill.name == name).first()
        if not skill:
            skill = Skill(name=name)
            db.add(skill)
            db.flush()
        skill_rows.append(skill)
    cv_upload.skills = skill_rows

    db.add(cv_upload)
    db.commit()
    db.refresh(cv_upload)
    db.close()

    return {
        "id": cv_upload.id,
        "filename": cv_upload.filename,
        "characters_extracted": len(raw_text),
        "skills": skill_names,
    }


@app.delete("/api/cv/delete")
def delete_cv(current_user: User = Depends(get_current_user)):  # noqa: B008
    db = SessionLocal()
    # A plain `db.query(CVUpload)....delete()` looks right and even "works"
    # against local SQLite (which doesn't enforce foreign keys by default),
    # but fails against the real production Postgres database with a
    # ForeignKeyViolation: cv_skills rows (and, once any matches have been
    # computed, matches rows too) still reference the cv_uploads row being
    # deleted. Confirmed by reproducing the exact failure in a sandbox test
    # with foreign-key enforcement turned on, then verifying this fix
    # resolves it cleanly. The bridge/match rows for this user's CV(s) have
    # to be deleted first, then the CVUpload rows themselves.
    cv_ids = [
        row.id
        for row in db.query(CVUpload.id).filter(CVUpload.user_id == current_user.id).all()
    ]
    if cv_ids:
        db.execute(cv_skills.delete().where(cv_skills.c.cv_upload_id.in_(cv_ids)))
        db.query(Match).filter(Match.cv_upload_id.in_(cv_ids)).delete(synchronize_session=False)
        db.query(CVUpload).filter(CVUpload.id.in_(cv_ids)).delete(synchronize_session=False)
        db.commit()
    db.close()
    return {"deleted": len(cv_ids) > 0}


def _get_latest_cv_upload(db, user_id: int) -> CVUpload | None:
    return (
        db.query(CVUpload)
        .filter(CVUpload.user_id == user_id)
        .order_by(CVUpload.created_at.desc())
        .first()
    )


@app.get("/api/matches")
def get_matches(
    min_score: float = Query(0.0, ge=0.0, le=1.0),
    q: str = Query(""),
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_user),  # noqa: B008
):
    db = SessionLocal()
    latest_cv = _get_latest_cv_upload(db, current_user.id)
    if not latest_cv:
        db.close()
        raise HTTPException(
            status_code=404, detail="Upload a CV before viewing job matches"
        )

    # Jobs with no apply_link stored (JSearch sometimes returns none) are
    # dead ends for the user - they'd see a disabled "Apply" button with no
    # way forward - so they're excluded from matches entirely rather than
    # shown. A one-off cleanup script (scripts/remove_jobs_without_apply_link.py)
    # removes the ones already in the database; this filter stops any future
    # load from ever surfacing one again.
    jobs_query = db.query(Job).filter(Job.apply_link.isnot(None))
    if q:
        like_pattern = f"%{q}%"
        jobs_query = jobs_query.filter(Job.title.ilike(like_pattern))
    jobs = jobs_query.all()

    saved_job_ids = {
        s.job_id
        for s in db.query(SavedJob).filter(SavedJob.user_id == current_user.id).all()
    }

    # Capture plain data out of each Job row before the session closes, to
    # avoid the DetachedInstanceError caught during Day 7 testing.
    job_rows = [
        (job.id, job.title, job.company, job.location) for job in jobs
    ]
    cv_upload_id = latest_cv.id
    db.close()

    # One bulk call instead of one get_or_create_match() call per job - the
    # old per-job loop re-encoded this CV's own skill list from scratch on
    # every single job (up to ~95 times for the current dataset), which was
    # confirmed to be the actual cause of the slow first load of this page.
    matches_by_job_id = get_or_create_matches_bulk(
        cv_upload_id, [job_id for job_id, *_ in job_rows]
    )

    results = []
    for job_id, title, company, location in job_rows:
        match = matches_by_job_id[job_id]
        compatibility_percent = round(match.score * 100, 1)
        if compatibility_percent < min_score * 100:
            continue
        missing_skills = (
            [s.strip() for s in match.missing_skills.split(",") if s.strip()]
            if match.missing_skills
            else []
        )
        results.append(
            {
                "job_id": job_id,
                "title": title,
                "company": company,
                "location": location,
                "compatibility_percent": compatibility_percent,
                "missing_skills": missing_skills,
                "is_saved": job_id in saved_job_ids,
            }
        )

    results.sort(key=lambda r: r["compatibility_percent"], reverse=True)
    return {"matches": results[:limit], "total": len(results)}


@app.get("/api/jobs/{job_id}")
def get_job_detail(
    job_id: int,
    current_user: User = Depends(get_current_user),  # noqa: B008
):
    db = SessionLocal()
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        db.close()
        raise HTTPException(status_code=404, detail="Job not found")

    job_data = {
        "id": job.id,
        "title": job.title,
        "company": job.company,
        "location": job.location,
        "description": job.description,
        "source": job.source,
        "apply_link": job.apply_link,
    }

    skill_requirements = get_job_skills_with_requirement(db, job_id)
    required_skills = [name for name, is_required in skill_requirements if is_required]
    nice_to_have_skills = [
        name for name, is_required in skill_requirements if not is_required
    ]

    latest_cv = _get_latest_cv_upload(db, current_user.id)
    cv_upload_id = latest_cv.id if latest_cv else None
    is_saved = (
        db.query(SavedJob)
        .filter(SavedJob.user_id == current_user.id, SavedJob.job_id == job_id)
        .first()
        is not None
    )
    db.close()

    match_info = None
    if cv_upload_id:
        match = get_or_create_match(cv_upload_id, job_id)
        missing_skills = (
            [s.strip() for s in match.missing_skills.split(",") if s.strip()]
            if match.missing_skills
            else []
        )
        match_info = {
            "compatibility_percent": round(match.score * 100, 1),
            "missing_skills": missing_skills,
        }

    return {
        **job_data,
        "required_skills": required_skills,
        "nice_to_have_skills": nice_to_have_skills,
        "match": match_info,
        "is_saved": is_saved,
    }


@app.post("/api/jobs/{job_id}/save")
def save_job(
    job_id: int,
    current_user: User = Depends(get_current_user),  # noqa: B008
):
    db = SessionLocal()
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        db.close()
        raise HTTPException(status_code=404, detail="Job not found")

    existing = (
        db.query(SavedJob)
        .filter(SavedJob.user_id == current_user.id, SavedJob.job_id == job_id)
        .first()
    )
    if not existing:
        db.add(SavedJob(user_id=current_user.id, job_id=job_id))
        db.commit()
    db.close()
    return {"is_saved": True}


@app.delete("/api/jobs/{job_id}/save")
def unsave_job(
    job_id: int,
    current_user: User = Depends(get_current_user),  # noqa: B008
):
    db = SessionLocal()
    db.query(SavedJob).filter(
        SavedJob.user_id == current_user.id, SavedJob.job_id == job_id
    ).delete()
    db.commit()
    db.close()
    return {"is_saved": False}


@app.get("/api/saved")
def get_saved_jobs(
    current_user: User = Depends(get_current_user),  # noqa: B008
):
    db = SessionLocal()
    saved_rows = (
        db.query(SavedJob)
        .filter(SavedJob.user_id == current_user.id)
        .order_by(SavedJob.created_at.desc())
        .all()
    )
    job_ids = [row.job_id for row in saved_rows]
    jobs_by_id = {
        job.id: job for job in db.query(Job).filter(Job.id.in_(job_ids)).all()
    } if job_ids else {}

    # A SavedJob row can outlive the Job it points to if a job is ever
    # removed from the dataset - skip those rather than erroring.
    saved_data = [
        (row.job_id, jobs_by_id[row.job_id].title, jobs_by_id[row.job_id].company,
         jobs_by_id[row.job_id].location, row.created_at)
        for row in saved_rows
        if row.job_id in jobs_by_id
    ]

    latest_cv = _get_latest_cv_upload(db, current_user.id)
    cv_upload_id = latest_cv.id if latest_cv else None
    db.close()

    results = []
    for job_id, title, company, location, saved_at in saved_data:
        match_info = None
        if cv_upload_id:
            match = get_or_create_match(cv_upload_id, job_id)
            missing_skills = (
                [s.strip() for s in match.missing_skills.split(",") if s.strip()]
                if match.missing_skills
                else []
            )
            match_info = {
                "compatibility_percent": round(match.score * 100, 1),
                "missing_skills": missing_skills,
            }
        results.append(
            {
                "job_id": job_id,
                "title": title,
                "company": company,
                "location": location,
                "saved_at": saved_at.isoformat(),
                "match": match_info,
            }
        )

    return {"saved": results, "total": len(results)}


@app.get("/api/profile")
def get_profile(
    current_user: User = Depends(get_current_user),  # noqa: B008
):
    db = SessionLocal()
    latest_cv = _get_latest_cv_upload(db, current_user.id)

    if not latest_cv:
        db.close()
        return {
            "has_cv": False,
            "email": current_user.email,
            "name": current_user.name,
            "filename": None,
            "uploaded_at": None,
            "skills": [],
        }

    skill_names = [skill.name for skill in latest_cv.skills]
    result = {
        "has_cv": True,
        "email": current_user.email,
        "name": current_user.name,
        "filename": latest_cv.filename,
        "uploaded_at": latest_cv.created_at.isoformat(),
        "skills": skill_names,
    }
    db.close()
    return result