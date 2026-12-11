
import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import (
    create_engine,
    MetaData,
    select,
    func,
    text
)

# ------------------------------------------------
# CONFIGURATION
# ------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent

SQLITE_PATH = BASE_DIR / "restaurant.db"

# Load the backend .env BEFORE importing app.database
load_dotenv(
    dotenv_path=BASE_DIR.parent / ".env",
    override=True
)

POSTGRES_URL = os.getenv("DATABASE_URL")

if not POSTGRES_URL:
    raise RuntimeError(
        "DATABASE_URL is missing. Check backend/.env"
    )

# Normalize PostgreSQL URL for psycopg2
if POSTGRES_URL.startswith("postgres://"):
    POSTGRES_URL = POSTGRES_URL.replace(
        "postgres://",
        "postgresql+psycopg2://",
        1
    )

elif POSTGRES_URL.startswith("postgresql://"):
    POSTGRES_URL = POSTGRES_URL.replace(
        "postgresql://",
        "postgresql+psycopg2://",
        1
    )

# Validate after normalization
if not POSTGRES_URL.startswith("postgresql+psycopg2://"):
    raise RuntimeError(
        "DATABASE_URL must be a PostgreSQL URL."
    )

# Render PostgreSQL requires SSL for external connections
if "sslmode=" not in POSTGRES_URL:
    separator = "&" if "?" in POSTGRES_URL else "?"
    POSTGRES_URL += f"{separator}sslmode=require"

if not SQLITE_PATH.exists():
    raise FileNotFoundError(
        f"SQLite database not found: {SQLITE_PATH}"
    )

# Import models only AFTER loading environment variables
from app.database import Base
from app import models


# ------------------------------------------------
# DATABASE CONNECTIONS
# ------------------------------------------------

source_engine = create_engine(
    f"sqlite:///{SQLITE_PATH}"
)

destination_engine = create_engine(
    POSTGRES_URL,
    pool_pre_ping=True
)


def main():

    print("\n============================================")
    print("RESTAURANT POS DATABASE MIGRATION")
    print("============================================")

    print("\nConnecting to local SQLite...")

    with source_engine.connect() as connection:
        connection.execute(text("SELECT 1"))

    print("SQLite connection successful.")

    print("\nConnecting to Render PostgreSQL...")

    with destination_engine.connect() as connection:
        connection.execute(text("SELECT 1"))

    print("Render PostgreSQL connection successful.")

    # ------------------------------------------------
    # REFLECT SQLITE TABLES
    # ------------------------------------------------

    print("\nReading SQLite database structure...")

    source_metadata = MetaData()
    source_metadata.reflect(bind=source_engine)

    tables = Base.metadata.sorted_tables

    source_names = set(source_metadata.tables.keys())
    model_names = set(Base.metadata.tables.keys())

    if source_names != model_names:
        raise RuntimeError(
            f"Table mismatch.\n"
            f"SQLite only: {source_names - model_names}\n"
            f"Models only: {model_names - source_names}"
        )

    print(f"Found {len(tables)} tables.")

    # ------------------------------------------------
    # CREATE POSTGRESQL TABLES
    # ------------------------------------------------

    print("\nCreating PostgreSQL tables...")

    Base.metadata.create_all(bind=destination_engine)

    print("PostgreSQL tables created successfully.")

    # ------------------------------------------------
    # VALIDATE TABLE COLUMNS
    # ------------------------------------------------

    print("\nChecking table columns...")

    for table in tables:

        source_table = source_metadata.tables[table.name]

        source_columns = set(source_table.columns.keys())
        destination_columns = set(table.columns.keys())

        if source_columns != destination_columns:
            raise RuntimeError(
                f"Column mismatch in {table.name}.\n"
                f"SQLite only: {source_columns - destination_columns}\n"
                f"Models only: {destination_columns - source_columns}"
            )

    print("All table and column structures match.")

    # ------------------------------------------------
    # CHECK DESTINATION IS EMPTY
    # ------------------------------------------------

    print("\nChecking Render database...")

    with destination_engine.connect() as connection:

        for table in tables:

            count = connection.execute(
                select(func.count()).select_from(table)
            ).scalar_one()

            if count != 0:
                raise RuntimeError(
                    f"Destination table '{table.name}' "
                    f"already contains {count} records. "
                    "Migration stopped to prevent duplicates."
                )

    print("All destination tables are empty.")

    # ------------------------------------------------
    # MIGRATE DATA
    # ------------------------------------------------

    print("\n============================================")
    print("STARTING DATA MIGRATION")
    print("============================================")

    source_counts = {}

    with source_engine.connect() as source_connection:

        with destination_engine.begin() as destination_connection:

            for table in tables:

                source_table = source_metadata.tables[table.name]

                rows = source_connection.execute(
                    select(source_table)
                ).mappings().all()

                source_counts[table.name] = len(rows)

                if rows:
                    destination_connection.execute(
                        table.insert(),
                        [dict(row) for row in rows]
                    )

                print(
                    f"{table.name}: "
                    f"{len(rows)} records migrated."
                )

            # ----------------------------------------
            # RESET POSTGRESQL ID SEQUENCES
            # ----------------------------------------

            print("\nResetting PostgreSQL ID sequences...")

            for table in tables:

                primary_keys = list(table.primary_key.columns)

                if (
                    len(primary_keys) == 1
                    and str(primary_keys[0].type).upper() == "INTEGER"
                ):

                    pk = primary_keys[0]

                    max_id = destination_connection.execute(
                        select(func.max(pk))
                    ).scalar_one()

                    sequence_name = destination_connection.execute(
                        text(
                            """
                            SELECT pg_get_serial_sequence(
                                :table_name,
                                :column_name
                            )
                            """
                        ),
                        {
                            "table_name": table.name,
                            "column_name": pk.name
                        }
                    ).scalar_one()

                    if sequence_name:

                        destination_connection.execute(
                            text(
                                """
                                SELECT setval(
                                    CAST(:sequence_name AS regclass),
                                    :last_value,
                                    :is_called
                                )
                                """
                            ),
                            {
                                "sequence_name": sequence_name,
                                "last_value": (
                                    max_id if max_id is not None else 1
                                ),
                                "is_called": max_id is not None
                            }
                        )

                        print(
                            f"{table.name}: ID sequence reset."
                        )

    # ------------------------------------------------
    # VERIFY RECORD COUNTS
    # ------------------------------------------------

    print("\n============================================")
    print("MIGRATION VERIFICATION")
    print("============================================")

    total_records = 0
    migration_success = True

    with destination_engine.connect() as connection:

        for table in tables:

            destination_count = connection.execute(
                select(func.count()).select_from(table)
            ).scalar_one()

            source_count = source_counts[table.name]

            total_records += destination_count

            status = (
                "PASS"
                if source_count == destination_count
                else "FAIL"
            )

            print(
                f"{table.name}: "
                f"SQLite={source_count}, "
                f"PostgreSQL={destination_count} "
                f"[{status}]"
            )

            if source_count != destination_count:
                migration_success = False

    # ------------------------------------------------
    # FINAL RESULT
    # ------------------------------------------------

    print("\n============================================")

    if not migration_success:
        raise RuntimeError(
            "Migration verification failed. "
            "Some record counts do not match."
        )

    print(f"Total records migrated: {total_records}")
    print("MIGRATION COMPLETED SUCCESSFULLY!")
    print("============================================")


if __name__ == "__main__":

    try:
        main()

    finally:
        source_engine.dispose()
        destination_engine.dispose()
