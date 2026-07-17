# TopSpeed Net Roadmap

## Guiding Approach
- Stabilize v1.0.0 in real usage before adding major features.
- Build v1.1 in iterative milestones with measurable outcomes.
- Keep `main` stable and production-ready at all times.

## v1.1 Focus Areas

### Customer Experience
- Forgot password flow
- Password reset email flow
- Customer profile page
- Payment history view
- Downloadable receipt (PDF)
- Email verification flow

### Admin Dashboard
- Revenue charts
- Customer analytics summary
- Package popularity analytics
- Export reports (Excel/PDF)
- Search and filters

### ISP Features
- MikroTik API integration baseline
- Automatic hotspot account creation
- Automatic expiry handling
- Auto suspension after expiry
- Voucher generation

### Notifications
- SMS after successful payment
- Email receipt after payment
- Expiry reminders
- Promotional notifications opt-in

### Business Growth
- Referral system
- Promo codes
- Customer reviews
- Blog
- FAQ

### Security and Reliability
- Two-factor authentication for admins
- API rate limiting
- Audit logging
- Scheduled backups

## v2.0 Vision
- Android app
- iPhone app
- Deeper MikroTik RouterOS integration
- Real-time network monitoring
- Customer ticketing
- Multi-branch support
- Employee accounts and RBAC
- Inventory management
- Financial reporting suite
- Real-time operations dashboard
- WhatsApp support integration
- AI customer assistant

## Release Discipline
- v1.1 work on `v1.1-development`
- Merge to `main` only after regression testing and release sign-off
- Keep CHANGELOG updated per feature batch
