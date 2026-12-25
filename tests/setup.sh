#!/bin/bash
# Creates a throw-away test database with the two database users. Usage: source tests/setup.sh
su postgres -c "psql -q" <<'S'
DROP DATABASE IF EXISTS puzhathi_t WITH (FORCE); DROP DATABASE IF EXISTS puzhathi_dr WITH (FORCE);
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='pzv_owner') THEN CREATE ROLE pzv_owner LOGIN CREATEDB PASSWORD 'owner-test'; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='pzv_app') THEN CREATE ROLE pzv_app LOGIN PASSWORD 'app-test'; END IF; END $$;
CREATE DATABASE puzhathi_t OWNER pzv_owner; CREATE DATABASE puzhathi_dr OWNER pzv_owner;
S
export DATABASE_URL=postgres://pzv_app:app-test@localhost:5432/puzhathi_t DATABASE_OWNER_URL=postgres://pzv_owner:owner-test@localhost:5432/puzhathi_t
export APP_KEY=$(openssl rand -base64 32) BACKUP_KEY=$(openssl rand -base64 32) BASE_URL=http://localhost:8099 PORT=8099 SMS_MODE=console PASSWORD_BREACH_CHECK=0 RUN_JOBS=0
export BACKUP_DIR=/tmp/pzv-backups BACKUP_OFFSITE_DIR=/tmp/pzv-offsite; rm -rf $BACKUP_DIR $BACKUP_OFFSITE_DIR
