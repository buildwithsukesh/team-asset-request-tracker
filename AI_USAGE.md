# AI usage

## Tools used

Codex reviewed the Day 3 frontend, the local `TRACKER_PRODUCT.md` contract, and the existing form, API client, mock API, validation utility, types, and app integration. It reconciled the listing and workflow API with the local contract, performed API and validation runtime checks through Vite SSR, and ran build, lint, and strict TypeScript checks. Browser-based UI checks were not available in this workspace.

## Substantial generated areas

- `frontend/src/services/apiError.ts`: added the typed `ApiError` class with HTTP status and form field errors.
- `frontend/src/services/recordsApi.ts`: added safe parsing for failed HTTP response bodies while retaining the existing GET, POST, and PATCH operations.
- `frontend/src/components/RecordForm.tsx`: connected server validation errors to form fields, added save-state protection and post-save focus, and retained form values after failures.
- `frontend/src/services/mockApi.ts`: added optional save-only 422 and 500 failure simulation.
- `frontend/.env.example`: documented the temporary mock error setting.
- `frontend/src/types/record.ts` and `frontend/src/components/RecordFilters.tsx`: aligned sort options and list query types with the product contract.

## Suggestions rejected

None.

## Bugs found in generated output

The API client previously threw plain `Error` values for non-success responses, discarding response status and validation fields. The form treated all save failures alike, so it could not display server field errors. The form already had client-side category validation and its category wrapper was closed; those behaviors were retained while server validation was added.

## How I verified the output

Ran `npm run build` and `npm run lint` in `frontend`; both passed. Reviewed the error handling against the existing mock API's 422 `{ "errors": { "field": "message" } }` response and its `{ "message": "..." }` general error shape. The temporary 500 response uses the same message shape. I did not run a browser-based manual test of the failure modes.

## Error response contract

The previous local mock used an `errors` object. `TRACKER_PRODUCT.md` now provides the applicable v1 proposal, so the client and mock use its standard `{ "error": { "code", "message", "details" } }` shape. The API client handles malformed or non-JSON error bodies by creating an `ApiError` with the HTTP status and a fallback message. The deliberate `VITE_MOCK_SAVE_ERROR` and `VITE_MOCK_MOVE_CONFLICT` settings remain available for error-state testing and default to `none` and `false`.

## Day 3 Lesson 8.3 assistance

Codex implemented workflow status updates in `frontend/src/services/mockApi.ts`, `frontend/src/services/recordsApi.ts`, `frontend/src/App.tsx`, and `frontend/src/components/RecordDetail.tsx`. The mock route validates its ID and `{ status }` body, returns 404 for missing records, 422 for invalid input, and 409 for disallowed transitions. Successful updates set `updated_at` and return the updated record. The UI uses the existing `getAllowedTransitions()` and `canTransition()` helpers, blocks repeated requests with a React ref, disables detail actions while waiting, and retrieves the latest record after a conflict.

The transition table in `frontend/src/utils/workflow.ts` and `TRACKER_PRODUCT.md` specify permitted state changes. The product contract specifies `POST /records/{id}/transition` with `{ "status": "..." }`; the implementation was aligned to that route during QA. Any backend not implementing the local v1 proposal remains unverified.

Verification run: `npm run build` and `npm run lint`. Runtime checks passed all four permitted transitions, `updated_at` changes, terminal transition checks, invalid transition returning 409, invalid input returning 422, and missing record returning 404. Duplicate UI request prevention was reviewed in `App.tsx` through the synchronous `useRef` lock and disabled buttons; it was not exercised with a browser automation test.

## Day 3 Lesson 8.4 assistance

Added `VITE_MOCK_MOVE_CONFLICT` to `frontend/.env` and `.env.example`. `frontend/src/services/mockApi.ts` reads only the literal value `true` as enabled, making an absent variable or `false` preserve normal workflow behavior. For a legal requested transition, simulation uses the existing workflow helper to persist a legal external transition before returning HTTP 409. Invalid transitions are checked separately and do not mutate the record.

The workflow request follows the contract route `POST /records/:id/transition` with `{ "status": "..." }`. Runtime checks verified simulated 409 plus a subsequent `getRecord()` returning the externally updated status, a genuine invalid transition returning 409 without a status change, and a normal legal transition with simulation disabled. `.env` was reset to `VITE_MOCK_MOVE_CONFLICT=false` after testing.

## Day 3 Lesson 8.5 assistance

Updated `frontend/src/index.css` and `frontend/src/App.css` with fluid root/main widths, a mobile single-column filter layout, full-width form controls, a horizontally scrollable table container, and visible `:focus-visible` outlines. Updated `RecordTable.tsx` with a named, keyboard-focusable scroll region while preserving the table, `thead`, `tbody`, and `scope="col"` headers. Updated `RecordFilters.tsx` with grouped label/control pairs and runtime type guards for select values. Updated `RecordForm.tsx` with field wrappers, announced validation errors and a save status. Added the app main layout class in `App.tsx` and a layout class in `RecordDetail.tsx`; the app's exclusive view branches each render one primary heading.

Verification run: `npm run build` and `npm run lint` passed. Reviewed that labels match control IDs, invalid fields use `aria-invalid` and `aria-describedby`, errors use `role="alert"`, status messages use `role="status"`, and native controls plus the table region participate in keyboard tab navigation. No browser-based 360px screenshot or automated accessibility scan was available, so viewport and keyboard checks were reviewed from responsive CSS and semantic markup rather than an interactive browser.

## Day 3 end-to-end QA assistance

Compared the frontend to the local `TRACKER_PRODUCT.md` v1 proposal. Updated the listing contract to use `limit`/`offset`, `{ items, total, limit, offset }`, case-insensitive search across title and description, and the six documented sorts. Kept the app's requested page size at 10. Updated the transition route to `/records/{id}/transition`, made description optional with an empty default, and used the contract's nested error shape and validation issue codes. This document is a proposal; compatibility with a separately deployed API is not verified.

Runtime checks through Vite SSR passed listing, paging totals and page boundaries, all six sorts, title/description search, status/category filters, empty results, individual GET, POST defaults/IDs/timestamps/trimming, PATCH behavior, malformed request JSON, empty PATCH validation, form validation cases, mock 422 and 500 save failures, simulated 409 latest-record retrieval, genuine invalid transitions, and all legal workflow transitions. `.env` mock failure flags were reset to `VITE_MOCK_SAVE_ERROR=none` and `VITE_MOCK_MOVE_CONFLICT=false`. `npm run build`, `npm run lint`, and `npx tsc -p tsconfig.app.json --strict --noEmit` passed. Vite emitted a sandbox WebSocket bind warning during SSR checks, but those scripts completed successfully.

No browser automation package or browser executable was available for the earlier Day 3 QA. Interactive UI behavior (including visual viewport overflow at 360px/768px/1440px) was not claimed as runtime tested then; the relevant React markup and CSS were inspected. The root README and frontend README were template-level documentation at that point and are addressed in the Day 4 documentation below.

## Day 4 Lessons 9-15 assistance

Codex inspected the local Day 4 page/router work and product proposal before editing. The list, detail, and edit GET effects now receive an `AbortSignal`, abort on cleanup, and show a retryable error after five seconds. Search retains a separate 300 ms debounce and query changes cancel the prior request. `recordsApi.ts` forwards signals and throws `InvalidResponseError` for malformed successful JSON or invalid record/list data. A typed `LoadError` distinguishes invalid IDs, missing records, timeouts, and recoverable failures. Unknown routes render `NotFoundPage`; route changes focus `<main>`, and list results announce `aria-busy` while loading.

The requested test stack was installed: Vitest, jsdom, React Testing Library, jest-dom, and user-event. Tests cover list query restoration, pagination, empty/error/retry states, debounce, cancellation/timeout, forms and duplicate submissions, API response validation, record detail workflow/conflict, edit retry/partial patch, not-found routes, history navigation, and route focus. The deliberate `VITE_MOCK_SAVE_ERROR` and `VITE_MOCK_MOVE_CONFLICT` switches were retained for error-state testing and reset to `none` and `false` after verification.

Final verification passed: `npm run build`, `npm run lint`, `npm test` (58 tests across six files), and `npx tsc -p tsconfig.app.json --strict --noEmit`. The Day 4 review also set `strict: true` in the app and Vite config TypeScript projects. DOM tests use jsdom; they do not verify a real browser or screen reader. The product contract remains a local proposal and external backend compatibility is unverified.

## Day 5 Phase 2 assistance

Inspected the existing `backend/` Phase 1 app, dependency pins, Python 3.12 virtual environment, root ignore rules, `BOOTCAMP.md`, and `TRACKER_PRODUCT.md`. Preserved the `/health` endpoint and completed the Phase 2 Pydantic schemas, pure workflow transition map, and lock-protected in-memory store. PATCH JSON Schema uses `SkipJsonSchema[None]` so fields are optional in documentation without advertising `null` as valid; runtime validators reject explicit null. Query models reject extra fields, PATCH updates use `model_fields_set` to distinguish supplied fields from omissions, and `run.py` explicitly selects one worker for in-memory storage. No record routes, database, or Git operations were added.

Verified health response behavior and ran 50 independent checks for validation, trimming, enum and query constraints, all six sorting choices, filtering, pagination, partial updates, timestamps, legal and illegal transitions, and 100 concurrent creates. `ruff format`, `ruff check`, and strict `mypy` passed. Verification used the existing `.venv`; its files and Python caches remain ignored. The v1 product contract is a local proposal, and no HTTP record endpoints exist yet to exercise the schemas through FastAPI.

## Day 5 Phases 3–4 assistance

Inspected the existing schemas, storage, workflow, application entry point, runner, dependencies, and product contract before adding routes. Preserved the Phase 2 storage methods and added the five `/records` operations. Added typed standard error models and handlers for validation, HTTP, and unexpected exceptions; malformed JSON maps to 400, and response messages do not include internal exception text. Added `minProperties: 1` to PATCH JSON Schema while preserving `SkipJsonSchema`, runtime null rejection, and extra-field rejection. Documented the JSON error envelope for each operation in OpenAPI.

Verification used the Python 3.12 virtual environment: Ruff format/check and strict mypy passed across nine source files. A local HTTP run passed 87 HTTP/OpenAPI assertions, including health, create/list/filter/page/detail/PATCH/workflow, missing and invalid IDs, unknown paths, unsupported methods and `Allow`, malformed JSON, field-level validation details, standard error envelopes, and 24 concurrent creates. A separate temporary in-memory route confirmed sanitized 500 responses; no verification route or script was retained in the repository. No dependencies were added, and no commit or push was made.

## Day 5 final acceptance and documentation assistance

The user independently reported running `pip check`, Ruff lint, Ruff formatting, and pip-audit 2.10.1; the user-reported audit result was no known vulnerabilities. Codex separately inspected the current backend and product proposal, reran the seven public examples, and reused the existing 132-assertion regression, 100-request concurrency, and 1,500-record performance results. The seven examples returned their expected status codes and error envelopes. Concurrency used eight workers and produced 100 unique contiguous IDs (17–116); the isolated listing request returned 100 of 1,500 records in 0.006914 seconds.

The user explicitly approved correcting the generated PATCH schema. Codex added `patch_json_schema` in `backend/app/schemas.py` to preserve `minProperties: 1` while removing misleading `default: null` metadata. The callback uses Pydantic's `JsonDict` type because the requested `dict[str, object]` annotation failed strict mypy against Pydantic's callback signature; this typing-only adjustment preserves the approved schema behavior. Runtime validators, `SkipJsonSchema` fields, and storage behavior were unchanged. Generated OpenAPI was checked for four optional non-nullable properties, `additionalProperties: false`, no field defaults, and no test-only paths. Runtime ASGI checks confirmed valid partial PATCH returns 200 with omitted values preserved, while explicit null, empty PATCH, and unknown fields each return 422.

Final checks performed by Codex passed: Python 3.12.10; strict mypy across nine files; Ruff lint; Ruff format check; and pip check. A fresh direct handler check confirmed HTTP 400 maps to the standard `invalid_json` envelope and unexpected exceptions are logged while their text is not returned in the 500 body. Codex's temporary-tool scans reported: pip-audit 2.10.1, no known vulnerabilities; Bandit 1.9.4, zero findings across 620 lines; Radon 6.0.1, 38 blocks and average complexity A (2.37); jscpd 4.3.0, seven files with zero clone blocks. Audit tools were installed only in a temporary environment, not in project requirements.

The root README was updated with backend setup, API routes, architecture, design decisions, actual verification results, scans, and known limits. No optional no-AI coding practice was performed or claimed. No frontend files were intentionally changed. The product file remains a proposal; the in-memory API has no persistence or authentication and was not tested against a production service.

## Day 6 Phase 4 testing and coverage assistance

Codex inspected the active `test/day6-api` branch and preserved the existing backend production code and test assertions. Before the requested test-only quality corrections, Codex collected and ran the suite: 76 tests collected and 76 passed. Both terminal and HTML branch-coverage commands passed. The report measured 248/260 statements covered (95.38%), 44/60 branches covered (73.33%), and 91.25% combined coverage. The HTML report was generated under `backend/htmlcov/`.

At the user’s direction, Codex fixed the test import order, formatted the test files, and changed the mocked store lookup in `test_debugging.py` to use a variable attribute name with `getattr`. No production code, fixture behavior, or assertion was changed. After these corrections the suite passed 76/76, with 95.38% statement, 73.33% branch, and 91.25% combined coverage. Ruff lint, Ruff format check, strict mypy, and pip check passed.

The existing Starlette warning was investigated without changing dependencies. Installed versions are FastAPI 0.168.4, Starlette 1.11.2, and HTTPX 0.29.0; `httpx2` is absent. Starlette warns that its HTTPX TestClient integration is deprecated and recommends `httpx2`, but the current TestClient run succeeds. This compatibility warning remains for a later dependency review. `pip-audit` 2.10.1 was installed only in the ignored `.venv`, not project requirements. Fresh scans of both the active environment and pinned `requirements.txt` returned “No known vulnerabilities found.”

Codex added `backend/.gitignore` entries for pytest cache, coverage data and HTML, mypy cache, and Ruff cache, and updated the root README with test commands and actual results. No official Day 6 coverage threshold was found in the local repository. Candidate additional tests are documented rather than implemented: timestamp sort directions, handler fallbacks and less-used HTTP mappings, missing-record PATCH/transition, and isolated updates of every editable field. No separate manual human verification was reported; all results here came from the recorded automated commands. No files were staged, committed, or pushed.

## Day 7 database implementation assistance

The user supplied the database-backed architecture and storage implementation. Codex preserved the existing Day 8 `security.py` and auth dependencies, added pinned SQLAlchemy 2.1.10, Alembic 1.20.1, `psycopg[binary]` 3.3.11, and their resolved required Mako/MarkupSafe pins, then converted record storage and route construction to request-scoped SQLAlchemy sessions. The Day 6 fixture now creates only an isolated in-memory SQLite schema and overrides `get_session`. Existing tests were retained; the debugging monkeypatch targets the `RecordStore` class.

Codex added the initial Alembic revision `20261227_01` from the requested model definition. Since `DATABASE_URL` is not configured, it was not possible to autogenerate against or apply to PostgreSQL. Alembic offline SQL generation was run with a placeholder local PostgreSQL URL and verified the records table, identity, and five named constraints without emitting a drop statement. `TEST_DATABASE_URL` is also absent. With approved Docker inspection, a running PostgreSQL 18 container and attached `tracker_day7_data` volume were found; a read-only catalog query showed `postgres` and the preserved `tracker_dev`, but not `tracker_app` or `tracker_test`. No app/test database was created and no app migration was applied. PostgreSQL tests are guarded to refuse any target other than local `tracker_test` and to reject unrelated tables before migration.

The offline suite collected 102 cases; the non-PostgreSQL selection passed 82/82, and the PostgreSQL-marked selection had one independent health check pass and 19 skipped for missing `TEST_DATABASE_URL`. The full run reported 83 passed and 19 skipped. Overall coverage was 76.65% statement (302/394), 58.33% branch (49/84), and 73.43% combined. Excluding unintegrated Day 8 `app/security.py`, Day 7 application coverage was 83.66% statement (302/361), 62.82% branch (49/78), and 79.95% combined. Ruff and format checks passed, strict mypy passed for 22 files, and pip check passed. Bandit 1.9.4 scanned 894 lines with no findings. pip-audit 2.10.1 found no known vulnerabilities for both the installed environment and requirements. An additional SQLite test verified database exception responses are sanitized. Neither migration application nor PostgreSQL constraints, row locks, rollbacks, sequence semantics, actual server-process restart, or PostgreSQL container restart was tested; the engine reconnect and TestClient lifecycle checks were skipped because the dedicated DB URL was unavailable, and they are not substitutes for those restart checks. Unicode full casefold parity and PostgreSQL collation remain unverified; SQL `lower`/`icontains` is not guaranteed to match Python `casefold` for all Unicode. No commit or push occurred.

## Day 8 Phases 3–5 assistance

The user supplied the Day 8 assignment prompt and approved three ambiguities before changes: add nullable `records.owner_user_id` without backfilling legacy rows; permit only requesters to create records until admin-create policy is confirmed; and return 401 for the first five failed logins, then 429 for the sixth attempt inside the one-minute window. During final verification, local ignored environment configuration was read programmatically to validate database targets and supply the isolated test URL; credential values were not printed, committed, or changed. The worktree was already on `feat/day7-day8-phase2`; no branch changes, staging, commits, or pushes were performed before the authorized final staging step.

Backend authorization and migration work added `backend/app/authorization.py`, `backend/app/rate_limit.py`, `backend/app/routers/users.py`, and Alembic revision `20261227_03`. Existing Day 7 storage now assigns `owner_user_id` on create and scopes requester reads before totals, sorting, and paging. `SELECT FOR UPDATE` and role checks protect updates and transitions. All record endpoints require the current-user dependency. Role changes are row locked, and subsequent API calls resolve the user's current database role. Startup admin seeding is idempotent under a PostgreSQL advisory lock and does not promote a username-conflicting requester or reset an existing admin password.

Application security work configures strict `ALLOWED_ORIGINS` CORS and exposes authentication and retry headers. Login uses the existing Argon2id/PyJWT services and adds a bounded, thread-safe, monotonic in-process sliding-window limiter. The username key is case-folded and socket client address is used; forwarded headers are not trusted. SQLAlchemy query values remain bound, sort fields are allowlisted, and wildcard search remains literal. Standard API error envelopes remain in place. The local ownership migration leaves old rows null; those records are hidden from requesters rather than matched by displayed username.

The frontend now has a session auth context, login screen, API client that attaches bearer tokens, `/auth/me` session restoration, logout, 401 session expiration handling, and role-specific record controls. Tokens are kept in `sessionStorage`. Owner was removed from create/edit form input because the server now assigns it. Vite proxies `/api` to the local FastAPI port. Existing mock API code remains a test double; normal UI requests use the backend fetch client. JSX text rendering continues to render record content as text. No registration or role-management screen was added; the assigned API operations remain available.

Final verification by Codex: all 158 backend tests passed with zero failed and zero skipped. The run included 22 PostgreSQL integration tests against the verified loopback `tracker_test` database and one database-independent PostgreSQL health test. Coverage was 90.14% statements (631/700), 74.32% branches (110/148), and 87.38% combined. Excluding `app/security.py`, coverage was 89.96% statements (600/667), 74.65% branches (106/142), and 87.27% combined. Ruff check, Ruff format check, strict mypy over `app migrations tests run.py`, and `pip check` passed. Bandit scanned 1,490 lines with no findings. `pip-audit` reported no known vulnerabilities for both the active environment and requirements; the requirements invocation used `--no-deps`, which emitted the tool's advisory to prefer fully hashed pins.

Final PostgreSQL checks confirmed `tracker_app` and `tracker_test` are both at Alembic revision `20261227_03`, and `alembic check` reported no new upgrade operations on either database. Tests were configured with the validated `TEST_DATABASE_URL`; the runner cleared `DATABASE_URL`, and the PostgreSQL fixture accepts only loopback `tracker_test`. No migration was generated or reapplied. The PostgreSQL test suite verified schema, constraints, persistence across sessions, transaction rollback, identity behavior, concurrent transitions, sorting, wildcard search, pagination, auth/ownership and the TestClient lifecycle restart. An actual FastAPI server-process restart and PostgreSQL container restart were not performed; a temporary process-restart check had previously been rejected by the user, and existing app/database processes were left untouched. No real-browser/deployed backend run was performed. The in-memory login limiter is process-local; no Redis or distributed counter was introduced. Admin-create policy remains requester-only by approval, and self-demotion/last-admin policy remains unspecified.

Frontend verification passed: `npm test -- --run` passed 64 tests across nine files, `npm run lint` passed, and `npm run build` passed (including TypeScript build checking). `npm audit --audit-level=low` found zero vulnerabilities. The backend suite emitted the existing Starlette deprecation warning about HTTPX-backed `TestClient`; dependencies were not changed. During final verification the sandbox first blocked loopback PostgreSQL access; the same suite was then run with approved local network access and all tests passed. No application production database was used by the test runner.

The final error handler logs only the unexpected exception type and generic event, without stack traces or exception text in ordinary application logs or responses. The debugging regression test checks both response and captured logs. README.md contains the Day 8 setup, authorization, security decisions, final results and limitations. No environment files, actual secrets, dependency upgrades, or generated coverage files were added to Git. No changes were staged, committed, pushed, or merged as part of verification until the final reviewed staging step.


## Day 9 — December 27, 2026

Used ChatGPT to understand and implement Dockerfiles,
Docker Compose, Nginx routing, database health checks,
pytest updates and GitHub Actions CI.

Manually executed Docker builds, container startup,
database failure checks and container restart verification.

