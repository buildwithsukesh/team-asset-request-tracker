from fastapi import APIRouter, Request

from app.dependencies import (
    CurrentUser,
    DatabaseSession,
    unauthorized_error,
)
from app.errors import APIError
from app.rate_limit import LoginRateLimiter
from app.schemas import (
    TokenResponse,
    UserLogin,
    UserRegister,
    UserResponse,
)
from app.security import (
    create_access_token,
    hash_password,
    verify_password,
)
from app.users import (
    UsernameTakenError,
    create_user,
    get_user_by_username,
)

router = APIRouter(
    prefix="/auth",
    tags=["Authentication"],
)

DUMMY_PASSWORD_HASH = hash_password("dummy-password-not-a-real-account")
login_rate_limiter = LoginRateLimiter()


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=201,
)
def register(
    data: UserRegister,
    session: DatabaseSession,
) -> UserResponse:
    try:
        user = create_user(
            session,
            data.username,
            data.password,
        )

        response = UserResponse.model_validate(user)
        session.commit()

        return response

    except UsernameTakenError as error:
        raise APIError(
            status_code=409,
            code="conflict",
            message="Username is already taken.",
        ) from error


@router.post(
    "/login",
    response_model=TokenResponse,
)
def login(
    data: UserLogin,
    session: DatabaseSession,
    request: Request,
) -> TokenResponse:
    client_address = request.client.host if request.client is not None else "unknown"
    reservation, retry_after = login_rate_limiter.reserve(
        data.username,
        client_address,
    )

    if reservation is None:
        raise APIError(
            status_code=429,
            code="rate_limited",
            message="Too many failed login attempts. Try again later.",
            headers={"Retry-After": str(retry_after)},
        )

    try:
        user = get_user_by_username(
            session,
            data.username,
        )

        hashed_password = (
            user.password_hash if user is not None else DUMMY_PASSWORD_HASH
        )

        password_valid = verify_password(
            data.password,
            hashed_password,
        )
    except Exception:
        login_rate_limiter.cancel(reservation)
        raise

    if user is None or not password_valid:
        raise unauthorized_error()

    login_rate_limiter.cancel(reservation)
    token = create_access_token(user.id)

    return TokenResponse(access_token=token)


@router.get(
    "/me",
    response_model=UserResponse,
)
def me(
    current_user: CurrentUser,
) -> UserResponse:
    return UserResponse.model_validate(current_user)
