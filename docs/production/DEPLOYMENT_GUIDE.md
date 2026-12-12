# UniChat — Phase 14 Production Deployment & Verification Guide

This runbook consolidates staging verification, load testing, production deployment, backup/restore drills, monitoring, and rollback for **UniChat v1.0.0**.

For low-level Docker, Nginx, Cloudflare, OPcache, and mobile signing configuration details, also see [docs/deployment/production-deployment-guide.md](../deployment/production-deployment-guide.md).

---

## 1. Architecture & Target Domains

| Service | Production Domain | Container / Port |
| :--- | :--- | :--- |
| **Student Web App (`apps/web`)** | `https://app.example.com` | `unichat-web` (`3000`) |
| **Admin & Teacher Console (`apps/admin`)** | `https://admin.example.com` | `unichat-admin` (`3001`) |
| **Laravel API (`apps/backend`)** | `https://api.example.com` | `unichat-api` (`9000` via Nginx) |
| **Laravel Reverb WebSocket** | `wss://api.example.com/app` | `unichat-reverb` (`8080` via Nginx) |
| **Private File Storage** | `files.example.com` (S3/R2 private bucket, streamed via API) | S3-compatible private bucket |
| **Queue Workers & Scheduler** | Internal | `unichat-worker` + `unichat-scheduler` |
| **MySQL 8.4 & Redis** | Internal VPC only | `unichat-mysql` (`3306`), `unichat-redis` (`6379`) |

---

## 2. Step 1 — Staging Environment Boot & Verification

1. Provision a Linux VPS (Ubuntu 24.04 LTS, minimum 4 vCPU / 8 GB RAM for staging; 8 vCPU / 16 GB RAM recommended for 1,000 concurrent production users).
2. Clone repository and prepare environment:
   ```bash
   git clone https://github.com/riyad-tech/Unichat.git /opt/unichat
   cd /opt/unichat
   cp infra/env/.env.staging.example .env.staging
   # Populate real secrets (NEVER use Password@123 or CHANGE_ME)
   ```
3. Build and launch staging stack:
   ```bash
   docker compose -f docker-compose.prod.yml -f docker-compose.staging.yml --env-file .env.staging up -d --build
   ```
4. Run migrations, RBAC/settings seeders, and full PHPUnit suite against **MySQL 8.4**:
   ```bash
   docker compose -f docker-compose.prod.yml exec api php artisan migrate --force
   docker compose -f docker-compose.prod.yml exec api php artisan db:seed --class=CoreRbacSeeder --force
   docker compose -f docker-compose.prod.yml exec api php artisan db:seed --class=GlobalSettingSeeder --force
   docker compose -f docker-compose.prod.yml exec api php artisan test
   ```

---

## 3. Step 2 — Mandatory Staging Load Test (100 / 500 / 1,000 Concurrent Users)

Run `k6` from a separate load-generator VM against staging (using a pool of pre-seeded staging user tokens so per-user rate limits reflect realistic university traffic):

```bash
# Example staged ramp: 100 -> 500 -> 1,000 VUs
k6 run --vus 100 --duration 2m scripts/k6-unichat-load.js
k6 run --vus 500 --duration 3m scripts/k6-unichat-load.js
k6 run --vus 1000 --duration 5m scripts/k6-unichat-load.js
```

**Pass Criteria Before Production Cutover:**
- API P95 response time `< 300 ms` across `/notice-center`, `/conversations`, `/routines/student`, `/calendar/view`
- HTTP `5xx` error rate `0.00%`
- Redis queue backlog drains cleanly (`< 5s` lag for notification & reminder jobs)
- Reverb WebSocket maintains stable private channel subscriptions without memory leak
- MySQL slow query log shows zero unindexed full-table scans

---

## 4. Step 3 — Database Backup & Restore Drill

1. Trigger encrypted MySQL dump:
   ```bash
   ./infra/scripts/backup-mysql.sh
   ```
2. Restore into a staging verification database and validate row counts & foreign key integrity:
   ```bash
   gunzip -c /var/backups/unichat/unichat_<timestamp>.sql.gz | \
     docker compose -f docker-compose.prod.yml exec -T mysql \
     mysql -u root -p"$MYSQL_ROOT_PASSWORD" unichat_restore_verify
   ```
3. Schedule automated daily backups via cron (`0 2 * * * /opt/unichat/infra/scripts/backup-mysql.sh`) with off-site encrypted S3 sync.

---

## 5. Step 4 — Production Deployment (Manual Trigger Only)

> **Do not deploy until all blockers in `KNOWN_ISSUES.md` and `RELEASE_CHECKLIST.md` are signed off.**

```bash
cd /opt/unichat
cp infra/env/.env.production.example .env.production
# Fill all production secrets, S3 keys, SMTP, Sentry DSN, and Firebase service account path

./infra/scripts/deploy.sh v1.0.0
./infra/scripts/healthcheck.sh
```

### Immediate Rollback Procedure
If healthcheck fails or a critical regression appears post-deploy:
```bash
./infra/scripts/rollback.sh <previous_release_tag>
./infra/scripts/healthcheck.sh
```

---

## 6. Monitoring, Logs & Maintenance
- **Log Rotation:** Install `infra/logrotate/unichat` into `/etc/logrotate.d/unichat`.
- **Error Tracking:** Configure `SENTRY_LARAVEL_DSN` in `.env.production` and `NEXT_PUBLIC_SENTRY_DSN` in web/admin build args.
- **Uptime Alerts:** Monitor `https://api.example.com/api/v1/health`, `https://app.example.com`, `https://admin.example.com`, and Reverb WSS handshake every 60s with PagerDuty/Slack alerts.
- **Incident Response:** Follow [docs/security/INCIDENT_RESPONSE_PROCEDURE.md](../security/INCIDENT_RESPONSE_PROCEDURE.md).
