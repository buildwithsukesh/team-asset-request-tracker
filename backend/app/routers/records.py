from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from sqlalchemy.orm import Session

from app.database import get_session
from app.dependencies import CurrentUser
from app.errors import ErrorResponse
from app.schemas import (
    RecordCreate,
    RecordListResponse,
    RecordQuery,
    RecordResponse,
    RecordUpdate,
    TransitionRequest,
)
from app.storage import RecordStore
from app.workflow import IllegalTransitionError

router = APIRouter(
    prefix="/records",
    tags=["Records"],
    responses={
        500: {
            "model": ErrorResponse,
            "description": "Unexpected server error",
        },
        401: {"model": ErrorResponse, "description": "Authentication required"},
        403: {"model": ErrorResponse, "description": "Action is forbidden"},
        404: {"model": ErrorResponse, "description": "Record not found"},
    },
)


RecordId = Annotated[int, Path(gt=0)]


def get_store(
    session: Annotated[
        Session,
        Depends(get_session),
    ],
) -> RecordStore:
    return RecordStore(session)


StoreDependency = Annotated[
    RecordStore,
    Depends(get_store),
]


# Lesson 9: Create a record


@router.post(
    "",
    response_model=RecordResponse,
    status_code=status.HTTP_201_CREATED,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid JSON body"},
        422: {"model": ErrorResponse, "description": "Request validation failed"},
    },
)
def create_record(
    data: RecordCreate,
    store: StoreDependency,
    current_user: CurrentUser,
) -> RecordResponse:
    return store.create(data, current_user)


# Lesson 10: List records


@router.get(
    "",
    response_model=RecordListResponse,
    status_code=status.HTTP_200_OK,
    responses={
        422: {"model": ErrorResponse, "description": "Request validation failed"},
    },
)
def list_records(
    query: Annotated[RecordQuery, Query()],
    store: StoreDependency,
    current_user: CurrentUser,
) -> RecordListResponse:
    return store.list_records(query, current_user)


# Lesson 11: Get an individual record


@router.get(
    "/{id}",
    response_model=RecordResponse,
    status_code=status.HTTP_200_OK,
    responses={
        404: {"model": ErrorResponse, "description": "Record not found"},
        422: {"model": ErrorResponse, "description": "Request validation failed"},
    },
)
def get_record(
    id: RecordId,
    store: StoreDependency,
    current_user: CurrentUser,
) -> RecordResponse:
    record = store.get(id, current_user)

    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Record not found.",
        )

    return record


# Lesson 12: Partial update


@router.patch(
    "/{id}",
    response_model=RecordResponse,
    status_code=status.HTTP_200_OK,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid JSON body"},
        404: {"model": ErrorResponse, "description": "Record not found"},
        422: {"model": ErrorResponse, "description": "Request validation failed"},
    },
)
def update_record(
    id: RecordId,
    data: RecordUpdate,
    store: StoreDependency,
    current_user: CurrentUser,
) -> RecordResponse:
    record = store.update(id, data, current_user)

    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Record not found.",
        )

    return record


# Lesson 13: Status transition


@router.post(
    "/{id}/transition",
    response_model=RecordResponse,
    status_code=status.HTTP_200_OK,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid JSON body"},
        404: {"model": ErrorResponse, "description": "Record not found"},
        409: {"model": ErrorResponse, "description": "Illegal transition"},
        422: {"model": ErrorResponse, "description": "Request validation failed"},
    },
)
def transition_record(
    id: RecordId,
    data: TransitionRequest,
    store: StoreDependency,
    current_user: CurrentUser,
) -> RecordResponse:
    try:
        record = store.transition(id, data.status, current_user)

    except IllegalTransitionError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="That change is no longer allowed.",
        ) from error

    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Record not found.",
        )

    return record
