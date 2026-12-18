
import sqlite3
import shutil
from pathlib import Path
from datetime import datetime

# =========================================
# DATABASE PATH
# =========================================

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "restaurant.db"

if not DB_PATH.exists():
    raise FileNotFoundError(
        f"Database not found: {DB_PATH}"
    )

# =========================================
# CREATE DATABASE BACKUP
# =========================================

backup_path = BASE_DIR / (
    f"restaurant_backup_{datetime.now().strftime('%Y%m%d_%H%M%S')}.db"
)

shutil.copy2(DB_PATH, backup_path)

print("Database backup created:")
print(backup_path)

# =========================================
# RUN KOT MIGRATION
# =========================================

connection = sqlite3.connect(DB_PATH)

try:
    cursor = connection.cursor()

    # Enable foreign key checking
    cursor.execute("PRAGMA foreign_keys = ON")

    # Check required existing tables
    existing_tables = {
        row[0]
        for row in cursor.execute(
            "SELECT name FROM sqlite_master WHERE type='table'"
        ).fetchall()
    }

    if "orders" not in existing_tables:
        raise Exception("orders table not found.")

    if "order_items" not in existing_tables:
        raise Exception("order_items table not found.")

    if "restaurants" not in existing_tables:
        raise Exception("restaurants table not found.")

    # =====================================
    # 1. CREATE KOT BATCHES TABLE
    # =====================================

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS kot_batches (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            restaurant_id INTEGER NOT NULL,
            order_id INTEGER NOT NULL,
            kot_number INTEGER NOT NULL,
            created_at DATETIME
                DEFAULT CURRENT_TIMESTAMP NOT NULL,

            FOREIGN KEY (restaurant_id)
                REFERENCES restaurants(id) ON DELETE CASCADE,

            FOREIGN KEY (order_id)
                REFERENCES orders(id) ON DELETE CASCADE,

            UNIQUE (order_id, kot_number)
        )
    """)

    print("KOT batches table created/verified.")

    # =====================================
    # 2. ADD kot_batch_id COLUMN
    # =====================================

    columns = {
        row[1]
        for row in cursor.execute(
            "PRAGMA table_info(order_items)"
        ).fetchall()
    }

    if "kot_batch_id" not in columns:

        cursor.execute("""
            ALTER TABLE order_items
            ADD COLUMN kot_batch_id INTEGER
            REFERENCES kot_batches(id)
        """)

        print("kot_batch_id column added.")

    else:
        print("kot_batch_id column already exists.")

    # =====================================
    # 3. CREATE INDEX
    # =====================================

    cursor.execute("""
        CREATE INDEX IF NOT EXISTS
        ix_order_items_kot_batch_id
        ON order_items(kot_batch_id)
    """)

    print("KOT index created/verified.")

    # =====================================
    # COMMIT CHANGES
    # =====================================

    connection.commit()

    print("\n=================================")
    print("KOT DATABASE MIGRATION SUCCESSFUL")
    print("=================================")

    # Verify column
    columns = cursor.execute(
        "PRAGMA table_info(order_items)"
    ).fetchall()

    print("\nOrder Items Columns:")

    for column in columns:
        print(column[1])

    print("\nKOT Batches Table:")

    print(
        cursor.execute(
            "SELECT name FROM sqlite_master "
            "WHERE type='table' AND name='kot_batches'"
        ).fetchone()
    )

except Exception as error:

    connection.rollback()

    print("\nMIGRATION FAILED")
    print(error)
    print("Database changes rolled back.")

finally:
    connection.close()
