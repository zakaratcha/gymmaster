# Правила проекта для прораба

Только то, чего не видно из кода и `AGENTS.md`.

## Ветки и коммиты

- Сообщение коммита — `<ID>: <что сделано>.` по-русски, как в `git log main`. Без строки `Co-Authored-By` (личное правило пользователя).
- Pre-commit (husky + lint-staged) прогоняет eslint, prettier, stylelint и gherkin-lint по застейдженным файлам.

## Проверки

- Всё — на Node 26 (`export PATH=$HOME/.nvm/versions/node/v26.15.0/bin:$PATH`): первым в `PATH` может стоять другая версия, с ней `better-sqlite3` не загружается и `npm test` падает.
- `npm run lint`, `npm test`, `npm run test:api` (775 сценариев, около 9 минут), `npm run test:e2e` (788 сценариев, около 41 минуты) — на 2026-12-23. API и e2e не запускать одновременно: у них общая dev-БД.
- `npm run test:e2e -- <путь>` и `npm run test:api -- <путь>` гоняют весь набор: Cucumber добавляет путь к путям из конфигурации. Один feature-файл — без конфигурации:
  - e2e: `NODE_OPTIONS='--import ./scripts/register-ts.mjs' npx cucumber-js --force-exit --import tests/_harness/world.ts --import tests/_harness/hooks.ts --import 'tests/_harness/commonSteps/**/*.steps.ts' --import 'tests/_harness/apiSteps/**/*.steps.ts' --import 'tests/_harness/pages/**/*.steps.ts' --import 'tests/_harness/blocks/**/*.steps.ts' <путь>`;
  - API: `NODE_OPTIONS='--import ./scripts/register-ts.mjs' npx cucumber-js --force-exit --import tests/_harness/world.api.ts --import tests/_harness/hooks.api.ts --import 'tests/_harness/apiSteps/**/*.steps.ts' <путь>`. Хуки и шаги — свои: прод-серверы API-сценариев останавливает только `After` в `hooks.api.ts`, под e2e-командой они остаются работать.
- api и e2e ходят в `npm run dev` пользователя на 127.0.0.1:5173: не слушает — все сценарии падают с ECONNREFUSED.
- e2e ходит в постоянную dev-БД. Вход через UI выдаёт тренеру единственную сессию, после него API-сессия харнесса получает 403: шаги создания данных через API ставить до шага входа.

## После задачи

Пуш, сборка и раскатка — только если есть в мандате плана.

## Доступы

—

## Ловушки

- `npm run dev` запускает пользователь, это не процесс прораба. Задача с миграцией БД просит роль остановить его на время правок (`node --watch` мигрирует dev-БД на каждую правку), и роль может не поднять его обратно. Увидел такой пункт в `tasks.md` — после «готово» проверь 5173 и попроси пользователя перезапустить сервер.
- OpenSpec стоит глобально под Node 22, `npx openspec` из-под Node 26 его не видит, и роль сообщает «OpenSpec не установлен». Пиши в бриф команду: `PATH=$HOME/.nvm/versions/node/v22.20.0/bin:$PATH openspec …`.
- Правка `tsconfig.loader.json` не перезапускает `npm run dev`: загрузчик читает его сам, `node --watch` за ним не следит. Перезапусти сервер вручную.
- Второй `npm run dev` (на другом `PORT`) спорит с первым за порт HMR 24678: при одновременном перезапуске HMR у первого перестаёт подключаться. После проверок на своём экземпляре убедись, что 24678 держит тот же процесс, что и 5173 (`ss -ltnp`), иначе перезапусти сервер.
