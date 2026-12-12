#!/usr/bin/env bash
# Logical backup of the whole database (pg_dump, custom format) uploaded to S3.
# On the EC2 instance a systemd timer installed by deploy-ec2.sh runs it once a day (RPO ≤ 24 h).
# The bucket comes from BACKUP_BUCKET in .env; S3 keeps 14 days (lifecycle rule on the bucket).
# Usage: sudo scripts/backup-db.sh
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a
: "${BACKUP_BUCKET:?define BACKUP_BUCKET in .env}"
compose="docker compose -f docker-compose.yml -f docker-compose.prod.yml"

stamp=$(date -u +%Y-%m-%dT%H%M%SZ)
file=$(mktemp /tmp/gm-backup-XXXXXX.dump)
trap 'rm -f "$file"' EXIT
$compose exec -T postgres pg_dump -U postgres -d gestor_mantenimiento -Fc > "$file"
key="postgres/gestor_mantenimiento-$stamp.dump"
aws s3 cp "$file" "s3://$BACKUP_BUCKET/$key" --only-show-errors
echo "Respaldo subido: s3://$BACKUP_BUCKET/$key ($(du -h "$file" | cut -f1))"
