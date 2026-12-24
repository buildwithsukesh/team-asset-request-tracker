import pytest
from fastapi.testclient import TestClient
from httpx import Response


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
    method: str,
    path: str,
    status: int,
    code: str,
) -> None:
    response = client.request(method, path)

    assert_error(response, status, code)


def test_invalid_json(client: TestClient) -> None:
    response = client.post(
        "/records",
        content='{"title":',
        headers={"Content-Type": "application/json"},
    )

    assert_error(response, 400, "invalid_json")
