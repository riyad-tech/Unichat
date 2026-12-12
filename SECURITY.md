# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in **UniChat** (especially related to multi-university tenant isolation, authentication/OTP bypass, authorization/RBAC, WebSocket channel authorization, or private file exposure), please **do not** open a public GitHub issue.

Instead, report it privately via GitHub Security Advisories or contact the repository maintainer directly with:

- A clear description of the vulnerability and potential impact
- Steps to reproduce or a minimal proof of concept
- Affected module(s) and endpoint(s)

## Security Architecture & Audit

UniChat enforces defense-in-depth security controls documented in:

- [Security Standards](docs/security/security-standards.md)
- [Production Security & Performance Audit Report](docs/security/production-audit-report.md)
