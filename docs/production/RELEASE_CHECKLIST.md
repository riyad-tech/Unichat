# UniChat — Production Release Checklist (v1.0.0)

Every item marked `[ ]` is a mandatory pre-launch gate before flipping production DNS.

## 1. Environment & Secrets Configuration
- [x] Production & staging environment templates created (`infra/env/.env.production.example`, `infra/env/.env.staging.example`)
- [x] `infra/scripts/deploy.sh` guards against forbidden dev credentials (`Password@123`, `CHANGE_ME`, default secrets)
- [ ] Generate unique production `APP_KEY`, `REVERB_APP_KEY`, `REVERB_APP_SECRET`, MySQL passwords, and Redis password
- [ ] Set `APP_ENV=production`, `APP_DEBUG=false`, `LOG_LEVEL=warning`
- [ ] Confirm `DiuDemoSeeder` is **NOT** executed in production; create initial Super Admin securely via CLI

## 2. Database, Backup & Restore Verification
- [x] All 25 migrations verified on SQLite + `CoreRbacSeeder` & `GlobalSettingSeeder` idempotent
- [x] `infra/scripts/backup-mysql.sh` syntax-validated (`bash -n`) and local SQLite backup/restore integrity verified
- [ ] Run `php artisan migrate --force` and full `php artisan test` against **MySQL 8.4** on staging
- [ ] Execute live `backup-mysql.sh` against staging MySQL 8.4 and perform a full restore into a scratch MySQL schema to confirm zero corruption and measure RTO

## 3. Realtime, Queues & External Providers
- [ ] Provision Redis (`infra/redis/redis.prod.conf`) and verify `QUEUE_CONNECTION=redis`, `CACHE_STORE=redis`, `SESSION_DRIVER=redis`
- [ ] Start Laravel Reverb (`php artisan reverb:start`) behind Nginx WSS proxy (`/app`) and verify private channel auth (`/broadcasting/auth`) from two separate browsers
- [ ] Start Horizon / Queue Workers (`default,notifications,reminders,messaging`) and Cron Scheduler (`* * * * * php artisan schedule:run`)
- [ ] Verify scheduled jobs fire: `DispatchDueRemindersJob` and `unichat:prune-presence`
- [ ] Provision private S3-compatible bucket (block all public access), configure `FILESYSTEM_DISK=s3`, and verify upload + authenticated download of ID cards and chat attachments
- [ ] Configure production SMTP/SES mail provider and verify OTP email deliverability (SPF, DKIM, DMARC)
- [ ] Provision Firebase project, supply service account JSON on backend, and verify live Android + iOS push delivery

## 4. Security, Legal & Compliance
- [x] Multi-university tenant isolation, RBAC policies, OTP brute-force protection, and security headers verified (`65/65` PHPUnit tests)
- [x] Self-service Account Deletion workflow implemented (`DELETE /api/v1/auth/account` + Web Profile UI)
- [x] Privacy Policy template created ([docs/legal/PRIVACY_POLICY.md](../legal/PRIVACY_POLICY.md))
- [x] Terms of Service template created ([docs/legal/TERMS_OF_SERVICE.md](../legal/TERMS_OF_SERVICE.md))
- [x] Data Retention Policy created ([docs/legal/DATA_RETENTION_POLICY.md](../legal/DATA_RETENTION_POLICY.md))
- [x] Security Incident Response Procedure created ([docs/security/INCIDENT_RESPONSE_PROCEDURE.md](../security/INCIDENT_RESPONSE_PROCEDURE.md))
- [ ] Replace legal template placeholders (`[Insert Operating Organization Legal Name]`, contact email) and publish public URLs for App Store / Play Store submission

## 5. Monitoring, Error Reporting & Rollback
- [x] Healthcheck endpoint (`/api/v1/health`) and rollback script (`infra/scripts/rollback.sh`) in place
- [x] Logrotate configuration created (`infra/logrotate/unichat`)
- [ ] Connect Sentry (or Bugsnag/Flare) DSN for Laravel backend and Next.js frontends
- [ ] Configure external uptime monitor (Cloudflare Health Checks / BetterStack / UptimeRobot) on `api`, `app`, `admin`, and Reverb WSS
- [ ] Exempt trusted internal health-check probes or separate `/api/v1/health` from per-IP `throttle:api` (120/min) if aggressive monitoring intervals are used
- [ ] Rehearse `infra/scripts/rollback.sh` on staging before production launch

## 6. Performance & Load Gates (Staging Cluster)
- [ ] Run staging load test at **100**, **500**, and **1,000** concurrent virtual users (multi-IP / distinct user tokens) measuring API P95 < 300ms, 0% 5xx errors, MySQL slow query log, Redis queue lag, and Reverb WebSocket stability

## 7. Mobile App Release (Android & iOS)
- [ ] Install Flutter SDK on CI / build host and run `flutter analyze` + `flutter test`
- [ ] Supply `google-services.json` (Android) and `GoogleService-Info.plist` (iOS)
- [ ] Build signed Android `.aab` and iOS `.ipa` following `apps/mobile/store/metadata.md`
- [ ] Verify deep links (`unichat://` / Universal Links / App Links) and push notification tap routing on physical Android and iOS devices
