
import sqlite3
from pathlib import Path

# Update this path if your database is in another location
DB_PATH = Path("restaurant.db")

conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()

try:
    # Check whether the column already exists
    cursor.execute("PRAGMA table_info(payments)")
    columns = [row[1] for row in cursor.fetchall()]

    if "business_date" not in columns:
        cursor.execute(
            "ALTER TABLE payments ADD COLUMN business_date DATE"
        )
        print("business_date column added successfully.")
    else:
        print("business_date column already exists.")

    # Create index if it does not already exist
    cursor.execute("""
        CREATE INDEX IF NOT EXISTS ix_payments_business_date
        ON payments (business_date)
    """)

    conn.commit()
    print("Index created successfully.")
    print("Database migration completed.")

except Exception as e:
    conn.rollback()
    print("Migration failed:", e)

finally:
    conn.close()
