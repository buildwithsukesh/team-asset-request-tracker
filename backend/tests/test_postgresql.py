from __future__ import annotations

import os
import subprocess
import sys
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from pathlib import Path
from threading import Barrier
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import DateTime, Engine, create_engine, inspect, select
from sqlalchemy.engine import make_url
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_session
from app.main import app
from app.models import Record, User
from app.schemas import (
    Category,
    RecordCreate,
    RecordQuery,
    RecordResponse,
    SortOption,
    Status,
)
from app.security import create_access_token
from app.storage import RecordStore
from app.users import create_user, get_user_by_username
from app.workflow import IllegalTransitionError

pytestmark = pytest.mark.postgresql


@pytest.fixture(scope="session")
def postgres_engine() -> Iterator[Engine]:
    database_url = os.environ.get("TEST_DATABASE_URL")

    if not database_url:
        pytest.skip("TEST_DATABASE_URL is not configured; PostgreSQL tests skipped")

    url = make_url(database_url)
    if (
        url.host not in {"localhost", "127.0.0.1", "::1"}
        or url.database != "tracker_test"
    ):
        pytest.fail("TEST_DATABASE_URL must target local database tracker_test")

    engine = create_engine(database_url, pool_pre_ping=True, hide_parameters=True)
    table_names = set(inspect(engine).get_table_names())
    allowed_tables = {"alembic_version", "records", "users"}
    if table_names - allowed_tables:
        engine.dispose()
        pytest.fail("tracker_test contains unrelated tables; refusing migration test")

    backend_dir = Path(__file__).resolve().parents[1]
    migration_env = os.environ.copy()
    migration_env["DATABASE_URL"] = database_url
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=backend_dir,
        env=migration_env,
        check=True,
        capture_output=True,
        text=True,
    )

    yield engine
    engine.dispose()


@pytest.fixture
def postgres_session(postgres_engine: Engine) -> Iterator[Session]:
    with Session(postgres_engine, autoflush=False, expire_on_commit=False) as session:
        yield session


def create_input(title: str) -> RecordCreate:
    return RecordCreate(title=title, category=Category.HARDWARE)


def create_pg_user(session: Session, role: str = "requester") -> User:
    user = User(
        username=f"pg_{uuid4().hex[:12]}",
        password_hash="fictional-test-hash",
        role=role,
    )
    session.add(user)
    session.flush()
    return user


def create_pg_record(
    session: Session,
    title: str,
    user: User | None = None,
) -> RecordResponse:
    owner = user if user is not None else create_pg_user(session)
    return RecordStore(session).create(create_input(title), owner)


def test_postgresql_migration_schema(postgres_engine: Engine) -> None:
    inspector = inspect(postgres_engine)
    columns = {column["name"]: column for column in inspector.get_columns("records")}
    assert set(columns) == {
        "id",
        "title",
        "description",
        "owner",
        "owner_user_id",
        "category",
        "status",
        "created_at",
        "updated_at",
    }
    constraints = {item["name"] for item in inspector.get_check_constraints("records")}
    assert constraints == {
        "ck_records_title_length",
        "ck_records_owner_length",
        "ck_records_description_length",
        "ck_records_category",
        "ck_records_status",
    }
    created_type = columns["created_at"]["type"]
    updated_type = columns["updated_at"]["type"]
    assert isinstance(created_type, DateTime) and created_type.timezone
    assert isinstance(updated_type, DateTime) and updated_type.timezone
    foreign_keys = inspector.get_foreign_keys("records")
    assert any(
        foreign_key["constrained_columns"] == ["owner_user_id"]
        and foreign_key["referred_table"] == "users"
        for foreign_key in foreign_keys
    )


def test_postgresql_user_migration_schema(postgres_engine: Engine) -> None:
    inspector = inspect(postgres_engine)
    columns = {column["name"] for column in inspector.get_columns("users")}
    assert columns == {"id", "username", "password_hash", "role"}
    constraints = {item["name"] for item in inspector.get_check_constraints("users")}
    assert constraints == {
        "ck_users_username_length",
        "ck_users_username_lowercase",
        "ck_users_username_format",
        "ck_users_role",
    }


def test_postgresql_user_persists_across_sessions(
    postgres_engine: Engine,
) -> None:
    username = f"pg_{uuid4().hex[:12]}"
    with Session(postgres_engine, expire_on_commit=False) as session:
        created = create_user(
            session,
            username,
            "fictional-postgres-password",
        )
        user_id = created.id
        session.commit()

    with Session(postgres_engine) as session:
        fetched = get_user_by_username(session, username.upper())

    assert fetched is not None
    assert fetched.id == user_id
    assert fetched.username == username
    assert fetched.password_hash != "fictional-postgres-password"


def test_postgresql_auth_registration_login_and_current_user(
    postgres_engine: Engine,
) -> None:
    username = f"auth_{uuid4().hex[:12]}"
    password = "fictional-postgres-auth-password"

    def override_session() -> Iterator[Session]:
        with Session(
            postgres_engine,
            autoflush=False,
            expire_on_commit=False,
        ) as session:
            yield session

    app.dependency_overrides[get_session] = override_session
    try:
        with TestClient(app) as client:
            registered = client.post(
                "/auth/register",
                json={"username": username, "password": password},
            )
            assert registered.status_code == 201
            assert registered.json()["role"] == "requester"
            assert "password_hash" not in registered.text

            login = client.post(
                "/auth/login",
                json={"username": username.upper(), "password": password},
            )
            assert login.status_code == 200
            token = login.json()["access_token"]

            current = client.get(
                "/auth/me",
                headers={"Authorization": f"Bearer {token}"},
            )
            assert current.status_code == 200
            assert current.json()["username"] == username
    finally:
        app.dependency_overrides.pop(get_session, None)

    with Session(postgres_engine) as session:
        user = session.scalar(select(User).where(User.username == username))

    assert user is not None
    assert user.password_hash != password


def test_postgresql_persists_across_independent_sessions(
    postgres_engine: Engine,
) -> None:
    title = f"Independent {uuid4()}"
    with Session(postgres_engine) as first:
        user = create_pg_user(first)
        created = RecordStore(first).create(create_input(title), user)
        record_id = created.id
        user_id = user.id

    with Session(postgres_engine) as second:
        fetched_user = second.get(User, user_id)
        assert fetched_user is not None
        fetched = RecordStore(second).get(record_id, fetched_user)

    assert fetched is not None
    assert fetched.title == title


def test_postgresql_create_rolls_back_before_commit(postgres_engine: Engine) -> None:
    allocated_ids: list[int] = []

    def fail_before_commit(session: Session) -> None:
        allocated_ids.extend(
            record.id
            for record in session.identity_map.values()
            if isinstance(record, Record)
        )
        raise RuntimeError("test rollback")

    with Session(postgres_engine) as session:
        from sqlalchemy import event

        event.listen(session, "before_commit", fail_before_commit)
        with pytest.raises(RuntimeError, match="test rollback"):
            create_pg_record(session, f"Rollback {uuid4()}")
        event.remove(session, "before_commit", fail_before_commit)

    assert allocated_ids
    with Session(postgres_engine) as session:
        assert session.get(Record, allocated_ids[0]) is None


def test_postgresql_transition_rolls_back_without_timestamp_change(
    postgres_engine: Engine,
) -> None:
    with Session(postgres_engine) as session:
        user = create_pg_user(session)
        original = RecordStore(session).create(
            create_input(f"Transition rollback {uuid4()}"), user
        )
        user_id = user.id

    def fail_before_commit(session: Session) -> None:
        raise RuntimeError("test rollback")

    with Session(postgres_engine) as session:
        from sqlalchemy import event

        event.listen(session, "before_commit", fail_before_commit)
        with pytest.raises(RuntimeError, match="test rollback"):
            fetched_user = session.get(User, user_id)
            assert fetched_user is not None
            RecordStore(session).transition(original.id, Status.IN_REVIEW, fetched_user)
        event.remove(session, "before_commit", fail_before_commit)

    with Session(postgres_engine) as session:
        persisted = session.get(Record, original.id)

    assert persisted is not None
    assert persisted.status == Status.NEW.value
    assert persisted.updated_at == datetime.fromisoformat(
        original.updated_at.replace("Z", "+00:00")
    )


def test_postgresql_identity_is_not_reused_after_rollback(
    postgres_engine: Engine,
) -> None:
    allocated_ids: list[int] = []

    def fail_before_commit(session: Session) -> None:
        allocated_ids.extend(
            record.id
            for record in session.identity_map.values()
            if isinstance(record, Record)
        )
        raise RuntimeError("test rollback")

    with Session(postgres_engine) as session:
        from sqlalchemy import event

        event.listen(session, "before_commit", fail_before_commit)
        with pytest.raises(RuntimeError, match="test rollback"):
            create_pg_record(session, f"Sequence rollback {uuid4()}")
        event.remove(session, "before_commit", fail_before_commit)

    with Session(postgres_engine) as session:
        next_record = create_pg_record(session, f"Sequence next {uuid4()}")

    assert allocated_ids
    assert next_record.id > allocated_ids[0]


def test_postgresql_direct_database_constraints(postgres_engine: Engine) -> None:
    with Session(postgres_engine) as session:
        session.add(
            Record(
                title="ab",
                description="",
                owner="Test",
                category="hardware",
                status="new",
                created_at=datetime.now(UTC),
                updated_at=datetime.now(UTC),
            )
        )
        with pytest.raises(IntegrityError):
            session.flush()
        session.rollback()


def test_postgresql_concurrent_conflicting_transitions(postgres_engine: Engine) -> None:
    with Session(postgres_engine) as session:
        user = create_pg_user(session)
        record = RecordStore(session).create(
            create_input(f"Concurrent {uuid4()}"), user
        )
        user_id = user.id

    barrier = Barrier(2)

    def transition() -> str:
        with Session(postgres_engine) as session:
            barrier.wait()
            try:
                user = session.get(User, user_id)
                assert user is not None
                RecordStore(session).transition(record.id, Status.IN_REVIEW, user)
            except IllegalTransitionError:
                return "conflict"
            return "updated"

    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(lambda _: transition(), range(2)))

    assert sorted(results) == ["conflict", "updated"]


def test_postgresql_literal_wildcard_search(postgres_engine: Engine) -> None:
    token = uuid4().hex
    title = f"Percent_{token}% literal"
    with Session(postgres_engine) as session:
        user = create_pg_user(session)
        RecordStore(session).create(create_input(title), user)
        underscore_result = RecordStore(session).list_records(
            RecordQuery(q=f"Percent_{token}", sort=SortOption.ID_DESC), user
        )
        percent_result = RecordStore(session).list_records(
            RecordQuery(q=f"{token}%", sort=SortOption.ID_DESC), user
        )
    assert any(item.title == title for item in underscore_result.items)
    assert any(item.title == title for item in percent_result.items)


@pytest.mark.parametrize("sort", list(SortOption))
def test_postgresql_six_sort_modes(postgres_engine: Engine, sort: SortOption) -> None:
    marker = uuid4().hex
    with Session(postgres_engine) as session:
        user = create_pg_user(session)
        for title in (f"C {marker}", f"A {marker}", f"B {marker}"):
            RecordStore(session).create(create_input(title), user)
        result = RecordStore(session).list_records(
            RecordQuery(q=marker, sort=sort, limit=10), user
        )
    ids = [item.id for item in result.items]
    assert len(ids) == 3
    if sort in {SortOption.ID_ASC, SortOption.ID_DESC}:
        assert ids == sorted(ids, reverse=sort is SortOption.ID_DESC)
    elif sort in {SortOption.CREATED_ASC, SortOption.CREATED_DESC}:
        assert ids == sorted(ids, reverse=sort is SortOption.CREATED_DESC)
    elif sort is SortOption.TITLE_ASC:
        assert [item.title.split()[0] for item in result.items] == ["A", "B", "C"]
    else:
        assert [item.title.split()[0] for item in result.items] == ["C", "B", "A"]


def test_postgresql_pagination_beyond_end(postgres_engine: Engine) -> None:
    marker = uuid4().hex
    with Session(postgres_engine) as session:
        user = create_pg_user(session)
        for index in range(3):
            RecordStore(session).create(create_input(f"Page {index} {marker}"), user)
        result = RecordStore(session).list_records(
            RecordQuery(q=marker, limit=2, offset=50), user
        )
    assert result.items == []
    assert result.total == 3


def test_postgresql_health_requires_database(
    postgres_engine: Engine,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        "app.main.get_engine",
        lambda: postgres_engine,
    )

    with TestClient(app) as client:
        response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "database": "ok",
    }


def test_postgresql_persists_across_fastapi_client_restart(
    postgres_engine: Engine,
) -> None:
    with Session(postgres_engine) as session:
        user = create_pg_user(session)
        user_id = user.id
        session.commit()
    token = create_access_token(user_id)

    def override_session() -> Iterator[Session]:
        with Session(postgres_engine) as session:
            yield session

    app.dependency_overrides[get_session] = override_session
    try:
        with TestClient(app) as first_client:
            response = first_client.post(
                "/records",
                json={
                    "title": f"API restart {uuid4()}",
                    "category": "hardware",
                },
                headers={"Authorization": f"Bearer {token}"},
            )
            assert response.status_code == 201
            record_id = response.json()["id"]

        with TestClient(app) as second_client:
            persisted = second_client.get(
                f"/records/{record_id}",
                headers={"Authorization": f"Bearer {token}"},
            )
            assert persisted.status_code == 200
            assert persisted.json()["id"] == record_id
    finally:
        app.dependency_overrides.pop(get_session, None)


def test_postgresql_persists_after_engine_reconnect(postgres_engine: Engine) -> None:
    title = f"Restart persistence {uuid4()}"
    with Session(postgres_engine) as session:
        user = create_pg_user(session)
        record = RecordStore(session).create(create_input(title), user)
        record_id = record.id
        user_id = user.id
    postgres_engine.dispose()
    with Session(postgres_engine) as session:
        fetched_user = session.get(User, user_id)
        assert fetched_user is not None
        persisted = RecordStore(session).get(record_id, fetched_user)
    assert persisted is not None
    assert persisted.title == title


def test_postgresql_updated_at_not_modified_on_illegal_transition(
    postgres_engine: Engine,
) -> None:
    with Session(postgres_engine) as session:
        user = create_pg_user(session)
        record = RecordStore(session).create(create_input(f"Timestamp {uuid4()}"), user)
        user_id = user.id
    with Session(postgres_engine) as session:
        with pytest.raises(IllegalTransitionError):
            fetched_user = session.get(User, user_id)
            assert fetched_user is not None
            RecordStore(session).transition(record.id, Status.FULFILLED, fetched_user)
    with Session(postgres_engine) as session:
        persisted = session.get(Record, record.id)
    assert persisted is not None
    assert persisted.updated_at == datetime.fromisoformat(
        record.updated_at.replace("Z", "+00:00")
    )


def test_postgresql_created_timestamp_is_utc(postgres_engine: Engine) -> None:
    with Session(postgres_engine) as session:
        record = create_pg_record(session, f"UTC {uuid4()}")
    created_at = datetime.fromisoformat(record.created_at.replace("Z", "+00:00"))
    assert created_at.utcoffset() == timedelta(0)
