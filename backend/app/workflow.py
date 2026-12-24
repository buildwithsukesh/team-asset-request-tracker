from app.schemas import Status

ALLOWED_TRANSITIONS: dict[Status, frozenset[Status]] = {
    Status.NEW: frozenset(
        {
            Status.IN_REVIEW,
        }
    ),
    Status.IN_REVIEW: frozenset(
        {
            Status.APPROVED,
            Status.REJECTED,
        }
    ),
    Status.APPROVED: frozenset(
        {
            Status.FULFILLED,
        }
    ),
    Status.FULFILLED: frozenset(),
    Status.REJECTED: frozenset(),
}


def can_transition(
    current: Status,
    target: Status,
) -> bool:
    return target in ALLOWED_TRANSITIONS[current]


class IllegalTransitionError(Exception):
    pass
