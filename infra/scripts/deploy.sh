#!/usr/bin/env bash
set -euo pipefail

# Zero-downtime-oriented production deployment script with strict security pre-flight checks.
# Usage: RELEASE_TAG=v1.0.0 ./infra/scripts/deploy.sh

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${BACKEND_ENV_FILE:-${ROOT_DIR}/infra/env/.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-${ROOT_DIR}/docker-compose.prod.yml}"
RELEASE_TAG="${RELEASE_TAG:?RELEASE_TAG must be provided (e.g. v1.0.0)}"
STATE_DIR="${STATE_DIR:-/var/lib/unichat}"

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "[ABORT] Production env file not found: ${ENV_FILE}" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "${ENV_FILE}"
set +a

echo "[1/7] Running production security pre-flight checks..."
if [[ "${APP_ENV:-}" != "production" ]]; then
  echo "[ABORT] APP_ENV must be 'production' (got '${APP_ENV:-unset}')." >&2
  exit 1
fi
if [[ "${APP_DEBUG:-true}" != "false" ]]; then
  echo "[ABORT] APP_DEBUG must be 'false' in production." >&2
  exit 1
fi
for forbidden in "Password@123" "unichat_secret" "root_secret" "CHANGE_ME" "unichat_minio_secret"; do
  if grep -qF "${forbidden}" "${ENV_FILE}"; then
    echo "[ABORT] Sample/placeholder secret '${forbidden}' detected in ${ENV_FILE}." >&2
    exit 1
  fi
done
if [[ -z "${APP_KEY:-}" || "${APP_KEY}" == "base64:CHANGE_ME" ]]; then
  echo "[ABORT] Valid APP_KEY must be generated via php artisan key:generate." >&2
  exit 1
fi

echo "[2/7] Recording current release for rollback..."
mkdir -p "${STATE_DIR}"
if [[ -f "${STATE_DIR}/current_release" ]]; then
  cp "${STATE_DIR}/current_release" "${STATE_DIR}/previous_release"
fi

echo "[3/7] Taking pre-deployment MySQL backup..."
if [[ "${SKIP_PREDEPLOY_BACKUP:-false}" != "true" ]]; then
  BACKEND_ENV_FILE="${ENV_FILE}" COMPOSE_FILE="${COMPOSE_FILE}" "${ROOT_DIR}/infra/scripts/backup-mysql.sh"
fi

echo "[4/7] Building / pulling release ${RELEASE_TAG}..."
export RELEASE_TAG
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" build --pull

echo "[5/7] Starting updated application services..."
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" up -d --remove-orphans

echo "[6/7] Running migrations, optimizing caches, and restarting workers..."
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T backend php artisan migrate --force
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T backend php artisan config:cache
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T backend php artisan route:cache
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T backend php artisan view:cache
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T backend php artisan event:cache
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T backend php artisan queue:restart
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T reverb php artisan reverb:restart || true

echo "${RELEASE_TAG}" > "${STATE_DIR}/current_release"

echo "[7/7] Running post-deployment healthcheck..."
BACKEND_ENV_FILE="${ENV_FILE}" COMPOSE_FILE="${COMPOSE_FILE}" "${ROOT_DIR}/infra/scripts/healthcheck.sh"

echo "[OK] Production deployment ${RELEASE_TAG} completed and verified."
