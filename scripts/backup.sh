#!/bin/sh
set -eu
umask 077
: "${DATABASE_URL:?Set DATABASE_URL}"
dir=${BACKUP_DIR:-backups}
mkdir -p "$dir"
out="$dir/college-$(date +%Y%m%d-%H%M%S)-$$.dump"
trap 'rm -f "$out.part"' EXIT
pg_dump --dbname="$DATABASE_URL" --format=custom --exclude-table-data=public.sessions --file="$out.part"
pg_restore --list "$out.part" >/dev/null
mv "$out.part" "$out"
printf '%s\n' "$out"
