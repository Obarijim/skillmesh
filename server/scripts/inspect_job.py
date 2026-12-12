import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.main import Job, SessionLocal  # noqa: E402

db = SessionLocal()
for ext_id in ["5981364656", "5977196347", "5986329609"]:
    job = db.query(Job).filter(Job.external_id == ext_id).first()
    if job:
        print(f"\n=== {ext_id} | {job.title} ===")
        print(f"Length: {len(job.description)} characters")
        print(repr(job.description))
db.close()