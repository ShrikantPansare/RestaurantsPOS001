import sqlite3

DB_PATH = "restaurant.db"

conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()

try:
    # Check existing columns
    cursor.execute("PRAGMA table_info(kot_batches)")
    columns = [row[1] for row in cursor.fetchall()]

    if "status" not in columns:
        cursor.execute("""
            ALTER TABLE kot_batches
            ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'active'
        """)
        conn.commit()
        print("SUCCESS: status column added to kot_batches.")

    else:
        print("INFO: status column already exists. No changes made.")

except Exception as e:
    conn.rollback()
    print("ERROR:", e)

finally:
    conn.close()