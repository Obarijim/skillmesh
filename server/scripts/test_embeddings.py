from sentence_transformers import SentenceTransformer

model = SentenceTransformer("all-MiniLM-L6-v2")

# your actual extracted skill profile from Day 3/5 testing
CANDIDATE_SKILLS = [
    "Python", "C++", "C#", "ASP.NET", "ASP.NET Core", "Entity Framework",
    "PyTorch", "scikit-learn", "Pandas", "NumPy", "Matplotlib",
    "Machine Learning", "NLP", "LLM", "Prompt Engineering",
]

# placeholder job postings — real job data arrives in Phase 4
JOB_SKILL_LISTS = {
    "Junior Backend Developer (Python)": [
        "Python", "Django", "PostgreSQL", "REST API",
    ],
    "Frontend Developer": [
        "JavaScript", "React", "Node.js", "MongoDB",
    ],
    ".NET Developer": [
        "C#", "ASP.NET Core", "Entity Framework", "SQL",
    ],
    "AI/ML Engineer": [
        "Machine Learning", "PyTorch", "Pandas", "NumPy",
    ],
}


def embed_skills(skill_names):
    return {name: model.encode(name) for name in skill_names}


if __name__ == "__main__":
    candidate_embeddings = embed_skills(CANDIDATE_SKILLS)
    print(f"Candidate: {len(candidate_embeddings)} skills embedded")
    first_skill, first_vector = next(iter(candidate_embeddings.items()))
    print(f"  Example — '{first_skill}': vector length {len(first_vector)}, "
          f"first 5 values: {first_vector[:5]}")

    for job_title, job_skills in JOB_SKILL_LISTS.items():
        job_embeddings = embed_skills(job_skills)
        print(f"\n{job_title}: {len(job_embeddings)} skills embedded")
        for skill, vector in job_embeddings.items():
            print(f"  '{skill}': vector length {len(vector)}")