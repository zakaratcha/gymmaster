# Правила проекта для прораба

Только то, чего не видно из кода и `AGENTS.md`.

## Ветки и коммиты

- Сообщение коммита — `<ID>: <что сделано>.` по-русски, как в `git log main`. Без строки `Co-Authored-By` (личное правило пользователя).
- Pre-commit (husky + lint-staged) прогоняет eslint, prettier, stylelint и gherkin-lint по застейдженным файлам.

## Проверки

- Тесты — на Node 24 (`export PATH=$HOME/.nvm/versions/node/v24.23.0/bin:$PATH`): первым в `PATH` стоит Node 22, с ним `better-sqlite3` не загружается и `npm test` падает.
- `npm run lint`, `npm test`, `npm run test:api`, `npm run test:e2e`. Полный e2e идёт около 18 минут (411 сценариев на 2026-12-18).
- `npm run test:e2e -- <путь>` гоняет весь набор: Cucumber добавляет путь к путям из конфигурации. Один feature-файл — без конфигурации: `NODE_OPTIONS='--import tsx/esm' npx cucumber-js --force-exit --import tests/_harness/world.ts --import tests/_harness/hooks.ts --import 'tests/_harness/commonSteps/**/*.steps.ts' --import 'tests/_harness/apiSteps/**/*.steps.ts' --import 'tests/_harness/pages/**/*.steps.ts' --import 'tests/_harness/blocks/**/*.steps.ts' <путь>`.
- e2e ходит в постоянную dev-БД. Вход через UI выдаёт тренеру единственную сессию, после него API-сессия харнесса получает 403: шаги создания данных через API ставить до шага входа.

## После задачи

Пуш, сборка и раскатка — только если есть в мандате плана.

## Доступы

—

## Ловушки

—
