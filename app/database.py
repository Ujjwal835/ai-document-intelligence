"""
Database configuration for the AI Document Intelligence application.

This module creates the SQLAlchemy engine and session factory.
The engine manages connections to PostgreSQL, while sessions allow
individual operations to interact with the database.
"""

import os

from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL
from sqlalchemy.orm import declarative_base, sessionmaker

# Load configuration from the project's .env file.
load_dotenv()

# Read connection details separately so special characters in the
# password do not break the database connection URL.
database_url = URL.create(
    drivername="postgresql+psycopg",
    username=os.getenv("DB_USER", "ai_doc_app"),
    password=os.getenv("DB_PASSWORD"),
    host=os.getenv("DB_HOST", "127.0.0.1"),
    port=int(os.getenv("DB_PORT", "5432")),
    database=os.getenv("DB_NAME", "ai_document_intelligence"),
)

# Create the SQLAlchemy engine. Connections are opened when needed.
engine = create_engine(
    database_url,
    pool_pre_ping=True,  # Detect stale connections before using them.
)

# Create a reusable factory for database sessions.
SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
)

# All ORM models will inherit from this base class.
Base = declarative_base()


def check_database_connection():
    """Verify that PostgreSQL is reachable and responding to queries."""
    with engine.connect() as connection:
        result = connection.execute(
            text("SELECT current_database(), current_user")
        )
        return result.fetchone()
