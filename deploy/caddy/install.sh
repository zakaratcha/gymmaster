#!/usr/bin/env bash
# Серверная часть scripts/setup-caddy.sh: запускается на сервере из папки с файлами deploy/caddy.
# Аргументы: домен и адрес сервера во внутренней сети. Токен DuckDNS — первая строка stdin; пустая — оставить прежний.
set -euo pipefail

DOMAIN=$1
ADDRESS=$2
IFS= read -r TOKEN || true
CADDY=/usr/local/bin/caddy
ENV_FILE=/etc/caddy/caddy.env
DOWNLOAD_URL='https://caddyserver.com/api/download?os=linux&arch=amd64&p=github.com/caddy-dns/duckdns'
cd "$(dirname "$0")"

if [ -z "$TOKEN" ]; then
  TOKEN=$(sudo -n sed -n 's/^DUCKDNS_API_TOKEN=//p' "$ENV_FILE" 2>/dev/null || true)
fi
if [ -z "$TOKEN" ]; then
  echo "✗ Нужен токен DuckDNS: на сервере его ещё нет"
  exit 1
fi

for port in 80 443; do
  if sudo -n ss -Hltnp "sport = :$port" | grep -v '"caddy"' | grep -q .; then
    echo "✗ Порт $port занят другой программой:"
    sudo -n ss -Hltnp "sport = :$port"
    exit 1
  fi
done

# Токен идёт в curl через stdin: в аргументах его увидел бы любой пользователь сервера.
echo "→ DuckDNS: $DOMAIN → $ADDRESS"
answer=$(printf 'url = "https://www.duckdns.org/update?domains=%s&token=%s&ip=%s"\n' \
  "${DOMAIN%.duckdns.org}" "$TOKEN" "$ADDRESS" | curl -sS -m 30 -K -)
if [ "$answer" != OK ]; then
  echo "✗ DuckDNS отказал: проверьте имя и токен"
  exit 1
fi

if [ "${UPDATE_CADDY:-}" = 1 ] || ! [ -x "$CADDY" ]; then
  echo "→ Caddy с модулем DuckDNS"
  binary=$(mktemp)
  trap 'rm -f "$binary"' EXIT
  curl -fsSL -m 300 -o "$binary" "$DOWNLOAD_URL"
  chmod +x "$binary"
  "$binary" list-modules | grep -x dns.providers.duckdns >/dev/null
  sudo -n install -m 755 "$binary" "$CADDY"
fi
"$CADDY" version

echo "→ настройки"
getent passwd caddy >/dev/null || sudo -n useradd --system --user-group --no-create-home \
  --home-dir /var/lib/caddy --shell /usr/sbin/nologin caddy
sudo -n install -d -m 755 /etc/caddy /etc/caddy/sites
sudo -n install -m 600 /dev/null "$ENV_FILE.new"
printf 'HOME_DOMAIN=%s\nDUCKDNS_API_TOKEN=%s\n' "$DOMAIN" "$TOKEN" | sudo -n tee "$ENV_FILE.new" >/dev/null
sudo -n mv "$ENV_FILE.new" "$ENV_FILE"
sudo -n install -m 644 Caddyfile /etc/caddy/
# Файлы других проектов в sites/ не трогаем.
sudo -n install -m 644 sites/*.caddy /etc/caddy/sites/
sudo -n install -m 644 caddy.service /etc/systemd/system/
sudo -n systemctl daemon-reload
sudo -n systemctl enable --quiet caddy
sudo -n systemctl restart caddy

echo "→ сертификат (до 3 минут)"
for _ in $(seq 60); do
  if curl -fs -m 3 -o /dev/null --resolve "gymmaster.$DOMAIN:443:127.0.0.1" "https://gymmaster.$DOMAIN/"; then
    echo "✓ HTTPS работает"
    if ! getent ahostsv4 "gymmaster.$DOMAIN" | grep -q "^$ADDRESS "; then
      echo "! DNS домашней сети не отдаёт внутренний адрес: смените DNS в настройках роутера (README, «HTTPS и несколько сайтов»)"
    fi
    exit 0
  fi
  sleep 3
done
echo "✗ HTTPS не заработал за 3 минуты:"
sudo -n journalctl -u caddy -n 30 --no-pager -o cat
exit 1
