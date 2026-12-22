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

The previous local mock used an `errors` object. `TRACKER_PRODUCT.md` now provides the applicable v1 proposal, so the client and mock use its standard `{ "error": { "code", "message", "details" } }` shape. The API client handles malformed or non-JSON error bodies by creating an `ApiError` with the HTTP status and a fallback message. The temporary `VITE_MOCK_SAVE_ERROR` option accepts `none`, `422`, or `500` and applies to POST and PATCH saves only.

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

No browser automation package or browser executable was available. Interactive UI behavior (including visual viewport overflow at 360px/768px/1440px, focus movement, and actual duplicate clicks) is therefore not claimed as runtime tested; the relevant React markup and CSS were inspected. The root README and frontend README remain template-level documentation, and the repository has no `.nvmrc`; these are documentation/environment gaps, not changes made in this QA task.
