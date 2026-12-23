# Дизайн

## Текущее состояние

- `src/server/clients/clientsRoutes.ts` — маршрутизатор Express с `requireAuth` на весь маршрутизатор. 5 маршрутов: `GET /`, `POST /` (201), `GET /:id`, `PATCH /:id`, `DELETE /:id` (204, `res.status(204).end()`). Отказ сервиса превращается в 404 `{"error":"not_found"}` через `if`. Проверка «Некорректный id» на пустой `:id` недостижима: Express не сопоставляет `/:id` с пустым сегментом.
- `src/server/clients/clientsService.ts` — функции `listClients`, `createClient`, `getClientById`, `updateClient`, `deleteClient`. Каждая берёт соединение через `getDb()`. Отказ — `undefined` или `false`. Запросы к таблице `clients`:
  - список — `select … where trainerId`;
  - создание — `insert` с `trainerId` в значениях, затем `select … where id and trainerId`; нет строки — `throw new Error('Failed to create client')`, то есть 500;
  - чтение — `select … where id and trainerId`;
  - правка — чтение, `update … where id and trainerId`, снова чтение;
  - удаление — `delete … where id and trainerId`, отказ при `changes === 0`.
- `src/server/clients/clientMapper.ts` — `toPublicClient` и валидаторы `validateCreateClientInput` / `validateUpdateClientInput` со своим типом `ValidationResult<T>`. Он совпадает с `ValidatorResult<T>` из `src/server/common/validatorSchema.ts` (`{ ok: true; value } | { ok: false; error }`).
- `src/server/routes.ts` подключает `clientsRouter` на `/clients` после маршрутизаторов `/clients/:clientId/{workout-sessions,plans,exercise-history,split-tags}`. Других импортов старых файлов клиентов нет (`git grep`).
- Каркас Nest (`docs/code/README.md`, раздел «Сервер: каркас NestJS»):
  - `configureApp` ставит `apiRouter` на `/api` раньше контроллеров Nest. Запрос, который не обработал `apiRouter`, идёт к контроллерам с глобальным префиксом `api`;
  - `AppModule` подключает `DatabaseModule` (глобальный, экспортирует `DatabaseService` с полем `db`) и `AuthModule` (глобальный `AuthGuard`: без входа — 403 `{"error":"forbidden"}`);
  - глобальный пайп `StandardSchemaValidationPipe` переводит отказ схемы в `ValidationError` (400 `{"error": текст}`). Пайп проверяет и `undefined` (тело не пришло), и `null` (битый JSON, `invalidJsonBody`);
  - `ApiExceptionFilter`: `NotFoundError` → 404 `{"error":"not_found"}`, прочая ошибка → 500 `{"message":"internal_error"}`;
  - `@CurrentTrainer()` возвращает `AuthContext | undefined`, в контроллере параметр объявляется как `AuthContext` (так в `src/server/createApp.test.ts`).
- Lint с type-aware `parserOptions.project` включает `tsconfig.server.json` с `emitDecoratorMetadata`. Поэтому `consistent-type-imports` не переводит в `import type` класс, который нужен только в параметре конструктора декорированного класса. Прецеденты — `Reflector` в `auth.guard.ts` и `DatabaseService` в `database.module.ts`.

## Ограничения

- Поведение HTTP прежнее (предложение, «Функциональности»). Контракт закрепляют `tests/api/clients/clients.feature` и `tests/api/http-contract/*.feature`. Существующие сценарии не меняются. Добавляются только сценарии из решения 7 (решение прораба).
- Порядок отказов «вход → тело → поиск клиента». Его дают guard → пайп → обработчик Nest, отдельный код не нужен.
- В каждом запросе к `clients` остаётся условие по `trainerId` (решение пользователя). Порядок чтений и записей прежний.
- Валидаторы и их тексты прежние, логика сервиса не улучшается.
- Без репозиториев и абстракций «на вырост» (решение пользователя).
- `getDb`, `requireAuth`, `authContext` и остальные домены не трогаются: их используют старые маршруты.

## Решения

### 1. Состав папки `src/server/clients/`

- `clients.module.ts` — `ClientsModule`: `controllers: [ClientsController]`, `providers: [ClientsService]`. `DatabaseModule` глобальный, его не импортировать.
- `clients.controller.ts` — `git mv clientsRoutes.ts`.
- `clients.service.ts` — `git mv clientsService.ts`.
- `clients.mapper.ts` — `git mv clientMapper.ts`.
- `bruno/` остаётся без изменений.
- `AppModule` добавляет `ClientsModule` в `imports`. Строка `apiRouter.use('/clients', clientsRouter)` и её импорт удаляются из `routes.ts`.

Сначала `git mv`, потом правка содержимого файла на месте, а не запись нового файла поверх.

Альтернативы:

- новые файлы рядом и удаление старых — теряется история (`git log --follow`), отклонено решением прораба;
- подпапки `dto/`, `controllers/` — избыточно для 4 файлов, «на вырост».

### 2. Контроллер — только HTTP

```ts
@Controller('clients')
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  @Get()            findAll(@CurrentTrainer() trainer: AuthContext)
  @Post()           create(@CurrentTrainer() trainer, @Body({ schema: validatorSchema(validateCreateClientInput) }) input: ValidatedCreateClientInput)
  @Get(':id')       findOne(@CurrentTrainer() trainer, @Param('id') id: string)
  @Patch(':id')     update(@CurrentTrainer() trainer, @Param('id') id: string, @Body({ schema: validatorSchema(validateUpdateClientInput) }) input: ValidatedUpdateClientInput)
  @Delete(':id') @HttpCode(204) remove(@CurrentTrainer() trainer, @Param('id') id: string): Promise<void>
}
```

- Без `@Req`, `@Res`, `req.auth` и `if` на отказ. Каждый метод возвращает результат сервиса.
- Статусы: `@Post()` у Nest и так 201. 204 у удаления задаёт `@HttpCode(204)`, метод возвращает `void`, тело пустое.
- `ClientsService` импортируется значением.
- Проверка «Некорректный id» удаляется: она недостижима (Текущее состояние).

Альтернативы:

- `@HttpCode(201)` явно у `create` — дублирует умолчание Nest;
- `ParseUUIDPipe` на `:id` — меняет поведение: сейчас не-UUID даёт 404, а с пайпом дал бы 400.

### 3. Сервис — внедряемый, отказ — доменная ошибка

- `@Injectable() export class ClientsService { constructor(private readonly database: DatabaseService) {} }`. Запросы идут через `this.database.db`. `DatabaseService` импортируется значением, `getDb()` в домене не остаётся.
- Методы:
  - `findAll(trainer)` → `ClientsListResponse`;
  - `create(trainer, input)` → `ClientResponse`;
  - `findOne(trainer, id)` → `ClientResponse`, нет строки — `throw new NotFoundError()`;
  - `update(trainer, id, input)` → `ClientResponse`;
  - `remove(trainer, id)` → `void`, `changes === 0` — `NotFoundError`.
- Аргументы и тела запросов те же. Первый аргумент — `AuthContext`, как сейчас.
- `update` вызывает `this.findOne` до и после `update … where id and trainerId`. Последовательность запросов та же, что сейчас: чтение, запись, чтение. Отказ любого чтения — `NotFoundError`.
- `create` после `insert` читает строку с условием по `trainerId`. Если строки нет, остаётся `throw new Error('Failed to create client')`: фильтр отвечает 500, как и сейчас.
- Сервис не знает про `Request` и `Response`.

Альтернативы:

- сервис возвращает `undefined`, а 404 бросает контроллер — тогда в контроллере `if` на отказ, против решения прораба;
- `trainerId: string` вместо `AuthContext` — правка сигнатур без нужды, «улучшение» вне объёма.

### 4. Маппер — `ValidatorResult` из `common`

- В `clients.mapper.ts` остаются `toPublicClient`, `ValidatedCreateClientInput`, `ValidatedUpdateClientInput`, `validateCreateClientInput`, `validateUpdateClientInput` и их внутренние помощники. Тексты ошибок не меняются.
- Локальный `ValidationResult<T>` удаляется, вместо него `import type { ValidatorResult } from '../common/validatorSchema.ts'`. Тип структурно тот же.

### 5. Правило `.cursor/rules/server-modules.mdc`

- Заголовок как у соседних правил: `description`, `globs: "src/server/**/*.ts"`, `alwaysApply: false`.
- Первым пунктом — область применения:
  - правило действует для доменов на модуле Nest и при переносе домена на Nest;
  - старые домены в `apiRouter` (`src/server/routes.ts`) пока устроены по-прежнему;
  - `*.service.ts` в `src/server/` — провайдер Nest, а не слой из `service-layers.mdc`, который описывает клиентские сервисы `src/services/`.
- Содержание — только то, что есть в коде клиентов и каркаса, с короткими примерами из клиентов:
  1. Состав папки домена: `<domain>.module.ts`, `<domain>.controller.ts`, `<domain>.service.ts`, `<domain>.mapper.ts`, `bruno/`. Методы — `findAll`, `findOne`, `create`, `update`, `remove`.
  2. Контроллер переводит HTTP в вызов сервиса: `@CurrentTrainer()`, `@Param`, `@Body({ schema: validatorSchema(…) })`, статусы (`@HttpCode(204)`). Без `@Req`, `@Res`, `req.auth` и `if` на отказ.
  3. Сервис — `@Injectable()`, БД через внедрённый `DatabaseService`, без `getDb()`. Про `Request` и `Response` не знает.
  4. Отказы — доменные ошибки из `common/domainErrors.ts` (`NotFoundError`), их переводит в HTTP `ApiExceptionFilter`.
  5. Валидация тела — валидатор `validate*Input` в маппере, возвращает `ValidatorResult`, подключается через `validatorSchema`.
  6. Каждый запрос к данным тренера — с условием по `trainerId`.
  7. Внедряемые классы импортируются значением, не `import type`.
- Будущие приёмы (репозитории, DTO-классы, `class-validator`, модульные тесты контроллеров) не описываются.

### 6. Документация `docs/code/README.md`

В разделе «Сервер: каркас NestJS»:

- в описании `app.module.ts` упомянуть `ClientsModule`;
- новый короткий подраздел о перенесённых доменах: клиенты — первый домен на Nest, ссылки на папку и на `.cursor/rules/server-modules.mdc`.

Раздел «Старые маршруты `apiRouter`» остаётся: он описывает непереехавшие домены.

### 7. Сценарии на непокрытые случаи контракта (решение прораба)

В существующих сценариях не проверены:

- запрос без тела на создание и правку клиента;
- порядок «тело → поиск клиента».

Это закрепляется постоянными API-сценариями, а не разовым curl.

- Файл `tests/api/http-contract/error-responses.feature`, рядом со сценарием «Битый JSON с входом». Существующие сценарии файла не меняются.
- Предусловие — `Допустим учётка сценария вошла в dev-сервер`: учётка `@scenario.test`, её убирает `After`. Шаги готовые, новых шагов и harness-блоков нет:
  - `созданная учётка отправляет запрос "<метод> <путь>"` уходит без тела и без `Content-Type`;
  - `… с сырым телом "{}"` уходит с `Content-Type: application/json`;
  - проверки `ответ имеет статус`, `тело ответа — JSON`, `тело ответа ровно '…'`.
- `Структура сценария: Запрос клиента без тела: <метод> <путь>` с примерами:
  - `POST /api/clients`;
  - `PATCH /api/clients/00000000-0000-0000-0000-000000000000`.

  Ожидается 400, JSON, ровно `{"error":"Некорректное тело запроса"}`.

- `Сценарий: Тело правки проверяется раньше поиска клиента` — `PATCH /api/clients/00000000-0000-0000-0000-000000000000` с сырым телом `{}`. Ожидается 400, JSON, ровно `{"error":"Нет полей для обновления"}`, а не 404.
- Запрос без тела и запрос с телом идут разными шагами, поэтому случаи разделены на структуру и отдельный сценарий: одной таблицей их не выразить.
- Сценарии пишутся и прогоняются до переноса, на маршруте Express. Так они проверяют, что закрепляют прежнее поведение, а не новое.

Альтернативы:

- разовая проверка `curl` — не защищает следующие домены и последующие правки, отклонено решением прораба;
- сценарии в `tests/api/clients/clients.feature` — там проверки идут через клиент API приложения, а шаги с сырым запросом и точным телом живут в `http-contract`.

## Обходы и допущения

- Параметр `@CurrentTrainer() trainer: AuthContext` при декораторе с типом `AuthContext | undefined`. Глобальный `AuthGuard` гарантирует вход на маршрутах без `@Public()`. Так уже сделано в `createApp.test.ts`, тип декоратора — вне объёма.
- Неизвестный путь под `/api/clients/…` без входа отвечает 404 вместо 403, `%ZZ` — 400. Это допускает спека `api/error-responses` (предложение, «Влияние»).
- Git не хранит переименования, а находит их по сходству содержимого. Контроллер почти целиком переписывается из маршрутизатора, поэтому `git log --follow` может не связать его со старым файлом. Это допустимо: `git mv` — решение прораба, отдельный коммит ради переименования план не требует.
- `StandardSchemaValidationPipe` до валидатора вырезает из тела ключи `__proto__`, `prototype`, `constructor`. Валидаторы клиентов читают только `name`, `notes`, `bodyWeightKg` через `Object.hasOwn`, ответ от этого не меняется.

## Риски

- Сборка `tsc` теряет метаданные внедрения: `import type`, порядок декораторов → сервер из `dist` падает при старте или 500 на запросах. Мера: `npm run build`, затем `node dist/server/index.js` на временной БД; вход и CRUD клиента скриптом `curl`.
- `eslint --fix` переводит импорт `ClientsService` / `DatabaseService` в `import type` → исходники работают (SWC), а сборка ломается. Мера: прогнать `npx eslint --fix` на файлах домена и проверить, что импорты остались значениями.
- Ответ Nest отличается от Express (Content-Type у 204, `HEAD`, завершающий слэш, `PATCH` с `application/merge-patch+json`, неизвестный метод) → это ловят `tests/api/http-contract/*.feature` в полном `npm run test:api`.
- Конфликт маршрутов Nest `clients/:id` со старыми `/clients/:clientId/…` → полный `npm run test:api` покрывает и вложенные маршруты, e2e клиентов — экран клиента.
- Правило описывает приёмы, которых нет в коде → сверка пунктов правила с кодом клиентов при ревью.

## Миграция и откат

Миграций данных нет. Откат — revert коммитов изменения.

## Стратегия проверки

- Меняется только `tests/api/http-contract/error-responses.feature`: добавляются 3 сценария из решения 7 — 2 примера структуры и отдельный сценарий. Новых шагов и harness-блоков нет. Сценарии зелёные до переноса (маршрут Express) и после него (контроллер Nest). Они ловят:
  - потерю ответа 400 на запрос без тела (`undefined` в пайпе);
  - перестановку проверки тела и поиска клиента.
- Остальной контракт закреплён существующими сценариями:
  - `tests/api/clients/clients.feature` — CRUD, 403 без входа, 404 для несуществующего и чужого клиента, 400 с текстами валидаторов;
  - `tests/api/http-contract/*.feature` — статусы, `Content-Type`, пустое тело 204, `HEAD`, завершающий слэш, `PATCH` с обоими `Content-Type`, битый JSON, `%ZZ`, порядок «вход → тело» (битый JSON без входа — 403).
- Полный `npm run test:api` ловит любое расхождение HTTP-контракта и конфликт маршрутов.
- e2e: только `tests/e2e/clients/client-list.feature`, `clients.feature`, `client-hub.feature`, по одному файлу командой из `.agents/foreman.md`. Наблюдаемого следствия в UI нет, но эти файлы проверяют, что фронтенд работает с перенесённым API. Полный e2e не нужен (решение пользователя).
- Vitest не добавляется. Логика сервиса — прямые запросы без ветвлений, кроме отказа. Валидаторы целиком покрыты API-сценариями 400, а внедрение зависимостей модульный тест на исходниках не проверит.
- `npm run typecheck`, `npm run lint`, `npm test` — типы, правила lint и существующие модульные тесты каркаса (`createApp.test.ts`).
- Сборка и запуск `node dist/server/index.js` на временной БД и свободном порту: вход, создание, чтение, правка и удаление клиента. Ловит потерю метаданных внедрения в `tsc`, чего тесты на исходниках не видят.
- `npx eslint --fix` на файлах домена — импорты `ClientsService` и `DatabaseService` остаются значениями.
- `git grep` по `clientsRouter`, `clientsRoutes`, `clientMapper` вне `openspec/changes/archive` — пусто.

## Открытые вопросы

—
