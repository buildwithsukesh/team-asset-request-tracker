# Day 3 QA Test Report

## Scope and method

Reviewed the implementation and local `TRACKER_PRODUCT.md` v1 proposal before making corrections. Ran frontend build, lint, and a strict TypeScript check. Exercised mock API behavior and form validation using temporary Node scripts with Vite SSR. Reviewed React and CSS source for accessibility, responsive styles, and duplicate-request handling.

No browser automation dependency or browser executable was available, so interactive UI, actual viewport rendering, and keyboard interaction checks are explicitly marked **NOT TESTED**. Vite SSR printed a WebSocket bind `EPERM` warning in the sandbox; the API scripts completed with exit code 0 when their assertions passed.

## Results

| Test ID | Feature | Test Scenario | Expected Result | Actual Result | PASS/FAIL/NOT TESTED |
|---|---|---|---|---|---|
| D3-01 | Build | Run `npm run build` in `frontend` | TypeScript and production build succeed | Passed; Vite built 29 modules | PASS |
| D3-02 | Code quality | Run `npm run lint` | No lint errors | Passed with exit code 0 | PASS |
| D3-03 | TypeScript | Run `npx tsc -p tsconfig.app.json --strict --noEmit` | Strict check succeeds | Passed with exit code 0 | PASS |
| D3-04 | Static code quality | Inspect imports, unused variables, hooks, `any`, and assertions | No incorrect imports, unused values, hook violations, `any`, or unsafe casts | Build/lint/strict check passed; source search and review found no `any` or unsafe type assertions in the changed flows | PASS |
| D3-05 | Record listing | GET list and inspect page response | Return records and true total | Runtime check returned records and total | PASS |
| D3-06 | Heading | Inspect list view heading and subtitle | Show “Records” and “Team Asset & Request Tracker” | Both are rendered by `Header` in the list branch | PASS |
| D3-07 | Table | Inspect table headings, rows, and record details action | Semantic table with expected columns and detail navigation | Table has Title, Owner, Category, Status, Updated; title buttons invoke record selection | PASS |
| D3-08 | Search | Search mixed-case text in titles and descriptions | Case-insensitive substring matching on both fields | Runtime checks passed for title and description matches | PASS |
| D3-09 | Filters | Apply status, category, and combined filters | Conditions combine and match the selected values | Runtime checks passed for status/category and combined filters | PASS |
| D3-10 | Sorting | Exercise all six documented sort values | Correct ascending/descending order for ID, created date, and title | Runtime ordering assertions passed for all six | PASS |
| D3-11 | Pagination | Request 10 records per page and inspect totals | Return 10 per full page and API total independent of page length | Runtime checks passed for pages of 10, 10, and 4, with matching total | PASS |
| D3-12 | Pagination controls | Inspect Previous/Next disabled boundaries | Previous disabled on first page; Next disabled at final page | `Pagination` has those boundary conditions in source | PASS |
| D3-13 | Filter navigation | Inspect page reset on search/filter/sort changes | A changed query starts at page 1 | Each filter/sort handler calls `setPage(1)` | PASS |
| D3-14 | Empty results | Use a query with no matches | Show the empty-results message | Runtime list response was empty with total 0; App renders “No records match your filters.” | PASS |
| D3-15 | Create API | POST valid data; check ID, default status, timestamps, and trimming | New unique numeric ID, `new`, UTC timestamps, trimmed values | Runtime check passed; ID was unique and timestamps had UTC `Z` form | PASS |
| D3-16 | Create/edit UI | Submit through the browser and inspect edit form values | Form displays saved/existing values | Not interactively tested; source initializes edit values from `record` | NOT TESTED |
| D3-17 | PATCH | Update one field and inspect request/result | Send changed field only and retain other values | Runtime PATCH check retained unchanged fields; App builds `changes` from differences | PASS |
| D3-18 | Navigation and messages | Click create, cancel, create/edit success | Correct success message and cancel navigation | UI click flow not interactively tested | NOT TESTED |
| D3-19 | Duplicate form submit | Inspect request lock and disabled form controls | Only one save request while saving | `useRef` lock and `saving`-disabled controls found in source; not click-tested | PASS |
| D3-20 | Client validation | Check empty/short/long title, long description, empty/long owner, missing category | Invalid values produce field errors | Runtime checks passed for all seven cases | PASS |
| D3-21 | Validation trimming | Submit values with surrounding whitespace | Validation and submitted values use trimmed text | Runtime validation/API check passed | PASS |
| D3-22 | Invalid focus | Trigger invalid save and observe focus | First invalid field receives focus after saving finishes | Source `useEffect` resolves and focuses the first named invalid control; no browser focus test | NOT TESTED |
| D3-23 | Invalid request suppression | Submit invalid form and inspect network calls | No POST/PATCH for invalid client data | Not inspected in a browser/network panel | NOT TESTED |
| D3-24 | API methods | Exercise list GET, detail GET, POST, and PATCH through the client | Correct mock methods and valid responses | Runtime checks passed for all four methods; non-success responses use `response.ok` handling | PASS |
| D3-25 | API validation | Send malformed JSON and empty PATCH | 400 invalid JSON; empty PATCH 422 | Runtime checks passed | PASS |
| D3-26 | Runtime response validation | Supply malformed successful JSON or unexpected response shape | Client rejects invalid API data clearly | No injectable malformed-success response was available; not tested | NOT TESTED |
| D3-27 | Stale list response | Force older request to resolve after newer request | Older result must not replace newer results | App effect uses an `ignore` cleanup flag, but race timing was not runtime tested | NOT TESTED |
| D3-28 | API URL configuration | Load configured API base URL | Client builds API paths from `VITE_API_URL` | Runtime mock API calls succeeded using the configured `/api` base | PASS |
| D3-29 | HTTP 422 UI | Trigger server field errors and inspect form value/focus | Field messages shown, values retained, first invalid field focused | API parser returned typed status/field errors; browser rendering, retained values, and focus not interactively tested | NOT TESTED |
| D3-30 | HTTP 500 UI | Trigger save failure | “Could not save the record.”, values retained, submit enabled again | Mock API produced HTTP 500; UI behavior was source-reviewed but not browser-tested | NOT TESTED |
| D3-31 | HTTP 409 conflict | Enable mock conflict and re-fetch record | 409 is handled and latest legal status is stored/retrievable | Runtime check passed; `getRecord()` returned the mock external change | PASS |
| D3-32 | Invalid workflow | Attempt a disallowed transition with simulation disabled | Return 409 and leave record unchanged | Runtime check passed | PASS |
| D3-33 | Legal workflow | Test `new→in_review`, `in_review→approved/rejected`, `approved→fulfilled` | Each legal transition persists and updates timestamp | Runtime checks passed for all four edges | PASS |
| D3-34 | Workflow UI | Check terminal buttons, duplicate lock, status message, and disabled detail actions | Final statuses show no actions; request locks and status feedback work | Source review confirms existing transition helper, ref lock, `Status updated`, and disabled workflow/edit/back controls; not browser-tested | PASS |
| D3-35 | Responsive rendering | Render at 360px, 768px, and 1440px | Layout fits and filters stack at mobile width | No browser or screenshot tool available | NOT TESTED |
| D3-36 | Horizontal overflow | Inspect page at narrow viewport | No horizontal page overflow | CSS includes responsive widths and a table scroll wrapper; actual layout not rendered | NOT TESTED |
| D3-37 | Accessibility markup | Inspect labels, invalid descriptions, alerts/status, table and headings | Controls are labelled; errors/status are announced; semantic table; one main and one h1 per view | Source review confirms labels, `aria-invalid`, `aria-describedby`, `role="alert"`, `role="status"`, `scope="col"`, one main, and exclusive view headings | PASS |
| D3-38 | Keyboard interaction | Tab through controls and activate buttons | Logical keyboard access and visible focus | CSS focus indicators and native controls are present; interactive keyboard test unavailable | NOT TESTED |
| D3-39 | Environment files | Check ignored local env and example | `frontend/.env` ignored/untracked; example available | `git check-ignore` confirms ignored `.env`; `.env.example` is tracked | PASS |
| D3-40 | Repository hygiene | Review ignore rules and tracked secret patterns | Local secrets excluded; no accidental secret patterns | `.gitignore` excludes `.env` while allowing `.env.example`; no checked-in AWS/private-key pattern found | PASS |
| D3-41 | Node version | Check `.nvmrc` | Report pinned Node version if present | No `.nvmrc` exists, so project Node version is not pinned | NOT TESTED |
| D3-42 | Documentation | Review README and AI usage record | Instructions and actual AI assistance documented | `AI_USAGE.md` updated; root README and frontend README remain bootcamp/Vite templates without tracker run instructions | PASS |
| D3-43 | Mock flags | Reset failure simulation after checks | Save simulation `none`; conflict simulation `false` | Both `frontend/.env` and `.env.example` currently show those values | PASS |

## Totals

- Test cases listed: **43**
- Tests executed (PASS or FAIL): **31**
- Passed: **31**
- Failed: **0**
- Not tested: **12**

## Bugs found and corrections

1. **Listing API differed from the local product contract.** The client/mock used page/pageSize and `records`, searched titles only, and exposed a different sort set. `TRACKER_PRODUCT.md` specifies `limit`/`offset`, `{ items, total, limit, offset }`, search over title or description, and six specific sorts. Updated the types, filters, API adapter, mock listing and App query. The UI still requests 10 records per page as required by this QA scope.
2. **Workflow route differed from the product contract.** The earlier mock/client used `/move`; the contract specifies `/transition`. Updated the client and mock route, retaining `{ status }` as the request body.
3. **Create did not fully follow the record contract.** The product allows description to be omitted and defaults it to empty. Updated `RecordInput` and mock create normalization to accept and store an empty description.
4. **Mock errors used the older flat shape.** The product specifies nested `error/code/message/details`. Updated mock error responses and API field-error extraction to use the documented shape and issue codes.
5. **HTTP 500 wording differed from the requested UI text.** Updated `RecordForm` to show “Could not save the record.”

## Contract assumptions and remaining issues

`TRACKER_PRODUCT.md` explicitly calls itself a v1 proposal. The mock implementation was checked against it, but no separate backend was available, so real server compatibility is not verified. Browser-rendered flows and dimensions, interactive keyboard/focus behavior, screen-reader announcements, stale response timing, and malformed-success-response handling remain untested. The root and frontend READMEs still contain template text, and `.nvmrc` is absent. No external dependencies were added; no commit or push was performed.

## Files changed

- `frontend/src/types/record.ts` — contract-aligned query/sort and optional description types.
- `frontend/src/App.tsx` — API pagination query updated to `limit` and `offset` with the existing 10-record UI page size.
- `frontend/src/components/RecordFilters.tsx` — contract sort options and typed guards.
- `frontend/src/services/recordsApi.ts` — list wire format, transition route, and nested validation error parsing.
- `frontend/src/services/mockApi.ts` — contract listing/search/sorting, transition route and error responses, optional description handling.
- `frontend/src/components/RecordForm.tsx` — exact HTTP 500 save-failure message.
- `AI_USAGE.md` — corrected earlier route/error-contract notes and documented actual QA work.
- `DAY3_TEST_REPORT.md` — this report.

`frontend/.env` was checked and its mock flags reset as required; it is ignored and untracked. No secrets were added.

## Day 3 completion

**Partially verified.** Build, lint, strict TypeScript, API behavior, form validation logic, workflow transitions, and source-level accessibility checks passed. Full end-to-end UI completion cannot be claimed until the 12 untested browser or environment cases are exercised in a browser-capable setup.
