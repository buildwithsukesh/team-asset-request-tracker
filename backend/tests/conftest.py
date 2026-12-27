import secrets
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import get_session
from app.main import app
from app.models import Base


@pytest.fixture(autouse=True)
def isolated_auth_environment(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("JWT_SECRET", secrets.token_urlsafe(32))
    monkeypatch.setenv("SEED_ADMIN_USERNAME", "test_admin")
    monkeypatch.setenv(
        "SEED_ADMIN_PASSWORD",
        secrets.token_urlsafe(24),
    )
    monkeypatch.delenv("DATABASE_URL", raising=False)


@pytest.fixture
def test_engine() -> Iterator[Engine]:
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    Base.metadata.create_all(engine)

    try:
        yield engine
    finally:
        engine.dispose()


@pytest.fixture
def client(
    test_engine: Engine,
) -> Iterator[TestClient]:
    def override_session() -> Iterator[Session]:
        with Session(
            test_engine,
            autoflush=False,
            expire_on_commit=False,
        ) as session:
            yield session

    app.dependency_overrides[get_session] = override_session

    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.pop(get_session, None)


@pytest.fixture
def created_record(
    client: TestClient,
) -> dict[str, object]:
    response = client.post(
        "/records",
        json={
            "title": "Laptop Request",
            "owner": "Sukesh",
            "category": "hardware",
        },
    )

    assert response.status_code == 201

    record: dict[str, object] = response.json()
    return record
