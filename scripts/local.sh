#!/bin/bash
# Single-machine installation with a private PostgreSQL socket.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
if [[ -x /Applications/Postgres.app/Contents/Versions/latest/bin/initdb ]]; then
 export PATH="/Applications/Postgres.app/Contents/Versions/latest/bin:$PATH"
fi
root="$PWD/.local"
mkdir -p "$root"
chmod 700 "$root"
if [[ ! -f "$root/data/PG_VERSION" ]]; then
 initdb -D "$root/data" -E UTF8 --locale=C --auth-local=trust --auth-host=reject -U college >/dev/null
fi
if [[ ! -f dist/index.html || ! -x ./college ]]; then
 echo "Выполните npm ci && npm run build && go build -o college ." >&2
 exit 1
fi
pg_ctl -D "$root/data" -l "$root/postgres.log" -o "-h '' -k '$root' -p 55439" start
trap 'pg_ctl -D "$root/data" -m fast stop' EXIT
export DATABASE_URL="host='$root' user=college dbname=postgres port=55439 sslmode=disable"
if [[ "$(psql -XAt "$DATABASE_URL" -c "select to_regclass('public.revision') is null")" = t ]]; then
 read -rsp 'Задайте пароль admin (10–72 байта): ' ADMIN_PASSWORD
 echo
 export ADMIN_PASSWORD
fi
./college
