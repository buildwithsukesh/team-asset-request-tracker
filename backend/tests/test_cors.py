from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.main import allowed_origins_from_environment, create_app


def test_allowed_origins_are_trimmed_and_empty_entries_removed(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv(
        "ALLOWED_ORIGINS",
        " https://one.example, ,https://two.example ,https://one.example",
    )

    assert allowed_origins_from_environment() == [
        "https://one.example",
        "https://two.example",
    ]


def test_wildcard_origin_is_rejected(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://one.example, *")

    with pytest.raises(RuntimeError, match="cannot contain a wildcard"):
        create_app()


def test_cors_allows_configured_origin_and_exposes_auth_headers(
    monkeypatch: pytest.MonkeyPatch,
    test_engine: Engine,
) -> None:
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://frontend.example")

    with (
        patch("app.main.get_engine", return_value=test_engine),
        TestClient(create_app()) as client,
    ):
        response = client.get(
            "/health",
            headers={"Origin": "https://frontend.example"},
        )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "https://frontend.example"
    exposed = response.headers["access-control-expose-headers"].lower()
    assert "www-authenticate" in exposed
    assert "retry-after" in exposed


def test_cors_does_not_allow_unconfigured_origin(
    monkeypatch: pytest.MonkeyPatch,
    test_engine: Engine,
) -> None:
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://frontend.example")

    with (
        patch("app.main.get_engine", return_value=test_engine),
        TestClient(create_app()) as client,
    ):
        response = client.get(
            "/health",
            headers={"Origin": "https://attacker.example"},
        )

    assert response.status_code == 200
    assert "access-control-allow-origin" not in response.headers


def test_cors_preflight_allows_auth_and_content_type_headers(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://frontend.example")

    with TestClient(create_app()) as client:
        response = client.options(
            "/records",
            headers={
                "Origin": "https://frontend.example",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "authorization, content-type",
            },
        )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "https://frontend.example"
    assert "POST" in response.headers["access-control-allow-methods"]
    allowed_headers = response.headers["access-control-allow-headers"].lower()
    assert "authorization" in allowed_headers
    assert "content-type" in allowed_headers
