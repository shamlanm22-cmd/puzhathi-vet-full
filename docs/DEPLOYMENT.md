# Putting the system on the internet

For the person who looks after the server. You need about an hour.

## You need

1. A Linux server (Ubuntu 24.04, 2 GB memory, 40 GB disk or more). Choose an Indian data centre if possible.
2. A web address, for example `clinic.example.org`, with its **A record** pointing to the server.
3. Docker with the compose plugin: https://docs.docker.com/engine/install/ubuntu/
4. Ports 80 and 443 open. Log in to the server with a key, not a password.

> The Docker files were checked for correct syntax, and the database setup script was run, but the containers themselves were not started on a real server. Do the first installation as a trial (see "Trial copy first").

## Install

```bash
unzip puzhathi-hospital-system.zip && cd puzhathi
sh deploy/make-env.sh clinic.example.org      # makes deploy/.env with new secret keys
```

**Now copy `APP_KEY` and `BACKUP_KEY` from `deploy/.env` to a safe place away from this server** (a password manager, or on paper in a locked cupboard). Without `BACKUP_KEY` no backup can ever be opened.

```bash
cd deploy
docker compose up -d --build db
docker compose run --rm app node src/cli.js migrate
docker compose up -d
docker compose run --rm app node src/cli.js create-super-admin
```

The last command asks for your name, username and mobile, then prints a link. Open it within 60 minutes, choose a password, and scan the QR code at the first login. There is no default password. Keep the recovery codes on paper.

## Before opening to the public

1. Hospital settings: address, phone, doctor's name and registration number, map location.
2. Appointments: OP days, times, holidays.
3. Set up SMS (docs/ENVIRONMENT.md), or choose System → "By staff" for checking mobile numbers.
4. Set up an off-site backup, make a manual backup, run a **test restoration**.
5. Approve the privacy policy page. It is marked as a draft (text in `public/portal/public.js`, `/privacy-policy`).
6. Work through docs/SECURITY-CHECKLIST.md.
7. Appointments → tick **Online booking is open to the public**. It is off until you do this.

## Trial copy first

Use a second small server and address (for example `trial.clinic.example.org`) with its **own** `.env`. Never copy real owners' data to it. Try every update there first.

## Updating

```bash
cd deploy
docker compose run --rm app node src/cli.js backup     # always first
# replace the program files, but keep deploy/.env
docker compose build app
docker compose run --rm app node src/cli.js migrate
docker compose up -d
```

If the update goes wrong, put the old program files back and follow "Everything is lost" in docs/BACKUP-AND-RESTORE.md. A live restore refuses a backup from a different database version.

## Useful commands

| | |
|---|---|
| See messages | `docker compose logs -f app` |
| Is it alive? | open `https://your-address/api/health` (use this for uptime monitoring) |
| Lost Super Admin phone and codes | `docker compose run --rm app node src/cli.js recover-super-admin USERNAME` |
| Check the audit log seal | `docker compose run --rm app node src/cli.js check-audit` |

Turn on automatic security updates (`apt install unattended-upgrades`), and once a month rebuild with `docker compose build --pull app && docker compose pull db web && docker compose up -d`.
Do not change the main PostgreSQL version (16) without moving the data.
