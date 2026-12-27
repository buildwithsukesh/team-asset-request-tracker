import secrets
from collections.abc import Iterator
from dataclasses import dataclass

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import get_session
from app.main import app
from app.models import Base, User
from app.rate_limit import LoginRateLimiter


@dataclass(frozen=True)
class AuthenticatedUser:
    user_id: int
    username: str
    token: str

    @property
    def headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.token}"}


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

    from app.routers import auth as auth_module

    monkeypatch.setattr(auth_module, "login_rate_limiter", LoginRateLimiter())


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


def make_authenticated_user(
    client: TestClient,
    username: str,
) -> AuthenticatedUser:
    password = "fictional-test-password"
    registration = client.post(
        "/auth/register",
        json={"username": username, "password": password},
    )
    assert registration.status_code == 201

    login = client.post(
        "/auth/login",
        json={"username": username, "password": password},
    )
    assert login.status_code == 200

    return AuthenticatedUser(
        user_id=registration.json()["id"],
        username=username,
        token=login.json()["access_token"],
    )


@pytest.fixture
def requester(client: TestClient) -> AuthenticatedUser:
    return make_authenticated_user(client, "requester_one")


@pytest.fixture
def second_requester(client: TestClient) -> AuthenticatedUser:
    return make_authenticated_user(client, "requester_two")


def make_role_user(
    client: TestClient,
    test_engine: Engine,
    username: str,
    role: str,
) -> AuthenticatedUser:
    user = make_authenticated_user(client, username)
    with Session(test_engine) as session:
        database_user = session.get(User, user.user_id)
        assert database_user is not None
        database_user.role = role
        session.commit()

    return user


@pytest.fixture
def reviewer(
    client: TestClient,
    test_engine: Engine,
) -> AuthenticatedUser:
    return make_role_user(client, test_engine, "reviewer_one", "reviewer")


@pytest.fixture
def administrator(
    client: TestClient,
    test_engine: Engine,
) -> AuthenticatedUser:
    return make_role_user(client, test_engine, "admin_one", "admin")


@pytest.fixture
def created_record(
    client: TestClient,
    requester: AuthenticatedUser,
) -> dict[str, object]:
    response = client.post(
        "/records",
        json={
            "title": "Laptop Request",
            "category": "hardware",
        },
        headers=requester.headers,
    )

    assert response.status_code == 201

    record: dict[str, object] = response.json()
    return record
