# AI usage

## Tools used

Codex reviewed the form, API client, mock API, validation utility, types, and app integration; implemented typed API error handling and mock save failures; and ran the frontend build and lint checks.

## Substantial generated areas

- `frontend/src/services/apiError.ts`: added the typed `ApiError` class with HTTP status and form field errors.
- `frontend/src/services/recordsApi.ts`: added safe parsing for failed HTTP response bodies while retaining the existing GET, POST, and PATCH operations.
- `frontend/src/components/RecordForm.tsx`: connected server validation errors to form fields, added save-state protection and post-save focus, and retained form values after failures.
- `frontend/src/services/mockApi.ts`: added optional save-only 422 and 500 failure simulation.
- `frontend/.env.example`: documented the temporary mock error setting.

## Suggestions rejected

None.

## Bugs found in generated output

The API client previously threw plain `Error` values for non-success responses, discarding response status and validation fields. The form treated all save failures alike, so it could not display server field errors. The form already had client-side category validation and its category wrapper was closed; those behaviors were retained while server validation was added.

## How I verified the output

Ran `npm run build` and `npm run lint` in `frontend`; both passed. Reviewed the error handling against the existing mock API's 422 `{ "errors": { "field": "message" } }` response and its `{ "message": "..." }` general error shape. The temporary 500 response uses the same message shape. I did not run a browser-based manual test of the failure modes.

## Error response contract

The local mock API provides the contract used here: 422 validation responses contain an `errors` object whose known form fields (`title`, `description`, `owner`, `category`) map to strings. Other failures may contain a string `message`. The API client also handles malformed or non-JSON error bodies by creating an `ApiError` with the HTTP status and a fallback message. The temporary `VITE_MOCK_SAVE_ERROR` option accepts `none`, `422`, or `500` and applies to POST and PATCH saves only.

## Day 3 Lesson 8.3 assistance

Codex implemented workflow status updates in `frontend/src/services/mockApi.ts`, `frontend/src/services/recordsApi.ts`, `frontend/src/App.tsx`, and `frontend/src/components/RecordDetail.tsx`. The mock route validates its ID and `{ status }` body, returns 404 for missing records, 422 for invalid input, and 409 with `{ "message": "That change is no longer allowed." }` for disallowed transitions. Successful updates set `updated_at` and return the updated record. The UI uses the existing `getAllowedTransitions()` and `canTransition()` helpers, blocks repeated requests with a React ref, disables detail actions while waiting, and retrieves the latest record after a conflict.

The transition table in `frontend/src/utils/workflow.ts` is the available product contract for permitted state changes. No existing endpoint contract specified a workflow route or request shape, so `POST /records/:id/move` with `{ "status": "..." }` is a documented provisional assumption. Response formats for this route follow the existing mock API conventions.

Verification run: `npm run build` and `npm run lint`. A temporary Node/Vite runtime check passed all four permitted transitions, `updated_at` changes, terminal transition checks, a stale repeated transition returning 409, invalid status returning 422, and a missing record returning 404. Duplicate UI request prevention was reviewed in `App.tsx` through the synchronous `useRef` lock and disabled buttons; it was not exercised with a browser automation test.

## Day 3 Lesson 8.4 assistance

Added `VITE_MOCK_MOVE_CONFLICT` to `frontend/.env` and `.env.example`. `frontend/src/services/mockApi.ts` reads only the literal value `true` as enabled, making an absent variable or `false` preserve normal workflow behavior. For a legal requested transition, simulation uses the existing workflow helper to persist a legal external transition before returning HTTP 409. Invalid transitions are checked separately and do not mutate the record.

The workflow endpoint assumption from Lesson 8.3 remains provisional: `POST /records/:id/move` with `{ "status": "..." }`. Runtime checks verified simulated 409 plus a subsequent `getRecord()` returning the externally updated status, a genuine invalid transition returning 409 without a status change, and a normal legal transition with simulation disabled. `.env` was reset to `VITE_MOCK_MOVE_CONFLICT=false` after testing. Build and lint were run after these changes.

## Day 3 Lesson 8.5 assistance

Updated `frontend/src/index.css` and `frontend/src/App.css` with fluid root/main widths, a mobile single-column filter layout, full-width form controls, a horizontally scrollable table container, and visible `:focus-visible` outlines. Updated `RecordTable.tsx` with a named, keyboard-focusable scroll region while preserving the table, `thead`, `tbody`, and `scope="col"` headers. Updated `RecordFilters.tsx` with grouped label/control pairs and runtime type guards for select values. Updated `RecordForm.tsx` with field wrappers, announced validation errors and a save status. Added the app main layout class in `App.tsx` and a layout class in `RecordDetail.tsx`; the app's exclusive view branches each render one primary heading.

Verification run: `npm run build` and `npm run lint` passed. Reviewed that labels match control IDs, invalid fields use `aria-invalid` and `aria-describedby`, errors use `role="alert"`, status messages use `role="status"`, and native controls plus the table region participate in keyboard tab navigation. No browser-based 360px screenshot or automated accessibility scan was available, so viewport and keyboard checks were reviewed from responsive CSS and semantic markup rather than an interactive browser.
