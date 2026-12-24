from datetime import UTC, datetime
from threading import Lock

from app.schemas import (
    RecordCreate,
    RecordListResponse,
    RecordQuery,
    RecordResponse,
    RecordUpdate,
    SortOption,
    Status,
)
from app.workflow import (
    IllegalTransitionError,
    can_transition,
)


def utc_now() -> str:
    return datetime.now(UTC).isoformat(timespec="microseconds").replace("+00:00", "Z")


class RecordStore:
    # 1. Initialize in-memory storage

    def __init__(self) -> None:
        self._records: dict[int, RecordResponse] = {}
        self._next_id: int = 1
        self._lock = Lock()

    # 2. Create a record

    def create(
        self,
        data: RecordCreate,
    ) -> RecordResponse:

        with self._lock:
            record_id = self._next_id

            now = utc_now()

            record = RecordResponse(
                id=record_id,
                title=data.title,
                description=data.description,
                owner=data.owner,
                category=data.category,
                status=Status.NEW,
                created_at=now,
                updated_at=now,
            )

            self._records[record_id] = record

            self._next_id += 1

            return record

    # 3. Find a record by ID

    def get(
        self,
        record_id: int,
    ) -> RecordResponse | None:

        with self._lock:
            return self._records.get(record_id)

    # 4. List records

    def list_records(
        self,
        query: RecordQuery,
    ) -> RecordListResponse:

        # Capture a consistent snapshot
        with self._lock:
            records = list(self._records.values())

        # Filter by status

        if query.status is not None:
            records = [record for record in records if record.status == query.status]

        # Filter by category

        if query.category is not None:
            records = [
                record for record in records if record.category == query.category
            ]

        # Case-insensitive search

        if query.q is not None:
            search = query.q.casefold()

            records = [
                record
                for record in records
                if (
                    search in record.title.casefold()
                    or search in record.description.casefold()
                )
            ]

        # Sort the matching records

        match query.sort:
            case SortOption.ID_ASC:
                records.sort(key=lambda record: record.id)

            case SortOption.ID_DESC:
                records.sort(
                    key=lambda record: record.id,
                    reverse=True,
                )

            case SortOption.CREATED_ASC:
                records.sort(key=lambda record: record.created_at)

            case SortOption.CREATED_DESC:
                records.sort(
                    key=lambda record: record.created_at,
                    reverse=True,
                )

            case SortOption.TITLE_ASC:
                records.sort(key=lambda record: record.title)

            case SortOption.TITLE_DESC:
                records.sort(
                    key=lambda record: record.title,
                    reverse=True,
                )

        # Total before pagination

        total = len(records)

        # Apply pagination

        start = query.offset
        end = start + query.limit

        items = records[start:end]

        return RecordListResponse(
            items=items,
            total=total,
            limit=query.limit,
            offset=query.offset,
        )

    # 5. Update a record

    def update(
        self,
        record_id: int,
        data: RecordUpdate,
    ) -> RecordResponse | None:

        with self._lock:
            record = self._records.get(record_id)

            if record is None:
                return None

            supplied_fields = data.model_fields_set
            updated_record = RecordResponse(
                id=record.id,
                title=(
                    data.title
                    if "title" in supplied_fields and data.title is not None
                    else record.title
                ),
                description=(
                    data.description
                    if "description" in supplied_fields and data.description is not None
                    else record.description
                ),
                owner=(
                    data.owner
                    if "owner" in supplied_fields and data.owner is not None
                    else record.owner
                ),
                category=(
                    data.category
                    if "category" in supplied_fields and data.category is not None
                    else record.category
                ),
                status=record.status,
                created_at=record.created_at,
                updated_at=utc_now(),
            )

            self._records[record_id] = updated_record

            return updated_record

    # 6. Apply a status transition

    def transition(
        self,
        record_id: int,
        target: Status,
    ) -> RecordResponse | None:

        with self._lock:
            record = self._records.get(record_id)

            if record is None:
                return None

            if not can_transition(record.status, target):
                raise IllegalTransitionError()

            updated_record = record.model_copy(
                update={
                    "status": target,
                    "updated_at": utc_now(),
                },
            )

            self._records[record_id] = updated_record

            return updated_record


# One shared store for the running application

store = RecordStore()
