# TopSpeed Net

TopSpeed Net is an ISP management platform prototype that combines customer onboarding, package subscriptions, M-Pesa STK payment processing, lifecycle automation, and admin/customer dashboards.

## Features

- Customer registration and login with JWT-based authentication.
- Package browsing and purchase flow.
- M-Pesa STK push initiation and callback handling.
- Payment reconciliation and package activation lifecycle jobs.
- Customer dashboard with profile updates, password changes, and payment history.
- Admin routes and dashboard pages for operational workflows.

## Technology Stack

- Backend: Node.js, Express (CommonJS)
- Database: MySQL (`mysql2/promise`)
- Auth/Security: JWT, bcrypt
- Integrations: Safaricom Daraja M-Pesa APIs
- Frontend: Static HTML, CSS, JavaScript

## Project Structure

- `backend html/`: API server, controllers, services, routes, scripts.
- `frontend html/`: customer/admin UI pages and client-side logic.
- `docs/`: roadmap, changelog, readiness and sprint documentation.

## Quick Start

### Prerequisites

- Node.js 20+
- MySQL 8+
- M-Pesa sandbox credentials (for real callback testing)

### Install

1. Install backend dependencies:
   - `cd "backend html"`
   - `npm ci`
2. Copy environment template and set values:
   - `copy .env.example .env` (Windows)
3. Initialize database schema:
   - `npm run init-db`
4. Start the backend server:
   - `npm start`
5. Open the frontend in browser:
   - `frontend html/index.html`

## Environment Variables

Use `backend html/.env.example` as the source of truth. Key values include:

- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
- `JWT_SECRET`, `ADMIN_JWT_SECRET`
- `PORT`
- `MPESA_ENV`, `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`
- `MPESA_SHORTCODE`, `MPESA_PASSKEY`, `MPESA_CALLBACK_URL`
- `LIFECYCLE_INTERVAL_MS`, `PENDING_RECONCILE_*`

## API Overview

Base URL: `http://localhost:3000/api`

Representative endpoints:

- Auth:
  - `POST /register`
  - `POST /login`
- Customer:
  - `GET /customer/dashboard`
  - `PATCH /customer/profile`
  - `PATCH /customer/change-password`
  - `GET /customer/payments?limit=20`
- Payments:
  - `POST /payments/initiate`
  - `GET /payments/status/:checkoutRequestId`
- M-Pesa callback:
  - `POST /mpesa/callback`

## Deployment Notes

- Use a reverse proxy or cloud tunnel so Daraja callbacks can reach `/api/mpesa/callback`.
- Keep one backend process and one tunnel process active to avoid callback confusion.
- Do not commit production secrets; keep `.env` private and use secure secret stores in production.

## Hosting Strategy

- Frontend static assets (`frontend html/`) should be deployed to GitHub Pages.
- Backend API (`backend html/`) should be deployed to Render or an equivalent Node host.
- Frontend should call the backend through `window.__CONFIG__.API_BASE_URL` rather than hardcoded localhost URLs.

Current expected production URLs:

- Frontend: `https://rodolfo635.github.io/TopspeedNet/`
- Backend API: `https://topspeednet-api.onrender.com`

See `docs/DEPLOYMENT.md` and `render.yaml` for concrete setup.

## Branching and Releases

- `main`: stable release branch.
- `v1.1-development`: active development branch.
- Release tags currently include `v1.0.0` and `sprint-1-complete`.

Suggested flow:

1. Build features on `vX.Y-development`.
2. Open PR into `main`.
3. Review, merge, and tag release (`vX.Y.0`).

## Screenshots

Add product screenshots to `docs/screenshots/` and reference them here:

- Customer dashboard
- Admin dashboard
- Payment confirmation states

## Additional Documentation

- `docs/ROADMAP.md`
- `docs/V1_1_MILESTONE.md`
- `docs/V1_1_IMPLEMENTATION_SPRINT.md`
- `docs/PRODUCTION_READINESS.md`
- `CHANGELOG.md`
