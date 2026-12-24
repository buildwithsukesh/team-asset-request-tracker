import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routers import records
from app.schemas import RecordCreate, RecordResponse


def test_unexpected_exception(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:

    def failing_create(data: RecordCreate) -> RecordResponse:
        raise RuntimeError("Private internal error")

    store_name = "store"
    test_store = getattr(records, store_name)

    monkeypatch.setattr(
        test_store,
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
                "owner": "Sukesh",
                "category": "hardware",
            },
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
    assert client.get("/records").json()["total"] == 0


def test_patch_schema_regression(client: TestClient) -> None:
    response = client.get("/openapi.json")

    assert response.status_code == 200

    schema = response.json()
    patch_schema = schema["components"]["schemas"]["RecordUpdate"]

    assert patch_schema["minProperties"] == 1
    assert not patch_schema.get("required")

    for field in ("title", "description", "owner", "category"):
        field_schema = patch_schema["properties"][field]

        assert "default" not in field_schema
        assert field_schema.get("type") != "null"

        for option in field_schema.get("anyOf", []):
            assert option.get("type") != "null"


def test_failed_transition_preserves_record(
    client: TestClient,
    created_record: dict[str, object],
) -> None:
    path = f"/records/{created_record['id']}"

    response = client.post(
        f"{path}/transition",
        json={"status": "fulfilled"},
    )

    assert response.status_code == 409

    current = client.get(path).json()

    assert current == created_record


def test_failed_create_preserves_next_id(
    client: TestClient,
) -> None:
    invalid = client.post(
        "/records",
        json={
            "title": "ab",
            "owner": "Sukesh",
            "category": "hardware",
        },
    )

    assert invalid.status_code == 422

    valid = client.post(
        "/records",
        json={
            "title": "Laptop Request",
            "owner": "Sukesh",
            "category": "hardware",
        },
    )

    assert valid.status_code == 201
    assert valid.json()["id"] == 1
