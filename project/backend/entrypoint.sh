#!/bin/sh
# Runs on every container start. Nothing else applies migrations for us (Render
# only offers a pre-deploy command on paid plans), so do it here, before
# gunicorn starts serving traffic.
#
# One worker with several threads, not several workers: each worker is a full
# copy of the app (about 200+ MB), which does not fit twice in 512 MB. Threads
# keep health checks and other requests answered while an upload is processing.
set -e

echo "Applying database migrations..."
python manage.py migrate --noinput

echo "Starting gunicorn..."
exec gunicorn core.wsgi:application \
    --bind 0.0.0.0:"${PORT:-8000}" \
    --workers "${GUNICORN_WORKERS:-1}" \
    --threads "${GUNICORN_THREADS:-4}" \
    --timeout "${GUNICORN_TIMEOUT:-1800}"