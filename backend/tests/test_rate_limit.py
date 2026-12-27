from concurrent.futures import ThreadPoolExecutor

from app.rate_limit import LoginRateLimiter


class FakeClock:
    def __init__(self) -> None:
        self.now = 100.0

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


def test_five_admissions_then_rate_limit_expires_at_window() -> None:
    clock = FakeClock()
    limiter = LoginRateLimiter(clock=clock)

    for _ in range(5):
        reservation, retry_after = limiter.reserve("User_A", "127.0.0.1")
        assert reservation is not None
        assert retry_after is None

    denied, retry_after = limiter.reserve("user_a", "127.0.0.1")
    assert denied is None
    assert retry_after == 60

    clock.advance(60)
    admitted, retry_after = limiter.reserve("USER_A", "127.0.0.1")
    assert admitted is not None
    assert retry_after is None


def test_username_and_address_are_independent_keys() -> None:
    limiter = LoginRateLimiter(clock=FakeClock())

    for _ in range(5):
        assert limiter.reserve("same", "127.0.0.1")[0] is not None

    assert limiter.reserve("different", "127.0.0.1")[0] is not None
    assert limiter.reserve("same", "127.0.0.2")[0] is not None


def test_cancelled_success_does_not_count_as_failed_attempt() -> None:
    limiter = LoginRateLimiter(clock=FakeClock())
    reservations = [limiter.reserve("same", "127.0.0.1")[0] for _ in range(5)]
    assert all(reservation is not None for reservation in reservations)

    first = reservations[0]
    assert first is not None
    limiter.cancel(first)
    replacement, retry_after = limiter.reserve("same", "127.0.0.1")

    assert replacement is not None
    assert retry_after is None


def test_concurrent_reservations_never_admit_more_than_limit() -> None:
    limiter = LoginRateLimiter(clock=FakeClock())

    def reserve(_: int) -> bool:
        reservation, _retry_after = limiter.reserve("same", "127.0.0.1")
        return reservation is not None

    with ThreadPoolExecutor(max_workers=20) as executor:
        admitted = list(executor.map(reserve, range(30)))

    assert sum(admitted) == 5


def test_key_storage_is_bounded_and_expired_keys_are_reclaimed() -> None:
    clock = FakeClock()
    limiter = LoginRateLimiter(clock=clock, max_keys=2)

    assert limiter.reserve("first", "127.0.0.1")[0] is not None
    assert limiter.reserve("second", "127.0.0.1")[0] is not None
    denied, retry_after = limiter.reserve("third", "127.0.0.1")
    assert denied is None
    assert retry_after == 60

    clock.advance(60)
    reclaimed, retry_after = limiter.reserve("third", "127.0.0.1")
    assert reclaimed is not None
    assert retry_after is None
