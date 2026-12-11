from sentence_transformers import SentenceTransformer
from sklearn.metrics.pairwise import cosine_similarity
from sqlalchemy import select

from app.models import CVUpload, Match, SessionLocal, Skill, job_skills

_model = SentenceTransformer("all-MiniLM-L6-v2")

REQUIRED_WEIGHT = 2.0
NICE_TO_HAVE_WEIGHT = 1.0
MATCH_THRESHOLD = 0.5


def _score_from_similarities(
    job_skills_list: list[tuple[str, bool]], best_similarities
) -> dict:
    """
    The actual weighting/threshold math, shared by both the single-job path
    (score_match) and the batched path (get_or_create_matches_bulk) so there
    is exactly one place that implements "how a score is computed" - the two
    callers only differ in how they get the embeddings, not in the math.
    """
    total_weight = 0.0
    weighted_sum = 0.0
    missing_skills = []

    for (skill_name, is_required), best_similarity in zip(
        job_skills_list, best_similarities
    ):
        weight = REQUIRED_WEIGHT if is_required else NICE_TO_HAVE_WEIGHT
        total_weight += weight
        weighted_sum += weight * float(best_similarity)
        if best_similarity < MATCH_THRESHOLD:
            missing_skills.append(skill_name)

    score = weighted_sum / total_weight if total_weight else 0.0
    return {"score": round(score, 4), "missing_skills": missing_skills}


def score_match(
    candidate_skills: list[str], job_skills_list: list[tuple[str, bool]]
) -> dict:
    if not job_skills_list:
        return {"score": 0.0, "missing_skills": []}

    job_skill_names = [name for name, _ in job_skills_list]
    job_vectors = _model.encode(job_skill_names)

    if candidate_skills:
        candidate_vectors = _model.encode(candidate_skills)
        similarity_matrix = cosine_similarity(job_vectors, candidate_vectors)
        best_similarities = similarity_matrix.max(axis=1)
    else:
        best_similarities = [0.0] * len(job_skill_names)

    return _score_from_similarities(job_skills_list, best_similarities)


def get_job_skills_with_requirement(db, job_id: int) -> list[tuple[str, bool]]:
    """Public: also used directly by main.py's /api/jobs/{job_id} endpoint
    to split a job's skills into required vs. nice-to-have lists, not just
    internally by get_or_create_match()."""
    stmt = (
        select(Skill.name, job_skills.c.required)
        .join(job_skills, Skill.id == job_skills.c.skill_id)
        .where(job_skills.c.job_id == job_id)
    )
    return [(name, bool(required)) for name, required in db.execute(stmt).all()]


def get_or_create_match(cv_upload_id: int, job_id: int) -> Match:
    """Single-job path - used where only one or two jobs are ever scored per
    request (the job detail page, the saved-jobs list). Left as its own
    simple function rather than routed through the bulk path below, since
    batching a single job would add complexity for no real speed gain."""
    db = SessionLocal()
    existing = (
        db.query(Match)
        .filter(Match.cv_upload_id == cv_upload_id, Match.job_id == job_id)
        .first()
    )
    if existing:
        db.close()
        return existing

    cv_upload = db.query(CVUpload).filter(CVUpload.id == cv_upload_id).first()
    candidate_skills = [skill.name for skill in cv_upload.skills]
    job_skill_requirements = get_job_skills_with_requirement(db, job_id)

    result = score_match(candidate_skills, job_skill_requirements)

    match = Match(
        cv_upload_id=cv_upload_id,
        job_id=job_id,
        score=result["score"],
        missing_skills=", ".join(result["missing_skills"]),
    )
    db.add(match)
    db.commit()
    db.refresh(match)
    db.close()
    return match


def get_or_create_matches_bulk(cv_upload_id: int, job_ids: list[int]) -> dict:
    """
    Used by /api/matches, which scores one CV against every job in the
    dataset (currently ~95) in a single request. The old approach called
    get_or_create_match() once per job, and each of those calls re-encoded
    the SAME candidate skill list from scratch with the sentence-transformer
    model - meaning a CV's skills got embedded up to ~95 times over for one
    page load, plus 95 separate DB sessions being opened and closed. That
    redundant re-encoding, confirmed directly (a sandbox test that counts
    model.encode() calls), was the actual cause of the slow first load - not
    the dataset size itself or network latency.

    This does the equivalent work with exactly ONE encode() call for the
    candidate's skills and ONE encode() call covering every not-yet-cached
    job's skills combined (instead of one encode() call per job), then
    slices the resulting similarity matrix back out per job. The scoring
    math itself (_score_from_similarities) is unchanged, so this returns
    identical scores to the old job-by-job loop - confirmed by a test that
    runs both paths against the same data and diffs the results.

    Returns {job_id: Match} for every job_id requested, using the existing
    cached row if there is one, computing (and caching) the rest in bulk.
    """
    db = SessionLocal()
    existing_rows = (
        db.query(Match)
        .filter(Match.cv_upload_id == cv_upload_id, Match.job_id.in_(job_ids))
        .all()
    )
    results = {m.job_id: m for m in existing_rows}
    missing_job_ids = [jid for jid in job_ids if jid not in results]

    if not missing_job_ids:
        db.close()
        return results

    cv_upload = db.query(CVUpload).filter(CVUpload.id == cv_upload_id).first()
    candidate_skills = [skill.name for skill in cv_upload.skills]
    candidate_vectors = _model.encode(candidate_skills) if candidate_skills else None

    # One query across every not-yet-cached job's skills at once, instead of
    # one query per job.
    stmt = (
        select(job_skills.c.job_id, Skill.name, job_skills.c.required)
        .join(job_skills, Skill.id == job_skills.c.skill_id)
        .where(job_skills.c.job_id.in_(missing_job_ids))
    )
    rows = db.execute(stmt).all()

    skills_by_job: dict[int, list[tuple[str, bool]]] = {
        jid: [] for jid in missing_job_ids
    }
    flat_skill_names = []
    flat_job_ids = []
    for job_id, name, required in rows:
        skills_by_job[job_id].append((name, bool(required)))
        flat_skill_names.append(name)
        flat_job_ids.append(job_id)

    if flat_skill_names:
        flat_job_vectors = _model.encode(flat_skill_names)
    else:
        flat_job_vectors = []

    if candidate_vectors is not None and flat_skill_names:
        similarity_matrix = cosine_similarity(flat_job_vectors, candidate_vectors)
        flat_best_similarities = similarity_matrix.max(axis=1)
    else:
        flat_best_similarities = [0.0] * len(flat_skill_names)

    # Un-flatten the batch result back into one similarity list per job, in
    # the same order its skills were queried in above.
    sims_by_job: dict[int, list[float]] = {jid: [] for jid in missing_job_ids}
    for job_id, sim in zip(flat_job_ids, flat_best_similarities):
        sims_by_job[job_id].append(float(sim))

    new_matches = []
    for job_id in missing_job_ids:
        job_skill_requirements = skills_by_job[job_id]
        if not job_skill_requirements:
            result = {"score": 0.0, "missing_skills": []}
        else:
            result = _score_from_similarities(job_skill_requirements, sims_by_job[job_id])

        match = Match(
            cv_upload_id=cv_upload_id,
            job_id=job_id,
            score=result["score"],
            missing_skills=", ".join(result["missing_skills"]),
        )
        db.add(match)
        new_matches.append(match)

    db.commit()
    for m in new_matches:
        db.refresh(m)
        results[m.job_id] = m

    db.close()
    return results