from sentence_transformers import SentenceTransformer
from sklearn.metrics.pairwise import cosine_similarity
from sqlalchemy import select

from app.models import CVUpload, Match, SessionLocal, Skill, job_skills

_model = SentenceTransformer("all-MiniLM-L6-v2")

REQUIRED_WEIGHT = 2.0
NICE_TO_HAVE_WEIGHT = 1.0
MATCH_THRESHOLD = 0.5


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


def get_job_skills_with_requirement(db, job_id: int) -> list[tuple[str, bool]]:
    stmt = (
        select(Skill.name, job_skills.c.required)
        .join(job_skills, Skill.id == job_skills.c.skill_id)
        .where(job_skills.c.job_id == job_id)
    )
    return [(name, bool(required)) for name, required in db.execute(stmt).all()]


def get_or_create_match(cv_upload_id: int, job_id: int) -> Match:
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