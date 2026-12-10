import html
import os
import re
import sys
import time

import requests

# Lets this scratch script import the real app package without needing to
# run it as a module - a convenience hack for local testing only, not a
# pattern used in production code.
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.models import Base, Job, SessionLocal, Skill, engine, job_skills  # noqa: E402
from app.skill_extraction import extract_skills  # noqa: E402

# NOTE: this originally targeted the Adzuna API. Adzuna was dropped after
# confirming (via its own docs) that it permanently truncates every job
# description to a ~500 character snippet - nowhere near enough to reach a
# posting's actual skills/requirements section. JSearch (via RapidAPI) was
# confirmed instead to return full, untruncated descriptions (verified: a
# real test pull returned a 7,715-character description with no cutoff).
RAPIDAPI_KEY = os.environ["RAPIDAPI_KEY"]
JSEARCH_HOST = "jsearch.p.rapidapi.com"
JSEARCH_URL = f"https://{JSEARCH_HOST}/search-v2"

# Kept modest since the free JSearch tier is 200 requests/month total, not
# per day like Adzuna's test tier was. 5 search terms x num_pages=2 each is
# at most 10 request-credits, leaving the large majority of the monthly
# budget untouched for re-runs or expansion later.
SEARCH_TERMS = [
    "software developer",
    ".net developer",
    "data scientist",
    "qa engineer",
    "devops engineer",
]
NUM_PAGES = 2
COUNTRY = "us"
MIN_DESCRIPTION_LENGTH = 50

_TAG_RE = re.compile(r"<[^>]+>")


def clean_description(raw: str) -> str:
    """Un-escape HTML entities and strip any stray HTML tags/whitespace."""
    text = html.unescape(raw or "")
    text = _TAG_RE.sub(" ", text)
    return re.sub(r"\s+", " ", text).strip()


def _normalize_jsearch_posting(raw: dict) -> dict:
    """
    Reshapes a raw JSearch job dict into the same shape load_postings()
    already expects (this used to be Adzuna's native response shape) - so
    the cleaning/dedup/extraction logic below needed zero changes when the
    data source changed.
    """
    return {
        "id": raw.get("job_id"),
        "title": raw.get("job_title"),
        "company": {"display_name": raw.get("employer_name") or ""},
        "location": {"display_name": raw.get("job_location") or ""},
        "description": raw.get("job_description") or "",
    }


def fetch_postings() -> list[dict]:
    """Calls the real JSearch API. Each search term is one HTTP request."""
    postings = []
    headers = {
        "x-rapidapi-key": RAPIDAPI_KEY,
        "x-rapidapi-host": JSEARCH_HOST,
    }
    for term in SEARCH_TERMS:
        params = {
            "query": term,
            "num_pages": str(NUM_PAGES),
            "country": COUNTRY,
            "date_posted": "all",
        }
        response = requests.get(JSEARCH_URL, headers=headers, params=params, timeout=30)
        response.raise_for_status()
        raw = response.json()
        jobs = raw.get("data", {}).get("jobs", [])
        print(f"  '{term}': {len(jobs)} results")
        postings.extend(_normalize_jsearch_posting(j) for j in jobs)
        time.sleep(0.5)  # be polite to the API
    return postings


def load_postings(db, raw_postings: list[dict], source: str = "jsearch") -> dict:
    """
    Cleans, dedupes, and inserts postings into the Jobs table, then runs the
    Phase 2 skill-extraction pipeline on each one's description. Safe to
    re-run: already-loaded postings (by external id) are skipped, not
    duplicated. Source-agnostic by design - works the same regardless of
    which API or dataset the postings dict came from, as long as it has the
    same normalized shape (id, title, company.display_name,
    location.display_name, description).

    NOTE: every extracted skill is currently inserted as required=1. There is
    no required-vs-nice-to-have classifier for job postings yet - that's a
    known simplification, not an oversight, and would need its own pass in a
    later day if it's worth doing.
    """
    seen_external_ids = set()
    seen_title_company = set()
    stats = {"inserted": 0, "skipped_duplicate": 0, "skipped_too_short": 0}

    for posting in raw_postings:
        external_id = str(posting.get("id", ""))
        if not external_id or external_id in seen_external_ids:
            stats["skipped_duplicate"] += 1
            continue
        seen_external_ids.add(external_id)

        title = (posting.get("title") or "").strip()
        company = (posting.get("company") or {}).get("display_name", "").strip()
        location = (posting.get("location") or {}).get("display_name", "").strip()
        description = clean_description(posting.get("description", ""))

        # Soft dedup: the same role is sometimes reposted by different
        # recruiters/sources under different external ids.
        dedup_key = (title.lower(), company.lower())
        if title and company and dedup_key in seen_title_company:
            stats["skipped_duplicate"] += 1
            continue
        seen_title_company.add(dedup_key)

        if len(description) < MIN_DESCRIPTION_LENGTH:
            stats["skipped_too_short"] += 1
            continue

        existing = db.query(Job).filter(Job.external_id == external_id).first()
        if existing:
            stats["skipped_duplicate"] += 1
            continue

        job = Job(
            external_id=external_id,
            source=source,
            title=title or "Untitled",
            company=company or None,
            location=location or None,
            description=description,
        )
        db.add(job)
        db.flush()

        skill_names = extract_skills(description)
        skill_rows = []
        for name in skill_names:
            skill = db.query(Skill).filter(Skill.name == name).first()
            if not skill:
                skill = Skill(name=name)
                db.add(skill)
                db.flush()
            skill_rows.append(skill)

        for skill in skill_rows:
            db.execute(
                job_skills.insert().values(job_id=job.id, skill_id=skill.id, required=1)
            )

        db.commit()
        stats["inserted"] += 1

    return stats


def main():
    Base.metadata.create_all(engine)
    db = SessionLocal()

    print("Fetching postings from JSearch...")
    raw_postings = fetch_postings()
    print(f"\nFetched {len(raw_postings)} raw postings before cleaning/dedup.")

    stats = load_postings(db, raw_postings)
    db.close()

    print(f"\nInserted {stats['inserted']} new jobs.")
    print(f"Skipped {stats['skipped_duplicate']} duplicates.")
    print(f"Skipped {stats['skipped_too_short']} postings with too-short descriptions.")


if __name__ == "__main__":
    main()