# Import models so SQLAlchemy knows about them.
from app.database import models  # noqa: F401
from app.database.base import Base
from app.database.connection import engine


def initialize_database():
    """
    Create database tables that do not already exist.
    """

    Base.metadata.create_all(bind=engine)