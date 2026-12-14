#!/bin/sh
set -eu

echo "Waiting for PostgreSQL..."
until python manage.py shell -c "from django.db import connection; connection.ensure_connection()" >/dev/null 2>&1; do
  sleep 2
done

echo "Applying migrations..."
python manage.py migrate --noinput

echo "Enabling pgvector..."
python manage.py shell -c "from django.db import connection; cursor = connection.cursor(); cursor.execute('CREATE EXTENSION IF NOT EXISTS vector'); cursor.execute('SELECT extversion FROM pg_extension WHERE extname = %s', ['vector'])"

echo "Starting Django..."
exec python manage.py runserver 0.0.0.0:8000
