#!/usr/bin/env bash
set -euo pipefail

# Encrypted, consistent MySQL 8.4 backup script with optional S3/R2 off-site sync & retention.
# Schedule via host cron (UTC): 0 2 * * * /opt/unichat/infra/scripts/backup-mysql.sh >> /var/log/unichat/backup.log 2>&1

ENV_FILE="${BACKEND_ENV_FILE:-/opt/unichat/infra/env/.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-/opt/unichat/docker-compose.prod.yml}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/unichat/mysql}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "[ERROR] Missing env file: ${ENV_FILE}" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "${ENV_FILE}"
set +a

mkdir -p "${BACKUP_DIR}"
chmod 0700 "${BACKUP_DIR}"

RAW_FILE="${BACKUP_DIR}/unichat_${DB_DATABASE}_${TIMESTAMP}.sql.gz"
FINAL_FILE="${RAW_FILE}"

echo "[INFO] Starting MySQL backup at ${TIMESTAMP} UTC..."

docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T mysql \
  mysqldump \
    --single-transaction \
    --quick \
    --routines \
    --triggers \
    --hex-blob \
    --default-character-set=utf8mb4 \
    -u"${DB_USERNAME}" \
    -p"${DB_PASSWORD}" \
    "${DB_DATABASE}" | gzip -9 > "${RAW_FILE}"

chmod 0600 "${RAW_FILE}"

# Optional symmetric AES-256-GCM / CBC encryption when BACKUP_ENCRYPTION_PASSPHRASE is set
if [[ -n "${BACKUP_ENCRYPTION_PASSPHRASE:-}" ]]; then
  FINAL_FILE="${RAW_FILE}.enc"
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt \
    -in "${RAW_FILE}" \
    -out "${FINAL_FILE}" \
    -pass env:BACKUP_ENCRYPTION_PASSPHRASE
  rm -f "${RAW_FILE}"
  chmod 0600 "${FINAL_FILE}"
fi

sha256sum "${FINAL_FILE}" > "${FINAL_FILE}.sha256"
chmod 0600 "${FINAL_FILE}.sha256"

# Optional off-site upload to private S3/R2 bucket
if [[ -n "${BACKUP_S3_BUCKET:-}" ]] && command -v aws >/dev/null 2>&1; then
  ENDPOINT_ARGS=()
  if [[ -n "${AWS_ENDPOINT:-}" ]]; then
    ENDPOINT_ARGS=(--endpoint-url "${AWS_ENDPOINT}")
  fi
  aws s3 cp "${FINAL_FILE}" "s3://${BACKUP_S3_BUCKET}/mysql/$(basename "${FINAL_FILE}")" "${ENDPOINT_ARGS[@]}" --sse AES256
  aws s3 cp "${FINAL_FILE}.sha256" "s3://${BACKUP_S3_BUCKET}/mysql/$(basename "${FINAL_FILE}.sha256")" "${ENDPOINT_ARGS[@]}" --sse AES256
  echo "[INFO] Uploaded encrypted backup to s3://${BACKUP_S3_BUCKET}/mysql/"
fi

# Prune local backups older than retention policy
find "${BACKUP_DIR}" -type f -name "unichat_*" -mtime "+${RETENTION_DAYS}" -delete

echo "[OK] Backup completed: ${FINAL_FILE}"
