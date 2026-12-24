from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routers import records
from app.storage import RecordStore


@pytest.fixture
def client(
    monkeypatch: pytest.MonkeyPatch,
) -> Iterator[TestClient]:
    monkeypatch.setattr(records, "store", RecordStore())

    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def created_record(client: TestClient) -> dict[str, object]:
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
