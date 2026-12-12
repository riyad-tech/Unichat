# Contributing to UniChat

Thank you for contributing to **UniChat**! Please follow these guidelines to keep the codebase clean, secure, and consistent across all workspaces.

## Engineering Rules

1. **Multi-University Isolation First** — Every university-scoped query, route, policy, and WebSocket channel must enforce `university_id` scoping server-side. Never hardcode institution-specific logic.
2. **UTC Storage Everywhere** — Store and exchange timestamps in UTC (`ISO-8601Z`). Perform timezone formatting (`Asia/Dhaka` default) strictly on the client.
3. **API-First Contract** — All REST endpoints live under `/api/v1/` and must return the standard JSON envelope documented in [docs/api/api-standards.md](docs/api/api-standards.md).
4. **No Secrets in Git** — Never commit `.env` files, database files (`*.sqlite`), signing keys, or `google-services.json` / `GoogleService-Info.plist`.

## Development Workflow

1. Create a feature or fix branch from `main`:
   ```bash
   git checkout -b feat/short-description
   ```
2. Make focused changes with accompanying automated tests.
3. Run verification checks before opening a pull request:
   ```bash
   # Backend PHPUnit tests
   cd apps/backend && php artisan test

   # TypeScript typecheck across all JS workspaces
   npm run typecheck

   # Next.js production builds
   npm run build --workspace=@unichat/web
   npm run build --workspace=@unichat/admin
   ```
4. Commit using clear, imperative messages (e.g., `feat(notices): add deadline reminder deduplication`, `fix(chat): resolve unread counter race condition`).
5. Open a Pull Request using the repository template and link any relevant issues.
