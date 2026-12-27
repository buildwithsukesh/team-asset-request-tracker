from typing import Annotated

from fastapi import APIRouter, Path
from sqlalchemy import select

from app.authorization import ensure_admin
from app.dependencies import CurrentUser, DatabaseSession
from app.errors import APIError, ErrorResponse
from app.models import User
from app.schemas import UserResponse, UserRoleUpdate

router = APIRouter(
    prefix="/users",
    tags=["Users"],
    responses={
        401: {"model": ErrorResponse, "description": "Authentication required"},
        403: {"model": ErrorResponse, "description": "Action is forbidden"},
        404: {"model": ErrorResponse, "description": "User not found"},
        422: {"model": ErrorResponse, "description": "Request validation failed"},
    },
)


UserId = Annotated[int, Path(gt=0)]


@router.post(
    "/{user_id}/role",
    response_model=UserResponse,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid JSON body"},
        500: {"model": ErrorResponse, "description": "Unexpected server error"},
    },
)
def change_role(
    user_id: UserId,
    data: UserRoleUpdate,
    current_user: CurrentUser,
    session: DatabaseSession,
) -> UserResponse:
    ensure_admin(current_user)

    statement = select(User).where(User.id == user_id).with_for_update()
    user = session.scalar(statement)

    if user is None:
        raise APIError(
            status_code=404,
            code="not_found",
            message="The requested resource was not found.",
        )

    user.role = data.role.value
    session.flush()

    response = UserResponse.model_validate(user)
    session.commit()

    return response
