from enum import StrEnum
from typing import Annotated, Literal, Self

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)
from pydantic.config import JsonDict
from pydantic.json_schema import SkipJsonSchema


class Category(StrEnum):
    HARDWARE = "hardware"
    SOFTWARE = "software"
    ACCESS = "access"
    OTHER = "other"


class Status(StrEnum):
    NEW = "new"
    IN_REVIEW = "in_review"
    APPROVED = "approved"
    FULFILLED = "fulfilled"
    REJECTED = "rejected"


class SortOption(StrEnum):
    ID_ASC = "id"
    ID_DESC = "-id"
    CREATED_ASC = "created_at"
    CREATED_DESC = "-created_at"
    TITLE_ASC = "title"
    TITLE_DESC = "-title"


Title = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=3,
        max_length=120,
        strict=True,
    ),
]

Owner = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=80,
        strict=True,
    ),
]

Description = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        max_length=2000,
        strict=True,
    ),
]


class RequestModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class RecordCreate(RequestModel):
    title: Title
    category: Category
    description: Description = ""


def patch_json_schema(schema: JsonDict) -> None:
    schema["minProperties"] = 1

    properties = schema.get("properties")

    if isinstance(properties, dict):
        for field_schema in properties.values():
            if isinstance(field_schema, dict):
                if field_schema.get("default") is None:
                    field_schema.pop("default", None)


class RecordUpdate(RequestModel):
    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra=patch_json_schema,
    )

    title: Title | SkipJsonSchema[None] = None
    description: Description | SkipJsonSchema[None] = None
    category: Category | SkipJsonSchema[None] = None

    @field_validator(
        "title",
        "description",
        "category",
        mode="before",
    )
    @classmethod
    def reject_null(cls, value: object) -> object:
        if value is None:
            raise ValueError("Null is not allowed")

        return value

    @model_validator(mode="after")
    def reject_empty_patch(self) -> Self:
        if not self.model_fields_set:
            raise ValueError("Patch must include at least one field")

        return self


class TransitionRequest(RequestModel):
    status: Status


class RecordResponse(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: int = Field(gt=0)
    title: Title
    description: Description
    owner: Owner
    category: Category
    status: Status
    created_at: str
    updated_at: str


class RecordListResponse(BaseModel):
    items: list[RecordResponse]
    total: int = Field(ge=0)
    limit: int = Field(ge=1, le=100)
    offset: int = Field(ge=0)


class RecordQuery(RequestModel):
    status: Status | None = None
    category: Category | None = None
    q: str | None = None
    sort: SortOption = SortOption.ID_DESC
    limit: int = Field(default=20, ge=1, le=100)
    offset: int = Field(default=0, ge=0)


class HealthResponse(BaseModel):
    status: Literal["ok", "unavailable"]
    database: Literal["ok", "down"]


class Role(StrEnum):
    REQUESTER = "requester"
    REVIEWER = "reviewer"
    ADMIN = "admin"


Username = Annotated[
    str,
    StringConstraints(
        strict=True,
        min_length=3,
        max_length=32,
        pattern=r"^[a-z0-9_]+$",
    ),
]


Password = Annotated[
    str,
    StringConstraints(
        strict=True,
        min_length=10,
        max_length=128,
    ),
]


class UserRegister(RequestModel):
    username: Username
    password: Password


class UserLogin(RequestModel):
    username: Annotated[
        str,
        StringConstraints(
            strict=True,
            min_length=1,
            max_length=32,
        ),
    ]
    password: Annotated[
        str,
        StringConstraints(
            strict=True,
            min_length=1,
            max_length=128,
        ),
    ]


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    role: Role


class TokenResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: Literal[900] = 900


class UserRoleUpdate(RequestModel):
    role: Role
