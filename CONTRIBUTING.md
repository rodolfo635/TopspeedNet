# Contributing To TopSpeed Net

Thank you for contributing.

## Branch Strategy

- `main` is stable and release-ready.
- Feature work goes to `v1.1-development` (or future `vX.Y-development` branches).
- Open pull requests from development branches into `main`.

## Development Setup

1. Clone repository.
2. Enter backend folder:
   - `cd "backend html"`
3. Install dependencies:
   - `npm ci`
4. Create local env file from template:
   - `copy .env.example .env`
5. Initialize DB if needed:
   - `npm run init-db`
6. Start backend:
   - `npm start`

## Coding Guidelines

- Keep changes scoped and focused.
- Preserve existing API contracts unless the PR explicitly includes breaking changes.
- Update docs and changelog for user-facing behavior changes.
- Never commit secrets or real credentials.

## Pull Request Checklist

- Ensure branch is synced with target branch.
- Ensure no secrets were added.
- Verify backend starts cleanly.
- Verify affected UI flows in desktop and mobile layouts.
- Include request/response examples or screenshots for UX/API changes.

## Commit Conventions

Prefer clear, action-oriented commit messages. Examples:

- `feat: add forgot-password request endpoint`
- `fix: handle null receipt in payment status`
- `docs: update sprint implementation notes`

## Issue Reporting

Use the issue templates in `.github/ISSUE_TEMPLATE/` and include:

- Reproduction steps
- Expected vs actual behavior
- Environment details
- Relevant logs and screenshots

## Security

If you discover a security issue, do not post secrets publicly. Share enough detail to reproduce safely and rotate any exposed credentials immediately.
