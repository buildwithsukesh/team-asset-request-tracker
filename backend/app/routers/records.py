from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query, status

from app.errors import ErrorResponse
from app.schemas import (
    RecordCreate,
    RecordListResponse,
    RecordQuery,
    RecordResponse,
    RecordUpdate,
    TransitionRequest,
)
from app.storage import store
from app.workflow import IllegalTransitionError

router = APIRouter(
    prefix="/records",
    tags=["Records"],
    responses={
        500: {
            "model": ErrorResponse,
            "description": "Unexpected server error",
        },
    },
)


RecordId = Annotated[int, Path(gt=0)]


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
def create_record(data: RecordCreate) -> RecordResponse:
    return store.create(data)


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
) -> RecordListResponse:
    return store.list_records(query)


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
def get_record(id: RecordId) -> RecordResponse:
    record = store.get(id)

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
) -> RecordResponse:
    record = store.update(id, data)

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
) -> RecordResponse:
    try:
        record = store.transition(id, data.status)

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
