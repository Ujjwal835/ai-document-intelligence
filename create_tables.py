"""
Initialize database tables for the AI Document Intelligence Platform.

Run this script after defining or updating the SQLAlchemy models.
Existing tables are not dropped or overwritten.
"""

# Import the model so SQLAlchemy registers its table metadata.
from app.models import Document
from app.database import Base, engine


def create_tables():
    """Create any missing tables defined in the registered models."""
    Base.metadata.create_all(bind=engine)
    print("Database tables created successfully.")


if __name__ == "__main__":
    create_tables()
