#!/usr/bin/env bash
# Выкладка GymMaster на домашний сервер (README, «Домашний сервер»): проверки и сборка здесь → код и зависимости
# на сервере → снимок БД → замена кода → перезапуск → проверка. Данные на сервере не трогает.
# scripts/deploy.sh test — тестовый стенд: отдельные сайт, пользователь и БД, рабочую версию не трогает.
# Другой адрес сервера — GYMMASTER_DEPLOY_HOST, без линта и unit-тестов — SKIP_CHECKS=1.
set -euo pipefail

HOST=${GYMMASTER_DEPLOY_HOST:-192.168.68.100}
cd "$(dirname "$0")/.."

case "${1:-}" in
  '')
    APP=gymmaster PORT=3000
    # Миграции рабочей БД необратимы: ветку с ними сначала проверяют на стенде.
    branch=$(git branch --show-current)
    if [ "$branch" != main ] && [ "${ALLOW_BRANCH:-}" != 1 ]; then
      echo "✗ Рабочая версия выкладывается из main, сейчас: ${branch:-без ветки}. Стенд: scripts/deploy.sh test; всё равно выложить: ALLOW_BRANCH=1"
      exit 1
    fi
    ;;
  test)
    APP=gymmaster-test PORT=3001
    export VITE_STAND_NAME='GymMaster Тест'
    ;;
  *)
    echo "Запуск: scripts/deploy.sh [test]"
    exit 1
    ;;
esac
STAGE=$APP-release

major=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
if [ "$major" -lt 26 ]; then
  echo "✗ Нужен Node 26 (сейчас $(node -v 2>/dev/null || echo 'нет')): nvm use"
  exit 1
fi

# Проверки и сборка не зависят друг от друга и идут одновременно; вывод показывается только у упавших.
tasks=(build)
if [ "${SKIP_CHECKS:-}" != 1 ]; then
  tasks+=(test lint:es lint:styles lint:gherkin typecheck:client typecheck:storybook typecheck:server typecheck:e2e)
fi
echo "→ проверки и сборка: ${tasks[*]}"
logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT
pids=()
for task in "${tasks[@]}"; do
  npm run --silent "$task" >"$logs/$task.log" 2>&1 </dev/null &
  pids+=($!)
done
failed=0
for i in "${!tasks[@]}"; do
  if ! wait "${pids[$i]}"; then
    failed=1
    echo "✗ ${tasks[$i]}"
    tail -40 "$logs/${tasks[$i]}.log"
  fi
done
[ "$failed" = 0 ] || exit 1

echo "→ код на $HOST"
ssh "$HOST" "mkdir -p ~/$STAGE"
rsync -a --delete dist deploy "$HOST:$STAGE/"
rsync -a package.json package-lock.json .npmrc "$HOST:$STAGE/"

ssh "$HOST" "NAME=$APP PORT=$PORT STAGE=$STAGE bash -s" <<'REMOTE'
set -euo pipefail
APP=/opt/$NAME
BACKUPS=/mnt/backup/gymmaster
cd ~/"$STAGE"
export PATH=/opt/node26/bin:$PATH

if [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 26 ]; then
  echo "✗ На сервере нет Node 26 в /opt/node26 (README, «Домашний сервер»)"
  exit 1
fi

# Зависимости ставятся рядом с рабочей версией: если установка упадёт, сервис продолжит работать.
echo "→ зависимости"
# --ignore-scripts: скрипт prepare вызывает husky из dev-зависимостей. Нативным пакетам их скрипты нужны.
npm ci --omit=dev --ignore-scripts --no-audit --no-fund --loglevel=error </dev/null
npm rebuild better-sqlite3 bcrypt --loglevel=error </dev/null
node -e 'new (require("better-sqlite3"))(":memory:").close(); require("bcrypt").hashSync("x", 4)'

getent passwd "$NAME" >/dev/null || sudo -n useradd --system --user-group --no-create-home \
  --home-dir "$APP" --shell /usr/sbin/nologin "$NAME"
sudo -n install -d -m 755 "$APP"
sudo -n install -d -m 700 -o "$NAME" -g "$NAME" "$APP/data"

units=("$NAME.service")
# Данные стенда не ценны: копий у него нет.
if [ "$NAME" = gymmaster ]; then
  units+=(gymmaster-backup.service gymmaster-backup.timer)
  if ! mountpoint -q /mnt/backup; then
    echo "✗ Диск бэкапов /mnt/backup не смонтирован"
    exit 1
  fi
  sudo -n install -d -m 700 -o gymmaster -g gymmaster "$BACKUPS"
fi

echo "→ unit-файлы"
sudo -n install -m 644 "${units[@]/#/deploy/}" /etc/systemd/system/
sudo -n systemctl daemon-reload

# Миграции выполняются при старте новой версии: снимок делает ещё старая.
if [ "$NAME" = gymmaster ] && sudo -n test -f "$APP/data/gymmaster.db"; then
  echo "→ снимок БД"
  sudo -n systemctl start gymmaster-backup.service
fi

echo "→ замена кода и перезапуск"
if systemctl is-active --quiet "$NAME"; then sudo -n systemctl stop "$NAME"; fi
sudo -n rsync -a --delete --chown=root:root --chmod=go=rX dist node_modules package.json "$APP/"
sudo -n systemctl enable --quiet "$NAME"
sudo -n systemctl start "$NAME"
if [ "$NAME" = gymmaster ]; then
  sudo -n systemctl enable --quiet gymmaster-backup.timer
  sudo -n systemctl start gymmaster-backup.timer
fi

for _ in $(seq 30); do
  if systemctl is-active --quiet "$NAME" && curl -fs -m 2 -o /dev/null "http://127.0.0.1:$PORT/"; then
    echo "✓ $NAME запущен"
    domain=$(sudo -n sed -n 's/^HOME_DOMAIN=//p' /etc/caddy/caddy.env 2>/dev/null || true)
    if [ -n "$domain" ]; then
      sudo -n install -m 644 "deploy/caddy/sites/$NAME.caddy" /etc/caddy/sites/
      sudo -n systemctl reload caddy
      echo "✓ https://$NAME.$domain"
    else
      echo "! Общий вход не настроен, приложение доступно только на самом сервере: scripts/setup-caddy.sh"
    fi
    exit 0
  fi
  sleep 1
done
echo "✗ $NAME не ответил за 30 с:"
systemctl status "$NAME" --no-pager | head -20 || true
journalctl -u "$NAME" -n 30 --no-pager -o cat
exit 1
REMOTE
