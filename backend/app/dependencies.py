from typing import Annotated

import jwt
from fastapi import Depends
from fastapi.security import (
    HTTPAuthorizationCredentials,
    HTTPBearer,
)
from sqlalchemy.orm import Session

from app.database import get_session
from app.errors import APIError
from app.models import User
from app.security import decode_access_token
from app.users import get_user_by_id

bearer_scheme = HTTPBearer(auto_error=False)

DatabaseSession = Annotated[
    Session,
    Depends(get_session),
]

BearerCredentials = Annotated[
    HTTPAuthorizationCredentials | None,
    Depends(bearer_scheme),
]


def unauthorized_error() -> APIError:
    return APIError(
        status_code=401,
        code="unauthorized",
        message="Invalid authentication credentials.",
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user(
    credentials: BearerCredentials,
    session: DatabaseSession,
) -> User:
    if credentials is None:
        raise unauthorized_error()

    try:
        user_id = decode_access_token(credentials.credentials)
    except jwt.InvalidTokenError as error:
        raise unauthorized_error() from error

    user = get_user_by_id(session, user_id)

    if user is None:
        raise unauthorized_error()

    return user


CurrentUser = Annotated[
    User,
    Depends(get_current_user),
]
