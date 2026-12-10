#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if [ -e .env ]; then
  echo "deploy/.env already exists; not overwriting." >&2
  exit 1
fi

auth=$(openssl rand -hex 32)
action=$(openssl rand -hex 32)
ingest=$(openssl rand -hex 32)
pg=$(openssl rand -hex 32)

umask 077
cat > .env <<EOF
MARKISHA_AUTH_SECRET=$auth
MARKISHA_ACTION_SECRET=$action
MARKISHA_INGEST_TOKEN=$ingest
POSTGRES_PASSWORD=$pg
DATABASE_URL=postgres://markisha:$pg@markisha-db:5432/markisha
MARKISHA_ADMIN_USER=k3l
MARKISHA_ADMIN_PASSWORD=markisha-demo
MARKISHA_PUBLIC_BASE_URL=https://markisha.hiiamanop.my.id
MARKISHA_COOKIE_SECURE=1
# TELEGRAM_BOT_TOKEN=
# CLOUDFLARE_TUNNEL_TOKEN=
EOF
chmod 600 .env
echo "wrote deploy/.env"
