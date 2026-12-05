# PAASCU Accreditation Hub

An internal pre-accreditation starter for PAASCU work. Computer Studies is the initial demo, covering IT, IS, CS, and EMC. This repository now contains a React/Vite frontend and a Django API starter. The existing root-level HTML/CSS/JavaScript interface remains a separate demonstration preview.

This phase does not implement authentication, dashboards, file uploads, or AI review. Do not submit confidential institutional records or real accreditation evidence to either demo.

## Requirements

- Python 3.10 or newer (the backend uses Django 5.2)
- Node.js 20.19+ or 22.12+
- npm
- Docker Desktop with the Linux container engine and Docker Compose v2 (for the containerized stack)

## Run the full stack with Docker Compose (Windows PowerShell)

The Compose stack uses PostgreSQL 16 with pgvector and keeps database files in the named `postgres_data` volume. Django waits for the database health check, applies migrations, and idempotently enables the `vector` extension before it starts. This also installs the extension on an existing Compose database volume without resetting it. The example database password and Django secret are for local development only.

From the repository root, create the ignored local environment file only if it does not already exist. Review or edit its local development values, then build and start the services:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
docker compose up --build -d
```

Check service status and follow logs:

```powershell
docker compose ps
docker compose logs -f
docker compose logs -f backend
```

Open the React app at <http://127.0.0.1:5173>. Django is available at <http://127.0.0.1:8000/api/health/>; the Vite proxy health URL is <http://127.0.0.1:5173/api/health/>. Both health endpoints return `{"status":"ok"}`. PostgreSQL is not published to the host; the application connects to it over the Compose network.

Stop the services without deleting the database volume:

```powershell
docker compose down
```

Starting again with `docker compose up --build -d` retains database data. Do not run `docker compose down -v` unless you deliberately want to delete that Compose database volume. The existing local `backend/db.sqlite3` is separate and is not mounted into or changed by Compose.

## Local setup (macOS)

Run these commands from the repository root. Create and activate the backend environment, install dependencies, configure the local environment, and apply migrations:

```sh
python3 -m venv backend/.venv
source backend/.venv/bin/activate
python -m pip install -r backend/requirements.txt
cp .env.example .env
set -a
source .env
set +a
python backend/manage.py migrate
```

In Terminal 1, start Django from the repository root:

```sh
source backend/.venv/bin/activate
set -a
source .env
set +a
python backend/manage.py runserver 127.0.0.1:8000
```

In Terminal 2, start Vite:

```sh
cd frontend
npm ci
npm run dev -- --host 127.0.0.1
```

Open the React app at <http://127.0.0.1:5173>. Django serves <http://127.0.0.1:8000/api/health/>, and Vite proxies <http://127.0.0.1:5173/api/health/> to Django. Both health URLs return `{"status":"ok"}` when the backend is running. The page shows its API connection state.

The committed `.env.example` contains local-only values. Copy it to `.env` as shown; `.env` is ignored by Git. Django also has a clearly labeled local-development `SECRET_KEY` fallback, which must not be used beyond local development.

## Existing static preview

The repository root also retains an earlier HTML/CSS/JavaScript demonstration, including `index.html` and `login.html`. It has no live authentication, backend, persistent storage, or protected file handling. To view it separately, run from the repository root:

```sh
python3 -m http.server 8765
```

Then open <http://127.0.0.1:8765/index.html> or <http://127.0.0.1:8765/login.html>. It is a UI preview only; do not enter confidential information.

That preview retains the responsive workspace and sign-in mockup, Computer Studies program pages, an illustrative 8-area/23-sub-area taxonomy, sample document metadata, SSR/review workflow previews, shared search, and a demo-only CSV export. Its Google sign-in button reports that authentication is not configured. It contains no official PAASCU standards, institutional evidence, or accreditation results.

## Scope and infrastructure milestone

See [docs/project-scope.md](docs/project-scope.md) for the planned College, SQMO, and Admin dashboards and the internal SSR review flow. Docker Compose with PostgreSQL and pgvector is available for local infrastructure development. Dashboard implementation, Google sign-in, evidence uploads, and AI review are later phases; none are included in this starter.

## GitHub handoff

The existing `origin` points to `https://github.com/Karlos-Hiponia/PAASCU.git`; leave it unchanged. After reviewing this worktree, create an **empty private** repository named `paascu-accreditation-hub` under the appropriate GitHub account (do not initialize it with a README, license, or `.gitignore`). The commands below assume the same `Karlos-Hiponia` owner as the existing remote and add the new repository under a separate remote name:

```sh
git status --short --branch
git diff -- README.md css/style.css index.html js/script.js
git add .gitignore .env.example README.md docs backend frontend css/style.css index.html js/script.js login.html
git diff --cached --stat
git diff --cached
git commit -m "Set up PAASCU accreditation hub starter"
git remote add thesis https://github.com/Karlos-Hiponia/paascu-accreditation-hub.git
git push -u thesis main
```

Inspect the staged diff and make sure it contains no `.env`, local database, generated dependency/build output, uploaded evidence, or confidential records before committing. Change the GitHub owner in the remote URL if the new private repository belongs to another account. These commands do not change the existing `origin`.
