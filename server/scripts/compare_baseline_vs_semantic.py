import os
import sys

# Lets this scratch script import the real app package without needing to
# run it as a module - a convenience hack for local testing only, not a
# pattern used in production code.
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.baseline_matching import score_match_baseline  # noqa: E402
from app.matching import score_match  # noqa: E402

# The candidate's real skill profile, as actually extracted by SkillMesh from
# your own CV (same list used in the Day 7 test_matching.py script).
CANDIDATE_SKILLS = [
    "ASP.NET", "ASP.NET Core", "Bootstrap", "C#", "C++", "CSS",
    "Entity Framework", "Git", "GitHub", "Google Colab", "HTML", "ISTQB",
    "JavaScript", "Jupyter Notebook", "LLM", "Machine Learning",
    "Manual Testing", "Matplotlib", "NLP", "NumPy",
    "Object-Oriented Programming", "Pandas", "Prompt Engineering",
    "PyTorch", "Python", "REST API", "Test Case Design", "VS Code",
    "Visual Studio", "Zephyr Scale", "scikit-learn", "Algorithms",
]

# Five realistic jobs, deliberately mixed:
#   - two where required/nice-to-have skills are worded EXACTLY as they
#     appear in the candidate's skill list (a fair control: baseline and
#     semantic should behave about the same here)
#   - two where a required skill is worded as an abbreviation or variant
#     spelling the candidate's profile doesn't contain verbatim, even
#     though the underlying skill clearly IS present (this is the case
#     naive exact-string matching is known to get wrong, and embedding
#     models are specifically built to handle)
#   - one where the candidate genuinely lacks the skills, with no close
#     variant anywhere in their profile (a control to confirm semantic
#     matching doesn't just inflate every score - it should still score
#     this one low)
JOBS = [
    {
        "title": ".NET Developer",
        "note": (
            "Control case: required skills worded exactly as the candidate has them."
        ),
        "required": ["C#", "ASP.NET Core", "Entity Framework"],
        "nice_to_have": ["SQL Server"],
    },
    {
        "title": "Machine Learning Engineer",
        "note": (
            "Abbreviation case: job asks for 'ML', candidate's profile says "
            "'Machine Learning' - same skill, different wording."
        ),
        "required": ["ML", "Python", "PyTorch"],
        "nice_to_have": ["Deep Learning"],
    },
    {
        "title": "Data Scientist",
        "note": (
            "Abbreviation case: job asks for 'sklearn' and 'Jupyter', candidate's "
            "profile says 'scikit-learn' and 'Jupyter Notebook'."
        ),
        "required": ["Python", "sklearn", "Pandas"],
        "nice_to_have": ["Jupyter"],
    },
    {
        "title": "Cloud DevOps Engineer",
        "note": (
            "Control case: a genuine skill gap, nothing in the candidate's profile is "
            "even conceptually close to these."
        ),
        "required": ["AWS", "Kubernetes", "Terraform"],
        "nice_to_have": ["Docker"],
    },
    {
        "title": "QA Automation Engineer",
        "note": "Control case: mostly exact matches, one genuine small gap (Selenium).",
        "required": ["Manual Testing", "Test Case Design", "Selenium"],
        "nice_to_have": ["ISTQB"],
    },
]


def main():
    header = f"{'Job':30} {'Baseline':>9} {'Semantic':>9}"
    print(header + "  Missing (baseline) / Missing (semantic)")
    print("-" * 100)
    for job in JOBS:
        pairs = [(s, True) for s in job["required"]] + [
            (s, False) for s in job["nice_to_have"]
        ]
        baseline_result = score_match_baseline(CANDIDATE_SKILLS, pairs)
        semantic_result = score_match(CANDIDATE_SKILLS, pairs)

        print(f"\n{job['title']}")
        print(f"  {job['note']}")
        print(
            f"  Baseline score: {baseline_result['score']:.4f}   "
            f"missing: {baseline_result['missing_skills']}"
        )
        print(
            f"  Semantic score: {semantic_result['score']:.4f}   "
            f"missing: {semantic_result['missing_skills']}"
        )


if __name__ == "__main__":
    main()
