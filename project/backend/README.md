# AI Lecture Companion — Backend (Django)

Wraps the existing `pipeline/` (unchanged from the CLI project) in a Django +
DRF API so a React frontend can upload lectures, chat with them (RAG), and
generate quizzes, instead of using the CLI.

## Architecture decisions (deliberate, current)

- **Synchronous ingestion.** `POST /api/lectures/` blocks for the full
  duration of transcription → cleaning → embedding. No Celery/queue yet.
  A duration guardrail (`MAX_SYNC_LECTURE_DURATION_SECONDS`, default 20
  min) rejects lectures too long to process inline, before any paid API
  call is made. Raise this, or switch to a background queue, once that
  trade-off stops making sense.
- **Auth via Supabase.** The frontend signs users in directly with
  `supabase-js`; this backend never sees passwords. It verifies the resulting
  JWT on every request (`apps/common/authentication.py`) and scopes every
  lecture/chat/quiz to `request.user.id`. See "Authentication" below.
- **Postgres (Supabase)** for lecture/chat/quiz metadata. Chroma (unchanged)
  still holds the vectors, on the server's own local disk (see next section)
  — it's an embedded vector store, not a hosted service.

## Persistence model

| Data | Lives in | Why |
|---|---|---|
| User accounts, sessions | Supabase Auth | not touched by Django at all |
| Lecture/chat/quiz metadata | Supabase Postgres (`DATABASE_URL`) | durable, survives redeploys |
| Transcripts, quizzes, notes | Supabase Postgres | the durable copy of every lecture |
| Original uploaded audio/video, Chroma vector index, ffmpeg temp files | Local disk (`MEDIA_ROOT`) | temporary: Render's free tier wipes it on every restart or sleep |

The index is rebuilt from the stored transcript the next time it's needed
(`ensure_lecture_index` in `apps/lectures/services.py`). The original
recording is not kept across restarts, and nothing needs it after ingestion.

## Authentication

- Frontend: `supabase.auth.signUp()` / `signInWithPassword()` create the
  account and session; `frontend/src/api.js` attaches
  `Authorization: Bearer <access_token>` to every API call automatically.
- Backend: `apps/common/authentication.py`'s `SupabaseJWTAuthentication`
  verifies the session token against the project's public JWKS endpoint
  (asymmetric ES256, current default for new Supabase projects — no shared
  secret needed) and trusts its `sub` claim as the user id. It falls back
  to a shared `SUPABASE_JWT_SECRET` only for legacy HS256 tokens, i.e. only
  if the project hasn't been migrated to asymmetric JWT signing keys yet
  (Project Settings → JWT Keys in the dashboard). `IsAuthenticated` is the
  default DRF permission, so every endpoint except `/api/health/` requires
  a valid session.
- Data isolation: `Lecture.owner_id` stores the Supabase user id; every
  lecture/chat/quiz view filters and creates against `request.user.id`, so
  one account can never see another's lectures. Ownership isn't
  additionally enforced at the database level (no Postgres Row Level
  Security policies) — the Django views are the only enforcement point,
  which is fine as long as everything goes through this API and nothing
  else is given a Supabase secret key.

## Setup (local)

```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # fill in ELEVENLABS_API_KEY, GOOGLE_API_KEY,
                        # SUPABASE_URL (required -- see note below), and
                        # DATABASE_URL (optional locally, falls back to
                        # SQLite if left blank)
python manage.py migrate
python manage.py runserver
```

You also need `ffmpeg`/`ffprobe` installed locally (same requirement as the
original CLI project) — see the Dockerfile for the apt package if you'd
rather containerize.

**`SUPABASE_URL` is required even for local dev.** Auth is verified against
that project's JWKS endpoint, so without it every request 401s
(`SupabaseJWTAuthentication` refuses to trust unverifiable tokens rather
than silently letting everyone through). You need a real (free) Supabase
project here, and the frontend's `.env` needs the matching
`VITE_SUPABASE_URL`/`VITE_SUPABASE_PUBLISHABLE_KEY` — even if `DATABASE_URL`
is left blank so Django itself still uses local SQLite.

## API

All endpoints below except `/api/health/` require `Authorization: Bearer
<supabase access token>` and are scoped to the caller — you only ever see
your own lectures.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/health/` | unauthenticated, unthrottled health check |
| GET | `/api/lectures/` | list **your** lectures |
| POST | `/api/lectures/` | multipart upload (`file`, `title`, `course`, `instructor`, `semester`, `lecture_date`, `output_language`, `language_code_hint`) — **blocks until ingestion finishes** |
| GET | `/api/lectures/{lecture_id}/` | lecture detail/status (404 if not yours) |
| DELETE | `/api/lectures/{lecture_id}/` | deletes DB row + files + vector collection |
| GET | `/api/lectures/{lecture_id}/chat/` | chat history |
| POST | `/api/lectures/{lecture_id}/chat/` | `{"question": "..."}` → `{answer, sources}` |
| GET | `/api/lectures/{lecture_id}/quiz/` | past quizzes |
| POST | `/api/lectures/{lecture_id}/quiz/` | `{"num_mcq": 10, "num_short": 5, "num_long": 3}` |
| GET | `/api/lectures/{lecture_id}/quiz/{quiz_id}/export/?format=md\|json` | download |

All errors return `{"error": {"code": "...", "message": "..."}}`. Rate-limit
responses (`429`) include `retry_after_seconds`; a missing/expired/invalid
token returns `401` with `code: "request_error"`.

## Guardrails in this backend (on top of the pipeline's own retries/validation)

- File type whitelist + size cap on upload (`ALLOWED_UPLOAD_EXTENSIONS`, `MAX_UPLOAD_SIZE_MB`)
- Duration cap for synchronous processing (`MAX_SYNC_LECTURE_DURATION_SECONDS`)
- Per-endpoint rate limiting, since every ingest/chat/quiz call costs real
  ElevenLabs/Gemini usage — see `THROTTLE_*` in `.env.example`
- Uniform error shape, no internal tracebacks/exception detail ever returned
  to the client (`apps/common/exceptions.py`)
- CORS locked to `CORS_ALLOWED_ORIGINS` (your deployed frontend's URL)
- Security headers (HSTS, secure cookies, SSL redirect) auto-enabled when `DJANGO_DEBUG=false`

## Deploying: Supabase + Render

### 1. Supabase project

1. Create a project at supabase.com.
2. **Database**: Connect → copy the "Transaction pooler" URI (port `6543`)
   into `DATABASE_URL`.
3. **Auth**: copy the **Project URL** into `SUPABASE_URL` for backend and
   frontend, and the **Publishable key** into the frontend's
   `VITE_SUPABASE_PUBLISHABLE_KEY`. Leave `SUPABASE_JWT_SECRET` blank unless
   the project still uses the legacy JWT secret.

Free Supabase projects are paused after a period of inactivity. If logins
suddenly fail, resume the project in the dashboard.

### 2. Backend on Render

1. In Render: New → Blueprint → select this repository. It reads
   `render.yaml`.
2. Enter the values it asks for; `.env.render.example` lists them.
3. Render builds the `Dockerfile`; `entrypoint.sh` runs migrations and starts
   gunicorn.
4. Check `https://<service>.onrender.com/api/health/`.

Free tier limits to expect: 512 MB RAM, 0.1 CPU, sleeps after 15 minutes
without traffic and takes about a minute to wake. Keep `GUNICORN_WORKERS`
at 1.

### 3. Frontend

Set `VITE_API_BASE_URL` to the Render URL in the Vercel project and redeploy.
The frontend's address must be listed in `CORS_ALLOWED_ORIGINS`.

### Redeploying

Push to `main`. Render deploys once CI passes.

## Notes carried over from the pipeline's own known gaps

See the original `pipeline/` docs (now living alongside this backend) for
pipeline-level gaps (no timestamps in chunks, `transcriber.py` parsing
untested against a real API response, no quiz de-dup across batches, etc.)
— none of that changed by wrapping it in Django.

**One dependency gap I found while wiring this up:** the original
`requirements.txt` didn't list `langgraph`, even though `chat.py` imports
it directly. Added it to `backend/requirements.txt` — if you also maintain
the standalone CLI project's requirements.txt separately, add it there too.