from app.matching import MATCH_THRESHOLD, NICE_TO_HAVE_WEIGHT, REQUIRED_WEIGHT


def score_match_baseline(
    candidate_skills: list[str], job_skills_list: list[tuple[str, bool]]
) -> dict:
    """
    A naive baseline matcher: exact (case-insensitive) string matching only,
    no embeddings at all. A job skill either exactly matches one of the
    candidate's skills (score 1.0) or it doesn't (score 0.0) - there is no
    notion of "close enough."

    Uses the SAME weighting constants and missing-skill threshold as the
    real semantic matcher in matching.py, so the two are directly
    comparable - the only thing that differs between this function and
    score_match() is how "does the candidate have this skill" is decided.

    candidate_skills: list of skill names the candidate has.
    job_skills_list: list of (skill_name, is_required) tuples for the job.
    Returns {"score": float, "missing_skills": list[str]}.
    """
    if not job_skills_list:
        return {"score": 0.0, "missing_skills": []}

    candidate_set = {s.strip().lower() for s in candidate_skills}

    total_weight = 0.0
    weighted_sum = 0.0
    missing_skills = []

    for skill_name, is_required in job_skills_list:
        weight = REQUIRED_WEIGHT if is_required else NICE_TO_HAVE_WEIGHT
        total_weight += weight
        exact_match = 1.0 if skill_name.strip().lower() in candidate_set else 0.0
        weighted_sum += weight * exact_match
        if exact_match < MATCH_THRESHOLD:
            missing_skills.append(skill_name)

    score = weighted_sum / total_weight if total_weight else 0.0
    return {"score": round(score, 4), "missing_skills": missing_skills}
