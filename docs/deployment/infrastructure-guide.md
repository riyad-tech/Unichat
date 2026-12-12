# UniChat — Deployment & Infrastructure Guide

## 1. Local Development Requirements

| Component | Required Version | Purpose |
| :--- | :--- | :--- |
| PHP | `8.4+` (with `pdo_mysql`, `mbstring`, `intl`, `bcmath`, `pcntl`, `sockets`, `zip`, `gd`, `redis` or `predis`) | Laravel 13 API, Reverb, Queues |
| Composer | `2.8+` | Backend PHP dependencies |
| MySQL | `8.4` (`utf8mb4_unicode_ci`, UTC timezone) | Primary relational store |
| Redis | `7.x` | Cache, Queues, Rate Limits, Reverb scaling |
| Node.js / npm | `24.x` (min `20.9+`) / `11.x` | Next.js Web & Admin apps + workspace packages |
| Flutter / Dart | Latest Stable (`3.x`) + Xcode / Android Studio | Android & iOS mobile builds |
| Docker & Compose | Docker Desktop / OrbStack / Engine 26+ | Reproducible local infra (MySQL, Redis, MinIO, Nginx, PHP-FPM) |

### Local Workflow Options
1. **Docker Compose (Recommended once Docker is installed)**:
   ```bash
   docker compose up -d
   docker compose exec backend php artisan migrate
   ```
   Services exposed locally:
   - API + Reverb proxy via Nginx: `http://localhost:8080`
   - Reverb direct WS: `ws://localhost:8081`
   - MySQL 8.4: `127.0.0.1:3306`
   - Redis 7.4: `127.0.0.1:6379`
   - MinIO S3 API / Console: `http://localhost:9000` / `http://localhost:9001`
2. **Native macOS Services**:
   - Start Homebrew MySQL 8.4 (`brew services start mysql@8.4`) and Redis (`brew install redis && brew services start redis`).
   - Run backend: `npm run backend:serve`, `npm run backend:reverb`, `npm run backend:queue`.
   - Run frontends: `npm run dev:web` (port `3000`), `npm run dev:admin` (port `3001`).

---

## 2. Production Architecture

```text
Internet
  │
  ▼
Cloudflare (DNS, TLS 1.3, DDoS, WAF, Bot Fight, Rate Limiting)
  ├── unichat.app        ──► Next.js Web (apps/web)
  ├── admin.unichat.app  ──► Next.js Admin (apps/admin) [Cloudflare Access / strict WAF]
  ├── api.unichat.app    ──► Nginx ──► PHP 8.4-FPM (Laravel 13 API)
  └── ws.unichat.app     ──► Nginx (Upgrade: websocket) ──► Laravel Reverb Cluster (Redis Pub/Sub)
                                      │
          ┌───────────────────────────┼─────────────────────────────┐
          ▼                           ▼                             ▼
    MySQL 8.4 (Primary/Replica)   Redis Cluster             Private S3 / R2 Bucket
    + Automated Backups           (Queues/Cache/PubSub)     (Pre-signed URLs only)
```

### Process Supervision (Backend Host / Containers)
- `php-fpm`: HTTP `/api/v1/*` workers (tuned `pm.max_children` per host RAM).
- `reverb`: `php artisan reverb:start --host=0.0.0.0 --port=8080` behind Nginx TLS/WS proxy with `REVERB_SCALING_ENABLED=true`.
- `queue-high`: `php artisan queue:work redis --queue=high,notifications,default --tries=3 --backoff=5,30,120`.
- `queue-imports`: Dedicated worker pool for `imports,files` so large bulk CSV uploads never starve live notifications.
- `scheduler`: System cron running `* * * * * php /var/www/html/artisan schedule:run` in **UTC**.

---

## 3. Critical Production Environment Variables

### Backend (`apps/backend/.env`)
- `APP_ENV=production`, `APP_DEBUG=false`, `APP_TIMEZONE=UTC`
- `DB_CONNECTION=mysql`, `DB_HOST`, `DB_PORT=3306`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`
- `CACHE_STORE=redis`, `QUEUE_CONNECTION=redis`, `SESSION_DRIVER=redis`, `BROADCAST_CONNECTION=reverb`
- `REDIS_CLIENT=phpredis` (production Docker) or `predis` (local without phpredis extension)
- `REVERB_APP_ID`, `REVERB_APP_KEY`, `REVERB_APP_SECRET`, `REVERB_HOST`, `REVERB_PORT=443`, `REVERB_SCHEME=https`, `REVERB_SCALING_ENABLED=true`
- `FILESYSTEM_DISK=s3`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_DEFAULT_REGION`, `AWS_BUCKET`, `AWS_ENDPOINT`
- `FCM_PROJECT_ID`, `FCM_CREDENTIALS_PATH` (mounted secret file, never in Git)
- `UNICHAT_DEFAULT_TIMEZONE=Asia/Dhaka`

### Web (`apps/web/.env.local`) & Admin (`apps/admin/.env.local`)
- `NEXT_PUBLIC_API_BASE_URL=https://api.unichat.app/api/v1`
- `NEXT_PUBLIC_REVERB_APP_KEY`, `NEXT_PUBLIC_REVERB_HOST=ws.unichat.app`, `NEXT_PUBLIC_REVERB_PORT=443`, `NEXT_PUBLIC_REVERB_SCHEME=https`
- `NEXT_PUBLIC_DEFAULT_TIMEZONE=Asia/Dhaka`

---

## 4. CI/CD Quality Gates

Every pull request must pass automated checks before merge:
1. **Backend**: `composer validate`, Laravel Pint formatting check, static analysis (Larastan/PHPStan when added), `php artisan test` (including cross-tenant isolation tests).
2. **Packages & Web/Admin**: `npm run typecheck`, `npm run lint`, `npm run build:web`, `npm run build:admin`.
3. **Mobile**: `flutter analyze`, `flutter test`, release dry-run builds for Android/iOS.
4. **Database Safety**: Zero-downtime migration review (additive migrations first, backfill via queue, destructive drops in a follow-up release).

---

## 5. Backups, Observability & Disaster Recovery

- **MySQL Backups**: Daily full encrypted snapshots + continuous binlog/point-in-time recovery (PITR); target **RPO ≤ 5 minutes**, **RTO ≤ 30 minutes**.
- **Object Storage**: S3/R2 bucket versioning + lifecycle rule for soft-deleted attachments.
- **Structured JSON Logging**: Every backend log line includes `request_id`, `university_id`, and `user_id` for rapid incident correlation.
- **Health Probes**: `GET /api/v1/health` checks app boot, UTC clock, and optional deep readiness (`/api/v1/health` lightweight liveness for load balancers).
