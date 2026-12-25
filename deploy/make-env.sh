#!/bin/sh
# Creates deploy/.env with new random secrets. Usage: sh deploy/make-env.sh clinic.example.org
set -e; cd "$(dirname "$0")"; [ -n "$1" ] || { echo "Give the website address, for example: sh make-env.sh clinic.example.org"; exit 1; }
[ -e .env ] && { echo ".env exists already. It is not changed, because its keys open your backups."; exit 1; }
umask 077; r() { openssl rand -hex 24; }
{ echo "DOMAIN=$1"; echo "POSTGRES_PASSWORD=$(r)"; echo "OWNER_PASSWORD=$(r)"; echo "APP_PASSWORD=$(r)"; echo "APP_KEY=$(openssl rand -base64 32)"; echo "BACKUP_KEY=$(openssl rand -base64 32)"; sed -n '/^# ---- optional/,$p' ../.env.example; } > .env
echo "Created deploy/.env. Copy APP_KEY and BACKUP_KEY to a safe place away from this server now. Without BACKUP_KEY no backup can ever be opened."
