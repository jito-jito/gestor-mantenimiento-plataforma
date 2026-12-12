#!/usr/bin/env bash
# Installs Docker on an Amazon Linux 2023 EC2 instance, clones (or updates) the five repos
# side by side and starts the production stack. Safe to run again to deploy new commits.
# Usage on the instance (the secret is only needed the first time; it is kept in .env):
#   curl -fsSL https://raw.githubusercontent.com/jito-jito/gestor-mantenimiento-plataforma/main/scripts/deploy-ec2.sh | ORIGIN_VERIFY_SECRET=... bash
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
# Shared secret that API Gateway adds as the X-Origin-Verify header; Nginx rejects requests without it.
if [ -n "${ORIGIN_VERIFY_SECRET:-}" ]; then
  umask 077 && printf 'ORIGIN_VERIFY_SECRET=%s\n' "$ORIGIN_VERIFY_SECRET" > .env
fi
[ -f .env ] || { echo "Falta .env con ORIGIN_VERIFY_SECRET (ver README)"; exit 1; }
sudo docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
sudo docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
