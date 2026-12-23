# Задачи

Тесты — на Node 24: `export PATH=$HOME/.nvm/versions/node/v24.23.0/bin:$PATH`. Один API-файл запускается без конфигурации: `NODE_OPTIONS='--import tsx/esm' npx cucumber-js --force-exit --import tests/_harness/world.api.ts --import tests/_harness/hooks.api.ts --import 'tests/_harness/apiSteps/**/*.steps.ts' <путь>`. Dev-сервер на `127.0.0.1:5173` запущен прорабом: не останавливать, при правке `src/server` он перезапускается сам. Сценарии работают от учёток `@scenario.test` (роли «Тренер» и «Администратор», учётки, созданные в сценарии) и убирают за собой; `first-admin@local` и `second-trainer@local` не используются. Спецификаций нет (`skip_specs: true`), поэтому задачи технические. Каждая ссылается на пункт «Входит» из `proposal.md` и на решение из `design.md`. `src/` и существующие `.feature` не меняются.

## 1. Сырой запрос и статусы успешных ответов

- [x] 1.1 `tests/_harness/commands/httpContract/rawRequest.ts` (`sendRawRequest`) по решению 1 и поля `ApiWorld`: `httpResponse`, `preparedRequest`, базовый URL и cookie созданной учётки. Техническая. Проверка: `npm run typecheck` и `npm run lint:es` зелёные; работу проверяет 1.3.
- [x] 1.2 `tests/_harness/commands/httpContract/routeRequests.ts` — ленивые заполнители и словарь тел по решению 2. Подготовка идёт от той же учётки роли, что и запрос: для «Тренера» — варианты `*ForTrainer` или `requestAs('Тренер', …)`, для «Администратора» — команды без суффикса или `requestAs('Администратор', …)`. `commands/admin/scenarioAdmin.ts` не используется. Для `{мера}` — новая команда в `commands/exercises/customMeasures.ts`, которая заводит неиспользуемую меру «Тренера» и возвращает её id. `{учётка}` получает email из `createScenarioTrainerEmail`. Шаги в `tests/_harness/apiSteps/httpContract.steps.ts`:
  - «для запроса "<метод> <путь>" с телом "<тело>" подготовлены данные как тренер / как администратор»;
  - «я отправляю подготовленный запрос как тренер / как администратор»;
  - «ответ имеет статус <статус>»;
  - «тело ответа — JSON / пустое».

  Техническая, «Успешные ответы». Проверка: `npm run lint` зелёный; шаги находятся при запуске файла из 1.3.

- [x] 1.3 `tests/api/http-contract/success-status.feature`: «Структура сценария» с таблицей тренера из решения 2, все 38 строк, и сценарий «вход с неверным паролем — 200, JSON, `ok: false`». Техническая, «Успешные ответы». Проверка: файл зелёный.

## 2. Доступ

- [x] 2.1 `tests/api/http-contract/unauthorized.feature` по решению 3: все маршруты таблиц решения 2, кроме `POST /api/login` и `POST /api/logout`, с фиктивными id и телом `{}` у POST, PATCH и PUT. Ожидаются 403, `Content-Type: application/json; charset=utf-8` и тело ровно `{"error":"forbidden"}`. Техническая, «Доступ». Проверка: файл зелёный, строк в примерах — 40.
- [x] 2.2 `tests/api/http-contract/admin.feature`:
  - таблица администратора из решения 2;
  - по решению 4 «Структура сценария» «тренер без роли — 403 на невалидный запрос» по трём маршрутам действий;
  - по решению 4 «Структура сценария» «роль проверяется раньше лимита» по трём маршрутам. В «Допустим» 30 запросов тренера без роли, каждый проверяется на 403; «Когда» — 31-й такой же; «То» — 403 `{"error":"forbidden"}`, а не 429;
  - по решению 4 «Структура сценария» «невалидные запросы администратора тратят лимит» по трём маршрутам. В «Допустим» 30 невалидных запросов, каждый проверяется на 400; «Когда» — создание учётки валидным запросом с email из `createScenarioTrainerEmail`; «То» — 429.

  Все запросы — от учёток ролей, шаги называют роль «как тренер» или «как администратор».

  Техническая, «Доступ». Проверка: файл зелёный; при временной перестановке `limitAdminAction` перед `requirePlatformAdmin` в `trainersAdminRoutes.ts` сценарий «роль проверяется раньше лимита» падает. После этого код возвращается, `git diff -- src` пуст.

## 3. Cookie сессии и общее поведение HTTP

- [x] 3.1 `tests/api/http-contract/session-cookie.feature` по решению 5: вход и выход на dev- и прод-сервере. «Допустим» и «Когда» — существующие шаги: «создана учётка сценария…» из `adminTrainers.steps.ts`, остальные из `productionServer.steps.ts`. Новые шаги «То» об атрибутах `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age` 2592000 при входе и `HttpOnly`, `SameSite=Lax`, `Path=/` у снимающего `Set-Cookie`. Техническая, «Cookie сессии». Проверка: файл зелёный.
- [x] 3.2 Шаг «учётка сценария вошла в <сервер>» и «у созданной учётки есть клиент» по решению 6. Собираются из существующих команд; общие функции из `productionServer.steps.ts` при необходимости выносятся в `commands/productionServer/`, а его сценарии не меняются. `tests/api/http-contract/http-behavior.feature` по таблице решения 6:
  - `HEAD`;
  - завершающий слэш;
  - `PATCH` с `application/merge-patch+json` и `application/json` на dev- и прод-сервере;
  - отсутствие `X-Powered-By` на dev- и прод-сервере.

  Техническая, «Общее поведение HTTP». Проверка: файл зелёный; `tests/api/deploy/production-server.feature`, `tests/api/auth/login-journal.feature` и `tests/api/auth/auth.feature` зелёные без правок.

## 4. Чувствительность и итог

- [x] 4.1 Чувствительность по «Стратегии проверки». Временно подменить в `src/server`:
  - `POST /api/clients`: 201 → 200 (`clientsRoutes.ts`);
  - `POST …/workout-sessions/:sessionId/complete`: 200 → `res.status(201).json(…)` (`workoutSessionsRoutes.ts`);
  - `DELETE …/plans/:planId`: 204 → 200 (`plansRoutes.ts`).

  Дождаться перезапуска dev-сервера и прогнать `success-status.feature`. Вернуть код. Техническая. Проверка:
  - падают ровно строки этих трёх маршрутов, а не другие;
  - список упавших сценариев с сообщениями записан в отчёт реализатора;
  - после возврата `git diff -- src` пуст, а `success-status.feature` снова зелёный.

- [x] 4.2 Полная проверка. Техническая. Проверка:
  - `npm run typecheck`, `npm run lint`, `npm test` и полный `npm run test:api` (около 8 минут) зелёные, каждая одной командой;
  - `git diff -- src` пуст;
  - `openspec validate http-contract-tests --strict` без ошибок — с обычным `PATH`: `openspec` установлен глобально только для Node 22;
  - `npm run dev` отвечает на `127.0.0.1:5173`.

  Полный `npm run test:e2e` не запускается по решению пользователя: код приложения не меняется. В отчёте реализатора указать, что отдача SPA прод-сервером не закреплена и почему (`design.md`, «Обходы и допущения»).
