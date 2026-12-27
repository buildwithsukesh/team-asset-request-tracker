from app.errors import APIError
from app.models import Record, User
from app.schemas import Status
from app.workflow import IllegalTransitionError, can_transition


def forbidden_error() -> APIError:
    return APIError(
        status_code=403,
        code="forbidden",
        message="You are not allowed to perform this action.",
    )


def not_found_error() -> APIError:
    return APIError(
        status_code=404,
        code="not_found",
        message="The requested resource was not found.",
    )


def ensure_visible(
    user: User,
    record: Record,
) -> None:
    if user.role not in ("requester", "reviewer", "admin"):
        raise forbidden_error()

    if user.role == "requester" and record.owner_user_id != user.id:
        raise not_found_error()


def ensure_can_create(user: User) -> None:
    if user.role != "requester":
        raise forbidden_error()


def ensure_can_edit(
    user: User,
    record: Record,
) -> None:
    ensure_visible(user, record)

    if user.role not in ("requester", "admin"):
        raise forbidden_error()


def ensure_admin(user: User) -> None:
    if user.role != "admin":
        raise forbidden_error()


def ensure_can_transition(
    user: User,
    record: Record,
    target_status: Status,
) -> None:
    ensure_visible(user, record)

    current_status = Status(record.status)
    if not can_transition(current_status, target_status):
        raise IllegalTransitionError()

    if user.role == "admin":
        return

    if (
        user.role == "requester"
        and current_status == Status.NEW
        and target_status == Status.IN_REVIEW
    ):
        return

    if (
        user.role == "reviewer"
        and current_status == Status.IN_REVIEW
        and target_status in (Status.APPROVED, Status.REJECTED)
    ):
        return

    raise forbidden_error()
