import os
import sys
import time

# Lets this scratch script import the real app package without needing to
# run it as a module - a convenience hack for local testing only, not a
# pattern used in production code.
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.matching import get_or_create_match  # noqa: E402
from app.models import (  # noqa: E402
    Base,
    CVUpload,
    Job,
    SessionLocal,
    Skill,
    User,
    engine,
    job_skills,
)

# Start from a clean local test database for this run.
Base.metadata.drop_all(engine)
Base.metadata.create_all(engine)

db = SessionLocal()

user = User(session_id="test-user")
db.add(user)
db.commit()
db.refresh(user)

CANDIDATE_SKILLS = [
    "ASP.NET", "ASP.NET Core", "Bootstrap", "C#", "C++", "CSS",
    "Entity Framework", "Git", "GitHub", "Google Colab", "HTML", "ISTQB",
    "JavaScript", "Jupyter Notebook", "LLM", "Machine Learning",
    "Manual Testing", "Matplotlib", "NLP", "NumPy",
    "Object-Oriented Programming", "Pandas", "Prompt Engineering",
    "PyTorch", "Python", "REST API", "Test Case Design", "VS Code",
    "Visual Studio", "Zephyr Scale", "scikit-learn", "Algorithms",
]

skill_rows = []
for name in CANDIDATE_SKILLS:
    skill = Skill(name=name)
    db.add(skill)
    db.flush()
    skill_rows.append(skill)

cv_upload = CVUpload(
    user_id=user.id,
    filename="test_cv.pdf",
    raw_text="[test data]",
)
cv_upload.skills = skill_rows
db.add(cv_upload)
db.commit()
db.refresh(cv_upload)


def get_or_create_skill(name):
    skill = db.query(Skill).filter(Skill.name == name).first()
    if not skill:
        skill = Skill(name=name)
        db.add(skill)
        db.flush()
    return skill


def make_job(title, required_skills, nice_to_have_skills):
    job = Job(source="placeholder", title=title)
    db.add(job)
    db.flush()
    for name in required_skills:
        skill = get_or_create_skill(name)
        db.execute(
            job_skills.insert().values(job_id=job.id, skill_id=skill.id, required=1)
        )
    for name in nice_to_have_skills:
        skill = get_or_create_skill(name)
        db.execute(
            job_skills.insert().values(job_id=job.id, skill_id=skill.id, required=0)
        )
    db.commit()
    db.refresh(job)
    return job


dotnet_job = make_job(
    ".NET Developer",
    required_skills=["C#", "ASP.NET Core", "Entity Framework"],
    nice_to_have_skills=["SQL"],
)
frontend_job = make_job(
    "Frontend Developer",
    required_skills=["JavaScript", "React"],
    nice_to_have_skills=["Node.js", "MongoDB"],
)

cv_upload_id = cv_upload.id
# Grab the plain id/title values into a normal Python list BEFORE closing the
# session. SQLAlchemy expires ORM objects after a commit, so touching
# dotnet_job.title or frontend_job.id after db.close() would raise
# DetachedInstanceError - the objects would need to reload from the database
# to refresh themselves, and there is no open session left to do that with.
jobs_info = [(dotnet_job.id, dotnet_job.title), (frontend_job.id, frontend_job.title)]
db.close()

for job_id, job_title in jobs_info:
    print(f"\n=== {job_title} ===")

    start = time.perf_counter()
    match1 = get_or_create_match(cv_upload_id, job_id)
    first_duration = time.perf_counter() - start

    start = time.perf_counter()
    match2 = get_or_create_match(cv_upload_id, job_id)
    second_duration = time.perf_counter() - start

    print(f"Score: {match1.score}")
    print(f"Missing skills: {match1.missing_skills}")
    print(f"First call (computed fresh): {first_duration:.3f}s")
    print(f"Second call (should hit cache): {second_duration:.3f}s")
    print(f"Same Match row both times: {match1.id == match2.id}")