import os
import sys

# Lets this scratch script import the real app package without needing to
# run it as a module - the same convenience hack load_jobs.py uses.
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.models import Job, Match, SavedJob, SessionLocal, job_skills  # noqa: E402

# One-off cleanup for job postings that were loaded before apply_link was
# being required (see load_jobs.py's skipped_no_apply_link check, and the
# apply_link filter added to GET /api/matches) - these are the postings
# showing a disabled "Apply" button with "No apply link was stored for this
# posting". Safe to re-run: if there's nothing to remove, it says so and
# exits without touching anything.
#
# Run this against the SAME database the live API uses. Locally that's
# whatever DATABASE_URL is already set to (or the sqlite:///./test.db
# default); against the real deployed data, set DATABASE_URL to the
# production Postgres connection string (copy it from the Render dashboard)
# before running this script, e.g. in cmd.exe:
#
#   set DATABASE_URL=postgres://... (the real Render connection string)
#   python scripts\remove_jobs_without_apply_link.py


def main():
    db = SessionLocal()

    dead_jobs = db.query(Job).filter(Job.apply_link.is_(None)).all()
    dead_ids = [job.id for job in dead_jobs]

    if not dead_ids:
        print("No jobs with a missing apply link were found. Nothing to remove.")
        db.close()
        return

    print(f"Found {len(dead_ids)} job posting(s) with no apply link stored:")
    for job in dead_jobs:
        print(f"  [{job.id}] {job.title} - {job.company or 'company not listed'}")

    # Same foreign-key ordering as delete_cv/delete_account in app/main.py:
    # clear everything that references these jobs before removing the jobs
    # themselves, so this works against the real Postgres database (which
    # enforces foreign keys), not just local SQLite.
    db.execute(job_skills.delete().where(job_skills.c.job_id.in_(dead_ids)))
    matches_deleted = (
        db.query(Match)
        .filter(Match.job_id.in_(dead_ids))
        .delete(synchronize_session=False)
    )
    saved_deleted = (
        db.query(SavedJob)
        .filter(SavedJob.job_id.in_(dead_ids))
        .delete(synchronize_session=False)
    )
    db.query(Job).filter(Job.id.in_(dead_ids)).delete(synchronize_session=False)
    db.commit()
    db.close()

    print(
        f"\nRemoved {len(dead_ids)} job posting(s), {matches_deleted} cached "
        f"match(es), and {saved_deleted} saved-job record(s) that pointed at them."
    )


if __name__ == "__main__":
    main()