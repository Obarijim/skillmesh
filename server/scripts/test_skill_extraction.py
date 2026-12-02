import sys

import pdfplumber
import spacy
from docx import Document
from spacy.matcher import PhraseMatcher

from skills_list import SKILLS


def extract_text_from_pdf(path):
    text_parts = []
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            page_text = page.extract_text()
            if page_text:
                text_parts.append(page_text)
    return "\n".join(text_parts)


def extract_text_from_docx(path):
    document = Document(path)
    return "\n".join(paragraph.text for paragraph in document.paragraphs)


def main():
    cv_path = sys.argv[1]
    lower_path = cv_path.lower()

    if lower_path.endswith(".pdf"):
        text = extract_text_from_pdf(cv_path)
    elif lower_path.endswith(".docx"):
        text = extract_text_from_docx(cv_path)
    else:
        raise ValueError("Only .pdf and .docx files are supported")

    nlp = spacy.blank("en")
    matcher = PhraseMatcher(nlp.vocab, attr="LOWER")
    matcher.add("IT_SKILLS", [nlp.make_doc(skill) for skill in SKILLS])

    doc = nlp(text)
    matches = matcher(doc)
    found = sorted({doc[start:end].text for _, start, end in matches})

    print(f"Found {len(found)} skill mentions:")
    for skill in found:
        print(" -", skill)


if __name__ == "__main__":
    main()