import os

from sqlalchemy import create_engine, text

DATABASE_URL = os.environ["PROD_DATABASE_URL"]

engine = create_engine(DATABASE_URL)
with engine.connect() as conn:
    print("Skills table:")
    for row in conn.execute(text("SELECT id, name FROM skills ORDER BY id")):
        print(" ", row)

    print("\nRecent CV uploads with linked skill counts and raw_text:")
    result = conn.execute(
        text(
            """
            SELECT cv.id, cv.filename, cv.user_id, cv.raw_text,
                   COUNT(cs.skill_id) AS skill_count
            FROM cv_uploads cv
            LEFT JOIN cv_skills cs ON cs.cv_upload_id = cv.id
            GROUP BY cv.id, cv.filename, cv.user_id, cv.raw_text
            ORDER BY cv.id DESC
            LIMIT 10
            """
        )
    )
    for row in result:
        print(" ", row)