
import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent / "restaurant.db"

conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()

try:
    cursor.execute("PRAGMA table_info(restaurants)")
    columns = [row[1] for row in cursor.fetchall()]

    if "bill_prefix" not in columns:
        cursor.execute("""
            ALTER TABLE restaurants
            ADD COLUMN bill_prefix VARCHAR(10) NOT NULL DEFAULT 'RST'
        """)
        print("bill_prefix column added")

    if "next_bill_number" not in columns:
        cursor.execute("""
            ALTER TABLE restaurants
            ADD COLUMN next_bill_number INTEGER NOT NULL DEFAULT 1
        """)
        print("next_bill_number column added")

    conn.commit()
    print("Database updated successfully!")

except Exception as e:
    conn.rollback()
    print("Error:", e)

finally:
    conn.close()
