import os
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, select
from sqlalchemy.orm import Session, sessionmaker

from app import main as main_module
from app.main import app
from app.models import User
from app.security import (
    ALGORITHM,
    create_access_token,
    hash_password,
    verify_password,
)
from app.seed import seed_admin


def test_registration_creates_requester_without_exposing_password(
    client: TestClient,
    test_engine: Engine,
) -> None:
    response = client.post(
        "/auth/register",
        json={
            "username": "alex_1",
            "password": "fictional-password-123",
        },
    )

    assert response.status_code == 201
    assert response.json() == {
        "id": 1,
        "username": "alex_1",
        "role": "requester",
    }
    assert "password" not in response.text
    assert "password_hash" not in response.text

    with Session(test_engine) as session:
        user = session.scalar(select(User).where(User.username == "alex_1"))

    assert user is not None
    assert user.password_hash != "fictional-password-123"
    assert user.password_hash.startswith("$argon2id$")


def test_registration_rejects_client_supplied_role(
    client: TestClient,
) -> None:
    response = client.post(
        "/auth/register",
        json={
            "username": "alex_1",
            "password": "fictional-password-123",
            "role": "admin",
        },
    )

    assert response.status_code == 422
    assert response.json()["error"]["details"] == [
        {"field": "role", "issue": "unknown_field"}
    ]


def test_duplicate_username_returns_conflict(client: TestClient) -> None:
    payload = {
        "username": "alex_1",
        "password": "fictional-password-123",
    }

    assert client.post("/auth/register", json=payload).status_code == 201
    response = client.post("/auth/register", json=payload)

    assert response.status_code == 409
    assert response.json() == {
        "error": {
            "code": "conflict",
            "message": "Username is already taken.",
            "details": [],
        }
    }


def test_login_is_case_insensitive_and_returns_bearer_token(
    client: TestClient,
) -> None:
    client.post(
        "/auth/register",
        json={
            "username": "alex_1",
            "password": "fictional-password-123",
        },
    )

    response = client.post(
        "/auth/login",
        json={
            "username": "ALEX_1",
            "password": "fictional-password-123",
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["expires_in"] == 900
    assert isinstance(body["access_token"], str)
    assert body["access_token"]
    claims = jwt.decode(
        body["access_token"],
        os.environ["JWT_SECRET"],
        algorithms=[ALGORITHM],
        options={"verify_exp": False},
    )
    assert claims["exp"] - claims["iat"] == 900


def test_password_hashing_uses_salts_and_verifies_password() -> None:
    first = hash_password("fictional-password-123")
    second = hash_password("fictional-password-123")

    assert first != second
    assert verify_password("fictional-password-123", first)
    assert not verify_password("wrong-fictional-password", first)


def test_wrong_password_and_unknown_user_have_identical_401(
    client: TestClient,
) -> None:
    client.post(
        "/auth/register",
        json={
            "username": "alex_1",
            "password": "fictional-password-123",
        },
    )

    wrong_password = client.post(
        "/auth/login",
        json={
            "username": "alex_1",
            "password": "incorrect-fictional-password",
        },
    )
    unknown_user = client.post(
        "/auth/login",
        json={
            "username": "unknown_1",
            "password": "incorrect-fictional-password",
        },
    )

    assert wrong_password.status_code == 401
    assert unknown_user.status_code == 401
    assert wrong_password.json() == unknown_user.json()
    assert wrong_password.headers["www-authenticate"] == "Bearer"
    assert unknown_user.headers["www-authenticate"] == "Bearer"


def test_current_user_accepts_valid_token(client: TestClient) -> None:
    client.post(
        "/auth/register",
        json={
            "username": "alex_1",
            "password": "fictional-password-123",
        },
    )
    login = client.post(
        "/auth/login",
        json={
            "username": "alex_1",
            "password": "fictional-password-123",
        },
    )

    response = client.get(
        "/auth/me",
        headers={"Authorization": f"Bearer {login.json()['access_token']}"},
    )

    assert response.status_code == 200
    assert response.json() == {
        "id": 1,
        "username": "alex_1",
        "role": "requester",
    }


def test_current_user_requires_bearer_token(client: TestClient) -> None:
    response = client.get("/auth/me")

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
    assert response.json()["error"]["code"] == "unauthorized"


@pytest.mark.parametrize(
    "token_kind",
    ["malformed", "tampered", "expired", "missing_user", "other_key"],
)
def test_current_user_rejects_invalid_tokens(
    client: TestClient,
    token_kind: str,
) -> None:
    now = datetime.now(UTC)
    valid_token = create_access_token(1)
    if token_kind == "malformed":
        token = "not-a-jwt"
    elif token_kind == "tampered":
        token = f"{valid_token[:-1]}{'a' if valid_token[-1] != 'a' else 'b'}"
    elif token_kind == "expired":
        token = jwt.encode(
            {
                "sub": "1",
                "iat": now - timedelta(minutes=20),
                "exp": now - timedelta(minutes=5),
            },
            os.environ["JWT_SECRET"],
            algorithm=ALGORITHM,
        )
    elif token_kind == "other_key":
        token = jwt.encode(
            {"sub": "1", "iat": now, "exp": now + timedelta(minutes=15)},
            "different-fictional-signing-key-value",
            algorithm=ALGORITHM,
        )
    else:
        token = create_access_token(999)

    response = client.get(
        "/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
    assert response.json()["error"]["code"] == "unauthorized"


def test_admin_seed_is_idempotent_and_stores_hash(
    test_engine: Engine,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("DATABASE_URL", "sqlite+pysqlite://")

    def test_factory() -> sessionmaker[Session]:
        return sessionmaker(
            bind=test_engine,
            autoflush=False,
            expire_on_commit=False,
        )

    monkeypatch.setattr(main_module, "get_session_factory", test_factory)

    with TestClient(app):
        pass

    with Session(test_engine) as session:
        admin = session.scalar(select(User).where(User.role == "admin"))
        assert admin is not None
        admin_id = admin.id
        original_hash = admin.password_hash

    with TestClient(app):
        pass

    with Session(test_engine) as session:
        admins = session.scalars(select(User).where(User.role == "admin")).all()

    assert len(admins) == 1
    assert admins[0].id == admin_id
    assert admins[0].password_hash == original_hash


def test_startup_requires_jwt_secret(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("JWT_SECRET", raising=False)

    with pytest.raises(RuntimeError, match="JWT_SECRET is required"):
        with TestClient(app):
            pass


def test_admin_seed_does_not_promote_conflicting_requester(
    test_engine: Engine,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SEED_ADMIN_USERNAME", "test_admin")
    monkeypatch.setenv("SEED_ADMIN_PASSWORD", "fictional-seed-password")

    with Session(test_engine) as session:
        session.add(
            User(
                username="test_admin",
                password_hash="not-a-real-hash",
                role="requester",
            )
        )
        session.commit()

    with Session(test_engine) as session:
        with pytest.raises(RuntimeError, match="username is unavailable"):
            seed_admin(session)

    with Session(test_engine) as session:
        user = session.scalar(select(User).where(User.username == "test_admin"))

    assert user is not None
    assert user.role == "requester"


def test_health_route_is_public_and_does_not_read_a_session(
    client: TestClient,
) -> None:
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
