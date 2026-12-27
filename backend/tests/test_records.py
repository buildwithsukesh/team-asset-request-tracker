import pytest
from conftest import AuthenticatedUser
from fastapi.testclient import TestClient


# 1. Invalid title testing
@pytest.mark.parametrize(
    "title",
    ["", "ab", "a" * 121, "   "],
)
def test_invalid_title(
    client: TestClient,
    requester: AuthenticatedUser,
    title: str,
) -> None:
    response = client.post(
        "/records",
        json={
            "title": title,
            "category": "hardware",
        },
        headers=requester.headers,
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


# 2. Create record testing
def test_create(created_record: dict[str, object]) -> None:
    assert created_record["id"] == 1
    assert created_record["title"] == "Laptop Request"
    assert created_record["owner"] == "requester_one"
    assert created_record["category"] == "hardware"
    assert created_record["status"] == "new"
    assert created_record["description"] == ""

    assert str(created_record["created_at"]).endswith("Z")
    assert created_record["created_at"] == created_record["updated_at"]


# 3. Retrieve record testing
def test_get_record(
    client: TestClient,
    created_record: dict[str, object],
    requester: AuthenticatedUser,
) -> None:
    record_id = created_record["id"]

    response = client.get(f"/records/{record_id}", headers=requester.headers)

    assert response.status_code == 200
    assert response.json() == created_record


# 4. Update record testing
def test_update_record(
    client: TestClient,
    created_record: dict[str, object],
    requester: AuthenticatedUser,
) -> None:
    record_id = created_record["id"]

    response = client.patch(
        f"/records/{record_id}",
        json={"title": "Updated Laptop"},
        headers=requester.headers,
    )

    assert response.status_code == 200

    updated = response.json()

    assert updated["title"] == "Updated Laptop"
    assert updated["owner"] == created_record["owner"]
    assert updated["status"] == "new"
    assert updated["created_at"] == created_record["created_at"]
    assert updated["updated_at"] >= created_record["updated_at"]

    assert (
        client.get(f"/records/{record_id}", headers=requester.headers).json() == updated
    )


# 5. Valid title boundary testing
@pytest.mark.parametrize("title", ["abc", "a" * 120])
def test_valid_title_boundary(
    client: TestClient,
    requester: AuthenticatedUser,
    title: str,
) -> None:
    response = client.post(
        "/records",
        json={
            "title": title,
            "category": "hardware",
        },
        headers=requester.headers,
    )

    assert response.status_code == 201


# 6. Invalid create request testing
@pytest.mark.parametrize(
    "changes",
    [
        {"owner": ""},
        {"owner": "a" * 81},
        {"description": "a" * 2001},
        {"category": "invalid"},
        {"id": 100},
        {"status": "approved"},
        {"title": None},
    ],
)
def test_invalid_create(
    client: TestClient,
    requester: AuthenticatedUser,
    changes: dict[str, object],
) -> None:
    payload: dict[str, object] = {
        "title": "Laptop Request",
        "category": "hardware",
    }

    payload.update(changes)

    response = client.post(
        "/records",
        json=payload,
        headers=requester.headers,
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"
    assert client.get("/records", headers=requester.headers).json()["total"] == 0


# 7. Invalid PATCH request testing
@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"title": None},
        {"status": "approved"},
        {"id": 10},
    ],
)
def test_invalid_patch(
    client: TestClient,
    created_record: dict[str, object],
    requester: AuthenticatedUser,
    payload: dict[str, object],
) -> None:
    path = f"/records/{created_record['id']}"

    response = client.patch(path, json=payload, headers=requester.headers)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"
    assert client.get(path, headers=requester.headers).json() == created_record
