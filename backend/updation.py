import sqlite3

conn = sqlite3.connect("restaurant.db")
cursor = conn.cursor()

cursor.execute("PRAGMA table_info(orders)")
columns = [row[1] for row in cursor.fetchall()]

if "bill_number" not in columns:
    cursor.execute(
        "ALTER TABLE orders ADD COLUMN bill_number VARCHAR(30)"
    )
    print("bill_number column added successfully")
else:
    print("bill_number column already exists")

conn.commit()
conn.close()