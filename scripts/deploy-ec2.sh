#!/usr/bin/env bash
# Installs Docker on an Amazon Linux 2023 EC2 instance, clones (or updates) the five repos
# side by side and starts the production stack. Safe to run again to deploy new commits.
# Usage on the instance (the variables are only needed the first time; they are kept in .env):
#   curl -fsSL https://raw.githubusercontent.com/jito-jito/gestor-mantenimiento-plataforma/main/scripts/deploy-ec2.sh \
#     | ORIGIN_VERIFY_SECRET=... BACKUP_BUCKET=... bash
# With BACKUP_BUCKET set it also installs a daily backup to S3 (scripts/backup-db.sh).
set -euo pipefail
: "${USER:=$(id -un)}"   # unset under cloud-init (EC2 user data)
OWNER=jito-jito
REPOS="frontend asset-service maintenance-service notification-service plataforma"
BASE=/opt/gestor-mantenimiento

if ! command -v docker >/dev/null; then
  sudo dnf install -y docker git
  sudo systemctl enable --now docker
  sudo usermod -aG docker "$USER" || true
fi
if ! docker compose version >/dev/null 2>&1 && ! sudo docker compose version >/dev/null 2>&1; then
  sudo mkdir -p /usr/local/lib/docker/cli-plugins
  arch=$(uname -m); [ "$arch" = "aarch64" ] && arch=aarch64 || arch=x86_64
  sudo curl -fsSL "https://github.com/docker/compose/releases/download/v2.39.4/docker-compose-linux-$arch" \
    -o /usr/local/lib/docker/cli-plugins/docker-compose
  sudo chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
fi
if ! docker buildx version >/dev/null 2>&1 && ! sudo docker buildx version >/dev/null 2>&1; then
  arch=$(uname -m); [ "$arch" = "aarch64" ] && arch=arm64 || arch=amd64
  sudo curl -fsSL "https://github.com/docker/buildx/releases/download/v0.29.1/buildx-v0.29.1.linux-$arch" \
    -o /usr/local/lib/docker/cli-plugins/docker-buildx
  sudo chmod +x /usr/local/lib/docker/cli-plugins/docker-buildx
fi
# 2 GB of swap: the Angular build needs more memory than a t3.small has free.
if [ ! -f /swapfile ]; then
  sudo dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none
  sudo chmod 600 /swapfile && sudo mkswap /swapfile >/dev/null && sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

sudo mkdir -p "$BASE" && sudo chown "$USER" "$BASE"
for r in $REPOS; do
  d="$BASE/gestor-mantenimiento-$r"
  if [ -d "$d/.git" ]; then git -C "$d" pull --ff-only; else git clone "https://github.com/$OWNER/gestor-mantenimiento-$r.git" "$d"; fi
done

cd "$BASE/gestor-mantenimiento-plataforma"
# .env keeps the deployment settings; a variable passed to this script replaces its old value.
#   ORIGIN_VERIFY_SECRET: shared secret that API Gateway adds as X-Origin-Verify; Nginx rejects requests without it.
#   BACKUP_BUCKET: S3 bucket for the daily database backup.
umask 077 && touch .env
for var in ORIGIN_VERIFY_SECRET BACKUP_BUCKET; do
  if [ -n "${!var:-}" ]; then
    grep -v "^$var=" .env > .env.tmp || true
    printf '%s=%s\n' "$var" "${!var}" >> .env.tmp && mv .env.tmp .env
  fi
done
# INTERNAL_API_KEY: key for the /internal/v1 calls between services. Generated once, never in git.
grep -q '^INTERNAL_API_KEY=.' .env || printf 'INTERNAL_API_KEY=%s\n' "$(openssl rand -hex 32)" >> .env
# DOCUMENTS_BUCKET: RF-09 files in S3 under documents/. Defaults to the backup bucket.
if ! grep -q '^DOCUMENTS_BUCKET=.' .env; then
  b=$(grep '^BACKUP_BUCKET=' .env | cut -d= -f2- || true)
  [ -n "$b" ] && printf 'DOCUMENTS_BUCKET=%s\n' "$b" >> .env
fi
# DIRECTORY_*: RF-06 connected to Entra ID (Microsoft Graph). Read from SSM Parameter Store when
# both parameters exist (see README); without them user creation works as before. Never in git.
set_env() { grep -v "^$1=" .env > .env.tmp || true; printf '%s=%s\n' "$1" "$2" >> .env.tmp && mv .env.tmp .env; }
ssm() { aws ssm get-parameter --region "${AWS_REGION:-us-east-1}" --name "/gestor-mantenimiento/$1" \
  --with-decryption --query Parameter.Value --output text 2>/dev/null || true; }
if command -v aws >/dev/null; then
  dir_id=$(ssm directory-client-id); dir_secret=$(ssm directory-client-secret)
  if [ -n "$dir_id" ] && [ -n "$dir_secret" ]; then
    set_env DIRECTORY_PROVIDER graph
    set_env DIRECTORY_CLIENT_ID "$dir_id"
    set_env DIRECTORY_CLIENT_SECRET "$dir_secret"
  fi
  unset dir_secret
  # RF-05: real e-mail through Resend when its API key is in SSM.
  resend_key=$(ssm resend-api-key)
  if [ -n "$resend_key" ]; then
    set_env MAIL_PROVIDER resend
    set_env RESEND_API_KEY "$resend_key"
  fi
  unset resend_key
fi
umask 022
grep -q '^ORIGIN_VERIFY_SECRET=.' .env || { echo "Falta ORIGIN_VERIFY_SECRET en .env (ver README)"; exit 1; }
sudo docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
sudo docker compose -f docker-compose.yml -f docker-compose.prod.yml ps

# Daily backup at 06:00 UTC (03:00 in Chile). Persistent=true runs a missed backup at the next
# boot, since the Learner Lab stops the instance when the session ends.
if grep -q '^BACKUP_BUCKET=.' .env; then
  sudo tee /etc/systemd/system/gm-backup.service >/dev/null <<UNIT
[Unit]
Description=Respaldo de PostgreSQL a S3 (gestor de mantenimiento)
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
ExecStart=$PWD/scripts/backup-db.sh
UNIT
  sudo tee /etc/systemd/system/gm-backup.timer >/dev/null <<UNIT
[Unit]
Description=Respaldo diario de PostgreSQL a S3

[Timer]
OnCalendar=*-*-* 06:00:00 UTC
Persistent=true
RandomizedDelaySec=10min

[Install]
WantedBy=timers.target
UNIT
  sudo systemctl daemon-reload
  sudo systemctl enable --now gm-backup.timer
  systemctl list-timers gm-backup.timer --no-pager
fi
