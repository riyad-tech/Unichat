## Summary

<!-- Describe what this PR changes and why. -->

## Related Issue

<!-- Closes #123 -->

## Affected Workspaces

- [ ] `apps/backend` (Laravel 13 API)
- [ ] `apps/web` (Student Web App)
- [ ] `apps/admin` (Admin & Teacher Console)
- [ ] `apps/mobile` (Flutter Android & iOS)
- [ ] `packages/*` (Shared Types / Design Tokens / Config)
- [ ] `infra/` or `docs/`

## Verification Checklist

- [ ] Multi-university (`university_id`) tenant isolation verified server-side
- [ ] Server-side RBAC / Policy authorization enforced
- [ ] All timestamps stored and exchanged in UTC
- [ ] `php artisan test` passes (if backend changed)
- [ ] `npm run typecheck` passes (if web/admin/packages changed)
- [ ] Documentation updated where applicable
