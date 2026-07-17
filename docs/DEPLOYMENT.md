# TopSpeed Net Deployment Guide

## Architecture

- Frontend (static): deploy `frontend html/` to GitHub Pages.
- Backend (Node/Express): deploy `backend html/` to Render.
- Database: MySQL managed service or hosted MySQL instance.

## Expected URLs

- Frontend Pages URL: `https://rodolfo635.github.io/TopspeedNet/`
- Backend API URL (example): `https://topspeednet-api.onrender.com`

## Frontend Runtime API Config

Frontend scripts read API URL from:

- `window.__CONFIG__.API_BASE_URL` if present.
- Fallback: `http://localhost:3000` (local dev).

Local config file:

- `frontend html/config.js`

For GitHub Pages, workflow `pages.yml` injects a production `config.js` value from repository variable:

- `PAGES_API_BASE_URL`

If not set, default is:

- `https://topspeednet-api.onrender.com`

## GitHub Pages Setup

1. In GitHub repo settings, enable Pages with GitHub Actions as source.
2. Ensure branch `main` receives frontend-ready commits.
3. Optional but recommended: set repository variable `PAGES_API_BASE_URL`.
4. Workflow `.github/workflows/pages.yml` deploys `frontend html/`.

## Render Backend Setup

Use `render.yaml` at repository root.

Important service settings:

- Root directory: `backend html`
- Build command: `npm install`
- Start command: `npm start`
- Health check: `/api/hello`

Required environment variables:

- `NODE_ENV=production`
- `PORT=10000`
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
- `JWT_SECRET`, `ADMIN_JWT_SECRET`
- `MPESA_ENV=production`
- `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_PASSKEY`, `MPESA_SHORTCODE`, `MPESA_CALLBACK_URL`
- `FRONTEND_BASE_URL=https://rodolfo635.github.io/TopspeedNet`
- `CORS_ORIGINS=https://rodolfo635.github.io`

## CORS

Backend CORS is controlled by `CORS_ORIGINS` (comma-separated).

Examples:

- `https://rodolfo635.github.io`
- `https://rodolfo635.github.io,https://your-custom-domain.com`

## Notes

- GitHub Pages cannot host backend runtime code.
- M-Pesa callback URL must target your public backend endpoint.
- Keep secrets in Render/GitHub settings, not in source files.
