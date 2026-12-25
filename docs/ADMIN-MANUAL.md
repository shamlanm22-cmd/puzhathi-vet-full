# Super Administrator manual

Log in at `/super-admin-login` with username, password and the 6-digit code. The page logs out after 15 idle minutes. Have **two** Super Administrators, so that a lost phone does not lock the clinic out.

## Staff

- **Add:** Staff management → Add new staff. In a single-doctor clinic give the doctor the **Veterinary Officer** role: it includes bookings and all treatment records. The person gets a link and chooses their own password. You never see it. If email is not set up, copy the link and hand it over privately.
- **Permissions:** normally "As the role". Allow or remove single permissions for one person only when needed. Role changes are under Roles and permissions.
- **Left the clinic:** Manage → Deactivate. They are logged out at once, and everything they did stays in the records. Forward their open bookings.
- **Suspected misuse:** Lock now. **Lost phone:** Reset authenticator. **Forgot password:** Reset password.

| Role | Main work |
|---|---|
| Veterinary Officer | Everything on bookings and treatment, no system settings |
| Veterinary Surgeon | Confirm, forward, consult |
| Veterinary Assistant | Only bookings forwarded to them |
| Hospital Reception | Book, confirm, cancel, register animals |
| OP Booking Operator | All booking steps |
| Data Entry Operator | Enter bookings |
| Administrative Officer | View, forward, reports, login activity |

## Appointments

Set OP days, times, slot length and limits. Add holidays, close a date, or add a special OP. If bookings already exist on a day you close, the page tells you how many: move or cancel them yourself. "Stop online booking for now" shows your message to owners; staff can still book.

## Public users

Verify a mobile number only after calling it. "Suspend" stops an owner from logging in. "Correct" changes the mobile number.

## Notifications

A channel can be switched on only when its provider is set up on the server. Press **Send test** first. Failed messages are tried five times and listed below.

## Every week

- Dashboard: is the last good backup less than a day old?
- System health: storage under 85%, no repeating errors.
- Security monitoring: many failed logins from one address?

## Every month

- A **test restoration** (Restoration page).
- Staff list: is anyone there who should not be?
- Audit logs → "Check that nothing was altered".

Audit logs and booking history cannot be edited or deleted from any screen, by anyone.
