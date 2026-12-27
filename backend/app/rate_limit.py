import math
import time
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass
from threading import Lock


@dataclass(frozen=True)
class LoginReservation:
    key: tuple[str, str]
    attempt_id: int


class LoginRateLimiter:
    def __init__(
        self,
        clock: Callable[[], float] = time.monotonic,
        limit: int = 5,
        window_seconds: float = 60.0,
        max_keys: int = 10_000,
    ) -> None:
        if limit < 1 or window_seconds <= 0 or max_keys < 1:
            raise ValueError("Rate limiter settings must be positive")

        self._clock = clock
        self._limit = limit
        self._window_seconds = window_seconds
        self._max_keys = max_keys
        self._attempts: dict[
            tuple[str, str],
            deque[tuple[int, float]],
        ] = {}
        self._next_attempt_id = 0
        self._lock = Lock()

    def _prune_key(
        self,
        key: tuple[str, str],
        now: float,
    ) -> deque[tuple[int, float]] | None:
        attempts = self._attempts.get(key)
        if attempts is None:
            return None

        cutoff = now - self._window_seconds
        while attempts and attempts[0][1] <= cutoff:
            attempts.popleft()

        if not attempts:
            del self._attempts[key]
            return None

        return attempts

    def _prune_all(self, now: float) -> None:
        for key in tuple(self._attempts):
            self._prune_key(key, now)

    def reserve(
        self,
        username: str,
        client_address: str,
    ) -> tuple[LoginReservation | None, int | None]:
        key = (username.casefold(), client_address)
        now = self._clock()

        with self._lock:
            attempts = self._prune_key(key, now)

            if attempts is not None and len(attempts) >= self._limit:
                retry_after = max(
                    1,
                    math.ceil(attempts[0][1] + self._window_seconds - now),
                )
                return None, retry_after

            if attempts is None and len(self._attempts) >= self._max_keys:
                self._prune_all(now)
                if len(self._attempts) >= self._max_keys:
                    return None, max(1, math.ceil(self._window_seconds))

            attempts = self._attempts.setdefault(key, deque())
            self._next_attempt_id += 1
            attempt_id = self._next_attempt_id
            attempts.append((attempt_id, now))

            return LoginReservation(key, attempt_id), None

    def cancel(self, reservation: LoginReservation) -> None:
        with self._lock:
            attempts = self._attempts.get(reservation.key)
            if attempts is None:
                return

            remaining = deque(
                (attempt_id, created_at)
                for attempt_id, created_at in attempts
                if attempt_id != reservation.attempt_id
            )
            if remaining:
                self._attempts[reservation.key] = remaining
            else:
                self._attempts.pop(reservation.key, None)

    def reset(self) -> None:
        with self._lock:
            self._attempts.clear()
            self._next_attempt_id = 0
