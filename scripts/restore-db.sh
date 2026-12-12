#!/usr/bin/env bash
# Restores a backup from S3 (CP-59, recovery test).
# Default: restores into a scratch database (restore_check) and compares the row count and an
# md5 of every table against the live database. Nothing live is touched.
# With --live: replaces the live database. The three services are stopped while it runs.
# Usage: sudo scripts/restore-db.sh [latest | <s3 key>] [--live]
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a
: "${BACKUP_BUCKET:?define BACKUP_BUCKET in .env}"
compose="docker compose -f docker-compose.yml -f docker-compose.prod.yml"
psql() { $compose exec -T postgres psql -U postgres -v ON_ERROR_STOP=1 -qAt "$@"; }

key=${1:-latest}; mode=${2:-check}
if [ "$key" = latest ]; then
  key=$(aws s3api list-objects-v2 --bucket "$BACKUP_BUCKET" --prefix postgres/ \
        --query 'sort_by(Contents,&LastModified)[-1].Key' --output text)
fi
echo "Respaldo: s3://$BACKUP_BUCKET/$key"
start=$(date +%s)
aws s3 cp "s3://$BACKUP_BUCKET/$key" - --only-show-errors > /tmp/gm-restore.dump
trap 'rm -f /tmp/gm-restore.dump' EXIT

# Row count and md5 of every table in the services' schemas (and the migration journals).
fingerprint() {
  psql -d "$1" <<'SQL'
SELECT t.table_schema || '.' || t.table_name || ' ' ||
       (xpath('/row/n/text()', x))[1]::text || ' ' || (xpath('/row/h/text()', x))[1]::text
FROM information_schema.tables t,
     LATERAL query_to_xml(format(
       'SELECT count(*) AS n, md5(coalesce(string_agg(r::text, ''|'' ORDER BY r::text), '''')) AS h FROM %I.%I r',
       t.table_schema, t.table_name), false, true, '') AS x
WHERE t.table_schema IN ('assets', 'maintenance', 'notifications', 'drizzle') AND t.table_type = 'BASE TABLE'
ORDER BY 1;
SQL
}

if [ "$mode" = --live ]; then
  $compose stop asset-service maintenance-service notification-service
  $compose exec -T postgres pg_restore -U postgres -d gestor_mantenimiento --clean --if-exists < /tmp/gm-restore.dump
  $compose start asset-service maintenance-service notification-service
  echo "Base restaurada en $(( $(date +%s) - start )) s. Revisa /health/ready de los servicios."
  exit 0
fi

psql -d postgres -c 'DROP DATABASE IF EXISTS restore_check' -c 'CREATE DATABASE restore_check'
$compose exec -T postgres pg_restore -U postgres -d restore_check < /tmp/gm-restore.dump
elapsed=$(( $(date +%s) - start ))
fingerprint gestor_mantenimiento > /tmp/gm-live.txt
fingerprint restore_check > /tmp/gm-restored.txt
echo "Tabla filas md5 (respaldo restaurado):"; cat /tmp/gm-restored.txt
if diff -u /tmp/gm-live.txt /tmp/gm-restored.txt; then
  echo "OK: restaurado en ${elapsed} s; las $(wc -l < /tmp/gm-live.txt) tablas coinciden con la base en uso."
else
  echo "DIFERENCIAS: lo cambiado después del respaldo aparece arriba (esperable si hubo escrituras)."
fi
psql -d postgres -c 'DROP DATABASE restore_check'
