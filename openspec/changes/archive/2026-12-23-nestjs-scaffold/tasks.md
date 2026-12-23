# Задачи

Окружение команд:

- Тесты, сборка и серверы — под Node 24: `export PATH=$HOME/.nvm/versions/node/v24.23.0/bin:$PATH`.
- OpenSpec — `PATH=$HOME/.nvm/versions/node/v22.20.0/bin:$PATH openspec …`.
- Один API-файл — командой из `.agents/foreman.md`.
- Долгие прогоны — в фоне и по одному: у них общая dev-БД.
- Dev-сервер на 127.0.0.1:5173 запущен пользователем и перезапускается сам. Пока он отвечает, не останавливать его и не заменять своим. Если он упал и не поднялся, запустить свой (`npm run dev` под Node 24 на `data/gymmaster.db`) и оставить работать. Dev-БД не удалять и не пересоздавать.

## 1. Замер до изменений (техническая)

- [x] 1.1 На текущем коде, до любых правок, записать в scratchpad:
  - время старта dev-сервера до первого ответа 200 на `/` — три замера, медиана. Отдельный экземпляр `PORT=<свободный> npm run dev` в фоне, потом остановить;
  - вывод прод-сервера при старте: `npm run build`, затем `node dist/server/index.js` с `GYMMASTER_DB_PATH` во временном каталоге и свободным `PORT`;
  - вывод прод-сервера и код выхода, когда порт занят;
  - вывод и код выхода `node --import ./scripts/register-ts.mjs src/server/index.ts` с `GYMMASTER_TRUST_PROXY=::1.2.3.4`, временной БД и свободным `PORT`. Ожидается одна строка `Некорректная переменная окружения GYMMASTER_TRUST_PROXY: invalid IP address: ::1.2.3.4` и код 1.

  Проверка: файл в scratchpad с тремя замерами, медианой и обоими выводами. Процессы остановлены, временные каталоги удалены.

## 2. Зависимости (техническая)

- [x] 2.1 `npm install --save-exact`:
  - в `dependencies`: `@nestjs/common@12.7.6`, `@nestjs/core@12.7.6`, `@nestjs/platform-express@12.7.6`, `reflect-metadata@0.2.2`, `rxjs@7.8.2`, `express@5.3.0`;
  - в `devDependencies`: `@nestjs/testing@12.7.6`.

  Других новых пакетов в `package.json` нет (дизайн, решение 6). Проверка:
  - `git diff package.json` — только эти строки, версии без `^` и `~`;
  - `npm ls express` показывает одну версию 5.3.0;
  - `npm run typecheck:server` и `npm test` зелёные.

## 3. Каркас Nest (техническая, основа для `api/error-responses` и `auth/login-protection`)

- [x] 3.1 `src/server/common/`: `domainErrors.ts`, `apiException.filter.ts`, `invalidJsonBody.middleware.ts`, `validatorSchema.ts` — по дизайну, решение 3. Проверка: `npm run typecheck:server` зелёный. Поведение проверяет 3.5.
- [x] 3.2 `src/server/db/database.module.ts` и `database.service.ts` (дизайн, решение 2). Проверка: `npm run typecheck:server` зелёный. Поведение проверяет 3.5.
- [x] 3.3 `src/server/auth/`: `public.decorator.ts` (`Public = () => SetMetadata(IS_PUBLIC_KEY, true)`), `auth.guard.ts`, `currentTrainer.decorator.ts`, `auth.module.ts` (дизайн, решение 4). `Reflector` импортируется как значение. Проверка:
  - `npx eslint --fix src/server/auth/auth.guard.ts` не превращает импорт `Reflector` в `import type`: `git diff` после команды не трогает импорты;
  - `npm run typecheck:server` зелёный.
- [x] 3.4 `src/server/app.module.ts` и `src/server/createApp.ts`: `NEST_APP_OPTIONS`, `configureApp`, `createApp` (дизайн, решения 1 и 2). Проверка: `npm run typecheck:server` зелёный. Поведение проверяет 3.5.
- [x] 3.5 `src/server/createApp.test.ts` — Vitest по «Стратегии проверки» дизайна:
  - временная БД через `GYMMASTER_DB_PATH` до динамического импорта;
  - тестовый модуль `imports: [AppModule]` с тестовым контроллером, `configureApp` и настоящие HTTP-запросы;
  - покрывает `ApiExceptionFilter` целиком (все `DomainError`, `HttpException` ниже 500 с кодами `bad_request`, `forbidden`, `not_found`, `payload_too_large`, `unsupported_media_type`, `HttpException` 5xx, обычная ошибка, уже отправленные заголовки — всё бросает тестовый контроллер), guard с `@Public()` и `@CurrentTrainer()`, пайп с `validatorSchema`, неразобранную форму `urlencoded`, проход пути вне `/api` до `frontend` и `DatabaseService`;
  - не повторяет API-сценарии: 413 и 415 из разбора тела, `%ZZ`, неизвестный путь под `/api`, `X-Powered-By`, ошибку в старом маршрутизаторе Express.

  Проверка:
  - `npm test` зелёный;
  - если временно убрать `APP_FILTER` из `AppModule`, тесты фильтра падают. Правку вернуть.

## 4. Серверы (техническая, основа для `api/error-responses`)

- [x] 4.1 `src/server/index.ts` — через `createApp`:
  - порядок старта, стартовые строки, предупреждения, сообщение и код выхода при неверном `GYMMASTER_TRUST_PROXY` и при занятом порте — прежние;
  - `frontend` — `express.static` и отдача `index.html`.

  Удалить `src/server/middleware/acceptInvalidJsonBody.ts` и его подключение. Проверка:
  - `npm run build`, затем `node dist/server/index.js` на временной БД и свободном порту: вывод при старте совпадает с записанным в 1.1;
  - `curl` на `/`, на `/clients/any` и на файл из `dist/client/assets` даёт 200;
  - `curl /api/unknown` даёт 404 `{"error":"not_found"}`;
  - при занятом порте вывод совпадает с 1.1, кроме допустимой строки ошибки Nest, код выхода 1;
  - с `GYMMASTER_TRUST_PROXY=::1.2.3.4` из `dist/server` вывод — ровно одна строка, как в 1.1, без стека и строк Nest, код выхода 1. Из исходников это проверяет сценарий 4.3;
  - API-командой зелёные `tests/api/deploy/production-server.feature` и `tests/api/auth/login-journal.feature`;
  - `git grep acceptInvalidJsonBody -- src` пуст.

- [x] 4.2 `src/server/dev.ts` — через `createApp`:
  - `trustProxy: 'loopback'`;
  - `frontend` — `vite.middlewares` и `transformIndexHtml`;
  - порядок старта и строка `dev http://127.0.0.1:<порт>` прежние;
  - `configLoader: 'native'` и комментарий к нему сохраняются.

  Проверка — dev-сервер на 5173 после правки:
  - `curl /api/unknown` даёт 404 `{"error":"not_found"}` с `application/json`;
  - `curl /clients` даёт 200 `text/html`;
  - API-командой зелёный `tests/api/http-contract/http-behavior.feature`;
  - правка серверного файла (например, комментарий в `src/server/routes.ts`) перезапускает сервер, `curl` снова отвечает, `EADDRINUSE` в выводе нет. Если вывод процесса прораба недоступен, проверить на своём экземпляре с `PORT=<свободный>`;
  - HMR: headless Playwright-скрипт из scratchpad открывает страницу. `playwright` импортировать по абсолютному пути из `node_modules` проекта. После правки файла в `src/blocks/**` в консоли страницы появляется `[vite] hot updated`, сервер не перезапускается;
  - временные правки откатить: `git status` без них.

- [x] 4.3 `tests/api/deploy/production-server.feature`: сценарий «Адрес, который не принимает обработчик прокси» (`deploy/production-server`, «Отказ по настройке доверенного прокси без стека»):
  - готовые шаги «Когда запускается прод-сервер с переменной окружения "GYMMASTER_TRUST_PROXY=::1.2.3.4"» и «То прод-сервер завершается с ненулевым кодом и сообщением о некорректной GYMMASTER_TRUST_PROXY»;
  - новый шаг в `productionServer.steps.ts` «И в выводе прод-сервера нет стека ошибки»: нет строк, начинающихся с `   at`, и строк логгера Nest.

  Проверка: API-командой файл зелёный. Если временно поставить `trust proxy` через прокси Nest (`app.set(...)`, как отвергнуто в дизайне, решение 1), сценарий падает. Правку вернуть.

- [x] 4.4 `docs/code/README.md`: описать каркас — где сборка приложения (`createApp.ts`, `app.module.ts`), что лежит в `common/`, `DatabaseModule` и `DatabaseService`, guard входа и `@Public()` и `@CurrentTrainer()`, что старые маршруты `apiRouter` пока стоят перед контроллерами Nest. «Запуск и порты» — Express заменить на Nest. Проверка: в файле есть разделы с этими именами; `git grep -n "Express + Vite" docs/code/README.md` пуст.

## 5. Вход без тела (`auth/login-protection`: «Вход с некорректным телом»)

- [x] 5.1 Обработчик `POST /api/login` в `src/server/auth/authRoutes.ts`: тело, которое не объект или `null`, обрабатывается как `{}` (дизайн, решение 5). Проверка — 5.3.
- [x] 5.2 Обвязка:
  - в `loginProtection.steps.ts` или `authJournal.steps.ts` — шаг входа с адреса без тела и с сырым телом строкой и `Content-Type: application/json`;
  - проверка точного тела ответа входа.

  Сырое тело уходит через `sendRawRequest` из 6.1, если 6.1 уже сделана, иначе 6.1 делается первой. Проверка: `npm run typecheck:e2e` зелёный.

- [x] 5.3 `tests/api/auth/login-journal.feature`: структура сценария «Вход без тела или с битым телом». Варианты: без тела, `{bad`, `"secret-123"`. Ответ 200 ровно `{"ok":false,"error":"Проверьте введённые данные"}`, запись в журнале «некорректный ввод» без email, запись не содержит `secret-123`. Покрывает сценарий «Вход без тела или с битым телом». Проверка: API-командой файл зелёный. Если временно убрать правку 5.1 руками (не `git stash`: в рабочем дереве чужие незакоммиченные правки, и dev-сервер перезапустится на старом коде), вариант «без тела» падает. Правку вернуть, файл снова зелёный.
- [x] 5.4 Bruno: в `docs` `src/server/auth/bruno/login.bru` — вход без тела, с битым JSON или с телом не-объектом отвечает 200 `{ "ok": false, "error": "Проверьте введённые данные" }`. Проверка: текст есть в файле.

## 6. Служебные ошибки API (`api/error-responses`)

- [x] 6.1 `tests/_harness/commands/httpContract/rawRequest.ts`: `sendRawRequest` принимает сырое тело строкой, рядом с `body`. Без сырого тела поведение прежнее. Проверка: `npm run typecheck:e2e` зелёный; существующие `tests/api/http-contract/*.feature` API-командой зелёные.
- [x] 6.2 Шаги в `tests/_harness/apiSteps/httpContract.steps.ts` (дизайн, «Стратегия проверки»):
  - запрос созданной учётки и запрос без входа с сырым телом;
  - запрос с JSON-телом заданного размера в КБ;
  - запрос с заголовком `Content-Encoding`;
  - у клиента созданной учётки идёт тренировка;
  - завершение этой тренировки с сырым телом;
  - тренировка не завершена;
  - проверка `Content-Type`, если готовой нет;
  - в БД прод-сервера сценария переименована таблица клиентов: отдельное соединение `better-sqlite3` к `dbPath` прод-сервера сценария, `ALTER TABLE clients RENAME TO …`. Только временная БД прод-сервера сценария, dev-БД не трогать;
  - тело ответа не содержит текста;
  - в выводе прод-сервера есть текст и после него строки стека (`   at`).

  Учётки — только сценария (`@scenario.test`), уборка штатная. Проверка: `npm run typecheck:e2e` и `npm run lint:es` зелёные.

- [x] 6.3 `tests/api/http-contract/error-responses.feature`. Каждый сценарий проверяет точное тело и `Content-Type: application/json; charset=utf-8`.
  - «Битый JSON в теле запроса»: сценарии «Битый JSON без входа», «Битый JSON с входом», «Битый JSON в админке от тренера без роли», «Битый JSON на маршруте без тела», «Битый JSON при завершении тренировки»;
  - «Неверное кодирование пути»: «Путь с `%ZZ`»;
  - «Слишком большое тело запроса»: «Тело больше лимита», 200 КБ;
  - «Неподдерживаемая кодировка тела»: «Неизвестная Content-Encoding»;
  - «Неизвестный путь или метод под `/api`»: «Неизвестный путь без входа» — структурой по dev- и прод-серверу; «Неизвестный метод известного пути»;
  - «Непойманная ошибка сервера»: «Ошибка базы данных при чтении списка клиентов» — `учётка сценария вошла в прод-сервер`, переименование таблицы клиентов, `GET /api/clients` → 500 ровно `{"message":"internal_error"}`, тело без `no such table`, в выводе прод-сервера `no such table` со стеком.

  Проверка: API-командой файл зелёный.

- [x] 6.4 Bruno: в `docs` `src/server/workoutSessions/bruno/complete.bru` — битый JSON отвечает 400 «Некорректное тело запроса» и не завершает тренировку. Проверка: текст есть в файле.

## 7. Итоговая проверка (техническая)

- [x] 7.1 Метаданные декораторов в SWC и `tsc`: `Reflect.getMetadata('design:paramtypes', AuthGuard)` равно `[Reflector]`:
  - скриптом из scratchpad под `node --import ./scripts/register-ts.mjs` по исходникам;
  - под `node` из `dist/server` после `npm run build`.

  Проверка: оба запуска печатают `true`.

- [x] 7.2 `npm run typecheck`, `npm run lint`, `npm test`. Проверка: все зелёные.
- [x] 7.3 Полный `npm run test:api` в фоне. Проверка: зелёный, около 690 сценариев плюс новые.
- [x] 7.4 После 7.3 — полный `npm run test:e2e` в фоне. Проверка: зелёный, около 788 сценариев.
- [x] 7.5 Прод без dev-зависимостей:
  - копия проекта во временном каталоге (без `node_modules`, `data`, `dist`), `npm ci`, `npm run build`, `npm prune --omit=dev`;
  - `node dist/server/index.js` на временной БД и свободном порту;
  - `node_modules` самого проекта не трогать.

  Проверка:
  - стартовые строки совпадают с 1.1;
  - `/`, `/clients/any` и файл из `dist/client/assets` отдаются;
  - `/api/unknown` — 404 JSON;
  - созданная `prod:admin:create` учётка входит, `GET /api/clients` с её cookie — 200;
  - процесс остановлен, каталог удалён.

- [x] 7.6 `npm ls express` в проекте. Проверка: одна версия 5.3.0.
- [x] 7.7 В отчёте реализатора:
  - время старта dev-сервера до (1.1) и после — медиана трёх замеров, как в 1.1;
  - строки вывода прод-сервера при старте и при занятом порте до и после.

  Проверка: числа и строки в отчёте.
