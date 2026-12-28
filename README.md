# Team Asset & Request Tracker

A full-stack application for managing team asset requests, tracking approval workflows and controlling access through role-based authorization.

Developed during the Atribs Global Full-Stack Development Internship.

## Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite, React Router |
| Backend | Python, FastAPI, Pydantic |
| Database | PostgreSQL, SQLAlchemy, Alembic |
| Security | JWT, Password Hashing, RBAC |
| Testing | Pytest, Vitest, React Testing Library |
| DevOps | Docker, Docker Compose, GitHub Actions |
| Code Quality | Ruff, mypy, ESLint, Bandit, pip-audit |

## Implementation Summary

| Day | Implementation |
|---|---|
| Day 3 | Record management UI, search, filtering, sorting, pagination, forms and mock API |
| Day 4 | React Router, URL-based filters, loading and error states, component testing |
| Day 5 | FastAPI backend, REST endpoints, Pydantic validation and standardized error handling |
| Day 6 | Automated API testing, fixtures, debugging, test coverage and SQL fundamentals |
| Day 7 | PostgreSQL integration, SQLAlchemy ORM, transactions and Alembic migrations |
| Day 8 | JWT authentication, password hashing, protected endpoints and role-based access control |
| Day 9 | Docker containerization, service orchestration, health checks, persistent volumes and CI |

## Core Features

- Record creation, retrieval and editing.
- Search, filtering, sorting and pagination.
- Request approval and rejection workflows.
- Authentication and role-based permissions.
- Persistent PostgreSQL storage.
- Input validation and standardized API errors.
- Responsive and accessible user interface.
- Automated frontend and backend testing.

## Architecture

```text
React + TypeScript
        |
    REST API
        |
      FastAPI
        |
Authentication / RBAC
        |
    SQLAlchemy
        |
    PostgreSQL
```

Docker Compose manages application services, while GitHub Actions automates quality checks and testing.

## Run It

Prerequisites: Git, Docker Desktop and Docker Compose.

```bash
git clone https://github.com/buildwithsukesh/team-asset-request-tracker.git
cd team-asset-request-tracker
cp .env.example .env
docker compose up --build -d
```

Configure environment variables according to `.env.example`.

Check service status:

```bash
docker compose ps
```

View application logs:

```bash
docker compose logs -f
```

Stop the application:

```bash
docker compose down
```

Database data is retained in the configured named volume during normal container shutdown.

## Testing

Backend:


cd backend
python -m pytest -v
ruff check .
ruff format --check .
mypy --strict app


Frontend:


cd frontend
npm ci
npm run test -- --run
npm run lint
npm run build


Install the required development dependencies and configure the isolated test database before running backend checks.

## Design Decisions

- Separate frontend, API, business logic and persistence layers for maintainability.
- Use Pydantic and database constraints to enforce data integrity.
- Use SQLAlchemy and Alembic for database access and versioned migrations.
- Enforce authentication and authorization on the backend.
- Use Docker Compose for reproducible application environments.
- Automate testing and quality checks through GitHub Actions.

## Security

Credentials and signing secrets are managed through environment variables. Passwords are hashed, API access is authenticated, and permissions are enforced server-side.

Never commit secrets or private environment files.

## Known Gaps

This application is an internship project. Production deployment, monitoring and advanced scalability requirements are outside its current scope.

Refer to the latest test and CI results for verification status.

## AI Assistance

AI-assisted learning, implementation and verification are documented in [AI_USAGE.md](AI_USAGE.md).