import io
import os
import uuid
from datetime import datetime

import pdfplumber
from authlib.integrations.starlette_client import OAuth
from docx import Document
from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import (
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Table,
    Text,
    create_engine,
    text,
)
from sqlalchemy.orm import declarative_base, relationship, sessionmaker
from starlette.middleware.sessions import SessionMiddleware
from starlette.responses import RedirectResponse

from app.skill_extraction import extract_skills

DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///./test.db")
SESSION_SECRET = os.environ.get("SESSION_SECRET", "dev-only-secret-change-me")
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID")
GOOGLE_CLIENT_SECRET = os.environ.get("GOOGLE_CLIENT_SECRET")
FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:5173")
ENV = os.environ.get("ENV", "development")

REDACTED_RAW_TEXT_PLACEHOLDER = (
    "[CV text processed for skill extraction; "
    "not retained per data-minimization policy]"
)

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)
Base = declarative_base()


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    email = Column(String, unique=True, nullable=True)
    google_sub = Column(String, unique=True, nullable=True)
    session_id = Column(String, unique=True, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class CVUpload(Base):
    __tablename__ = "cv_uploads"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    filename = Column(String, nullable=False)
    raw_text = Column(Text, nullable=False)
    consent_given = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    skills = relationship("Skill", secondary="cv_skills")


cv_skills = Table(
    "cv_skills",
    Base.metadata,
    Column("cv_upload_id", Integer, ForeignKey("cv_uploads.id"), primary_key=True),
    Column("skill_id", Integer, ForeignKey("skills.id"), primary_key=True),
)

job_skills = Table(
    "job_skills",
    Base.metadata,
    Column("job_id", Integer, ForeignKey("jobs.id"), primary_key=True),
    Column("skill_id", Integer, ForeignKey("skills.id"), primary_key=True),
    Column("required", Integer, default=1),
)


class Skill(Base):
    __tablename__ = "skills"
    id = Column(Integer, primary_key=True)
    name = Column(String, unique=True, nullable=False)
    esco_id = Column(String, nullable=True)


class Job(Base):
    __tablename__ = "jobs"
    id = Column(Integer, primary_key=True)
    external_id = Column(String, unique=True, nullable=True)
    source = Column(String, nullable=False)
    title = Column(String, nullable=False)
    company = Column(String, nullable=True)
    location = Column(String, nullable=True)
    description = Column(Text, nullable=True)
    last_refreshed = Column(DateTime, default=datetime.utcnow)
    skills = relationship("Skill", secondary=job_skills)


class Match(Base):
    __tablename__ = "matches"
    id = Column(Integer, primary_key=True)
    cv_upload_id = Column(Integer, ForeignKey("cv_uploads.id"), nullable=False)
    job_id = Column(Integer, ForeignKey("jobs.id"), nullable=False)
    score = Column(Float, nullable=False)
    missing_skills = Column(Text, nullable=True)
    computed_at = Column(DateTime, default=datetime.utcnow)


Base.metadata.create_all(engine)

# Lightweight stand-in for a real migration tool: create_all only builds
# brand-new tables, it never alters an existing one. Any column added to an
# already-existing table needs its own guarded, idempotent ALTER TABLE here.
# This only runs against the real Postgres database, never local SQLite.
if engine.dialect.name == "postgresql":
    with engine.begin() as conn:
        conn.execute(
            text(
                "ALTER TABLE cv_uploads "
                "ADD COLUMN IF NOT EXISTS consent_given TIMESTAMP"
            )
        )

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_URL, "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(
    SessionMiddleware,
    secret_key=SESSION_SECRET,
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


def get_current_user(request: Request) -> User:
    user_id = request.session.get("user_id")
    if not user_id:
        raise HTTPException(status_code=401, detail="Not signed in")

    db = SessionLocal()
    user = db.query(User).filter(User.id == user_id).first()
    db.close()

    if not user:
        raise HTTPException(status_code=401, detail="Not signed in")
    return user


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
        user = User(email=userinfo["email"], google_sub=userinfo["sub"])
        db.add(user)
        db.commit()
        db.refresh(user)
    db.close()

    request.session["user_id"] = user.id
    return RedirectResponse(url=f"{FRONTEND_URL}/profile")


@app.post("/auth/session")
def create_anonymous_session(request: Request):
    db = SessionLocal()
    user = User(session_id=str(uuid.uuid4()))
    db.add(user)
    db.commit()
    db.refresh(user)
    db.close()

    request.session["user_id"] = user.id
    return {"ok": True}


@app.get("/api/me")
def me(request: Request):
    user_id = request.session.get("user_id")
    return {"authenticated": bool(user_id), "user_id": user_id}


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
    consent: str = Form(...),  # noqa: B008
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
    deleted = db.query(CVUpload).filter(CVUpload.user_id == current_user.id).delete()
    db.commit()
    db.close()
    return {"deleted": deleted > 0}