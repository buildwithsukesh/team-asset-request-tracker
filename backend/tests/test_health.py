from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlalchemy.exc import OperationalError

from app.main import app


def test_health(
    client: TestClient,
    test_engine: Engine,
) -> None:
    with patch("app.main.get_engine", return_value=test_engine):
        response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "database": "ok",
    }


def test_health_database_unavailable(client: TestClient) -> None:
    with patch(
        "app.main.get_engine",
        side_effect=OperationalError(None, None, Exception("Database unavailable")),
    ):
        response = client.get("/health")

    assert response.status_code == 503
    assert response.json() == {
        "status": "unavailable",
        "database": "down",
    }


def test_health_without_database_configuration() -> None:
    with TestClient(app) as client:
        response = client.get("/health")

    assert response.status_code == 503
