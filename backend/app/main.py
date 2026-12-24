from fastapi import FastAPI

from app.errors import ErrorResponse, register_exception_handlers
from app.routers.records import router as records_router
from app.schemas import HealthResponse

app = FastAPI(
    title="Team Asset & Request Tracker",
    version="1.0.0",
    debug=False,
)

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
