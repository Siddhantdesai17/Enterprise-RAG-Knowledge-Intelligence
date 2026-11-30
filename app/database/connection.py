from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import settings

DATABASE_URL = settings.DATABASE_URL


if not DATABASE_URL:
    raise ValueError(
        "DATABASE_URL is not configured in the .env file."
    )


engine = create_engine(
    DATABASE_URL,
    echo=settings.DEBUG,
    pool_pre_ping=True,
)


SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
)


def get_db():
    """
    Provide a database session for FastAPI endpoints.
    """

    db = SessionLocal()

    try:
        yield db

    finally:
        db.close()