import spacy
from spacy.matcher import PhraseMatcher

CANONICAL_SKILLS = [
    "Python", "JavaScript", "TypeScript", "Java", "C++", "C#", "PHP",
    "Ruby", "Go", "Rust", "Swift", "Kotlin", "SQL", "HTML", "CSS", "Bash",
    "React", "Vue.js", "Angular", "Next.js", "Svelte", "Redux",
    "Tailwind CSS", "Bootstrap", "jQuery",
    "Node.js", "Express.js", "Django", "Flask", "FastAPI", "Spring Boot",
    "Laravel", "Ruby on Rails", "ASP.NET", "ASP.NET Core", "Entity Framework",
    "PyTorch", "TensorFlow", "scikit-learn", "Pandas", "NumPy",
    "Matplotlib", "NLP", "LLM", "Prompt Engineering", "Machine Learning",
    "Deep Learning", "Keras", "OpenCV",
    "MySQL", "PostgreSQL", "MongoDB", "SQLite", "Redis", "Firebase",
    "AWS", "Azure", "Google Cloud Platform", "Docker", "Kubernetes",
    "Jenkins", "GitHub Actions", "CI/CD", "Terraform",
    "Git", "GitHub", "GitLab", "Jira", "Postman", "Visual Studio",
    "VS Code", "Jupyter Notebook", "Google Colab",
    "Jest", "PyTest", "Selenium", "Cypress", "JUnit", "ISTQB",
    "Unit Testing", "Test-Driven Development", "Zephyr Scale",
    "Manual Testing", "Defect Tracking", "Test Case Design",
    "Agile", "Scrum", "REST API", "GraphQL",
    "Object-Oriented Programming", "Data Structures", "Algorithms",
    "Microservices",
    "Figma", "UI/UX Design", "Linux", "Networking", "TCP/IP",
]

ALIASES = {
    "js": "JavaScript",
    "ts": "TypeScript",
    "node": "Node.js",
    "nodejs": "Node.js",
    "postgres": "PostgreSQL",
    "postgres sql": "PostgreSQL",
    "k8s": "Kubernetes",
    "gcp": "Google Cloud Platform",
    "ml": "Machine Learning",
    "llm integration": "LLM",
    "natural language processing": "NLP",
    "restful api": "REST API",
    "restful apis": "REST API",
    "rest apis": "REST API",
    "c sharp": "C#",
    "c-sharp": "C#",
    "oop": "Object-Oriented Programming",
}

_nlp = spacy.blank("en")
_matcher = PhraseMatcher(_nlp.vocab, attr="LOWER")

_SURFACE_TO_CANONICAL = {name.lower(): name for name in CANONICAL_SKILLS}
_SURFACE_TO_CANONICAL.update(ALIASES)

_all_patterns = list(CANONICAL_SKILLS) + list(ALIASES.keys())
_matcher.add("SKILLS", [_nlp.make_doc(p) for p in _all_patterns])


def extract_skills(text: str) -> list[str]:
    doc = _nlp(text)
    matches = _matcher(doc)
    canonical_found = set()
    for _, start, end in matches:
        surface = doc[start:end].text.lower()
        canonical_found.add(_SURFACE_TO_CANONICAL.get(surface, surface))
    return sorted(canonical_found)