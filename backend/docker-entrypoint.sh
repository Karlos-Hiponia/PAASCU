#!/bin/sh
set -eu

python manage.py migrate --noinput
python manage.py shell -c "from django.db import connection; cursor = connection.cursor(); cursor.execute('CREATE EXTENSION IF NOT EXISTS vector')"
exec python manage.py runserver 0.0.0.0:8000
