# Team Asset & Request Tracker

A React and TypeScript frontend with a FastAPI and PostgreSQL backend for authenticated asset and access requests. Earlier Day 3–6 sections below preserve historical lesson notes; the current application architecture is described in the Day 8 section.

## Setup

Requirements: Node.js 22.12 or later and npm. The current environment was verified with Node.js 26.15.

```sh
cd frontend
npm install
cp .env.example .env
npm run dev
```

Start the backend separately as described below. Vite proxies `/api` to `http://127.0.0.1:8000` during development. `VITE_API_URL=/api` is therefore a same-origin development path; set it to the deployed API origin when hosting the frontend elsewhere. Do not commit `.env`.

Optional error testing uses `VITE_MOCK_SAVE_ERROR=none|422|500` and `VITE_MOCK_MOVE_CONFLICT=false|true`. Leave them at `none` and `false` for normal use. The conflict flag simulates an external legal status change before returning HTTP 409.

## Application structure

- `src/App.tsx` configures React Router and route-change focus management.
- `src/pages/` contains list, create, detail, edit, and not-found route views.
- `src/components/` contains reusable filters, table, pagination, record form, and detail UI.
- `src/services/apiClient.ts` adds the session bearer token to protected requests and clears expired sessions.
- `src/services/authApi.ts` implements login and current-user requests; `src/auth/` stores the authenticated user in React context.
- `src/services/recordsApi.ts` builds authenticated API requests, forwards GET cancellation signals, and validates successful JSON at runtime.
- `src/services/mockApi.ts` remains a test double for frontend request and workflow tests; normal app requests use the FastAPI service.
- `src/types/record.ts` defines record and query types; `TRACKER_PRODUCT.md` describes the local v1 behavior proposal.
- `src/test/` contains Vitest setup and typed test fixtures; colocated `*.test.tsx` and `*.test.ts` files exercise pages and service validation.

## Routes

| Route | Purpose |
|---|---|
| `/records` | Search, filter, sort, and page through records. Query parameters are saved in the URL. |
| `/records/new` | Create a record. |
| `/records/:id` | View a record and perform permitted workflow transitions. |
| `/records/:id/edit` | Edit changed fields only. |
| `/` | Redirect to the signed-in user's records. |
| Other paths | Show a not-found page. |

The app starts with a sign-in screen when the session has no valid token. It keeps the access token in `sessionStorage`, calls `/auth/me` to confirm the current database user and role, and returns to sign-in after an authenticated request receives 401. The owner is assigned by the API, so the create and edit forms do not send an owner field.

Search is debounced by 300 ms and replaces the current search history entry. Other filter and page changes use browser history. Leaving a page cancels its pending GET request; GET requests time out after five seconds and can be retried. Write requests are not automatically cancelled or retried.

## Day 4 features

- Separate routes, query-string state restoration, browser Back and Forward support, and safe pagination offsets.
- Cancellation, stale response guards, and five-second timeouts for page-loading GET requests.
- Typed load errors for invalid IDs, missing records, timeouts, and recoverable request failures.
- Runtime validation for record and paginated list responses, with a distinct error for malformed successful JSON.
- Main-content focus on route changes, an announced/busy results region, and accessible form/table controls.
- Vitest, jsdom, React Testing Library, jest-dom, and user-event coverage for routing, forms, list behavior, cancellation, and API response validation.

## Commands

Run from `frontend/`:

```sh
npm run dev
npm run build
npm run lint
npm test
npm run test:watch
```

## Verification results

Verified on 2026-12-23: `npm run build` passed, `npm run lint` passed, and `npm test` passed all 58 tests across six files. Both frontend TypeScript projects enable strict mode. Tests run in jsdom; no separate real-browser or screen-reader session was performed.

## Earlier frontend limitations

- The mock database is held in memory and resets when the page or development server reloads.
- Browser requests require the separately started backend and its local database configuration.
- Automated DOM tests run in jsdom and do not replace checks in real browsers or assistive technology.
- The product contract in `TRACKER_PRODUCT.md` is marked as a proposal; a separately deployed server was not tested.

## Day 5 lesson baseline (historical notes)

The following Day 5 text records the earlier lesson checkpoint. The current backend uses PostgreSQL and authentication as documented in the Day 7 and Day 8 sections below.

The Day 5 backend implements the local v1 record API with Python 3.12, FastAPI, Pydantic, and an in-memory store. The product contract is still a proposal, and the backend is not persistent.

### Setup and startup

From the repository root:

```sh
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
PORT=8000 python run.py
```

`PORT` is optional and defaults to `8000`. The runner binds to `127.0.0.1` and starts one worker because records live in process memory. Open Swagger UI at `http://127.0.0.1:8000/docs` or the OpenAPI document at `http://127.0.0.1:8000/openapi.json`.

### API operations

| Method and path | Purpose |
|---|---|
| `GET /health` | Liveness response: `{"status":"ok"}`. |
| `POST /records` | Create a record; the server assigns its ID, status, and timestamps. |
| `GET /records` | Filter, search, sort, and paginate records. |
| `GET /records/{id}` | Read one record. |
| `PATCH /records/{id}` | Update one or more editable fields. |
| `POST /records/{id}/transition` | Apply a legal workflow status transition. |

Errors use the documented `{ "error": { "code", "message", "details" } }` JSON envelope. Malformed JSON is 400, validation errors are 422, missing records are 404, illegal transitions are 409, unsupported methods are 405, and unexpected failures return a sanitized 500 response.

### Backend structure and decisions

- `app/main.py` creates the FastAPI app, registers the records router and exception handlers, and exposes health.
- `app/routers/records.py` defines the five record routes and their OpenAPI success and error models.
- `app/schemas.py` contains strict Pydantic request/response models, trimming and validation rules, and the OpenAPI-only PATCH schema adjustment. PATCH properties are optional in the schema but reject explicit null at runtime.
- `app/storage.py` owns the in-memory record store, filtering, sorting, paging, timestamps, partial updates, and locking.
- `app/workflow.py` contains the allowed status transitions. `app/errors.py` maps validation, HTTP, and unexpected exceptions to the shared envelope and logs unexpected errors server-side.
- `run.py` reads `PORT` and selects one worker.

Key implementation decisions:

1. A lock protects in-memory operations and ID allocation so concurrent creates do not overwrite records.
2. One worker is used because separate worker processes would each have a different in-memory store.
3. Pydantic models reject unknown fields and explicit null PATCH values; the generated PATCH schema is adjusted without changing runtime validation.
4. A shared exception layer standardizes error bodies while preserving applicable HTTP headers and keeping internal exception text out of responses.

### Day 5 verification

The seven official public examples passed. The prior HTTP regression run passed 132 assertions. Concurrent creation completed 100 of 100 requests with eight workers, assigned 100 distinct contiguous IDs (17–116), preserved the existing 16 records, and ended with 116 records. On an isolated server populated with 1,500 records, `GET /records?limit=100` returned total 1,500 and 100 items in 0.006914 seconds.

After the approved PATCH OpenAPI correction, targeted runtime checks passed: valid partial PATCH returned 200 and preserved omitted fields; explicit null, empty PATCH, and unknown fields each returned 422. Generated schema checks confirmed `minProperties: 1`, `additionalProperties: false`, four optional non-nullable fields, and no `default: null`. No temporary verification routes appear in OpenAPI.

Final backend quality checks passed with Python 3.12.10: strict mypy checked nine source files, Ruff lint passed, Ruff format check found nine formatted files, and `pip check` found no broken requirements.

| Scan | Actual result |
|---|---|
| pip-audit 2.10.1 | No known vulnerabilities found. |
| Bandit 1.9.4 | No findings; 620 lines scanned, all severity and confidence counts zero. |
| Radon 6.0.1 | 38 blocks; average cyclomatic complexity A (2.37). `RecordStore.list_records` was the highest at C (17); no refactor was made just to lower the score. |
| jscpd 4.3.0 | Seven Python files, zero clone blocks, 0% duplication. |

Known gaps: storage resets when the process restarts and is intentionally single-process; there is no database or authentication. `TRACKER_PRODUCT.md` is a local proposal, so compatibility with an independently deployed service is not confirmed. HTTP, schema, and in-memory checks were run; no real-browser or production deployment test is claimed.

### Day 6 backend tests and quality checks

From `backend/`, with the backend virtual environment active, run:

```sh
python -m pytest tests --collect-only -q
python -m pytest tests -v
python -m pytest tests --cov=app --cov-branch --cov-report=term-missing
python -m pytest tests --cov=app --cov-branch --cov-report=html
python -m ruff check app tests
python -m ruff format --check app tests
python -m mypy app tests
python -m pip check
pip-audit
```

The HTML coverage report is written to `backend/htmlcov/`. Coverage is descriptive; no official Day 6 threshold was found in the local repository. The current environment collected and passed all 76 tests. Coverage was 95.38% for statements (248 of 260) and 73.33% for branches (44 of 60); the combined report showed 91.25%.

After the test-only quality corrections, all 76 tests passed. Statement coverage remained 95.38% (248/260), branch coverage remained 73.33% (44/60), and combined coverage remained 91.25%. Ruff lint, Ruff format check, strict mypy, and `pip check` passed. Fresh pip-audit 2.10.1 runs against both the active environment and `requirements.txt` reported no known vulnerabilities.

Pytest emits a Starlette deprecation warning because the installed Starlette 1.11.2 `TestClient` uses HTTPX 0.29.0; the warning recommends `httpx2`. All 76 tests passed despite the warning. This phase did not change client dependencies. Coverage gaps include both `created_at` sort directions, several schema/error-handler fallback branches, missing-record PATCH/transition paths, and updating each editable field independently. These are candidate future tests, not new tests added in this phase. The installed `pip-audit` tool is only in the ignored development virtual environment; it was not added to project requirements.

## Day 7: PostgreSQL persistence baseline

The details immediately below include historical environment observations. The user later reported that PostgreSQL was configured with `tracker_app` and `tracker_test`, revision `20261227_02` was head, and 23 Day 7 PostgreSQL tests passed manually. Those reported results are not a verification of the Day 8 `20261227_03` migration.

The backend source now has a SQLAlchemy `Record` model, lazy engine/session setup through `DATABASE_URL`, Alembic migration configuration, session-based record storage, and FastAPI session dependency injection. The request API remains unchanged. `GET /health` does not use the database dependency.

Install pinned backend dependencies and configure `DATABASE_URL` privately in the process environment for the local application database. The repository does not contain database credentials. From `backend/`, the migration commands are:

```sh
python -m alembic upgrade head
python -m alembic current
python -m alembic check
```

The initial revision is `20261227_01` (`create records table`). Its PostgreSQL SQL was validated in Alembic offline mode, including all five named constraints and the identity column. It has **not** been applied to PostgreSQL because `DATABASE_URL` and `TEST_DATABASE_URL` are unavailable to the current process. A read-only inspection found a running `tracker-day7-db` container with named volume `tracker_day7_data`; its catalog contained `postgres` and preserved `tracker_dev`, but neither `tracker_app` nor `tracker_test`. No application database was created and no migration was applied. Do not run the application migration without verifying the configured target is the local development database.

The regular regression fixture uses in-memory SQLite and `Base.metadata.create_all()` only for isolated tests. PostgreSQL integration tests require `TEST_DATABASE_URL` to name local `tracker_test`; when it is absent, database-dependent tests skip. The current run collected 102 tests: 83 passed and 19 skipped; the PostgreSQL marker selection had one database-independent health test pass and 19 skip. All 82 non-PostgreSQL tests passed. Overall coverage, including the preserved but unintegrated Day 8 security module, was 76.65% statement (302/394), 58.33% branch (49/84), and 73.43% combined. Excluding `app/security.py`, Day 7 application coverage was 83.66% statement (302/361), 62.82% branch (49/78), and 79.95% combined. Ruff, Ruff format, strict mypy (22 files), pip check, and Bandit 1.9.4 passed; Bandit scanned 894 lines with no findings. `pip-audit` 2.10.1 found no known vulnerabilities in the environment or pinned requirements.

Known verification limits: `tracker_app` and `tracker_test` do not exist in the inspected container, and the two database URL variables are unavailable. Actual migration application, constraint introspection, PostgreSQL transactions/locking, sequence rollback behavior, server-process persistence, and PostgreSQL container-restart persistence remain unverified. The `TestClient` lifecycle test is not an actual server-process restart test. SQL `icontains` uses database lowercase/collation behavior and does not guarantee Python `casefold()` equivalence for every Unicode character. Database text sorting follows database collation, which may differ from Python string ordering. Pydantic strips Unicode whitespace, while the SQL `trim()` constraints trim ordinary spaces; direct SQL writes may therefore not match API trimming semantics. PostgreSQL DataError and constraint mappings are implemented, but could not be exercised against PostgreSQL here.

## Day 8: authentication, authorization and application security

### Backend configuration and startup

Python 3.12 is required. Keep these variables in a private shell environment or ignored local configuration. `backend/.env.example` contains safe placeholders and is not automatically loaded:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection used by the application and migrations. |
| `JWT_SECRET` | Private HS256 signing key; the API refuses to start if it is missing. |
| `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD` | Initial admin identity, created only when no admin exists. |
| `ALLOWED_ORIGINS` | Comma-separated browser origins; whitespace and empty entries are ignored and `*` is rejected. |
| `PORT` | Optional API port; defaults to 8000. |

Install and start from `backend/`:

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m alembic upgrade head
python run.py
```

Set private environment variables before starting. Verify `DATABASE_URL` targets the intended local development database before applying migrations. Alembic head for this work is `20261227_03`; its migration adds nullable `records.owner_user_id` and preserves historical rows as unassigned. Do not run PostgreSQL tests against `tracker_app`; the integration fixture accepts only loopback `tracker_test`.

The Vite development proxy maps `/api` to `http://127.0.0.1:8000`. Copy `frontend/.env.example` to the ignored `frontend/.env` and start the frontend with `npm run dev` from `frontend/`.

### Endpoints and permissions

| Method and path | Access |
|---|---|
| `GET /health` | Public liveness check. |
| `POST /auth/register` | Public; a new account always has requester role. |
| `POST /auth/login` | Public; returns a 900-second bearer token. |
| `GET /auth/me` | Authenticated; returns the current database identity and role. |
| `GET /records` | Authenticated; requesters see their own records; reviewer/admin see all. |
| `POST /records` | Requester only; creates a record owned by the signed-in user. |
| `GET /records/{id}` | Owner, reviewer, or admin according to role rules. |
| `PATCH /records/{id}` | Owner or admin; owner and status are not editable. |
| `POST /records/{id}/transition` | Requester can submit own new records; reviewer can approve/reject in-review records; admin can make any legal transition. |
| `POST /users/{id}/role` | Admin only. Existing JWTs use the latest database role. |

The role-change endpoint has no self-demotion or last-administrator guard because the local product proposal does not define those policies. Requester-only record creation is the approved provisional interpretation until the assignment confirms whether admins may create. The session UI hides actions disallowed for a role; the API remains the enforcement boundary.

### Architecture and security decisions

- `app/dependencies.py` validates the bearer JWT and loads the current `User` from PostgreSQL, so role changes affect existing tokens and deleted users cannot keep access.
- `app/authorization.py` centralizes visibility and action checks. `app/storage.py` applies requester ownership before listing totals and uses `SELECT FOR UPDATE` for updates and transitions.
- `app/routers/users.py` changes roles under a row lock. Startup admin seeding uses a PostgreSQL advisory transaction lock, does not reset an existing admin password, and refuses to promote a conflicting requester.
- Records link to users through nullable `owner_user_id`, not displayed owner text. Historical rows remain null and are hidden from requesters, avoiding disclosure when a new user has the same displayed name.
- Login attempts use a lock-protected in-process sliding window keyed by case-folded username and the socket client address. First five failures return 401; the sixth within 60 seconds returns 429 with positive `Retry-After`.
- SQLAlchemy expressions bind request values; sort columns use an allowlist and search escapes SQL `%` and `_`. React renders title and description as text.
- The frontend stores bearer tokens in `sessionStorage`, sends them in `Authorization`, gets the role from `/auth/me`, and returns to sign-in after a protected request receives 401. `sessionStorage` is readable by JavaScript if an XSS bug is introduced.
- Errors keep the shared JSON envelope and do not expose SQL diagnostics, credentials, stack traces, or tokens. CORS uses an origin allowlist and is not treated as authorization.

### Verification actually run for this Day 8 change

The final backend run collected 158 tests and passed all 158 with no failures or skips. This included 22 PostgreSQL integration tests against the loopback `tracker_test` database and one database-independent health test. Statement coverage was 90.14% (631/700), branch coverage was 74.32% (110/148), and combined coverage was 87.38%. Excluding the preserved Day 8 `app/security.py` module, application coverage was 89.96% statements (600/667), 74.65% branches (106/142), and 87.27% combined. Ruff lint, Ruff format check, strict mypy over `app migrations tests run.py`, and `python -m pip check` passed. Bandit scanned 1,490 lines with no findings. `pip-audit` found no known vulnerabilities in the installed environment or requirements; the requirements scan used `--no-deps` and reported its advisory that fully hashed pins are preferred.

Frontend verification passed: `npm test` ran 64 tests across nine files; `npm run lint`, `npm run build` (including TypeScript build checking), and `npm audit --audit-level=low` passed. The audit found zero vulnerabilities. These jsdom tests are not a real-browser or deployed API session test. The backend suite emitted the known Starlette warning about HTTPX-backed `TestClient` and its recommendation to use `httpx2`; dependencies were not changed.

Read-only Alembic checks confirmed that both `tracker_app` and `tracker_test` are at revision `20261227_03` and report no schema drift. PostgreSQL integration tests ran only against `tracker_test`; the test runner cleared `DATABASE_URL`, and the fixture rejects any target other than loopback `tracker_test`. They covered migration/schema, persistence across sessions, rollback, database constraints, concurrent transitions, wildcard search, sorting, pagination, auth/ownership, and health behavior. The existing TestClient lifecycle persistence test passed. An actual FastAPI server-process restart and PostgreSQL container restart were not run; the prior temporary process-restart verification was rejected by the user, and the running app/container were left alone.

Known limitations: the in-memory rate limiter is per process and resets on restart; it is not shared across multiple app instances. Admin creation remains requester-only by approved interpretation. No registration or role-management screen was added; those endpoints are available to API clients. The assignment/product contract does not specify self-demotion or preservation of a final admin. Full Unicode case-insensitive matching and database collation parity remain dependent on PostgreSQL collation behavior. No real-browser/deployed-service test or PostgreSQL container restart test is claimed.


## Day 9 — Docker and CI/CD

The application runs using three Docker services:
- web: React and Nginx
- api: FastAPI
- db: PostgreSQL

### Run the application

1. Copy `.env.example` to `.env`.
2. Replace placeholder secrets with secure random values.
3. Run `docker compose up --build -d`.
4. Open http://localhost:8080.

Alembic migrations run automatically before FastAPI starts.

### Health checks

- HTTP 200: API and database available.
- HTTP 503: Database unavailable.

### Persistence

PostgreSQL data is stored in a named Docker volume.
Use `docker compose down` to stop the application.
Avoid `docker compose down -v` because it deletes stored data.

### Continuous Integration

GitHub Actions checks backend tests, PostgreSQL integration
tests, frontend tests, linting, type checking and Docker builds.

### Verification

- Backend and frontend Docker builds: Passed.
- Docker Compose startup: Passed.
- Database health and failure responses: Passed.
- Compose shutdown and restart: Passed.
