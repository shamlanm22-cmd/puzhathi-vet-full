#!/bin/sh
# Runs once, when the database is first created: two users with different rights.
set -e
psql -v ON_ERROR_STOP=1 -v op="$OWNER_PASSWORD" -v ap="$APP_PASSWORD" --username "${POSTGRES_USER:-postgres}" <<'S'
CREATE ROLE pzv_owner LOGIN CREATEDB PASSWORD :'op';
CREATE ROLE pzv_app LOGIN PASSWORD :'ap';
CREATE DATABASE puzhathi OWNER pzv_owner;
REVOKE ALL ON DATABASE puzhathi FROM PUBLIC;
GRANT CONNECT ON DATABASE puzhathi TO pzv_app;
S
