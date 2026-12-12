# UniChat — Complete Production Deployment & Mobile Release Guide

This runbook covers deploying UniChat to a hardened Linux VPS or cloud server using Docker, Nginx, Laravel 13, MySQL 8.4, Redis 7.4, Laravel Reverb, S3/R2 private storage, and Cloudflare, plus Android & iOS store release procedures.

---

## 1. Environment Separation (Dev / Staging / Production)

| Environment | Compose Stack | Env File | Domains |
| :--- | :--- | :--- | :--- |
| **Development** | `docker-compose.yml` | `apps/backend/.env` | `localhost:3000`, `localhost:3001`, `localhost:8000` |
| **Staging** | `docker-compose.prod.yml` + `docker-compose.staging.yml` | `infra/env/.env.staging` (`0600`) | `app.staging.example.com`, `admin.staging.example.com`, `api.staging.example.com` |
| **Production** | `docker-compose.prod.yml` | `infra/env/.env.production` (`0600`) | `app.example.com`, `admin.example.com`, `api.example.com`, `files.example.com` |

> **Never deploy development credentials, sample passwords (`Password@123`, `unichat_secret`, `root_secret`), or demo seeders (`DiuDemoSeeder`) into production.** Only run `CoreRbacSeeder` and `GlobalSettingSeeder` in production (`php artisan db:seed --class=CoreRbacSeeder --force && php artisan db:seed --class=GlobalSettingSeeder --force`).

---

## 2. Linux Host Preparation & Firewall

1. Provision Ubuntu 24.04 LTS (minimum recommended: 4 vCPU, 8 GB RAM, 100 GB NVMe SSD) with SSH key-only login (`PasswordAuthentication no`, `PermitRootLogin no`).
2. Install Docker Engine 26+, Docker Compose plugin, `ufw`, `fail2ban`, `logrotate`, `awscli` (for S3/R2 backup sync), and `certbot`.
3. Configure UFW firewall — expose **only** SSH (`22`), HTTP (`80`), and HTTPS (`443`). Never expose MySQL (`3306`), Redis (`6379`), PHP-FPM (`9000`), or Reverb (`8080`) publicly:
   ```bash
   sudo ufw default deny incoming
   sudo ufw default allow outgoing
   sudo ufw allow 22/tcp
   sudo ufw allow 80/tcp
   sudo ufw allow 443/tcp
   sudo ufw enable
   ```
4. Set host timezone to UTC (`sudo timedatectl set-timezone UTC`).

---

## 3. Secure Environment Variables & Secrets

1. Copy the production template and lock permissions:
   ```bash
   cp infra/env/.env.production.example infra/env/.env.production
   chmod 0600 infra/env/.env.production
   ```
2. Generate cryptographically strong secrets (never reuse values across environments):
   - `APP_KEY`: `openssl rand -base64 32` (prefix with `base64:`)
   - `DB_PASSWORD`, `DB_ROOT_PASSWORD`, `REDIS_PASSWORD`, `REVERB_APP_SECRET`, `BACKUP_ENCRYPTION_PASSPHRASE`: `openssl rand -hex 32`
3. Mount the Firebase Admin service account JSON read-only at `/etc/unichat/secrets/firebase-service-account.json` with `chmod 0400`.
4. Verify `APP_ENV=production` and `APP_DEBUG=false`. (`infra/scripts/deploy.sh` automatically aborts if `APP_DEBUG=true` or sample passwords are present.)

---

## 4. Cloudflare & HTTPS Configuration

1. Create DNS records in Cloudflare (Proxied — orange cloud):
   - `A` `app.example.com` → `<SERVER_IP>`
   - `A` `admin.example.com` → `<SERVER_IP>`
   - `A` `api.example.com` → `<SERVER_IP>`
   - `CNAME` `files.example.com` → private R2/S3 custom domain (or `<SERVER_IP>` behind Nginx deny-by-default gateway)
2. Cloudflare SSL/TLS settings:
   - Mode: **Full (Strict)**
   - **Always Use HTTPS**: Enabled
   - **Minimum TLS Version**: TLS 1.2 (TLS 1.3 enabled)
   - **HSTS**: Enabled (`max-age=31536000; includeSubDomains; preload`)
   - **WebSockets**: Enabled (required for Laravel Reverb on `wss://api.example.com/app/<key>`)
3. **Cloudflare Zero Trust Access (Recommended for Admin Console):** Protect `admin.example.com` with Cloudflare Access policy (email OTP / Google Workspace / IP allowlist) in addition to UniChat's RBAC.
4. Issue Origin TLS certificate (Cloudflare Origin Certificate or Let's Encrypt Certbot wildcard/SAN covering `app.example.com`, `admin.example.com`, `api.example.com`, `files.example.com`) and mount at `/etc/letsencrypt`.
5. Update `example.com` in `infra/nginx/prod/unichat.conf` to your real domain.

---

## 5. Private S3-Compatible Storage & Permissions

1. Provision a **private** S3 or Cloudflare R2 bucket (`unichat-prod-private`) with **Block All Public Access = ON** and bucket versioning enabled.
2. Create an IAM/R2 API token scoped **only** to `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject`, and `s3:ListBucket` on `unichat-prod-private`.
3. Never make verification ID cards or chat/notice attachments publicly readable. All downloads stream through authenticated policy-checked Laravel endpoints (`Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`).
4. Inside the backend container (`infra/docker/php/Dockerfile.prod`), `www-data` owns `storage/` and `bootstrap/cache/` with `0775` permissions; application source files are read-only to non-root users.

---

## 6. Redis, Queues, Scheduler & Laravel Reverb

All four services are orchestrated in `docker-compose.prod.yml` with `restart: unless-stopped`:
- **Redis 7.4** (`infra/redis/redis.prod.conf`): Password-authenticated (`--requirepass`), AOF (`appendfsync everysec`) + RDB snapshots, `maxmemory-policy noeviction` so jobs are never silently dropped, dangerous commands (`FLUSHALL`, `FLUSHDB`, `CONFIG`, `DEBUG`) disabled.
- **Queue Workers**:
  - `queue-high`: Handles `high,notifications,default` (`--tries=3 --backoff=5,30,120 --max-time=3600`).
  - `queue-low`: Handles `imports,files,low` so heavy uploads never delay real-time notifications.
- **Laravel Scheduler** (`scheduler`): Runs `php artisan schedule:work` in UTC, triggering `DispatchDueRemindersJob` every minute and maintenance tasks.
- **Laravel Reverb** (`reverb`): Runs `php artisan reverb:start --host=0.0.0.0 --port=8080` with `REVERB_SCALING_ENABLED=true` over Redis Pub/Sub, proxied through Nginx `location /app` over TLS (`wss://`).

---

## 7. Automated Backups, Log Rotation, Error & Uptime Monitoring

1. **Automated Encrypted MySQL Backups**:
   Install daily UTC cron job on the host:
   ```cron
   0 2 * * * /opt/unichat/infra/scripts/backup-mysql.sh >> /var/log/unichat/backup.log 2>&1
   ```
   Backups are gzipped, optionally AES-256 encrypted (`BACKUP_ENCRYPTION_PASSPHRASE`), SHA-256 checksummed, uploaded to `BACKUP_S3_BUCKET`, and pruned locally after 30 days. Test restores monthly in staging.
2. **Log Rotation**:
   - Docker container stdout/stderr logs are capped at `20m x 5` files in `docker-compose.prod.yml`.
   - Install `infra/logrotate/unichat` into `/etc/logrotate.d/unichat` to rotate Laravel and Nginx logs daily (14-day compressed retention).
3. **Error Monitoring**:
   - Configure `SENTRY_LARAVEL_DSN` (or Bugsnag/Flare) in `infra/env/.env.production` for backend exception tracking, and enable Sentry/Crashlytics symbol uploads for Next.js and Flutter.
4. **Uptime & Queue Backlog Monitoring**:
   - Point external uptime monitors (Better Stack / UptimeRobot / Cloudflare Health Checks) at `https://api.example.com/api/v1/health`, `https://app.example.com/login`, and `https://admin.example.com/login`.
   - Schedule `infra/scripts/healthcheck.sh` every 2 minutes via cron with `ALERT_WEBHOOK_URL` to alert on HTTP errors or `failed_jobs` spikes.

---

## 8. Production Deployment & Rollback Strategy

### First-Time Production Bootstrap
```bash
cd /opt/unichat
RELEASE_TAG=v1.0.0 SKIP_PREDEPLOY_BACKUP=true ./infra/scripts/deploy.sh

# Seed ONLY core RBAC roles/permissions and global settings (NEVER seed demo data)
docker compose -f docker-compose.prod.yml --env-file ./infra/env/.env.production \
  exec -T backend php artisan db:seed --class=CoreRbacSeeder --force
docker compose -f docker-compose.prod.yml --env-file ./infra/env/.env.production \
  exec -T backend php artisan db:seed --class=GlobalSettingSeeder --force

# Bootstrap first Super Admin via secure interactive tinker / artisan command
```

### Standard Release Deployment
```bash
cd /opt/unichat
git fetch --tags && git checkout v1.0.1
RELEASE_TAG=v1.0.1 ./infra/scripts/deploy.sh
```
`deploy.sh` performs: security pre-flight check → pre-deploy MySQL backup → image build → container rollout → `migrate --force` → config/route/view/event caching → graceful `queue:restart` & `reverb:restart` → post-deploy `healthcheck.sh`.

### Instant Rollback
```bash
# Roll back to previously recorded release tag
./infra/scripts/rollback.sh

# Or roll back to a specific tag AND revert the last migration batch
./infra/scripts/rollback.sh v1.0.0 --rollback-migration
```
For destructive schema failures, restore the pre-deploy encrypted MySQL dump from `/var/backups/unichat/mysql/`.

---

## 9. Mobile Release (Android & iOS)

See [apps/mobile/store/metadata.md](../../apps/mobile/store/metadata.md), [apps/mobile/flutter_launcher_icons.yaml](../../apps/mobile/flutter_launcher_icons.yaml), and [apps/mobile/flutter_native_splash.yaml](../../apps/mobile/flutter_native_splash.yaml) for:
- Master app icons (`1024x1024`) & Light/Dark splash screen generation.
- Firebase production configs (`google-services.json` + `GoogleService-Info.plist` + APNs `.p8` key, never committed to Git).
- Obfuscated Android `.aab` (`flutter build appbundle --flavor prod --release`) and iOS `.ipa` (`flutter build ipa --release`) release build commands.
- Google Play & Apple App Store privacy disclosures, App Links / Universal Links verification, and final submission checklist.
