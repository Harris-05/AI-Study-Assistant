# AI Lecture Companion

Full-stack wrapper around the existing lecture-processing pipeline
(transcribe → clean → chunk → embed → RAG chat / quiz generation) so it's
usable from a browser instead of the CLI.

```
project/
├── backend/     Django + DRF API, wraps pipeline/ unchanged
│   └── pipeline/  the original CLI pipeline, copied in as-is (see its own docs)
└── frontend/    React (Vite) SPA
```

Start with **`backend/README.md`** and **`frontend/README.md`** — each has
its own setup/deploy steps. This file is just the map + the two things
worth knowing before you deploy anything.

## 1. Architecture decisions made for this build (see backend/README.md for detail)

- Lecture ingestion is **synchronous** (the upload request blocks until done) — no background job queue yet.
- **Auth via Supabase Auth.** The frontend signs users in with `supabase-js`;
  the backend verifies the resulting JWT on every request and scopes all
  data to the caller. Rate limiting per endpoint is the abuse guardrail on
  top of that.
- **Supabase Postgres** for metadata and transcripts, **Chroma** (local) for
  vectors. The host's disk is treated as temporary: a missing index is
  rebuilt from the stored transcript.

These were explicit trade-offs, not oversights — each is called out with
what to change if/when it stops being the right call. See `backend/README.md`
→ "Persistence model" for the full data-placement table.

## 2. Deploy order

1. **Supabase project**: see `backend/README.md` → "Deploying", step 1.
2. **Backend → Render**: create a Blueprint from `render.yaml`, per
   `backend/README.md` step 2.
3. **Frontend → Vercel**: set `VITE_API_BASE_URL` to the Render URL, plus the
   `VITE_SUPABASE_*` values from step 1, then redeploy.
4. Sign in and upload a short test lecture to confirm everything is wired
   together.

## 3. Everything pipeline-specific (known gaps, config reference, etc.)

Unchanged from before this backend/frontend was built — still applies, see
the original pipeline docs now living under `backend/pipeline/` alongside
this build's `backend/README.md`.