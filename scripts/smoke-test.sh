#!/usr/bin/env bash
# Smoke test of the full local environment (Docker Compose).
# Builds and starts PostgreSQL, the three services and the frontend, then checks:
#   - health of each service (including its database connection)
#   - RF-01 end to end through the frontend's Nginx: create and list an asset
#   - RBAC: a technician cannot create assets (403)
#   - /internal is not reachable through Nginx (404, CP-09)
# Usage: ./scripts/smoke-test.sh   (output also saved to smoke-test.log)
set -u
cd "$(dirname "$0")/.."
LOG=smoke-test.log
PASS=0; FAIL=0

check() { # name, expected status, actual status
  if [ "$2" = "$3" ]; then echo "OK    $1 ($3)"; PASS=$((PASS+1)); else echo "FALLA $1 (esperado $2, obtenido $3)"; FAIL=$((FAIL+1)); fi
}

{
  echo "== Smoke test $(date '+%Y-%m-%d %H:%M:%S')"
  if ! docker info >/dev/null 2>&1; then
    echo "Docker no responde; abriendo Docker Desktop..."
    open -a Docker 2>/dev/null
    for _ in $(seq 1 60); do docker info >/dev/null 2>&1 && break; sleep 2; done
  fi
  docker info >/dev/null 2>&1 || { echo "ERROR: Docker no está disponible"; exit 1; }
  echo "Docker $(docker version --format '{{.Server.Version}}')"

  echo "== Build y arranque"
  docker compose up -d --build || { echo "ERROR: docker compose up falló"; exit 1; }

  echo "== Esperando servicios"
  for port in 3001 3002 3003; do
    for _ in $(seq 1 60); do
      [ "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:$port/health/ready)" = "200" ] && break
      sleep 2
    done
  done

  echo "== Pruebas"
  for port in 3001 3002 3003; do
    check "health/ready puerto $port" 200 "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:$port/health/ready)"
  done
  check "frontend en http://localhost:8080" 200 "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:8080/)"

  CODE="SMK-$(date +%H%M%S)"
  check "ADMIN crea activo $CODE vía frontend" 201 "$(curl -s -o /tmp/gm-create.json -w '%{http_code}' \
    -X POST http://localhost:8080/api/v1/assets \
    -H 'Content-Type: application/json' -H 'X-Demo-Role: ADMIN' -H 'X-Demo-User: smoke-admin' \
    -d "{\"assetCode\":\"$CODE\",\"name\":\"Compresor smoke test\",\"model\":\"GA 37\"}")"
  cat /tmp/gm-create.json; echo

  LIST=$(curl -s "http://localhost:8080/api/v1/assets?q=$CODE" -H 'X-Demo-Role: TECHNICIAN' -H 'X-Demo-User: smoke-tech')
  if echo "$LIST" | grep -q "$CODE"; then echo "OK    TECHNICIAN ve el activo en el listado"; PASS=$((PASS+1)); else echo "FALLA TECHNICIAN no ve el activo: $LIST"; FAIL=$((FAIL+1)); fi

  check "TECHNICIAN no puede crear activos" 403 "$(curl -s -o /dev/null -w '%{http_code}' \
    -X POST http://localhost:8080/api/v1/assets \
    -H 'Content-Type: application/json' -H 'X-Demo-Role: TECHNICIAN' -H 'X-Demo-User: smoke-tech' \
    -d '{"assetCode":"SMK-NO","name":"No","model":"No"}')"
  check "sin identidad responde 401" 401 "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:8080/api/v1/assets)"

  check "/internal no se publica (CP-09)" 404 "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:8080/internal/v1/assets/1)"
  check "/api/internal no se publica (CP-09)" 404 "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:8080/api/internal/v1/assets/1)"

  echo "== Contenedores"
  docker compose ps
  echo "== Resultado: $PASS OK, $FAIL fallas"
  if [ "$FAIL" -gt 0 ]; then
    echo "== Logs (últimas 60 líneas por servicio)"
    docker compose logs --tail 60
  fi
} 2>&1 | tee "$LOG"
