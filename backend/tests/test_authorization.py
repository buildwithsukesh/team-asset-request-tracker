from datetime import UTC, datetime

from conftest import AuthenticatedUser
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlalchemy.orm import Session

from app.models import Record


def create_record(
    client: TestClient,
    user: AuthenticatedUser,
    title: str = "Laptop request",
) -> dict[str, object]:
    response = client.post(
        "/records",
        json={"title": title, "category": "hardware"},
        headers=user.headers,
    )
    assert response.status_code == 201
    payload: object = response.json()
    assert isinstance(payload, dict)
    result: dict[str, object] = {}
    for key, value in payload.items():
        if isinstance(key, str):
            result[key] = value
    return result


def test_every_record_endpoint_requires_authentication(
    client: TestClient,
) -> None:
    calls = [
        ("GET", "/records", None),
        (
            "POST",
            "/records",
            {"title": "Laptop request", "category": "hardware"},
        ),
        ("GET", "/records/1", None),
        ("PATCH", "/records/1", {"title": "Updated laptop"}),
        (
            "POST",
            "/records/1/transition",
            {"status": "in_review"},
        ),
    ]

    for method, path, body in calls:
        response = client.request(method, path, json=body)
        assert response.status_code == 401
        assert response.headers["www-authenticate"] == "Bearer"
        assert response.json()["error"]["code"] == "unauthorized"


def test_record_owner_is_assigned_by_server_and_client_owner_is_rejected(
    client: TestClient,
    requester: AuthenticatedUser,
) -> None:
    created = create_record(client, requester)
    assert created["owner"] == requester.username

    rejected = client.post(
        "/records",
        json={
            "title": "Forged owner",
            "owner": "another_person",
            "category": "hardware",
        },
        headers=requester.headers,
    )
    assert rejected.status_code == 422
    assert rejected.json()["error"]["details"] == [
        {"field": "owner", "issue": "unknown_field"}
    ]


def test_requester_cannot_read_edit_or_transition_another_users_record(
    client: TestClient,
    requester: AuthenticatedUser,
    second_requester: AuthenticatedUser,
) -> None:
    record = create_record(client, requester)
    path = f"/records/{record['id']}"

    hidden = client.get(path, headers=second_requester.headers)
    missing = client.get("/records/999", headers=second_requester.headers)
    assert hidden.status_code == 404
    assert hidden.json() == missing.json()
    assert (
        client.patch(
            path,
            json={"title": "Changed by another user"},
            headers=second_requester.headers,
        ).status_code
        == 404
    )
    assert (
        client.post(
            f"{path}/transition",
            json={"status": "approved"},
            headers=second_requester.headers,
        ).status_code
        == 404
    )

    listed = client.get("/records", headers=second_requester.headers)
    assert listed.status_code == 200
    assert listed.json()["items"] == []
    assert listed.json()["total"] == 0


def test_requester_listing_scopes_count_before_filters_and_pagination(
    client: TestClient,
    requester: AuthenticatedUser,
    second_requester: AuthenticatedUser,
) -> None:
    create_record(client, requester, "Laptop request")
    create_record(client, requester, "Software license")
    create_record(client, second_requester, "Laptop for another user")

    response = client.get(
        "/records",
        params={"q": "laptop", "limit": 1},
        headers=requester.headers,
    )

    assert response.status_code == 200
    assert response.json()["total"] == 1
    assert len(response.json()["items"]) == 1
    assert response.json()["items"][0]["owner"] == requester.username


def test_legacy_record_with_matching_owner_text_stays_hidden(
    client: TestClient,
    requester: AuthenticatedUser,
    test_engine: Engine,
) -> None:
    now = datetime.now(UTC)
    with Session(test_engine) as session:
        legacy = Record(
            title="Legacy laptop",
            description="",
            owner=requester.username,
            owner_user_id=None,
            category="hardware",
            status="new",
            created_at=now,
            updated_at=now,
        )
        session.add(legacy)
        session.commit()
        record_id = legacy.id

    assert (
        client.get(f"/records/{record_id}", headers=requester.headers).status_code
        == 404
    )
    assert client.get("/records", headers=requester.headers).json()["total"] == 0


def test_reviewer_can_view_all_but_cannot_create_or_edit(
    client: TestClient,
    requester: AuthenticatedUser,
    second_requester: AuthenticatedUser,
    reviewer: AuthenticatedUser,
) -> None:
    record = create_record(client, requester)
    create_record(client, second_requester, "Second user's laptop")

    listing = client.get("/records", headers=reviewer.headers)
    assert listing.status_code == 200
    assert listing.json()["total"] == 2

    create_denied = client.post(
        "/records",
        json={"title": "Reviewer request", "category": "hardware"},
        headers=reviewer.headers,
    )
    edit_denied = client.patch(
        f"/records/{record['id']}",
        json={"title": "Reviewer edit"},
        headers=reviewer.headers,
    )
    assert create_denied.status_code == 403
    assert edit_denied.status_code == 403


def test_reviewer_may_approve_or_reject_in_review_only(
    client: TestClient,
    requester: AuthenticatedUser,
    reviewer: AuthenticatedUser,
) -> None:
    record = create_record(client, requester)
    path = f"/records/{record['id']}"

    denied_new_to_review = client.post(
        f"{path}/transition",
        json={"status": "in_review"},
        headers=reviewer.headers,
    )
    assert denied_new_to_review.status_code == 403

    moved = client.post(
        f"{path}/transition",
        json={"status": "in_review"},
        headers=requester.headers,
    )
    assert moved.status_code == 200

    approved = client.post(
        f"{path}/transition",
        json={"status": "approved"},
        headers=reviewer.headers,
    )
    assert approved.status_code == 200


def test_requester_forbidden_legal_transition_does_not_change_record(
    client: TestClient,
    requester: AuthenticatedUser,
    reviewer: AuthenticatedUser,
) -> None:
    record = create_record(client, requester)
    path = f"/records/{record['id']}"
    assert (
        client.post(
            f"{path}/transition",
            json={"status": "in_review"},
            headers=requester.headers,
        ).status_code
        == 200
    )
    before = client.get(path, headers=reviewer.headers).json()

    denied = client.post(
        f"{path}/transition",
        json={"status": "approved"},
        headers=requester.headers,
    )
    after = client.get(path, headers=reviewer.headers).json()

    assert denied.status_code == 403
    assert after == before


def test_invisible_record_returns_404_before_workflow_conflict(
    client: TestClient,
    requester: AuthenticatedUser,
    second_requester: AuthenticatedUser,
) -> None:
    record = create_record(client, requester)
    response = client.post(
        f"/records/{record['id']}/transition",
        json={"status": "fulfilled"},
        headers=second_requester.headers,
    )
    assert response.status_code == 404


def test_reviewer_sees_illegal_workflow_as_409(
    client: TestClient,
    requester: AuthenticatedUser,
    reviewer: AuthenticatedUser,
) -> None:
    record = create_record(client, requester)
    response = client.post(
        f"/records/{record['id']}/transition",
        json={"status": "approved"},
        headers=reviewer.headers,
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "illegal_transition"


def test_admin_can_edit_any_record_but_cannot_create(
    client: TestClient,
    requester: AuthenticatedUser,
    administrator: AuthenticatedUser,
) -> None:
    record = create_record(client, requester)
    edited = client.patch(
        f"/records/{record['id']}",
        json={"title": "Admin edited laptop"},
        headers=administrator.headers,
    )
    denied_create = client.post(
        "/records",
        json={"title": "Admin-created laptop", "category": "hardware"},
        headers=administrator.headers,
    )

    assert edited.status_code == 200
    assert edited.json()["owner"] == requester.username
    assert denied_create.status_code == 403


def test_role_change_requires_admin_and_existing_token_uses_new_role(
    client: TestClient,
    requester: AuthenticatedUser,
    second_requester: AuthenticatedUser,
    administrator: AuthenticatedUser,
) -> None:
    record = create_record(client, second_requester)
    path = f"/users/{requester.user_id}/role"
    body = {"role": "reviewer"}

    denied = client.post(path, json=body, headers=requester.headers)
    assert denied.status_code == 403

    promoted = client.post(path, json=body, headers=administrator.headers)
    assert promoted.status_code == 200
    assert promoted.json()["role"] == "reviewer"

    # The token predates the role update. CurrentUser reloads the database row.
    visible = client.get(f"/records/{record['id']}", headers=requester.headers)
    assert visible.status_code == 200

    demoted = client.post(
        path,
        json={"role": "requester"},
        headers=administrator.headers,
    )
    assert demoted.status_code == 200
    hidden_again = client.get(f"/records/{record['id']}", headers=requester.headers)
    assert hidden_again.status_code == 404


def test_role_change_validates_role_and_missing_user(
    client: TestClient,
    administrator: AuthenticatedUser,
) -> None:
    invalid = client.post(
        "/users/1/role",
        json={"role": "superuser"},
        headers=administrator.headers,
    )
    missing = client.post(
        "/users/999/role",
        json={"role": "reviewer"},
        headers=administrator.headers,
    )

    assert invalid.status_code == 422
    assert missing.status_code == 404
