# Security checklist

**Status: tested on a development machine, not yet approved for production.** Finish part 2 on your real server before opening to the public.

## 1. Tested automatically (`bash tests/go.sh`, real PostgreSQL 16)

- [x] Three separate logins; a session of one portal does not work in another
- [x] Passwords stored with Argon2id; common passwords refused
- [x] Same answer for wrong username and wrong password; pause after repeated failures
- [x] Staff accounts only by a Super Administrator; no default password exists
- [x] Authenticator code required; a code works once; recovery codes work once
- [x] Every permission checked on the server, also when the button is hidden
- [x] Owners see only their own bookings; internal remarks never leave the server for them
- [x] 30 people booking the last 2 seats at once: exactly 2 get them
- [x] SQL injection, script injection, forged requests (CSRF) refused
- [x] Audit log cannot be changed by the application; a change by the database owner is detected
- [x] Backups encrypted, verified, copied; a damaged file is refused
- [x] Test restore, live restore, and rebuild on an empty database
- [x] No secrets in audit log, health page or browser code
- [x] SMS, email, WhatsApp and S3 calls, against **stand-in servers** (`tests/providers.sh`)
- [x] All three portals walked through in Chromium, desktop and phone size (`tests/browser.sh`)

## 2. You must do this on the real server

- [ ] HTTPS works; ssllabs.com gives A or better
- [ ] `APP_KEY` and `BACKUP_KEY` stored away from the server
- [ ] Off-site backup shows **Copied**, and a test restoration succeeded
- [ ] Real SMS arrives on Jio, Airtel, BSNL and Vi phones
- [ ] Only ports 80, 443 and SSH are open; SSH uses keys
- [ ] Two Super Administrators; optional `ADMIN_IP_ALLOW`
- [ ] Privacy policy approved; checked against the Digital Personal Data Protection Act, 2023
- [ ] Uptime monitoring on `/api/health`
- [ ] An independent security test before large public use
- [ ] The doctor has read and approved the Malayalam wording

## 3. Known limits

- Second factor is an authenticator app with recovery codes. Passkeys and security keys are not included.
- One server: if it is down, booking is down.
- Limits on repeated tries slow attackers but do not stop a large network attack; use a service such as Cloudflare if needed.
- Animal photos and reports are inside the database and make backups larger.
- During a restore a readable copy of the data exists for a short time in the server's backup folder; it is deleted at the end. Use a server with disk encryption.
- Not a certificate: the list follows the OWASP ASVS topics but no outside body has reviewed the system.
