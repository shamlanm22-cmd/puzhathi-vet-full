# Puzhathi Veterinary Clinic: website, OP appointments and hospital administration

One system with the public website, three separate logins, the treatment records (OP tickets, consultation, prescription) and encrypted backups.

| Address | For |
|---|---|
| `/` | Public website |
| `/public-login`, `/register`, `/book-appointment`, `/my-appointments`, `/booking-status` | Animal owners |
| `/official-login` | Doctor and staff |
| `/super-admin-login` | Super Administrator |
| `/app/` | Treatment records (opens from the official portal) |

**This needs a server.** It has a real database, so it cannot run on GitHub Pages or by opening an HTML file.

Start with [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Then:

- [ADMIN-MANUAL.md](docs/ADMIN-MANUAL.md): Super Administrator
- [STAFF-GUIDE-ML.md](docs/STAFF-GUIDE-ML.md) / [STAFF-GUIDE-EN.md](docs/STAFF-GUIDE-EN.md): doctor and staff
- [BACKUP-AND-RESTORE.md](docs/BACKUP-AND-RESTORE.md)
- [ENVIRONMENT.md](docs/ENVIRONMENT.md): settings, SMS, email, WhatsApp, storage
- [SECURITY-CHECKLIST.md](docs/SECURITY-CHECKLIST.md): what was tested, what is still open
- [DATABASE.md](docs/DATABASE.md): all tables

Folders: `src` server, `public` screens, `web` source of the homepage, `migrations` database, `deploy` server files, `tests` automatic tests.
