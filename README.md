# Team Asset & Request Tracker

A React and TypeScript frontend for browsing, creating, editing, and moving team asset and access requests through a small status workflow. The current project uses an in-memory mock API; a production backend is not part of Day 4.

## Setup

Requirements: Node.js 22.12 or later and npm. The current environment was verified with Node.js 26.15.

```sh
cd frontend
npm install
cp .env.example .env
npm run dev
```

Vite prints the local development URL after startup. `VITE_API_URL` is the API base path; the example value `/api` points to the in-browser mock API. Do not commit `.env`.

Optional error testing uses `VITE_MOCK_SAVE_ERROR=none|422|500` and `VITE_MOCK_MOVE_CONFLICT=false|true`. Leave them at `none` and `false` for normal use. The conflict flag simulates an external legal status change before returning HTTP 409.

## Application structure

- `src/App.tsx` configures React Router and route-change focus management.
- `src/pages/` contains list, create, detail, edit, and not-found route views.
- `src/components/` contains reusable filters, table, pagination, record form, and detail UI.
- `src/services/recordsApi.ts` builds API requests, forwards GET cancellation signals, and validates successful JSON at runtime.
- `src/services/mockApi.ts` implements the in-memory API and cancellable mock network delay.
- `src/types/record.ts` defines record and query types; `TRACKER_PRODUCT.md` describes the local v1 behavior proposal.
- `src/test/` contains Vitest setup and typed test fixtures; colocated `*.test.tsx` and `*.test.ts` files exercise pages and service validation.

## Routes

| Route | Purpose |
|---|---|
| `/records` | Search, filter, sort, and page through records. Query parameters are saved in the URL. |
| `/records/new` | Create a record. |
| `/records/:id` | View a record and perform permitted workflow transitions. |
| `/records/:id/edit` | Edit changed fields only. |
| Other paths | Show a not-found page. |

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

## Limitations

- The mock database is held in memory and resets when the page or development server reloads.
- There is no production backend, authentication, persistence, or real network integration yet.
- Automated DOM tests run in jsdom and do not replace checks in real browsers or assistive technology.
- The product contract in `TRACKER_PRODUCT.md` is marked as a proposal; a separately deployed server was not tested.
