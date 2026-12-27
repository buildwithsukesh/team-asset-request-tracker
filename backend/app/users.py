from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import User
from app.security import hash_password


class UsernameTakenError(Exception):
    pass


def get_user_by_username(
    session: Session,
    username: str,
) -> User | None:
    statement = select(User).where(User.username == username.lower())

    return session.scalar(statement)


def get_user_by_id(
    session: Session,
    user_id: int,
) -> User | None:
    return session.get(User, user_id)


def create_user(
    session: Session,
    username: str,
    password: str,
) -> User:
    user = User(
        username=username.lower(),
        password_hash=hash_password(password),
        role="requester",
    )

    session.add(user)

    try:
        session.flush()
    except IntegrityError as error:
        session.rollback()

        if get_user_by_username(session, username) is not None:
            raise UsernameTakenError() from error

        raise

    return user
