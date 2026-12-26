#!/usr/bin/env bash
# Общий вход домашнего сервера: Caddy на портах 80 и 443, HTTPS и имена DuckDNS (README, «HTTPS и несколько сайтов»).
# Запуск: scripts/setup-caddy.sh <имя>.duckdns.org. Повторный запуск обновляет настройки; Enter вместо токена —
# оставить прежний. Обновить сам Caddy — UPDATE_CADDY=1, другой адрес сервера — GYMMASTER_DEPLOY_HOST.
set -euo pipefail

HOST=${GYMMASTER_DEPLOY_HOST:-192.168.68.100}
STAGE=caddy-setup
DOMAIN=${1:-}
cd "$(dirname "$0")/.."

if ! [[ $DOMAIN =~ ^[a-z0-9-]+\.duckdns\.org$ ]]; then
  echo "Запуск: scripts/setup-caddy.sh <имя>.duckdns.org"
  exit 1
fi
if ! [[ $HOST =~ ^[0-9.]+$ ]]; then
  echo "✗ GYMMASTER_DEPLOY_HOST должен быть адресом IPv4: его получит DuckDNS"
  exit 1
fi

read -rsp "Токен DuckDNS (не отображается; Enter — прежний): " TOKEN
echo
if [ -n "$TOKEN" ] && ! [[ $TOKEN =~ ^[A-Za-z0-9-]+$ ]]; then
  echo "✗ В токене недопустимые символы"
  exit 1
fi

ssh "$HOST" "mkdir -p ~/$STAGE"
rsync -a --delete deploy/caddy/ "$HOST:$STAGE/"
printf '%s\n' "$TOKEN" | ssh "$HOST" "UPDATE_CADDY=${UPDATE_CADDY:+1} bash ~/$STAGE/install.sh $DOMAIN $HOST"

echo "✓ https://gymmaster.$DOMAIN"
