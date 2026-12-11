
import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent / "restaurant.db"

if not DB_PATH.exists():
    raise FileNotFoundError(f"Database not found: {DB_PATH}")

conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()

print("\n========== DATABASE INSPECTION ==========")
print(f"Database: {DB_PATH}")

# Get all tables
cursor.execute("""
    SELECT name
    FROM sqlite_master
    WHERE type = 'table'
    AND name NOT LIKE 'sqlite_%'
    ORDER BY name
""")

tables = [row[0] for row in cursor.fetchall()]

print(f"\nTotal tables: {len(tables)}")

for table in tables:
    print(f"\n{'=' * 45}")
    print(f"TABLE: {table}")

    # Get columns
    cursor.execute(f'PRAGMA table_info("{table}")')
    columns = cursor.fetchall()

    print("Columns:")
    for column in columns:
        print(
            f"  {column[1]} | "
            f"Type: {column[2]} | "
            f"Not Null: {column[3]} | "
            f"Primary Key: {column[5]}"
        )

    # Get record count
    cursor.execute(f'SELECT COUNT(*) FROM "{table}"')
    count = cursor.fetchone()[0]

    print(f"Total Records: {count}")

# Check foreign key violations
print("\n========== FOREIGN KEY CHECK ==========")

cursor.execute("PRAGMA foreign_key_check")
violations = cursor.fetchall()

if violations:
    print("Foreign key violations found:")
    for violation in violations:
        print(violation)
else:
    print("No foreign key violations found.")

conn.close()

print("\n========== INSPECTION COMPLETED ==========")
