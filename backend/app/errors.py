import logging
from collections.abc import Mapping

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.exc import SQLAlchemyError
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger(__name__)


# 1. Standard error models


class ErrorDetail(BaseModel):
    field: str
    issue: str


class ErrorBody(BaseModel):
    code: str
    message: str
    details: list[ErrorDetail]


class ErrorResponse(BaseModel):
    error: ErrorBody


class DatabaseValidationError(Exception):
    def __init__(self, field: str, issue: str) -> None:
        super().__init__("Database validation failed.")
        self.field = field
        self.issue = issue


class APIError(Exception):
    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        headers: Mapping[str, str] | None = None,
    ) -> None:
        super().__init__(message)

        self.status_code = status_code
        self.code = code
        self.message = message
        self.headers = headers


# 2. Reusable error response builder


def error_response(
    status_code: int,
    code: str,
    message: str,
    details: list[ErrorDetail] | None = None,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    body = ErrorResponse(
        error=ErrorBody(
            code=code,
            message=message,
            details=details if details is not None else [],
        ),
    )

    return JSONResponse(
        status_code=status_code,
        content=body.model_dump(mode="json"),
        headers=headers,
    )


# 3. Validation error mapping

VALIDATION_ISSUES: dict[str, str] = {
    "bool_parsing": "invalid_type",
    "bool_type": "invalid_type",
    "dict_type": "invalid_type",
    "enum": "invalid_choice",
    "extra_forbidden": "unknown_field",
    "float_parsing": "invalid_type",
    "float_type": "invalid_type",
    "greater_than": "out_of_range",
    "greater_than_equal": "out_of_range",
    "int_parsing": "invalid_type",
    "int_type": "invalid_type",
    "int_from_float": "invalid_type",
    "json_invalid": "invalid_json",
    "less_than": "out_of_range",
    "less_than_equal": "out_of_range",
    "list_type": "invalid_type",
    "literal_error": "invalid_choice",
    "missing": "required",
    "model_attributes_type": "invalid_type",
    "model_type": "invalid_type",
    "string_too_long": "too_long",
    "string_too_short": "too_short",
    "string_type": "invalid_type",
    "value_error": "invalid_value",
}


# 4. Request validation exception handler


async def validation_exception_handler(
    request: Request,
    exc: Exception,
) -> JSONResponse:
    # Narrow the general exception to RequestValidationError.
    if not isinstance(exc, RequestValidationError):
        return await unexpected_exception_handler(request, exc)

    errors = exc.errors()

    # Malformed JSON must return HTTP 400.
    if any(error["type"] == "json_invalid" for error in errors):
        return error_response(
            status_code=400,
            code="invalid_json",
            message="Request body is not valid JSON.",
        )

    details: list[ErrorDetail] = []

    for error in errors:
        location = error["loc"]

        field = str(location[-1]) if location else "body"

        issue = VALIDATION_ISSUES.get(
            error["type"],
            "invalid_value",
        )

        details.append(
            ErrorDetail(
                field=field,
                issue=issue,
            )
        )

    return error_response(
        status_code=422,
        code="validation_error",
        message="Request validation failed.",
        details=details,
    )


# 5. HTTP exception handler


async def http_exception_handler(
    request: Request,
    exc: Exception,
) -> JSONResponse:
    # Narrow the general exception to StarletteHTTPException.
    if not isinstance(exc, StarletteHTTPException):
        return await unexpected_exception_handler(request, exc)

    if exc.status_code == 400:
        return error_response(
            status_code=400,
            code="invalid_json",
            message="Request body is not valid JSON.",
            headers=exc.headers,
        )

    if exc.status_code == 404:
        return error_response(
            status_code=404,
            code="not_found",
            message="The requested resource was not found.",
            headers=exc.headers,
        )

    if exc.status_code == 405:
        return error_response(
            status_code=405,
            code="method_not_allowed",
            message="Method not allowed.",
            headers=exc.headers,
        )

    if exc.status_code == 409:
        return error_response(
            status_code=409,
            code="illegal_transition",
            message="That change is no longer allowed.",
            details=[
                ErrorDetail(
                    field="status",
                    issue="illegal_transition",
                )
            ],
            headers=exc.headers,
        )

    if exc.status_code == 422:
        return error_response(
            status_code=422,
            code="validation_error",
            message="Request validation failed.",
            headers=exc.headers,
        )

    return await unexpected_exception_handler(request, exc)


# 6. Unexpected exception handler


async def unexpected_exception_handler(
    request: Request,
    exc: Exception,
) -> JSONResponse:
    if isinstance(exc, SQLAlchemyError):
        logger.error(
            "Unexpected server error (database exception type: %s)",
            type(exc).__name__,
        )
    else:
        logger.error(
            "Unexpected server error",
            exc_info=exc,
        )

    return error_response(
        status_code=500,
        code="internal_error",
        message="An unexpected server error occurred.",
    )


async def database_validation_handler(
    request: Request,
    exc: Exception,
) -> JSONResponse:
    if not isinstance(exc, DatabaseValidationError):
        return await unexpected_exception_handler(request, exc)

    return error_response(
        status_code=422,
        code="validation_error",
        message="Request validation failed.",
        details=[
            ErrorDetail(
                field=exc.field,
                issue=exc.issue,
            )
        ],
    )


async def api_exception_handler(
    request: Request,
    exc: Exception,
) -> JSONResponse:
    if not isinstance(exc, APIError):
        return await unexpected_exception_handler(
            request,
            exc,
        )

    return error_response(
        status_code=exc.status_code,
        code=exc.code,
        message=exc.message,
        headers=exc.headers,
    )


# 7. Register the handlers


def register_exception_handlers(app: FastAPI) -> None:
    app.add_exception_handler(
        APIError,
        api_exception_handler,
    )

    app.add_exception_handler(
        RequestValidationError,
        validation_exception_handler,
    )

    app.add_exception_handler(
        StarletteHTTPException,
        http_exception_handler,
    )

    app.add_exception_handler(
        Exception,
        unexpected_exception_handler,
    )

    app.add_exception_handler(
        DatabaseValidationError,
        database_validation_handler,
    )
