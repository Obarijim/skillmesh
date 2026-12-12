import sqlite3

conn = sqlite3.connect("test.db")
cur = conn.cursor()
cols = [row[1] for row in cur.execute("PRAGMA table_info(users)")]
if "name" not in cols:
    cur.execute("ALTER TABLE users ADD COLUMN name VARCHAR")
    conn.commit()
    print("Added 'name' column to users table.")
else:
    print("'name' column already exists - nothing to do.")
conn.close()