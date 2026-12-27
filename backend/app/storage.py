from datetime import UTC, datetime

from sqlalchemy import func, or_, select, true
from sqlalchemy.exc import DataError, IntegrityError
from sqlalchemy.orm import Session, aliased

from app.authorization import (
    ensure_can_create,
    ensure_can_edit,
    ensure_can_transition,
    ensure_visible,
)
from app.errors import DatabaseValidationError
from app.models import Record, User
from app.schemas import (
    Category,
    RecordCreate,
    RecordListResponse,
    RecordQuery,
    RecordResponse,
    RecordUpdate,
    SortOption,
    Status,
)


def format_timestamp(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)

    return (
        value.astimezone(UTC).isoformat(timespec="microseconds").replace("+00:00", "Z")
    )


def to_response(record: Record) -> RecordResponse:
    return RecordResponse(
        id=record.id,
        title=record.title,
        description=record.description,
        owner=record.owner,
        category=Category(record.category),
        status=Status(record.status),
        created_at=format_timestamp(record.created_at),
        updated_at=format_timestamp(record.updated_at),
    )


CONSTRAINT_ERRORS: dict[str, tuple[str, str]] = {
    "ck_records_title_length": ("title", "too_short"),
    "ck_records_owner_length": ("owner", "too_short"),
    "ck_records_description_length": (
        "description",
        "too_long",
    ),
    "ck_records_category": (
        "category",
        "invalid_choice",
    ),
    "ck_records_status": (
        "status",
        "invalid_choice",
    ),
}


class RecordStore:
    def __init__(self, session: Session) -> None:
        self._session = session

    def _save(self, record: Record) -> RecordResponse:
        try:
            self._session.flush()
            response = to_response(record)
            self._session.commit()
            return response

        except DataError as error:
            self._session.rollback()
            sqlstate = getattr(error.orig, "sqlstate", None)

            if isinstance(sqlstate, str) and sqlstate.startswith("22"):
                diagnostic = getattr(error.orig, "diag", None)
                column = getattr(diagnostic, "column_name", None)
                if sqlstate == "22001" and column in {
                    "title",
                    "description",
                    "owner",
                }:
                    raise DatabaseValidationError(column, "too_long") from error

                field = (
                    column
                    if column
                    in {
                        "title",
                        "description",
                        "owner",
                        "category",
                        "status",
                    }
                    else "body"
                )
                raise DatabaseValidationError(field, "invalid_value") from error

            raise

        except IntegrityError as error:
            self._session.rollback()

            diagnostic = getattr(error.orig, "diag", None)
            constraint = getattr(diagnostic, "constraint_name", None)

            if isinstance(constraint, str):
                details = CONSTRAINT_ERRORS.get(constraint)

                if details is not None:
                    field, issue = details
                    raise DatabaseValidationError(field, issue) from error

            sqlstate = getattr(error.orig, "sqlstate", None)
            diagnostic = getattr(error.orig, "diag", None)
            column = getattr(diagnostic, "column_name", None)
            if sqlstate == "23502" and isinstance(column, str):
                field = (
                    column
                    if column
                    in {
                        "title",
                        "description",
                        "owner",
                        "category",
                        "status",
                        "created_at",
                        "updated_at",
                    }
                    else "body"
                )
                raise DatabaseValidationError(field, "required") from error

            raise

        except Exception:
            self._session.rollback()
            raise

    def _get_locked(self, record_id: int) -> Record | None:
        statement = select(Record).where(Record.id == record_id).with_for_update()
        return self._session.scalar(statement)

    def create(self, data: RecordCreate, user: User) -> RecordResponse:
        ensure_can_create(user)
        now = datetime.now(UTC)

        record = Record(
            title=data.title,
            description=data.description,
            owner=user.username,
            owner_user_id=user.id,
            category=data.category.value,
            status=Status.NEW.value,
            created_at=now,
            updated_at=now,
        )

        self._session.add(record)
        return self._save(record)

    def get(self, record_id: int, user: User) -> RecordResponse | None:
        record = self._session.get(Record, record_id)

        if record is None:
            return None

        ensure_visible(user, record)
        return to_response(record)

    def list_records(
        self,
        query: RecordQuery,
        user: User,
    ) -> RecordListResponse:
        statement = select(Record)

        if user.role == "requester":
            statement = statement.where(Record.owner_user_id == user.id)

        if query.status is not None:
            statement = statement.where(Record.status == query.status.value)

        if query.category is not None:
            statement = statement.where(Record.category == query.category.value)

        if query.q is not None:
            statement = statement.where(
                or_(
                    Record.title.icontains(query.q, autoescape=True),
                    Record.description.icontains(query.q, autoescape=True),
                )
            )

        sort_columns = {
            SortOption.ID_ASC: ("id", False),
            SortOption.ID_DESC: ("id", True),
            SortOption.CREATED_ASC: ("created_at", False),
            SortOption.CREATED_DESC: ("created_at", True),
            SortOption.TITLE_ASC: ("title", False),
            SortOption.TITLE_DESC: ("title", True),
        }

        column_name, descending = sort_columns[query.sort]

        filtered = statement.subquery()
        sort_column = filtered.c[column_name]
        ordering = sort_column.desc() if descending else sort_column.asc()

        page = (
            select(filtered)
            .order_by(ordering, filtered.c.id.asc())
            .limit(query.limit)
            .offset(query.offset)
            .subquery()
        )

        totals = select(func.count().label("total")).select_from(filtered).subquery()

        page_record = aliased(Record, page)
        page_column = page.c[column_name]
        page_ordering = page_column.desc() if descending else page_column.asc()

        result = self._session.execute(
            select(page_record, totals.c.total)
            .select_from(totals)
            .outerjoin(page, true())
            .order_by(page_ordering, page.c.id.asc())
        ).all()

        items: list[RecordResponse] = []
        total = 0

        for record, count in result:
            total = int(count)

            if record is not None:
                items.append(to_response(record))

        return RecordListResponse(
            items=items,
            total=total,
            limit=query.limit,
            offset=query.offset,
        )

    def update(
        self,
        record_id: int,
        data: RecordUpdate,
        user: User,
    ) -> RecordResponse | None:
        record = self._get_locked(record_id)

        if record is None:
            return None

        ensure_can_edit(user, record)

        if data.title is not None:
            record.title = data.title

        if data.description is not None:
            record.description = data.description

        if data.category is not None:
            record.category = data.category.value

        record.updated_at = datetime.now(UTC)
        return self._save(record)

    def transition(
        self,
        record_id: int,
        target: Status,
        user: User,
    ) -> RecordResponse | None:
        record = self._get_locked(record_id)

        if record is None:
            return None

        ensure_can_transition(user, record, target)

        record.status = target.value
        record.updated_at = datetime.now(UTC)
        return self._save(record)
