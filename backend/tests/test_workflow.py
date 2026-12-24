import pytest
from fastapi.testclient import TestClient

from app.schemas import Status
from app.workflow import can_transition

LEGAL = {
    ("new", "in_review"),
    ("in_review", "approved"),
    ("in_review", "rejected"),
    ("approved", "fulfilled"),
}


@pytest.mark.parametrize("current", list(Status))
@pytest.mark.parametrize("target", list(Status))
def test_workflow_rules(current: Status, target: Status) -> None:
    expected = (current.value, target.value) in LEGAL

    assert can_transition(current, target) == expected


@pytest.mark.parametrize(
    "targets",
    [
        ["in_review", "approved", "fulfilled"],
        ["in_review", "rejected"],
    ],
)
def test_legal_workflow(
    client: TestClient,
    created_record: dict[str, object],
    targets: list[str],
) -> None:
    path = f"/records/{created_record['id']}"

    for target in targets:
        response = client.post(
            f"{path}/transition",
            json={"status": target},
        )

        assert response.status_code == 200
        assert response.json()["status"] == target
        assert client.get(path).json() == response.json()


def test_illegal_transition(
    client: TestClient,
    created_record: dict[str, object],
) -> None:
    path = f"/records/{created_record['id']}"

    response = client.post(
        f"{path}/transition",
        json={"status": "approved"},
    )

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "illegal_transition"
    assert client.get(path).json() == created_record
