import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.database import get_session_factory
from app.errors import ErrorResponse, register_exception_handlers
from app.routers.auth import router as auth_router
from app.routers.records import router as records_router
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


app = FastAPI(
    title="Team Asset & Request Tracker",
    version="1.0.0",
    debug=False,
    lifespan=lifespan,
)

app.include_router(auth_router)
app.include_router(records_router)
register_exception_handlers(app)


@app.get(
    "/health",
    response_model=HealthResponse,
    status_code=200,
    responses={
        500: {
            "model": ErrorResponse,
            "description": "Unexpected server error",
        },
    },
)
def health() -> HealthResponse:
    return HealthResponse(status="ok")
