# Задачи

Окружение команд:

- Тесты, сборка и серверы — под Node 24: `export PATH=$HOME/.nvm/versions/node/v24.23.0/bin:$PATH`.
- OpenSpec — `PATH=$HOME/.nvm/versions/node/v22.20.0/bin:$PATH openspec …`.
- Один `.feature` — командой из `.agents/foreman.md`. `npm run test:api -- <путь>` и `npm run test:e2e -- <путь>` гоняют весь набор.
- Долгие прогоны — в фоне и по одному: у API и e2e общая dev-БД.
- Dev-сервер на 127.0.0.1:5173 запущен прорабом и перезапускается сам. Не останавливать без нужды. Если он упал и не поднялся, запустить свой (`npm run dev` под Node 24 на `data/gymmaster.db`) и оставить работать. Второй экземпляр без нужды не запускать: он занимает порт HMR 24678. Dev-БД не удалять и не пересоздавать. `git stash` не использовать.
- Спецификаций нет (`skip_specs: true`): все задачи технические. Контракт закрепляют существующие сценарии и 7 новых из группы 1. Существующие сценарии не меняются.

## 1. Сценарии на непокрытые случаи контракта — до переноса (техническая)

- [x] 1.1 В `tests/api/http-contract/error-responses.feature`, после сценария «Тело правки проверяется раньше поиска клиента», добавить сценарии решения 8 дизайна. `<нет>` — `00000000-0000-0000-0000-000000000000`. У каждого: `Допустим учётка сценария вошла в dev-сервер`, `То ответ имеет статус 400`, `И тело ответа — JSON`, `И тело ответа ровно '…'`. Готовые шаги, новых шагов и harness-блоков нет. Существующие сценарии файла не трогать.
  - Структура «Запрос тегов без тела: <метод> <путь>»: `Когда созданная учётка отправляет запрос "<метод> <путь>"`; примеры `POST /api/clients/<нет>/split-tags`, `PATCH /api/clients/<нет>/split-tags?tag=legs`; тело `{"error":"Некорректное тело запроса"}`.
  - Структура «Тело тегов проверяется раньше поиска клиента: <метод> <путь>»: `Когда созданная учётка отправляет запрос "<метод> <путь>" с сырым телом "{}"`; те же примеры; тело `{"error":"Поле tag обязательно"}`.
  - Структура «Параметр tag проверяется раньше поиска клиента: <метод> <путь>»: `Когда созданная учётка отправляет запрос "<метод> <путь>"`; примеры `DELETE /api/clients/<нет>/split-tags`, `GET /api/clients/<нет>/split-tags/usage`; тело `{"error":"Параметр tag обязателен"}`.
  - Сценарий «Параметр tag переименования проверяется раньше поиска клиента»: `Когда созданная учётка отправляет запрос "PATCH /api/clients/<нет>/split-tags" с сырым телом '{"tag":"legs"}'`; тело `{"error":"Параметр tag обязателен"}`.

  Делается до любых правок `src/server`: сценарии должны пройти на маршруте Express.

  Проверка:
  - `git diff HEAD -- tests` — только добавленные строки в этом файле;
  - `git diff --stat HEAD -- src` пусто;
  - файл целиком зелёный командой API из `.agents/foreman.md`, 7 новых сценариев в выводе Cucumber — `passed`;
  - `npm run lint` (gherkin-lint) зелёный.

## 2. Перенос пула тегов на модуль Nest (техническая)

- [x] 2.1 `git mv` (решение 1): `src/server/splitTags/splitTagsRoutes.ts` → `splitTags.controller.ts`, `splitTagsService.ts` → `splitTags.service.ts`, `splitTagsMapper.ts` → `splitTags.mapper.ts`. Дальнейшие правки — в этих файлах на месте. Проверка: `git status` показывает три `renamed:`.

- [x] 2.2 `splitTags.mapper.ts` (решение 4): локальный `ValidationResult<T>` заменить на `ValidatorResult<T>` из `../common/validatorSchema.ts`. Логика, тексты, типы `Validated*` без изменений. Проверка: `git diff -M HEAD -- src/server/splitTags/` показывает `splitTagsMapper.ts` → `splitTags.mapper.ts` как переименование, а в нём — только импорт и замена имени типа.

- [x] 2.3 `splitTags.service.ts` (решения 3, 5):
  - `@Injectable() class SplitTagsService`, `DatabaseService` через конструктор, импорт значением; запросы — `this.database.db`, транзакции — синхронные `this.database.sqlite.transaction(() => { … })()`, без `await` внутри;
  - публичные `findAll`, `add`, `rename`, `remove`, `findUsage` (первый аргумент `AuthContext`) и синхронный `ensure(trainerId, clientId, tag, now): string`;
  - приватные `assertClientExists` (бросает `NotFoundError`), `readSplitTags`, `findSplitTagRow`, `selectTaggedRowIds`;
  - отказы — `NotFoundError`: нет клиента; в `rename` нет источника — бросить внутри функции транзакции, флаг `renamed` удалить; `remove` при `changes === 0`; `findUsage` без строки пула;
  - условие по `trainerId` добавить: чтение после вставки в `ensure`; `update` и `delete` тега пула по `source.id` в `rename`; `update plannedWorkouts` и `update workoutSessions` по `inArray` в `rename`. Остальные запросы, их порядок и границы транзакций — как сейчас; `throw new Error('Failed to ensure split tag')` остаётся;
  - `getDb()` и `getSqlite()` удалить из файла.

  Проверка: `git grep -nE "getDb|getSqlite" -- src/server/splitTags ':!*.test.ts'` пусто (помощники теста транзакций остаются на `getDb()` и `getSqlite()`, решение 7); в файле 12 запросов к таблицам с `trainerId`, каждый с условием или значением `trainerId` (`git grep -n "trainerId" -- src/server/splitTags/splitTags.service.ts`). Поведение проверяют 2.6 и 2.7.

- [x] 2.4 Мост и импорты (решение 6):
  - `src/server/splitTags/splitTags.bridge.ts`: `ensureSplitTag(trainerId, clientId, tag, now): string` — `new SplitTagsService(new DatabaseService()).ensure(…)` внутри функции; на уровне модуля только импорты и функция; комментарий о временности моста;
  - `src/server/plans/plansService.ts` и `src/server/workoutSessions/workoutSessionsService.ts`: только путь импорта `ensureSplitTag` → `'../splitTags/splitTags.bridge.ts'`.

  Проверка:
  - `git diff HEAD -- src/server/plans src/server/workoutSessions` — по одной изменённой строке импорта в каждом файле;
  - `git grep -n "splitTags.bridge" -- src` — только эти два импорта (код на Nest мост не импортирует).

- [x] 2.5 Контроллер, модуль и подключение (решения 1, 2):
  - `splitTags.controller.ts`: `@Controller('clients/:clientId/split-tags') class SplitTagsController`, поле конструктора `splitTagsService: SplitTagsService`, как в `ClientsController` (импорт значением); методы `findAll`, `add` (`@HttpCode(200)`), `rename`, `remove`, `findUsage`; `@Param('clientId')`, `@Body({ schema: validatorSchema(validateAddSplitTagInput) })`, `@Query('tag', { schema: validatorSchema(validateSplitTagQuery) })`; без `@Req`, `@Res`, `req.auth`, `if` на отказ, проверки «Некорректный id клиента»;
  - `splitTags.module.ts`: `SplitTagsModule` с `controllers: [SplitTagsController]`, `providers: [SplitTagsService]`;
  - `src/server/app.module.ts`: `SplitTagsModule` в `imports`;
  - `src/server/routes.ts`: удалить импорт `splitTagsRouter` и строку подключения.

  Проверка:
  - `npm run typecheck`;
  - `git grep -nE "@Req|@Res|req\.auth|Некорректный id" -- src/server/splitTags` пусто;
  - `npx eslint --fix src/server/splitTags/*.ts src/server/app.module.ts`, затем импорты `SplitTagsService` и `DatabaseService` в контроллере, сервисе и мосте остались без `type`; `npm run lint` зелёный.

- [x] 2.6 Тест транзакций `splitTagsTransaction.test.ts` (решение 7): `SplitTagsService` — из `Test.createTestingModule({ imports: [DatabaseModule], providers: [SplitTagsService] }).compile()` с динамическим импортом после `GYMMASTER_DB_PATH`; поля `DbApi.ensureSplitTag` и `renameSplitTag` привязаны к `service.ensure` и `service.rename`; два `resolves.toBeUndefined()` → `rejects.toBeInstanceOf(NotFoundError)`. Случаи, их порядок и проверки строк не меняются.

  Проверка:
  - `npm test` зелёный;
  - `git diff -M HEAD -- src/server/splitTags/splitTagsTransaction.test.ts` — изменены только `loadDbApi`, тип `DbApi`, алиас типа `SplitTagsService` уровня модуля (`typeof import('./splitTagsService.ts')` → тип экземпляра класса), импорты и две строки отказа; число `it(` прежнее;
  - мутация: в `rename` временно вызвать функцию транзакции без обёртки `this.database.sqlite.transaction` — `npm test` падает на «отказ записи тренировок откатывает пул и планы»; правку вернуть, `git diff` сервиса — как до мутации, `npm test` снова зелёный.

- [x] 2.7 Контракт на dev-сервере. По одному файлу командой API из `.agents/foreman.md`: `tests/api/split-tags/split-tags.feature`, затем каждый `tests/api/http-contract/*.feature`.

  Проверка: все зелёные, включая 7 сценариев из 1.1. Ловят: статусы (добавление — 200), тексты 400 параметра и тела, 403 без входа, 404 для чужого и несуществующего клиента и тега не из пула, порядок «параметр и тело → поиск клиента», сведение тега к пулу из планов и тренировок через мост.

## 3. Правило и документация (техническая)

- [x] 3.1 `.cursor/rules/server-modules.mdc` по решению 9: имена нестандартных действий, `@Query` со `schema`, синхронные транзакции через `DatabaseService`, мост `<domain>.bridge.ts`; короткие примеры из `src/server/splitTags/`. Заголовок и существующие пункты не меняются, кроме уточнения про методы. Только то, что есть в коде.

  Проверка: каждое имя из новых примеров находится `git grep` в `src/server/splitTags`: `add`, `rename`, `findUsage`, `ensure`, `@Query('tag'`, `validateSplitTagQuery`, `this.database.sqlite.transaction`, `new DatabaseService()`; файл моста существует — `git ls-files src/server/splitTags/splitTags.bridge.ts` выводит путь; в правиле нет репозиториев, DTO-классов, `class-validator`, `db.transaction`.

- [x] 3.2 `docs/code/README.md`, раздел «Сервер: каркас NestJS» (решение 10): `SplitTagsModule` в описании `app.module.ts`; в «Перенесённые домены» — пул тегов клиента со ссылкой на `src/server/splitTags/` и мост `splitTags.bridge.ts` для планов и тренировок.

  Проверка: каждая относительная ссылка в новых строках указывает на существующий путь (`ls` от `docs/code/`); `npm run lint` зелёный.

## 4. Итоговая проверка (техническая)

- [x] 4.1 `npm run typecheck`, `npm run lint`, `npm test`. Проверка: все зелёные.

- [x] 4.2 Полный `npm run test:api` в фоне. Проверка: зелёный, 716 сценариев (709 и 7 из 1.1). `git diff --stat HEAD -- tests` — только `tests/api/http-contract/error-responses.feature`, с одними добавлениями.

- [x] 4.3 После 4.2, не параллельно с ним, — `tests/e2e/clients/split-tags.feature` командой e2e одного файла из `.agents/foreman.md`. Полный `npm run test:e2e`, которого требует `openspec/config.yaml`, не запускается: решение пользователя — полный прогон только у части задач переноса. Проверка: 38 сценариев зелёные.

- [x] 4.4 Прод-сборка с внедрением зависимостей и мостом. Тесты из исходников (SWC) её не проверяют.
  - Подготовка:
    - `npm run build`;
    - временный каталог в scratchpad, свободный порт;
    - `GYMMASTER_DB_PATH=<каталог>/test.db npm run prod:db:migrate`;
    - `printf '%s\n' "$PASS" | GYMMASTER_DB_PATH=… npm run prod:admin:create -- smoke@scenario.test`;
    - `node dist/server/index.js` в фоне с тем же `GYMMASTER_DB_PATH` и `PORT`.
  - Запросы скриптом `curl`. Cookie `gm_session` взять из `Set-Cookie` ответа `POST /api/login` и передавать заголовком `Cookie:`.

  Проверка:
  - `POST /api/clients` — 201 с `client.id`;
  - `POST /api/clients/<id>/split-tags` `{"tag":"ногм"}` — 200 `{"splitTags":["ногм"]}`;
  - `POST /api/clients/<id>/plans` с `{"plannedDate":"2099-12-31","splitTag":"спина","exercises":[]}` — успех; затем `GET /api/clients/<id>/split-tags` — 200, пул содержит `спина` (мост в сборке);
  - `PATCH /api/clients/<id>/split-tags?tag=<ногм в URL-кодировке>` `{"tag":"ноги"}` — 200, пул `["ноги","спина"]`;
  - `GET /api/clients/<id>/split-tags/usage?tag=<спина>` — 200 `{"planCount":1,"workoutSessionCount":0}`;
  - `DELETE /api/clients/<id>/split-tags?tag=<ноги>` — 200 `{"splitTags":["спина"]}`;
  - повторный `DELETE` того же тега — 404 `{"error":"not_found"}`;
  - в выводе сервера нет ошибок внедрения и запуска;
  - процесс остановлен, временный каталог удалён.

- [x] 4.5 Остатки старой архитектуры: `git grep -nE "splitTagsRouter|splitTagsRoutes|splitTagsService\.ts|splitTagsMapper" -- ':!openspec/changes/archive'` — имена старых файлов и маршрутизатора; поле `splitTagsService` контроллера под шаблон не попадает. Проверка: пусто, кроме файлов этого изменения в `openspec/changes/split-tags-nest-module/`.

- [x] 4.6 Отчёт реализатора:
  - по строке `файл:строка` на каждый запрос `splitTags.service.ts` с условием по `trainerId` (у `insert` — значение `trainerId`);
  - замеченные неудобные места сервиса, валидаторов и моста — строкой каждое, без правок.

  Проверка: в отчёте 12 строк — `assertClientExists` (`select clients`), `readSplitTags`, `findSplitTagRow`, `selectTaggedRowIds` (2: планы и тренировки), `ensure` (`insert` и `select`), `rename` (`update` или `delete` тега пула — 2, `update` планов и тренировок — 2), `remove` (`delete`). Каждая указанная строка содержит `trainerId`.
