# TopSpeed Net v1.1 Implementation Sprint (6 Weeks)

## Sprint Goal
Deliver a production-ready v1.1 release that upgrades customer self-service, admin analytics, billing reliability, ISP automation, and operational security.

## Week 1 - Customer Experience
Goal: Improve usability.

Tasks:
- Customer profile page
- Edit profile
- Change password
- Forgot password
- Reset password by email
- Email verification
- Better dashboard UI

Deliverable: Customers can fully manage their accounts.

## Week 2 - Admin Improvements
Goal: Better business management.

Tasks:
- Revenue dashboard
- Customer statistics
- Package statistics
- Search customers
- Filter payments
- Export CSV/Excel
- Export PDF reports

Deliverable: A complete admin reporting dashboard.

## Week 3 - Billing and Payments
Goal: Strengthen the payment system.

Tasks:
- Payment history
- Download PDF receipt
- Automatic package expiry
- Renewal reminders
- Daily reconciliation job
- Refund support (future-ready)

Deliverable: A robust billing system.

## Week 4 - ISP Automation
Goal: Connect the software to your network.

Tasks:
- MikroTik RouterOS API integration
- Automatic hotspot account creation
- Automatic hotspot removal on expiry
- Bandwidth profile assignment
- Voucher generation
- Customer online status

Deliverable: Automatic internet activation after payment.

## Week 5 - Communication
Goal: Improve customer engagement.

Tasks:
- SMS notifications
- Email notifications
- WhatsApp support button
- Contact form
- Customer support tickets
- Announcement system

Deliverable: Customers receive timely updates and support.

## Week 6 - Production Readiness
Goal: Prepare for launch.

Tasks:
- Security audit
- Rate limiting
- Audit logs
- Automated database backups
- Performance optimization
- Responsive UI review
- Final testing

Deliverable: Production-ready v1.1 release candidate.

## Sprint Success Criteria
By the end of v1.1, TopSpeed Net should provide:
- Secure customer authentication
- Automatic M-Pesa payment processing
- Automatic internet package activation
- Customer self-service portal
- Business analytics
- ISP automation with MikroTik
- Notifications (SMS/Email)
- Production-ready security and monitoring

## Business Priority Recommendation
Highest-value feature: Week 4 MikroTik RouterOS API integration.

Target flow after payment:
1. M-Pesa payment completes.
2. Backend activates the package.
3. System automatically provisions or updates the customer's MikroTik hotspot account.
4. Customer gets internet access immediately with no manual intervention.

This is the transition point from a billing website to a full ISP management platform.

## Execution Notes
- Build all v1.1 work on branch `v1.1-development`.
- Keep `main` as the default stable branch until v1.1 release sign-off.
- Update changelog and issue backlog weekly at sprint review.

## Sprint 2 Kickoff Priority
Focus the immediate next implementation cycle on:

1. Forgot password request flow.
2. Password reset flow with secure expiring tokens.
3. Email notifications for reset and account lifecycle events.
4. Revenue analytics endpoints and summaries.
5. Admin dashboard charts for trend visibility.

Recommended delivery sequence:
1. Backend reset-token and email services.
2. Customer reset UI and verification steps.
3. Analytics API aggregation.
4. Admin chart integration.
5. QA regression and release prep.
