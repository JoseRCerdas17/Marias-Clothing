# Agent instructions

## Working rules

- Do NOT commit or push unless I explicitly ask.
- Change only what the task requires. No refactors, renames, or dependency upgrades unprompted.
- If something is ambiguous or the task needs a destructive action (delete data, drop columns, reset DB), stop and ask.
- When finished, give a short summary: files changed, how it was verified, anything left undone.
- Never print, log, or commit secrets. Do not read `.env` files unless the task needs it, and never paste their values.

## Project overview

- María's Clothing: a clothing catalog/store for a freelance client in Costa Rica.
- UI language is Spanish; prices are in colones (₡). Keep all user-facing copy in Spanish.
- Admin operations (products, images) are protected; check auth before adding any new admin endpoint.

## Repository layout

- `frontend/` is the Next.js storefront; `backend/` is the FastAPI API; `ropa/` contains images served by the API.
- The backend implementation is `backend/main.py`; `backend/app/main.py` is only a compatibility import shim. Put new code in `backend/main.py` (or its modules), not in the shim.
- Railway builds from the repository root with `Dockerfile`; Vercel's root directory is `frontend/`.

## Local development

- Backend dependencies are in `backend/requirements.txt` (the root `requirements.txt` delegates to it). Use Python 3.12 locally, matching `Dockerfile`; recreate a moved/copied `backend/venv` rather than reusing it.
- From the repository root, run the backend with `python -m uvicorn backend.main:app --reload`; from `backend/`, the documented equivalent is `uvicorn app.main:app --reload`.
- The backend defaults to the local SQLite database `backend/marias_clothing.db`. Copy `backend/.env.example` to `backend/.env` when PostgreSQL, admin operations, or Cloudinary uploads are needed.
- From `frontend/`, run `npm install`, then `npm run dev`; set `frontend/.env.local` to `NEXT_PUBLIC_API_URL=http://localhost:8000` for local API access.

## Verification

- Before saying a task is done, run from `frontend/`: `npm run lint` and `npm run build`. Both must pass.
- There is no test script configured; for backend changes, at least run `python -m py_compile` on the changed files and start the API to confirm it boots.
- Do not mark work as verified if you did not run the checks.

## Database and schema

- Alembic commands must run from `backend/`; `alembic/env.py` reads `DATABASE_URL` when set.
- The API also performs startup schema initialization, so do not assume migrations are the only schema path. When changing a model, update both paths and make the change safe for existing production data (nullable or with a default).
- Never run destructive schema changes against a `DATABASE_URL` that points to production.

## Deployment

- Railway deployment uses `railway.toml` and expects a PostgreSQL `DATABASE_URL`; deploy Railway before Vercel and point Vercel's `NEXT_PUBLIC_API_URL` at the deployed API.
- Any new environment variable must be added to `backend/.env.example` (or documented for the frontend) and mentioned in the summary so it can be set in Railway/Vercel.

## Conventions

- Match the existing code style, component structure, and Tailwind patterns; do not introduce new libraries without asking.
- Images live in `ropa/` and are served by the API (Cloudinary for uploads); do not hardcode absolute URLs to the local server.
- Keep the frontend responsive and mobile-first; most customers browse from a phone.
