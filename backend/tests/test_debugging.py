import pytest
from conftest import AuthenticatedUser
from fastapi.testclient import TestClient

from app.main import app
from app.models import User
from app.schemas import RecordCreate, RecordResponse
from app.storage import RecordStore


def test_unexpected_exception(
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
        raise RuntimeError("Private internal error")

    monkeypatch.setattr(
        RecordStore,
        "create",
        failing_create,
    )

    with TestClient(
        app,
        raise_server_exceptions=False,
    ) as error_client:
        response = error_client.post(
            "/records",
            json={
                "title": "Laptop Request",
                "category": "hardware",
            },
            headers=requester.headers,
        )

    assert response.status_code == 500

    assert response.json() == {
        "error": {
            "code": "internal_error",
            "message": "An unexpected server error occurred.",
            "details": [],
        }
    }

    assert "Private internal error" not in response.text
    assert "Unexpected server error" in caplog.text
    assert "Private internal error" not in caplog.text
    assert "Traceback" not in caplog.text
    assert "RuntimeError" in caplog.text
    assert client.get("/records", headers=requester.headers).json()["total"] == 0


def test_patch_schema_regression(client: TestClient) -> None:
    response = client.get("/openapi.json")

    assert response.status_code == 200

    schema = response.json()
    patch_schema = schema["components"]["schemas"]["RecordUpdate"]

    assert patch_schema["minProperties"] == 1
    assert not patch_schema.get("required")

    for field in ("title", "description", "category"):
        field_schema = patch_schema["properties"][field]

        assert "default" not in field_schema
        assert field_schema.get("type") != "null"

        for option in field_schema.get("anyOf", []):
            assert option.get("type") != "null"


def test_failed_transition_preserves_record(
    client: TestClient,
    created_record: dict[str, object],
    requester: AuthenticatedUser,
) -> None:
    path = f"/records/{created_record['id']}"

    response = client.post(
        f"{path}/transition",
        json={"status": "fulfilled"},
        headers=requester.headers,
    )

    assert response.status_code == 409

    current = client.get(path, headers=requester.headers).json()

    assert current == created_record


def test_invalid_request_does_not_allocate_id(
    client: TestClient,
    requester: AuthenticatedUser,
) -> None:
    invalid = client.post(
        "/records",
        json={
            "title": "ab",
            "category": "hardware",
        },
        headers=requester.headers,
    )

    assert invalid.status_code == 422

    valid = client.post(
        "/records",
        json={
            "title": "Laptop Request",
            "category": "hardware",
        },
        headers=requester.headers,
    )

    assert valid.status_code == 201
    assert valid.json()["id"] == 1
