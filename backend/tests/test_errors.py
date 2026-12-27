import pytest
from conftest import AuthenticatedUser
from fastapi.testclient import TestClient
from httpx import Response
from sqlalchemy.exc import SQLAlchemyError

from app.main import app
from app.models import User
from app.schemas import RecordCreate, RecordResponse
from app.storage import RecordStore


def assert_error(
    response: Response,
    status: int,
    code: str,
) -> None:
    assert response.status_code == status
    assert response.headers["content-type"].startswith("application/json")

    body = response.json()

    assert set(body) == {"error"}
    assert set(body["error"]) == {"code", "message", "details"}
    assert body["error"]["code"] == code
    assert isinstance(body["error"]["message"], str)
    assert isinstance(body["error"]["details"], list)


@pytest.mark.parametrize(
    ("method", "path", "status", "code"),
    [
        ("GET", "/records/999", 404, "not_found"),
        ("GET", "/unknown", 404, "not_found"),
        ("DELETE", "/records/1", 405, "method_not_allowed"),
        ("GET", "/records/0", 422, "validation_error"),
        ("GET", "/records/abc", 422, "validation_error"),
        ("GET", "/records?limit=0", 422, "validation_error"),
        ("GET", "/records?limit=101", 422, "validation_error"),
        ("GET", "/records?offset=-1", 422, "validation_error"),
        ("GET", "/records?category=bad", 422, "validation_error"),
    ],
)
def test_errors(
    client: TestClient,
    requester: AuthenticatedUser,
    method: str,
    path: str,
    status: int,
    code: str,
) -> None:
    headers = requester.headers if path.startswith("/records") else None
    response = client.request(method, path, headers=headers)

    assert_error(response, status, code)


def test_invalid_json(
    client: TestClient,
    requester: AuthenticatedUser,
) -> None:
    response = client.post(
        "/records",
        content='{"title":',
        headers={
            **requester.headers,
            "Content-Type": "application/json",
        },
    )

    assert_error(response, 400, "invalid_json")


def test_database_error_is_sanitized(
    client: TestClient,
    requester: AuthenticatedUser,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    def failing_create(
        self: RecordStore,
        data: RecordCreate,
        user: User,
    ) -> RecordResponse:
        raise SQLAlchemyError("private SQL and parameter details")

    monkeypatch.setattr(RecordStore, "create", failing_create)

    with TestClient(app, raise_server_exceptions=False) as error_client:
        response = error_client.post(
            "/records",
            json={
                "title": "Laptop Request",
                "category": "hardware",
            },
            headers=requester.headers,
        )

    assert response.status_code == 500
    assert response.json()["error"]["code"] == "internal_error"
    assert "private SQL and parameter details" not in response.text
    assert "SQLAlchemyError" in caplog.text
    assert "private SQL and parameter details" not in caplog.text
