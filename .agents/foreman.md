# Правила проекта для прораба

Только то, чего не видно из кода и `AGENTS.md`.

## Ветки и коммиты

- Сообщение коммита — `<ID>: <что сделано>.` по-русски, как в `git log main`. Без строки `Co-Authored-By` (личное правило пользователя).
- Pre-commit (husky + lint-staged) прогоняет eslint, prettier, stylelint и gherkin-lint по застейдженным файлам.

## Проверки

- Тесты — на Node 24 (`export PATH=$HOME/.nvm/versions/node/v24.23.0/bin:$PATH`): первым в `PATH` стоит Node 22, с ним `better-sqlite3` не загружается и `npm test` падает.
- `npm run lint`, `npm test`, `npm run test:api`, `npm run test:e2e`. Полный e2e идёт около 18 минут (411 сценариев на 2026-12-18).
- `npm run test:e2e -- <путь>` гоняет весь набор: Cucumber добавляет путь к путям из конфигурации. Один feature-файл — без конфигурации: `NODE_OPTIONS='--import tsx/esm' npx cucumber-js --force-exit --import tests/_harness/world.ts --import tests/_harness/hooks.ts --import 'tests/_harness/commonSteps/**/*.steps.ts' --import 'tests/_harness/apiSteps/**/*.steps.ts' --import 'tests/_harness/pages/**/*.steps.ts' --import 'tests/_harness/blocks/**/*.steps.ts' <путь>`.
- api и e2e ходят в `npm run dev` пользователя на 127.0.0.1:5173: не слушает — все сценарии падают с ECONNREFUSED. Полный e2e — около 30 минут (585 сценариев на 2026-12-18).
- e2e ходит в постоянную dev-БД. Вход через UI выдаёт тренеру единственную сессию, после него API-сессия харнесса получает 403: шаги создания данных через API ставить до шага входа.

## После задачи

Пуш, сборка и раскатка — только если есть в мандате плана.

## Доступы

—

## Ловушки

- `npm run dev` запускает пользователь, это не процесс прораба. Задача с миграцией БД просит роль остановить его на время правок (`tsx watch` мигрирует dev-БД на каждую правку), и роль может не поднять его обратно. Увидел такой пункт в `tasks.md` — после «готово» проверь 5173 и попроси пользователя перезапустить сервер.
