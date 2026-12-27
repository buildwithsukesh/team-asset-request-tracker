import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def seeded_client(client: TestClient) -> TestClient:
    data = [
        ("Laptop", "hardware"),
        ("Office License", "software"),
        ("Monitor", "hardware"),
        ("VPN Access", "access"),
    ]

    for title, category in data:
        response = client.post(
            "/records",
            json={
                "title": title,
                "category": category,
                "owner": "Sukesh",
            },
        )

        assert response.status_code == 201

    response = client.post(
        "/records/1/transition",
        json={"status": "in_review"},
    )
    assert response.status_code == 200

    return client


@pytest.mark.parametrize(
    ("params", "expected_ids"),
    [
        ({}, [4, 3, 2, 1]),
        ({"category": "hardware"}, [3, 1]),
        ({"status": "in_review"}, [1]),
        ({"q": "LAPTOP"}, [1]),
        ({"sort": "id"}, [1, 2, 3, 4]),
        ({"sort": "-id"}, [4, 3, 2, 1]),
        ({"sort": "title"}, [1, 3, 2, 4]),
        ({"sort": "-title"}, [4, 2, 3, 1]),
        ({"category": "hardware", "status": "new"}, [3]),
        ({"category": "software", "q": "Laptop"}, []),
    ],
)
def test_queries(
    seeded_client: TestClient,
    params: dict[str, str],
    expected_ids: list[int],
) -> None:
    response = seeded_client.get("/records", params=params)

    assert response.status_code == 200

    body = response.json()

    assert body["total"] == len(expected_ids)
    assert [item["id"] for item in body["items"]] == expected_ids


@pytest.mark.parametrize(
    ("offset", "expected_ids"),
    [(0, [4, 3]), (2, [2, 1]), (4, [])],
)
def test_pagination(
    seeded_client: TestClient,
    offset: int,
    expected_ids: list[int],
) -> None:
    response = seeded_client.get(
        "/records",
        params={"limit": 2, "offset": offset},
    )

    assert response.status_code == 200

    body = response.json()

    assert body["total"] == 4
    assert body["limit"] == 2
    assert body["offset"] == offset
    assert [item["id"] for item in body["items"]] == expected_ids


@pytest.mark.parametrize("sort", ["created_at", "-created_at"])
def test_created_at_sort_modes(
    seeded_client: TestClient,
    sort: str,
) -> None:
    response = seeded_client.get("/records", params={"sort": sort})

    assert response.status_code == 200
    timestamps = [item["created_at"] for item in response.json()["items"]]
    assert timestamps == sorted(timestamps, reverse=sort.startswith("-"))


@pytest.mark.parametrize("literal", ["%", "_"])
def test_search_treats_wildcards_literally(
    client: TestClient,
    literal: str,
) -> None:
    matching_title = f"Literal {literal} marker"
    nonmatching_title = "Literal x marker"
    for title in (matching_title, nonmatching_title):
        response = client.post(
            "/records",
            json={
                "title": title,
                "owner": "Sukesh",
                "category": "hardware",
            },
        )
        assert response.status_code == 201

    response = client.get("/records", params={"q": literal})

    assert response.status_code == 200
    assert [item["title"] for item in response.json()["items"]] == [matching_title]
