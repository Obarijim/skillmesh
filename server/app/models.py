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