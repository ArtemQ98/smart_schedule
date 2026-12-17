#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
if ! docker info >/dev/null 2>&1; then
  docker desktop start --timeout 120
fi
if [[ ! -e .env ]]; then
  random_hex() { od -An -N24 -tx1 /dev/urandom | tr -d '[:space:]'; }
  ( set -C
    printf 'DB_PASSWORD=%s\nADMIN_PASSWORD=%s\nDEMO_PASSWORD=%s\nLOAD_DEMO=%s\nBIND_ADDRESS=127.0.0.1\nAPP_PORT=8081\n' "$(random_hex)" "$(random_hex)" "$(random_hex)" "${LOAD_DEMO:-yes}" > .env
  )
fi
docker compose up -d --wait db
db_command() { docker compose exec -T db "$@"; }
initialized=$(db_command psql -XAt -U college -d college -v ON_ERROR_STOP=1 -c "select to_regclass('public.revision') is not null")
if [[ "$initialized" == f ]]; then
  dump=${IMPORT_DUMP:-}
  if [[ -z "$dump" && -f .local/data/PG_VERSION ]]; then
    export PATH="/Applications/Postgres.app/Contents/Versions/latest/bin:$PATH"
    root="$PWD/.local"
    if [[ ! -S "$root/.s.PGSQL.55439" ]]; then
      echo 'Локальная база остановлена. Запустите ./scripts/local.sh в другом терминале либо укажите IMPORT_DUMP с путём к копии.' >&2
      exit 1
    fi
    dump=$(DATABASE_URL="host='$root' user=college dbname=postgres port=55439 sslmode=disable" ./scripts/backup.sh)
  fi
  if [[ -n "$dump" ]]; then
    echo "Перенос в пустую базу Docker из $dump"
    db_command pg_restore --no-owner --no-acl --single-transaction --exit-on-error -U college -d college < "$dump"
  else
    if grep -qx 'LOAD_DEMO=yes' .env; then
      echo 'Демонстрация: логин demo, пароль в DEMO_PASSWORD файла .env. Неделя с 14 декабря 2026 года.'
    fi
    echo 'Новая база. Вход под admin, начальный пароль в ADMIN_PASSWORD файла .env.'
  fi
fi
docker compose up -d --build --wait --wait-timeout 90
echo "Расписание: http://$(docker compose port app 8080)"
