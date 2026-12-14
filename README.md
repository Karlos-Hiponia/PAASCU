# PAASCU Accreditation Hub

An internal pre-accreditation starter for PAASCU work. Computer Studies is the initial demo, covering IT, IS, CS, and EMC. This repository now contains a React/Vite frontend and a Django API starter. The existing root-level HTML/CSS/JavaScript interface remains a separate demonstration preview.

The application includes institutional Google sign-in, role-scoped dashboards, criterion readiness, versioned SSR submissions, protected evidence files, and an advisory claim review workflow. Computer Studies uses clearly labeled sample criteria only; do not treat them as official PAASCU wording or results. Use fictional material for local demonstrations.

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

The authenticated read-only authorization API is available at `GET /api/me/`, `GET /api/accreditation-records/`, and `GET /api/accreditation-records/<id>/`. It requires Django session authentication.

### Readiness, submission review, and resubmissions

- College users open **Readiness** to see required criteria for only their assigned colleges and programs. SQMO users can filter across authorized colleges. Filters include cycle, assigned instrument version, college, program, area, and sub-area.
- Readiness counts approved required criteria over all applicable required criteria for each selected program and cycle. Missing submissions remain in the denominator. A scope with no configured required criteria displays **Not configured**. AI status is separate from submission status.
- A College user can start a draft from a missing criterion, save its narrative, upload evidence, and submit it. Submission freezes the exact evidence versions used by the attempt. Files are only downloaded through an authenticated, college-scoped endpoint.
- SQMO opens **Review Queue** and sees the simulated AI findings, explanations, frozen evidence citations, and unreadable/missing evidence before claim-level decisions. SQMO must judge every material claim before approving. Corrections require a reason. Return feedback remains available, including while AI retry is needed.
- A resubmission retains the returned attempt and its findings, judgments, citations, feedback, and evidence versions. **Compare attempts** shows narrative edits, evidence replacements, prior feedback, and reliably matched claim rating changes.
- The repository has no configured/live AI provider. The current local checker is explicitly marked **simulated** and advisory, based on provided readable excerpts; it does not represent a PAASCU assessment. The API records retryable failures separately. Do not use the simulated result for institutional decisions.
- Criteria shown in this repository's Computer Studies seed are labeled sample-only. Other colleges and programs (including Agriculture, SBM, Nursing, and Education) can be configured, but their official criterion catalogs must be supplied by authorized institutional administrators; none are invented here.

Apply the workflow schema to an existing local database without resetting it:

```powershell
docker compose exec backend python manage.py migrate
```

Evidence file content is stored in the separate `evidence_data` Compose volume. `docker compose down` preserves both named volumes. Do not use `docker compose down -v` if you need to keep database or evidence data.

Run backend and frontend checks from the repository root:

```powershell
docker compose exec backend python manage.py test accreditation
npm --prefix frontend test
npm --prefix frontend run build
```

### Test-only dashboard previews

For layout review only, the Vite development server provides synthetic College, SQMO, and Admin previews:

- <http://127.0.0.1:5173/test-preview.html?role=college>
- <http://127.0.0.1:5173/test-preview.html?role=sqmo>
- <http://127.0.0.1:5173/test-preview.html?role=admin>

These pages show a persistent **TEST-ONLY PREVIEW** banner and mock API responses in the preview entry point only. They are not sign-in bypasses in the running app at `/`, do not create or alter users, and are not included in the production build.

### Configure institutional Google sign-in

The browser-facing development callback URL is exactly:

```text
http://127.0.0.1:5173/accounts/google/login/callback/
```

In Google Cloud Console:

1. Select or create the institutional Google Cloud project and configure the OAuth consent screen for the intended internal audience.
2. Create an OAuth client ID with application type **Web application**.
3. Add `http://127.0.0.1:5173` under **Authorized JavaScript origins**.
4. Add `http://127.0.0.1:5173/accounts/google/login/callback/` under **Authorized redirect URIs**.
5. Copy the OAuth client ID and client secret into the ignored root `.env`; set `GOOGLE_ALLOWED_DOMAIN` to the exact school email domain (without `@`). Keep credentials private and never commit `.env`.
6. Recreate the backend so Compose loads the new values:

```powershell
docker compose up -d --build --no-deps backend
docker compose ps
```

The required environment variables are `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_ALLOWED_DOMAIN`. Google sign-in stays disabled when any value is missing. The Django integration validates the OAuth state, requires Google’s verified-email claim, and requires an exact match to the configured domain. Django sessions and CSRF protection are used for subsequent API and sign-out requests. Existing Django users can be linked by their verified institutional email. New Google users receive no role or college assignment and see an access-pending message until an administrator assigns them. Only SQMO assignments have internal approval authority.

For Google Cloud OAuth testing, add the intended test accounts to the consent screen’s test users if the app remains in testing mode. Actual Google sign-in cannot be verified until valid project credentials and the institution’s real email domain are configured.

### Configure confirmation email delivery

Email delivery defaults to Django’s console backend for local development. To send django-allauth confirmation emails through Gmail, set these values in the ignored root `.env`:

```dotenv
DJANGO_EMAIL_MODE=smtp
DJANGO_EMAIL_HOST=smtp.gmail.com
DJANGO_EMAIL_PORT=587
DJANGO_EMAIL_HOST_USER=your-school-email@school.edu
DJANGO_EMAIL_HOST_PASSWORD=your-google-app-password
```

Use the account’s Google App Password (with 2-Step Verification enabled), not its normal Google password. SMTP uses STARTTLS on port 587, a 20-second connection timeout, and the authenticated email address as the sender. Keep the actual credentials in `.env`; `.env.example` contains placeholders only. `DJANGO_EMAIL_MODE=console` remains the default and is honored even when `DJANGO_DEBUG=True`.

Recreate only the backend after updating `.env`:

```powershell
docker compose up -d --build --no-deps backend
```

To confirm which backend Django loaded without displaying any credentials, run:

```powershell
docker compose exec -T backend python -c "import os; os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings'); import django; django.setup(); from django.conf import settings; print(settings.EMAIL_BACKEND)"
```

The output should be either `django.core.mail.backends.console.EmailBackend` or `django.core.mail.backends.smtp.EmailBackend`, according to `DJANGO_EMAIL_MODE`. Existing mandatory allauth confirmation remains in effect; trigger the existing sign-in/confirmation flow from the PAASCU app to send a message.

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

See [docs/project-scope.md](docs/project-scope.md) for the College, SQMO, and Admin dashboard scopes and the internal SSR review flow. Docker Compose with PostgreSQL and pgvector is available for local infrastructure development. Evidence uploads, SSR submission workflows, SQMO review actions, readiness calculations, and AI review are later phases.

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
