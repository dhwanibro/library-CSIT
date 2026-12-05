#!/usr/bin/env bash
# Creates (or updates) the PostgreSQL login role and database named in backend/.env.
# Safe to re-run. Needs sudo, because it connects as the `postgres` superuser.
#
#   bash backend/scripts/setup_postgres.sh
set -euo pipefail

ENV_FILE="$(cd "$(dirname "$0")/.." && pwd)/.env"
[[ -f $ENV_FILE ]] || { echo "Missing $ENV_FILE" >&2; exit 1; }

get() { grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2-; }
DB_NAME=$(get DB_NAME)
DB_USER=$(get DB_USER)
DB_PASSWORD=$(get DB_PASSWORD)
[[ -n $DB_NAME && -n $DB_USER && -n $DB_PASSWORD ]] || {
  echo "DB_NAME, DB_USER and DB_PASSWORD must all be set in $ENV_FILE" >&2
  exit 1
}

# cd / so psql (running as postgres) doesn't warn that it can't read this user's home folder.
cd /
sudo -u postgres psql -X -q -v ON_ERROR_STOP=1 \
  -v db_name="$DB_NAME" -v db_user="$DB_USER" -v db_pass="$DB_PASSWORD" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'db_user', :'db_pass')
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'db_user') \gexec
SELECT format('ALTER ROLE %I WITH LOGIN PASSWORD %L', :'db_user', :'db_pass') \gexec
SELECT format('CREATE DATABASE %I OWNER %I ENCODING %L TEMPLATE template0', :'db_name', :'db_user', 'UTF8')
 WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'db_name') \gexec
SELECT format('ALTER DATABASE %I OWNER TO %I', :'db_name', :'db_user') \gexec
-- Gate times are IST wall-clock values; CURRENT_DATE / LOCALTIMESTAMP must be IST too.
SELECT format('ALTER DATABASE %I SET timezone TO %L', :'db_name', 'Asia/Kolkata') \gexec
SQL

echo "PostgreSQL role '$DB_USER' and database '$DB_NAME' are ready."
