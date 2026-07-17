# TopSpeed Net Production Checklist

## Security
- [ ] .env excluded from Git
- [ ] Production JWT secrets configured
- [ ] Daraja production credentials added
- [ ] HTTPS enabled
- [ ] Default admin password changed
- [ ] Secrets rotated if previously exposed

## Infrastructure
- [ ] Backend deployed
- [ ] Frontend deployed
- [ ] MySQL backups configured
- [ ] Persistent Cloudflare Tunnel or public HTTPS endpoint
- [ ] Domain and DNS records verified

## Payments
- [ ] STK Push verified
- [ ] Callback verified
- [ ] Payment reconciliation enabled
- [ ] Idempotent callback tested
- [ ] Receipt persistence verified

## Monitoring
- [ ] Error logging enabled
- [ ] Daily database backup
- [ ] Server health checks
- [ ] Alerting configured for payment failures

## Release
- [ ] v1.0.0 tag created
- [ ] CHANGELOG updated
- [ ] Staging deployment tested with sandbox credentials
- [ ] Production go-live checklist approved
