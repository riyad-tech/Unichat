#!/usr/bin/env bash
set -euo pipefail

# Uptime & service readiness probe for UniChat production stack.
# Schedule via cron every 2 minutes or call from deploy/rollback scripts.

ENV_FILE="${BACKEND_ENV_FILE:-/opt/unichat/infra/env/.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-/opt/unichat/docker-compose.prod.yml}"
API_HEALTH_URL="${API_HEALTH_URL:-https://api.example.com/api/v1/health}"
WEB_URL="${WEB_URL:-https://app.example.com/login}"
ADMIN_URL="${ADMIN_URL:-https://admin.example.com/login}"
MAX_FAILED_JOBS="${MAX_FAILED_JOBS:-25}"
ALERT_WEBHOOK_URL="${ALERT_WEBHOOK_URL:-}"

FAILURES=()

alert() {
  local msg="$1"
  echo "[ALERT] ${msg}" >&2
  FAILURES+=("${msg}")
}

check_http() {
  local label="$1"
  local url="$2"
  local code
  code="$(curl -fsS -o /dev/null -w "%{http_code}" --max-time 10 "${url}" 2>/dev/null || echo "000")"
  if [[ "${code}" != "200" ]]; then
    alert "${label} returned HTTP ${code} (${url})"
  fi
}

check_http "API Health" "${API_HEALTH_URL}"
check_http "Student Web" "${WEB_URL}"
check_http "Admin Console" "${ADMIN_URL}"

if [[ -f "${ENV_FILE}" && -f "${COMPOSE_FILE}" ]] && command -v docker >/dev/null 2>&1; then
  if ! docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T backend php artisan about --only=environment >/dev/null 2>&1; then
    alert "Backend PHP container failed artisan readiness check"
  fi

  FAILED_COUNT="$(docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T backend \
    php -r 'require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); echo Illuminate\Support\Facades\DB::table("failed_jobs")->count();' 2>/dev/null || echo "0")"

  if [[ "${FAILED_COUNT}" =~ ^[0-9]+$ ]] && (( FAILED_COUNT > MAX_FAILED_JOBS )); then
    alert "Queue failed_jobs backlog exceeded threshold (${FAILED_COUNT} > ${MAX_FAILED_JOBS})"
  fi
fi

if (( ${#FAILURES[@]} > 0 )); then
  SUMMARY="$(printf '%s; ' "${FAILURES[@]}")"
  if [[ -n "${ALERT_WEBHOOK_URL}" ]]; then
    curl -fsS -X POST -H "Content-Type: application/json" \
      -d "{\"text\":\"UniChat Production Health Alert: ${SUMMARY}\"}" \
      "${ALERT_WEBHOOK_URL}" >/dev/null 2>&1 || true
  fi
  exit 1
fi

echo "[OK] All UniChat uptime and readiness checks passed."
