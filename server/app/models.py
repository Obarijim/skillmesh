import os
from datetime import datetime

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

# This module holds every SQLAlchemy model, table, and the database engine
# itself. It used to live inline in app/main.py, but Day 10 needed
# app/matching.py AND app/main.py to both import the same models - main.py
# importing from matching.py while matching.py imported from main.py would
# have been a circular import. Pulling the models out into their own module
# that neither main.py nor matching.py "owns" fixes that cleanly. This was a
# deliberately deferred refactor (flagged back on Day 7) rather than one done
# prematurely before it was actually needed.

DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///./test.db")

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)
Base = declarative_base()


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    email = Column(String, unique=True, nullable=True)
    name = Column(String, nullable=True)
    google_sub = Column(String, unique=True, nullable=True)
    session_id = Column(String, unique=True, nullable=True)
    # Only set for accounts created with the email/password form - Google
    # and anonymous accounts never have one. Stores "pbkdf2_sha256$<iters>
    # $<salt-hex>$<hash-hex>", never a plaintext password; see
    # app/passwords.py for the hashing/verification code.
    password_hash = Column(String, nullable=True)
    # Drives the "N new job postings since you last signed in" line on the
    # login page - set on every successful email/password login (see
    # /auth/login), compared against Job.last_refreshed to count how many
    # postings appeared since then.
    last_login_at = Column(DateTime, nullable=True)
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
    apply_link = Column(String, nullable=True)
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


class SavedJob(Base):
    __tablename__ = "saved_jobs"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    job_id = Column(Integer, ForeignKey("jobs.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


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
        conn.execute(
            text(
                "ALTER TABLE users "
                "ADD COLUMN IF NOT EXISTS name VARCHAR"
            )
        )
        conn.execute(
            text(
                "ALTER TABLE jobs "
                "ADD COLUMN IF NOT EXISTS apply_link VARCHAR"
            )
        )
        conn.execute(
            text(
                "ALTER TABLE users "
                "ADD COLUMN IF NOT EXISTS password_hash VARCHAR"
            )
        )
        conn.execute(
            text(
                "ALTER TABLE users "
                "ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP"
            )
        )