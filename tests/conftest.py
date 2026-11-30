
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.rate_limit import rate_limiter
from app.database.base import Base
from app.database.connection import get_db
from app.main import app


@pytest.fixture()
def test_client():

    # Reset rate-limit state before each test.
    with rate_limiter.lock:
        rate_limiter.requests.clear()

    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(test_engine, "connect")
    def enable_sqlite_foreign_keys(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    TestingSessionLocal = sessionmaker(
        bind=test_engine,
        autoflush=False,
        autocommit=False,
    )

    Base.metadata.create_all(bind=test_engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    client = TestClient(app)

    yield client

    client.close()
    app.dependency_overrides.clear()

    Base.metadata.drop_all(bind=test_engine)
    test_engine.dispose()

    # Clean up rate-limit state after each test.
    with rate_limiter.lock:
        rate_limiter.requests.clear()
