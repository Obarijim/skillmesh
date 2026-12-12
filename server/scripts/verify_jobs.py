import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from sqlalchemy import func  # noqa: E402

from app.main import Job, SessionLocal, Skill, job_skills  # noqa: E402

db = SessionLocal()

total_jobs = db.query(Job).count()
print(f"Total jobs in database: {total_jobs}")

print("\nSample of 5 jobs with their extracted skills:")
for job in db.query(Job).limit(5).all():
    skill_names = [
        s.name
        for s in db.query(Skill)
        .join(job_skills, Skill.id == job_skills.c.skill_id)
        .filter(job_skills.c.job_id == job.id)
        .all()
    ]
    print(f"\n  [{job.external_id}] {job.title} @ {job.company} ({job.location})")
    skills_display = ", ".join(skill_names) if skill_names else "(none extracted)"
    print(f"    Skills: {skills_display}")

per_job_counts = (
    db.query(job_skills.c.job_id, func.count(job_skills.c.skill_id))
    .group_by(job_skills.c.job_id)
    .all()
)
jobs_with_skills = len(per_job_counts)
jobs_with_zero_skills = total_jobs - jobs_with_skills

if per_job_counts:
    avg_skills = sum(count for _, count in per_job_counts) / jobs_with_skills
    print(f"\nAverage skills per job (of jobs with >=1 skill): {avg_skills:.1f}")

print(f"Jobs with zero extracted skills: {jobs_with_zero_skills}")

db.close()