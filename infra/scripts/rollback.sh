#!/usr/bin/env bash
set -euo pipefail

# Deterministic production rollback script.
# Usage: ./infra/scripts/rollback.sh [TARGET_TAG] [--rollback-migration]

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${BACKEND_ENV_FILE:-${ROOT_DIR}/infra/env/.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-${ROOT_DIR}/docker-compose.prod.yml}"
STATE_DIR="${STATE_DIR:-/var/lib/unichat}"

TARGET_TAG="${1:-}"
ROLLBACK_MIGRATION="${2:-}"

if [[ -z "${TARGET_TAG}" ]]; then
  if [[ ! -f "${STATE_DIR}/previous_release" ]]; then
    echo "[ABORT] No previous_release recorded and no TARGET_TAG supplied." >&2
    exit 1
  fi
  TARGET_TAG="$(cat "${STATE_DIR}/previous_release")"
fi

echo "[WARN] Rolling back UniChat production stack to release: ${TARGET_TAG}"
export RELEASE_TAG="${TARGET_TAG}"

if [[ "${ROLLBACK_MIGRATION}" == "--rollback-migration" ]]; then
  echo "[INFO] Rolling back last migration batch before swapping containers..."
  docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T backend php artisan migrate:rollback --step=1 --force
fi

docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" up -d --no-build --remove-orphans

docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T backend php artisan optimize:clear
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T backend php artisan config:cache
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T backend php artisan route:cache
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T backend php artisan queue:restart
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T reverb php artisan reverb:restart || true

echo "${TARGET_TAG}" > "${STATE_DIR}/current_release"

BACKEND_ENV_FILE="${ENV_FILE}" COMPOSE_FILE="${COMPOSE_FILE}" "${ROOT_DIR}/infra/scripts/healthcheck.sh"
echo "[OK] Rollback to ${TARGET_TAG} completed and healthcheck passed."
