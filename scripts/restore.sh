#!/bin/sh
set -eu
: "${RESTORE_URL:?Set RESTORE_URL to an empty database}"
: "${1:?Specify a backup file}"
test "$(psql -XAt "$RESTORE_URL" -v ON_ERROR_STOP=1 -c "select count(*) from pg_tables where schemaname='public'")" = 0 || { echo 'База назначения уже содержит таблицы' >&2; exit 1; }
pg_restore --single-transaction --exit-on-error --no-owner --no-acl --dbname="$RESTORE_URL" "$1"
psql -X "$RESTORE_URL" -v ON_ERROR_STOP=1 -c 'SELECT kind,count(*) FROM catalog GROUP BY kind; SELECT count(*) AS weeks FROM schedules; SELECT count(*) AS confirmations FROM confirmed;'
