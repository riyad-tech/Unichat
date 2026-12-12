# UniChat Security Incident Response Procedure

## 1. Severity Classification
- **SEV-1 (Critical):** Suspected cross-university tenant data leak, authentication/RBAC bypass, leaked production secret/private key, or unauthorized exposure of private S3 files. **Response SLA: Immediate (< 15 min).**
- **SEV-2 (High):** Active brute-force/DDoS bypassing edge WAF, privilege escalation within a single university, or widespread service outage. **Response SLA: < 1 hour.**
- **SEV-3 (Medium):** Isolated abuse/harassment report, non-critical XSS/validation bug, or single-channel notification outage. **Response SLA: < 24 hours.**

## 2. Containment Playbook (First 30 Minutes)
1. **Verify & Triage:** Inspect `audit_logs`, `security_login_logs`, Nginx access logs, and error tracker (Sentry) using `X-Request-ID`.
2. **Isolate Compromised Accounts / Tokens:**
   - Suspend compromised user via Super Admin panel (`POST /api/v1/super-admin/users/{id}/suspend`) or revoke Sanctum tokens in DB (`DELETE FROM personal_access_tokens WHERE tokenable_id = ...`).
3. **Rotate Secrets (if credential exposure suspected):**
   - Rotate `APP_KEY` (forces session invalidation), `REVERB_APP_SECRET`, MySQL/Redis passwords, S3 access keys, and Firebase service account JSON.
4. **Edge Mitigation:** Enable Cloudflare Under Attack Mode / tighten WAF rate limits on `/api/v1/auth/*`.
5. **Rollback Bad Release:** Execute `./infra/scripts/rollback.sh <previous_image_tag>` if a recent deployment introduced the regression.

## 3. Eradication, Recovery & Notification
1. Patch the root cause with a dedicated regression test in `tests/Feature/Security/`.
2. Verify private S3 bucket block-public-access policy and database integrity.
3. Notify affected university administrators and users within statutory timeframes (e.g., 72 hours for reportable personal data breaches) with transparent scope and remediation details.
4. Conduct a blameless post-mortem within 5 business days and update `docs/security/security-standards.md`.
