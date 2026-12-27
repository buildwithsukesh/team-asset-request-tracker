import os
from datetime import UTC, datetime, timedelta

import jwt
from pwdlib import PasswordHash

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_SECONDS = 900

password_hasher = PasswordHash.recommended()


def get_jwt_secret() -> str:
    secret = os.environ.get("JWT_SECRET")

    if not secret:
        raise RuntimeError("JWT_SECRET is required")

    return secret


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(
    password: str,
    hashed_password: str,
) -> bool:
    return password_hasher.verify(
        password,
        hashed_password,
    )


def create_access_token(user_id: int) -> str:
    now = datetime.now(UTC)

    expires = now + timedelta(seconds=ACCESS_TOKEN_EXPIRE_SECONDS)

    payload = {
        "sub": str(user_id),
        "iat": now,
        "exp": expires,
    }

    return jwt.encode(
        payload,
        get_jwt_secret(),
        algorithm=ALGORITHM,
    )


def decode_access_token(token: str) -> int:
    payload = jwt.decode(
        token,
        get_jwt_secret(),
        algorithms=[ALGORITHM],
        options={
            "require": ["sub", "iat", "exp"],
        },
    )

    subject = payload.get("sub")

    if not isinstance(subject, str):
        raise jwt.InvalidTokenError("Invalid subject")

    try:
        user_id = int(subject)
    except ValueError as error:
        raise jwt.InvalidTokenError("Invalid subject") from error

    if user_id <= 0:
        raise jwt.InvalidTokenError("Invalid subject")

    return user_id
