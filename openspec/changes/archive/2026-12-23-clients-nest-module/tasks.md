# Задачи

Окружение команд:

- Тесты, сборка и серверы — под Node 24: `export PATH=$HOME/.nvm/versions/node/v24.23.0/bin:$PATH`.
- OpenSpec — `PATH=$HOME/.nvm/versions/node/v22.20.0/bin:$PATH openspec …`.
- Один `.feature` — командой из `.agents/foreman.md`. `npm run test:api -- <путь>` и `npm run test:e2e -- <путь>` гоняют весь набор.
- Долгие прогоны — в фоне и по одному: у API и e2e общая dev-БД.
- Dev-сервер на 127.0.0.1:5173 запущен прорабом и перезапускается сам. Не останавливать без нужды. Если он упал и не поднялся, запустить свой (`npm run dev` под Node 24 на `data/gymmaster.db`) и оставить работать. Второй экземпляр без нужды не запускать: он занимает порт HMR 24678. Dev-БД не удалять и не пересоздавать. `git stash` не использовать.
- Спецификаций нет (`skip_specs: true`): все задачи технические. Контракт закрепляют существующие сценарии и 3 новых из группы 1 (решение прораба). Существующие сценарии не меняются.

## 1. Сценарии на непокрытые случаи контракта — до переноса (техническая)

- [x] 1.1 В `tests/api/http-contract/error-responses.feature`, после сценария «Битый JSON с входом», добавить сценарии из решения 7 дизайна. Готовые шаги, новых шагов и harness-блоков нет. Существующие сценарии файла не трогать.
  - Структура сценария «Запрос клиента без тела: <метод> <путь>»:
    - `Допустим учётка сценария вошла в dev-сервер`;
    - `Когда созданная учётка отправляет запрос "<метод> <путь>"`;
    - `То ответ имеет статус 400`, `И тело ответа — JSON`, `И тело ответа ровно '{"error":"Некорректное тело запроса"}'`;
    - примеры: `POST /api/clients`, `PATCH /api/clients/00000000-0000-0000-0000-000000000000`.
  - Сценарий «Тело правки проверяется раньше поиска клиента»:
    - тот же `Допустим`;
    - `Когда созданная учётка отправляет запрос "PATCH /api/clients/00000000-0000-0000-0000-000000000000" с сырым телом "{}"`;
    - `То ответ имеет статус 400`, `И тело ответа — JSON`, `И тело ответа ровно '{"error":"Нет полей для обновления"}'`.

  Делается до любых правок `src/server`: сценарии должны пройти на старом маршруте Express.

  Проверка:
  - `git diff HEAD -- tests` — только добавленные строки в этом файле, ни одной удалённой или изменённой;
  - `git diff --stat HEAD -- src` пусто;
  - файл целиком зелёный командой API из `.agents/foreman.md`;
  - добавленные 3 сценария в выводе Cucumber — `passed`;
  - `npm run lint` (gherkin-lint) зелёный.

## 2. Перенос домена «Клиенты» на модуль Nest (техническая)

- [x] 2.1 Переименовать файлы через `git mv` (дизайн, решение 1):
  - `src/server/clients/clientsRoutes.ts` → `clients.controller.ts`;
  - `clientsService.ts` → `clients.service.ts`;
  - `clientMapper.ts` → `clients.mapper.ts`.

  Дальнейшие правки — в этих файлах на месте. Проверка: `git status` показывает три `renamed:`.

- [x] 2.2 `clients.mapper.ts` (решение 4): удалить локальный `ValidationResult<T>`, валидаторы возвращают `ValidatorResult<T>` из `../common/validatorSchema.ts`. `toPublicClient`, типы `Validated*ClientInput`, логика и тексты валидаторов без изменений. Проверка: `git diff -M HEAD -- src/server/clients/` показывает `clientMapper.ts` → `clients.mapper.ts` как переименование, а в нём — только импорт и замена имени типа.

- [x] 2.3 `clients.service.ts` (решение 3):
  - `@Injectable() class ClientsService`, `DatabaseService` — через конструктор, импорт значением;
  - методы `findAll`, `create`, `findOne`, `update`, `remove`; первый аргумент — `AuthContext`;
  - «не найдено» — `throw new NotFoundError()` в `findOne` и `remove` (`changes === 0`). `update` получает отказ через `findOne`;
  - `getDb()` удалить;
  - запросы, их условия и порядок — как сейчас: в каждом запросе к `clients` условие по `trainerId`, у `insert` — `trainerId` в значениях. `update`: чтение → `update` → чтение. `throw new Error('Failed to create client')` в `create` остаётся.

  Проверка: `git grep -n getDb -- src/server/clients` пусто. Поведение проверяет 2.5.

- [x] 2.4 Контроллер, модуль и подключение (решения 1, 2):
  - `clients.controller.ts`: `@Controller('clients') class ClientsController` с методами `findAll`, `create`, `findOne`, `update`, `remove`, как в решении 2. `@HttpCode(204)` у `remove`; без `@Req`, `@Res`, `req.auth`, `if` на отказ и проверки «Некорректный id». `ClientsService` импортируется значением;
  - `clients.module.ts`: `ClientsModule` с `controllers: [ClientsController]`, `providers: [ClientsService]`;
  - `src/server/app.module.ts`: `ClientsModule` в `imports`;
  - `src/server/routes.ts`: удалить импорт `clientsRouter` и строку `apiRouter.use('/clients', clientsRouter)`.

  Проверка:
  - `npm run typecheck`;
  - `git grep -nE "clientsRouter|clientsRoutes|clientMapper|Некорректный id" -- src/server/clients src/server/routes.ts` пусто;
  - `git grep -nE "@Req|@Res|req\.auth" -- src/server/clients` пусто.

- [x] 2.5 Контракт клиентов на dev-сервере. По одному файлу командой API из `.agents/foreman.md`: `tests/api/clients/clients.feature`, затем каждый `tests/api/http-contract/*.feature`.

  Проверка: все зелёные, включая 3 сценария из 1.1. Ловят:
  - статусы (201, 204 с пустым телом), `Content-Type`;
  - тексты 400, 403 без входа, 404 для чужого и несуществующего клиента;
  - порядок «вход → тело» (битый JSON без входа) и «тело → поиск» (1.1);
  - битый JSON и запрос без тела (1.1);
  - `HEAD`, завершающий слэш, `PATCH` с обоими `Content-Type`.

- [x] 2.6 Импорты внедряемых классов переживают автоисправление: `npx eslint --fix src/server/clients/*.ts src/server/app.module.ts`. Проверка: `git diff` после команды не меняет импорты `ClientsService` и `DatabaseService`, оба остаются без `type`; `npm run lint` зелёный.

## 3. Правило и документация (техническая)

- [x] 3.1 `.cursor/rules/server-modules.mdc` по решению 5:
  - заголовок как у соседних правил: `description`, `globs: "src/server/**/*.ts"`, `alwaysApply: false`;
  - первым пунктом — область применения по решению 5;
  - коротко, по пунктам 1–7 решения 5, с примерами из кода клиентов;
  - только то, что есть в коде.

  Проверка:
  - `head -5` нового файла по формату совпадает с `.cursor/rules/utils-pure.mdc`;
  - каждое имя из примеров находится `git grep` в `src/server/clients` или `src/server/common`: `findAll`, `findOne`, `create`, `update`, `remove`, `@CurrentTrainer`, `validatorSchema`, `NotFoundError`, `DatabaseService`, `trainerId`, `@HttpCode(204)`;
  - в правиле нет упоминаний репозиториев, DTO-классов, `class-validator`;
  - первый пункт правила — область применения: домены на модуле Nest и перенос домена; старые домены в `apiRouter` пока устроены по-прежнему; `*.service.ts` в `src/server/` — провайдер Nest, не слой из `service-layers.mdc`.

- [x] 3.2 `docs/code/README.md`, раздел «Сервер: каркас NestJS» (решение 6):
  - в описании `app.module.ts` добавить `ClientsModule`;
  - подраздел о перенесённых доменах: клиенты — первый домен на Nest, ссылки на `src/server/clients/` и `.cursor/rules/server-modules.mdc`.

  Проверка: каждая относительная ссылка в новых строках указывает на существующий путь (`ls` от `docs/code/`); `npm run lint` зелёный.

## 4. Итоговая проверка (техническая)

- [x] 4.1 `npm run typecheck`, `npm run lint`, `npm test`. Проверка: все зелёные.

- [x] 4.2 Полный `npm run test:api` в фоне. Проверка: зелёный, 709 сценариев (706 и 3 из 1.1). `git diff --stat HEAD -- tests` — только `tests/api/http-contract/error-responses.feature`, с одними добавлениями.

- [x] 4.3 После 4.2, не параллельно с ним, — e2e клиентов по одному файлу командой e2e из `.agents/foreman.md`: `tests/e2e/clients/client-list.feature`, `tests/e2e/clients/clients.feature`, `tests/e2e/clients/client-hub.feature`. Полный `npm run test:e2e`, которого требует `openspec/config.yaml`, не запускается: решение пользователя — полный прогон только у части задач переноса. Проверка: три файла зелёные.

- [x] 4.4 Прод-сборка с внедрением зависимостей. Тесты из исходников (SWC) её не проверяют.
  - Подготовка:
    - `npm run build`;
    - временный каталог в scratchpad, свободный порт;
    - `GYMMASTER_DB_PATH=<каталог>/test.db npm run prod:db:migrate`;
    - `printf '%s\n' "$PASS" | GYMMASTER_DB_PATH=… npm run prod:admin:create -- smoke@scenario.test`;
    - `node dist/server/index.js` в фоне с тем же `GYMMASTER_DB_PATH` и `PORT`.
  - Запросы скриптом `curl`. Cookie `gm_session` взять из `Set-Cookie` ответа `POST /api/login` и передавать заголовком `Cookie:`: cookie с `Secure` curl по http из файла cookie не отправит.

  Проверка:
  - `POST /api/clients` — 201 с `client.id`;
  - `GET /api/clients/<id>` — 200 с тем же именем;
  - `PATCH /api/clients/<id>` — 200 с новым именем;
  - `DELETE /api/clients/<id>` — 204;
  - повторный `GET` — 404 `{"error":"not_found"}`;
  - `GET /api/clients` без cookie — 403 `{"error":"forbidden"}`;
  - в выводе сервера нет ошибок внедрения;
  - процесс остановлен, временный каталог удалён.

- [x] 4.5 Остатки старой архитектуры: `git grep -nE "clientsRouter|clientsRoutes|clientMapper" -- ':!openspec/changes/archive'`. Проверка: пусто, кроме файлов этого изменения в `openspec/changes/clients-nest-module/`.

- [x] 4.6 Отчёт реализатора:
  - по одной строке `файл:строка` на каждый запрос к таблице `clients` в `clients.service.ts`, с условием по `trainerId` (у `insert` — значение `trainerId`);
  - замеченные неудобные места сервиса и валидаторов — строкой каждое, без правок.

  Проверка: в отчёте 6 строк — по одной на каждый запрос в коде: `findAll` — `select`, `create` — `insert` и `select`, `findOne` — `select`, `update` — `update` (оба его чтения идут через `findOne`), `remove` — `delete`. Каждая указанная строка содержит `trainerId`.
