import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import get_session_factory
from app.errors import ErrorResponse, register_exception_handlers
from app.routers.auth import router as auth_router
from app.routers.records import router as records_router
from app.routers.users import router as users_router
from app.schemas import HealthResponse
from app.security import get_jwt_secret
from app.seed import seed_admin


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    get_jwt_secret()

    if os.environ.get("DATABASE_URL"):
        with get_session_factory().begin() as session:
            seed_admin(session)

    yield


def allowed_origins_from_environment() -> list[str]:
    configured = os.environ.get("ALLOWED_ORIGINS", "")
    origins = list(
        dict.fromkeys(
            origin.strip() for origin in configured.split(",") if origin.strip()
        )
    )

    if "*" in origins:
        raise RuntimeError("ALLOWED_ORIGINS cannot contain a wildcard")

    return origins


def health() -> HealthResponse:
    return HealthResponse(status="ok")


def create_app() -> FastAPI:
    application = FastAPI(
        title="Team Asset & Request Tracker",
        version="1.0.0",
        debug=False,
        lifespan=lifespan,
    )

    application.include_router(auth_router)
    application.include_router(records_router)
    application.include_router(users_router)
    application.add_api_route(
        "/health",
        health,
        response_model=HealthResponse,
        status_code=200,
        responses={
            500: {
                "model": ErrorResponse,
                "description": "Unexpected server error",
            },
        },
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins_from_environment(),
        allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
        expose_headers=["WWW-Authenticate", "Retry-After"],
    )
    register_exception_handlers(application)
    return application


app = create_app()
