# Team Asset & Request Tracker: product contract v1

The one product that Days 3-10 build. Days 3 and 4 consume it through a stub you write yourself; Day 5 implements it. Later days add persistence (7), authentication and roles (8), containers and CI (9). This file states behaviour only. It does not fix folders, frameworks or patterns.

Status: v1, a proposal. The design spec names only "records, owners, categories, a status workflow, and later auth and RBAC"; the fields and rules below are filled in here.

## Record

A record is one asset or request the team tracks (a laptop to hand out, a licence to approve, an access request).

| Field | Type | Rules |
|---|---|---|
| `id` | integer | Assigned by the server, starts at 1, never reused. Read-only. |
| `title` | string | Required. 3 to 120 characters after trimming whitespace. |
| `description` | string | Optional, defaults to empty. At most 2000 characters. |
| `owner` | string | Required. 1 to 80 characters after trimming. The person responsible; a free-text name until Day 8 makes it a user. |
| `category` | string | Required. One of `hardware`, `software`, `access`, `other`. |
| `status` | string | One of `new`, `in_review`, `approved`, `fulfilled`, `rejected`. A new record is always `new`. |
| `created_at` | string | UTC timestamp in RFC 3339 form with a `Z` suffix. Set once by the server. Read-only. |
| `updated_at` | string | Same format. Set by the server on every successful change. Read-only. |

Leading and trailing whitespace is trimmed from `title`, `description` and `owner` before validation. Fields not listed are rejected, not ignored. Clients may not send `id`, `created_at` or `updated_at`.

## Status workflow

```
new -> in_review -> approved -> fulfilled
          \-> rejected
```

- `new` may move only to `in_review`.
- `in_review` may move to `approved` or `rejected`.
- `approved` may move only to `fulfilled`.
- `fulfilled` and `rejected` are final.
- Moving to the current status is not a transition and is refused like any other illegal move.

## Endpoints

| Method and path | Behaviour | Success |
|---|---|---|
| `GET /health` | Liveness. Body `{"status": "ok"}`. No other dependency is required to answer. | 200 |
| `GET /records` | A page of records, newest `id` first by default. | 200 |
| `POST /records` | Create a record from `title`, `owner`, `category` and optional `description`. Returns the full record. | 201 |
| `GET /records/{id}` | One record. | 200 |
| `PATCH /records/{id}` | Change `title`, `description`, `owner` or `category`; send only the fields to change. An empty body changes nothing and is a validation error. | 200 |
| `POST /records/{id}/transition` | Body `{"status": "<target>"}`. Applies the workflow. | 200 |

There is no delete in v1.

### Listing

Query parameters, all optional:

| Parameter | Meaning |
|---|---|
| `status` | Only records with this status. |
| `category` | Only records in this category. |
| `q` | Case-insensitive substring match on `title` or `description`. |
| `sort` | `id`, `-id`, `created_at`, `-created_at`, `title` or `-title`. Default `-id`. |
| `limit` | Page size, 1 to 100, default 20. |
| `offset` | Records to skip, 0 or more, default 0. |

Filters combine with AND. The response is `{"items": [...], "total": N, "limit": L, "offset": O}`, where `total` counts all matches before paging. An offset past the end returns an empty `items` and the true `total`.

## Errors

Every error response, from every endpoint, has one shape and the content type `application/json`:

```json
{"error": {"code": "validation_error", "message": "Request validation failed.", "details": [{"field": "title", "issue": "too_short"}]}}
```

- `code` is a stable machine-readable string from the table below.
- `message` is a short human sentence. It never contains a stack trace, file path, SQL or any internal detail.
- `details` is a list; it may be empty. For validation errors each entry has `field` and `issue`. For an illegal transition it has one entry with `field: "status"` and `issue: "illegal_transition"`.

| Situation | Status | `code` |
|---|---|---|
| Body or query fails validation (missing, wrong type, out of range, unknown field, bad enum, empty patch) | 422 | `validation_error` |
| Body is not parseable JSON | 400 | `invalid_json` |
| `id` is not a positive integer | 422 | `validation_error` |
| No record with that `id` | 404 | `not_found` |
| Path does not exist | 404 | `not_found` |
| Method not allowed on a path | 405 | `method_not_allowed` |
| Illegal status transition | 409 | `illegal_transition` |
| Unexpected server failure | 500 | `internal_error` |

## Additions for Days 7-9

The behaviour above stays. These sections add to it; each says which day introduces it. Like everything here they are proposals until the Phase 6 validation.

### Day 7: persistence

- Records survive a restart of the server and of the database container.
- `id` keeps increasing and is never reused, also after a failed create.
- The database enforces what the API already enforces (lengths, allowed categories, allowed statuses, not-null). A request that breaks a rule is answered with the errors above, never with a 500 that came from a database error.
- A create or a transition either happens completely or not at all. A failure halfway leaves no partial record and does not change `updated_at`.
- `DATABASE_URL` is the only way the server learns where the database is. The schema is created by migrations that run on an empty database.
- `GET /health` still answers 200 and `{"status": "ok"}` without needing the database.

### Day 8: users, roles and access

Users:

| Field | Rules |
|---|---|
| `username` | 3 to 32 characters, lowercase letters, digits and `_`. Unique, compared case-insensitively. |
| `password` | 10 to 128 characters. Never stored or returned in clear, never logged. |
| `role` | `requester`, `reviewer` or `admin`. Self-registered users are always `requester`. |

New endpoints:

| Method and path | Behaviour | Success |
|---|---|---|
| `POST /auth/register` | Body `username`, `password`. Returns `{"id", "username", "role"}`. A taken username is 409 `conflict`. | 201 |
| `POST /auth/login` | Body `username`, `password`. Returns `{"access_token", "token_type": "bearer", "expires_in": 900}`. A wrong password and an unknown user give the same 401 `unauthorized` answer. | 200 |
| `GET /auth/me` | The signed-in user. | 200 |
| `POST /users/{id}/role` | Admin only. Body `{"role": "<role>"}`. | 200 |

An admin account is created at start-up from the environment variables `SEED_ADMIN_USERNAME` and `SEED_ADMIN_PASSWORD` when no admin exists.

Access rules for `/records` (every call needs `Authorization: Bearer <token>`):

- `owner` is no longer sent by the client. It is set to the signed-in user's `username` on create and cannot be changed. A request that contains `owner` is a validation error.
- A `requester` sees, changes and moves only their own records. `GET /records` lists only those and `total` counts only those. A record that belongs to someone else answers 404 `not_found`, the same as a record that does not exist.
- A `reviewer` sees every record and may move `in_review` to `approved` or `rejected`. A reviewer may not edit or create records.
- An `admin` sees every record, may edit any, and may make any legal transition.
- A `requester` may make `new` to `in_review` on their own records and nothing else.
- When the user can see the record but may not do the action, the answer is 403 `forbidden`.
- `GET /health`, `POST /auth/register` and `POST /auth/login` need no token.

Tokens expire 900 seconds after they are issued. A token that is expired, malformed, signed with another key or whose user no longer exists is 401 `unauthorized`. The key comes from `JWT_SECRET`; the server refuses to start without it.

More error codes:

| Situation | Status | `code` |
|---|---|---|
| Missing, invalid or expired token; wrong credentials | 401 | `unauthorized` |
| Known user, action not allowed for the role | 403 | `forbidden` |
| Username already taken | 409 | `conflict` |
| Too many failed logins (5 in a minute for the same username and client address) | 429 | `rate_limited` |

A 401 carries the header `WWW-Authenticate: Bearer`; a 429 carries `Retry-After` in seconds.

Cross-origin access: browsers may call the API only from the origins listed, comma separated, in `ALLOWED_ORIGINS`. Other origins get no CORS headers. A wildcard is never used.

Free text such as `title` and `description` is stored and returned exactly as sent (after trimming). It is data: it is never run as SQL and never interpreted as markup by the server.

### Day 9: containers and CI

The same behaviour, running from containers. From Day 9 `GET /health` replaces the Day 7 liveness rule and additionally reports the database: `{"status": "ok", "database": "ok"}`, and answers 503 `{"status": "unavailable", "database": "down"}` when the database cannot be reached. Compose waits for the database to be healthy before the API starts. Data lives in a named volume and survives `down` and `up`.

### Day 10

A change request on top of this product, specified in the portal and not in this repository.
