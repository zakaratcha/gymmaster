# Дизайн

## Текущее состояние

- `src/server/index.ts` и `src/server/dev.ts` каждый сам собирают Express: `express.json({ type: ['application/json', 'application/merge-patch+json'] })` (лимит по умолчанию 100 КБ, `body-parser` 2.2.2; `express` 5.3.0 подтянет `body-parser` 2.4.0 с тем же лимитом и строгим разбором, но на Node 24 он распаковывает `Content-Encoding: zstd`, поэтому сценарий 415 — на `unknown-encoding`), `acceptInvalidJsonBody` только на `/api/current-user/password`, `cookieParser()`, `/api` → `apiRouter` (`src/server/routes.ts`), затем SPA. Прод отдаёт SPA через `express.static` и `index.html`, dev — через `vite.middlewares` и свой `transformIndexHtml`.
- `/api/unknown` на dev сейчас отдаёт 200 `text/html` (Vite), битый JSON и `Content-Encoding: br2` — HTML со стеком (проверено `curl` на 127.0.0.1:5173).
- `POST /api/login` читает `req.body.email` без проверки тела (`src/server/auth/authRoutes.ts:24`): без тела `req.body === undefined` → 500.
- Все валидаторы `validate*Input` в `*Mapper.ts` возвращают `{ ok: true, value } | { ok: false, error }` и на `null` отвечают текстом ошибки. `validateCompleteWorkoutSessionInput` на `undefined` возвращает `keep` (`workoutSessionsMapper.ts:192`).
- Маршруты без проверки тела: `POST /logout` и все `DELETE`.
- Старые маршрутизаторы проверяют вход через `router.use(requireAuth)` (например `clientsRoutes.ts:11`), поэтому неизвестный путь внутри них без входа даёт 403.
- Обработчики старых маршрутов `async`. Express 5 передаёт отклонённый промис в `next(err)`.
- `getDb()` и `getSqlite()` (`src/server/db/client.ts`) лениво открывают одно соединение на процесс по `GYMMASTER_DB_PATH`.
- Метаданные декораторов уже включены в `tsconfig.server.json` (tsc), `tsconfig.loader.json` (SWC) и `src/server/tsconfig.json`. Vitest 4.1.8 (Vite 8, Oxc) берёт `experimentalDecorators` и `emitDecoratorMetadata` из ближайшего tsconfig: проверено опытом, без флага `design:paramtypes` не появляется.
- `@typescript-eslint/consistent-type-imports` (8.61.0) ничего не сообщает и не исправляет в файле с декоратором, если в tsconfig файла оба флага (`consistent-type-imports.js`, `Program:exit`). Для `src/server/**` это `tsconfig.server.json` и `tsconfig.server.tests.json`. В `tsconfig.base.json` стоят `verbatimModuleSyntax` и `isolatedModules`.
- Журнал входов пишется через `console.warn` (`authJournal.ts`), стартовые строки — `console.info`, ошибки — `console.error`.
- Сигналы сервер не перехватывает: SIGTERM и SIGINT завершают процесс по умолчанию.

Nest 12.7.6 (пакеты из реестра, ESM):

- `NestFactory.create(…, { bodyParser: false })` не регистрирует ни JSON, ни `urlencoded`. `app.useBodyParser('json', options)` сразу ставит `express.json(options)`.
- `app.use(...)` до `init()` ставит слой сразу. Маршруты контроллеров, обработчик 404 и обработчик ошибок ставятся в `init()` после всех таких слоёв. При глобальном префиксе 404 вешается только на роутер префикса, обработчик ошибок — на префикс и на корень.
- Обработчик ошибок Express в Nest проводит ошибку через `mapException`: `SyntaxError` и `URIError` со статусом 400 становятся `BadRequestException`, ошибки `http-errors` со статусом < 500 (413, 415) — `HttpException`. Затем ошибка идёт через глобальные фильтры. Значит, ошибки старых маршрутов и разбора тела попадают в фильтр.
- Не найденный маршрут — `NotFoundException('Cannot GET …')`.
- `x-powered-by` адаптер не отключает.
- `listen()` при ошибке пишет `logger.error(e.toString())` и отклоняет промис.
- `NestFactory.create` возвращает прокси (`nest-factory.js`, `createExceptionProxy`/`createExceptionZone`). Каждый вызов метода приложения идёт в `ExceptionsZone.run`. Синхронное исключение зона печатает через `ExceptionHandler` и по умолчанию вызывает `process.exit(1)` (`errors/exceptions-zone.js`, `DEFAULT_TEARDOWN`). С `abortOnError: false` исключение пробрасывается дальше, но печатается всё равно. Ошибка создания модулей при `abortOnError: true` ведёт к `process.abort()` (`handleInitializationError`). Отклонённый промис (`listen`) зона не перехватывает. Приложение из `Test.createTestingModule(...).createNestApplication()` создаётся не через `NestFactory`, поэтому Vitest этот путь не проверяет.
- `parseServerConfig` пропускает `GYMMASTER_TRUST_PROXY=::1.2.3.4` (`isIP` даёт 6), а `proxy-addr` в Express его отвергает. Сейчас прод-сервер на этом значении печатает одну строку `Некорректная переменная окружения GYMMASTER_TRUST_PROXY: invalid IP address: ::1.2.3.4` и выходит с кодом 1 (проверено запуском `src/server/index.ts`).
- Строки `log` при старте (`InstanceLoader`, `RoutesResolver`, «Nest application successfully started») выключаются уровнями логгера.
- `StandardSchemaValidationPipe` берёт схему из `@Body({ schema })` и бросает `exceptionFactory(issues)`. Параметры пользовательских декораторов по умолчанию не проверяет.
- `@nestjs/core` сам импортирует `reflect-metadata`.
- `@nestjs/platform-express` 12.7.6 зависит от `express` 5.3.0.
- Тип `StandardSchemaV1` Nest наружу не экспортирует. Экспортирован `ParameterDecoratorOptions` с полем `schema`.

## Ограничения

- Поведение — по `specs/api/error-responses`, `specs/auth/login-protection` и `specs/deploy/production-server`. Остальные статусы, тела и заголовки не меняются: их держат `tests/api/http-contract/*.feature`.
- `application/x-www-form-urlencoded` не разбирается: иначе вход станет принимать поддельные формы.
- Лимит тела, два типа JSON, отсутствие `X-Powered-By`, `trust proxy` (dev — `loopback`, прод — `GYMMASTER_TRUST_PROXY` с прежним сообщением), завершение по сигналам не меняются.
- Порядок старта прежний: настройки → миграции → проверка dev-паролей (прод) или стартовые учётки (dev) → приложение. Стартовые строки, предупреждения, сообщение о занятом порте и коды выхода прежние. Информационных строк Nest нет. Предупреждения и ошибки Nest допустимы, в том числе лишняя строка при занятом порте.
- Отдача SPA не перехватывает `/api`, Nest не отвечает 404 на путях SPA. HMR и перезапуск `npm run dev` работают.
- Всё, что импортирует `dist/server`, — в `dependencies`. `@nestjs/testing` только в тестах.
- Новые зависимости — только из предложения, версии точные (`package-json-versions`).
- Старые `configure…()`, `getDb`, `getSqlite`, `middleware/requireAuth.ts`, роль и лимит админки остаются.

## Решения

### 1. Сборка приложения — `src/server/createApp.ts`

- `createApp({ frontend, trustProxy })` возвращает настроенное, но не слушающее `NestExpressApplication`. Внутри — `NestFactory.create(AppModule, NEST_APP_OPTIONS)` и `configureApp(app, options)`.
- `NEST_APP_OPTIONS = { bodyParser: false, abortOnError: false, logger: ['warn', 'error', 'fatal'] }`. С `abortOnError: false` сбой сборки приложения бросается обычным исключением и попадает в обработку ошибок `index.ts` и `dev.ts`, код выхода 1, а не `process.abort()`. Строка ошибки Nest перед ним допустима.
- `configureApp` ставит слои по порядку:
  1. `disable('x-powered-by')`; `trust proxy` — на самом экземпляре Express, `app.getHttpAdapter().getInstance().set('trust proxy', trustProxy)`, если задан. Так исключение не проходит через зону Nest и не печатается дважды;
  2. `useBodyParser('json', { type: ['application/json', 'application/merge-patch+json'] })`;
  3. слой битого JSON (решение 5);
  4. `cookieParser()`;
  5. `use('/api', apiRouter)` — `apiRouter` из `src/server/routes.ts`, импортом;
  6. обработчики `frontend`, каждый обёрнут так, что путь `/api` и всё под ним уходит в `next()`;
  7. `setGlobalPrefix('api')`;
  8. `init()`.
- Vitest собирает приложение из тестового модуля и вызывает тот же `configureApp`, но проверяет только то, что снаружи не достать (см. «Стратегия проверки»). Цепочку слоёв настоящего сервера проверяют API-сценарии на dev- и прод-сервере.
- `index.ts` и `dev.ts` сохраняют имена и порядок старта, вызывают `createApp` и `listen`, отличаются только `trustProxy` и `frontend`:
  - прод: `[express.static(clientDir, { index: false }), отдача index.html]`;
  - dev: `[vite.middlewares, transformIndexHtml]`, Vite создаётся до `createApp`.
- `index.ts` различает ошибку `trust proxy` и прочие сбои `createApp`. Первую печатает прежним текстом `Некорректная переменная окружения GYMMASTER_TRUST_PROXY: <сообщение>` одной строкой, код выхода 1. Прочие печатает `console.error` и выходит с кодом 1. Способ различить — на выбор реализатора, например ставить `trust proxy` отдельным шагом `createApp` с собственной обёрткой ошибки. `dev.ts` сохраняет прежний `main().catch` → `console.error` и код 1.
- Занятый порт — прежняя строка `Не удалось слушать …` по отклонённому `listen`, код 1.
- Альтернатива: `app.set('trust proxy')` на прокси Nest в `try/catch` — отклонено. Зона печатает ошибку со стеком раньше прежнего сообщения, а без `abortOnError: false` сама завершает процесс.
- `apiRouter` не параметр: подставлять его в тестах больше не нужно (ошибку старого маршрута проверяет API-сценарий), а `index.ts` и `dev.ts` по постановке отличаются только настройками и отдачей фронтенда.
- Альтернатива: старый маршрутизатор через `MiddlewareConsumer` — отклонено, то же место в цепочке, но больше кода и связь Nest-модуля с Express.
- Альтернатива: SPA после `init()` — отклонено, ошибки отдачи SPA прошли бы мимо обработчика ошибок и снова дали бы HTML со стеком.
- Альтернатива: без глобального префикса — отклонено, тогда 404 Nest висел бы на корне и перехватывал пути SPA.
- Последствие: ошибка отдачи SPA (например, ошибка преобразования `index.html` в Vite) теперь 500 `{"message":"internal_error"}`, а не HTML.

### 2. Модули

- `src/server/app.module.ts` — `AppModule`. Импортирует `DatabaseModule` и `AuthModule`. Провайдеры:
  - `APP_FILTER` → `ApiExceptionFilter`;
  - `APP_PIPE` → `StandardSchemaValidationPipe({ exceptionFactory: issues => new ValidationError(issues[0].message) })`.
- `src/server/db/database.module.ts` — `@Global()` `DatabaseModule`, экспортирует `DatabaseService` (`src/server/db/database.service.ts`): `readonly db = getDb()`, `readonly sqlite = getSqlite()`. Одно соединение со старыми маршрутами.
- `src/server/auth/auth.module.ts` — `AuthModule`, провайдер `APP_GUARD` → `AuthGuard`.
- Альтернатива: глобальные фильтр, пайп и guard через `app.useGlobal…()` — отклонено, они не участвуют во внедрении зависимостей, а guard'у нужен `Reflector`.

### 3. Общее — `src/server/common/`

- `domainErrors.ts`: базовый `DomainError` и наследники. Тела совпадают с тем, что отдают старые маршруты:
  - `NotFoundError` → 404 `{"error":"not_found"}`;
  - `ValidationError(message)` → 400 `{"error": message}`;
  - `ConflictError(code)` → 409 `{"error": code}`;
  - `RateLimitedError(message, retryAfterSeconds)` → 429 с `Retry-After` и `{"error": message}`.
- `apiException.filter.ts`: `@Catch()` `ApiExceptionFilter`, пишет ответ в Express `Response` сам:
  - `DomainError` — по таблице выше;
  - `HttpException` со статусом < 500 — тот же статус и `{"error": <код>}`, где код — текст статуса из `http.STATUS_CODES` в snake_case: `bad_request`, `forbidden`, `not_found`, `payload_too_large`, `unsupported_media_type`;
  - всё остальное, в том числе `HttpException` 5xx, — `console.error(exception)` со стеком и 500 `{"message":"internal_error"}`;
  - если заголовки уже отправлены — только `console.error` и закрытие ответа.
- `invalidJsonBody.middleware.ts`: слой ошибок Express. Ошибку с `type === 'entity.parse.failed'` заменяет на `req.body = null` и `next()`, остальные передаёт дальше. Заменяет `middleware/acceptInvalidJsonBody.ts`, тот удаляется.
- `validatorSchema.ts`: `validatorSchema(validate)` оборачивает `(input: unknown) => { ok: true; value: T } | { ok: false; error: string }` в объект Standard Schema `{ '~standard': { version: 1, vendor: 'gymmaster', validate } }`. Отказ — одна проблема с текстом валидатора. Тип объекта задан своим минимальным интерфейсом по спецификации Standard Schema и проверяется на совместимость с `ParameterDecoratorOptions['schema']`. `@standard-schema/spec` не импортируется: пакет не объявлен в зависимостях проекта.
- Альтернатива: штатный `ValidationPipe` с class-validator — отклонено, нужны новые зависимости и переписывание валидаторов.
- Альтернатива: свой пайп вместо `StandardSchemaValidationPipe` — отклонено, штатный покрывает задачу.
- Альтернатива: фильтр только для `HttpException` плюс базовый фильтр Nest — отклонено, базовый отвечает `{"statusCode","message"}` и пишет свой лог.

### 4. Вход — `src/server/auth/`

- `public.decorator.ts`: `IS_PUBLIC_KEY` и `Public = () => SetMetadata(IS_PUBLIC_KEY, true)`, как в документации Nest; вызов — `@Public()` без аргументов (решение прораба). Guard читает метку через `reflector.getAllAndOverride(IS_PUBLIC_KEY, [handler, class])`.
- `auth.guard.ts`: `AuthGuard implements CanActivate`, `constructor(private readonly reflector: Reflector)`. Открытый маршрут пропускает. Иначе:
  - `readSessionToken(req)`;
  - `findTrainerBySessionToken(token)`;
  - `req.auth = authContextFromTrainerRow(trainer)`.
    Нет токена или тренера — `false`, Nest бросает `ForbiddenException`, фильтр отвечает 403 `{"error":"forbidden"}`.
- `currentTrainer.decorator.ts`: `CurrentTrainer = createParamDecorator(...)` → `req.auth`.
- Guard стоит раньше пайпов, поэтому у будущих контроллеров вход проверяется до валидации, как сейчас.
- Импорт внедряемого класса (`Reflector`, `DatabaseService`) — обычный, не `import type`. ESLint в файлах с декораторами его не трогает (см. «Текущее состояние»), а при `isolatedModules` и `emitDecoratorMetadata` TypeScript сам отвергнет `import type` у типа в декорированной сигнатуре.

### 5. Битый JSON и вход

- Битый JSON → `null` слоем из решения 3 (решение прораба). Альтернатива `undefined` отклонена: `complete` без тела разрешён и завершил бы тренировку по испорченному запросу.
- Маршруты, которые тело не читают (`/logout`, `DELETE`), с битым JSON выполняются как без тела (решение прораба).
- Обработчик входа: тело, которое не объект или `null`, обрабатывается как `{}` — та же ветка `invalid_input` с записью в журнал. Это исправление первопричины 500, а не обход.

### 6. Зависимости

- `dependencies`: `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express` 12.7.6, `reflect-metadata` 0.2.2, `rxjs` 7.8.2; `express` 5.2.1 → 5.3.0.
- `devDependencies`: `@nestjs/testing` 12.7.6.
- Установка — `npm install --save-exact`.
- Необязательные пиры Nest (`class-validator`, `class-transformer`, `@nestjs/websockets`, `@nestjs/microservices`) не ставятся: Nest загружает их лениво и только при использовании.

### Обходы и допущения

- Старый `apiRouter` стоит перед контроллерами Nest и сохраняет 403 на неизвестных путях внутри маршрутизаторов с `requireAuth` — временно, до переноса доменов (решение прораба).
- Битый JSON превращается в `null` слоем Express, а не ошибкой разбора — так маршрут сам решает по своему валидатору (решение прораба).
- `DELETE` и `/logout` с битым JSON выполняются: тело они не читают, и оно не влияет на ответ (решение прораба, требование «Битый JSON в теле запроса»).
- Тип Standard Schema описан своим интерфейсом, а не импортом `@standard-schema/spec`: новые зависимости запрещены, спецификация допускает копию типов.

## Риски

- Nest при старте печатает информационные строки в общий с журналом вывод → уровни логгера `warn`, `error`, `fatal`; стартовый вывод прод-сервера сверяется вручную.
- Vite или `index.html` перехватывает `/api` → обёртка исключения `/api`; сценарий `/api/unknown` на dev- и прод-сервере.
- 404 Nest перехватывает пути SPA → глобальный префикс `api`; Vitest проверяет, что путь вне `/api` доходит до обработчика `frontend`; e2e-прогон целиком.
- Nest включает `urlencoded` → `bodyParser: false`; Vitest проверяет, что форма не разбирается.
- Ошибка `trust proxy` печатается зоной Nest со стеком или процесс завершает сама зона → `trust proxy` на экземпляре Express, `abortOnError: false`; API-сценарий с `GYMMASTER_TRUST_PROXY=::1.2.3.4` и проверкой вывода без стека. Vitest это место не проверяет: тестовое приложение создаётся не через `NestFactory`.
- Метаданные декораторов не доходят в одном из трёх запусков → Vitest через `@nestjs/testing`; для SWC и `tsc` — ручная проверка `design:paramtypes` у `AuthGuard`.
- `--fix` ESLint превращает импорт внедряемого класса в `import type` → ручная проверка `eslint --fix` на `auth.guard.ts`.
- Две копии Express в дереве → `express` 5.3.0, `npm ls express`.
- Прод без dev-зависимостей не стартует из-за импорта из `devDependencies` → сборка и запуск после `npm prune --omit=dev` в копии проекта.
- `stripProtoKeys` в пайпе меняет тело → у будущих маршрутов это защита от `__proto__`, старые маршруты пайп не проходят.
- Старт dev-сервера заметно замедлится → замер времени до и после, в отчёт.

## Миграция и откат

- Данных и схемы БД изменение не касается.
- Установка: `npm ci` подтягивает новые зависимости, команды запуска прежние.
- Откат — возврат коммита и `npm ci`.

## Стратегия проверки

API-сценарии (Gherkin). UI-тесты не нужны: наблюдаемого следствия в интерфейсе нет. Полный `npm run test:e2e` — регрессия сборки сервера и отдачи SPA.

- `tests/api/http-contract/error-responses.feature` (новый), сценарии `api/error-responses`:
  - битый JSON — без входа на `POST /api/clients` (403), с входом (400 с текстом валидатора), тренер без роли на `POST /api/admin/trainers` (403), `POST /api/logout` (204, тело не читается), `…/complete` (400, тренировка не завершена);
  - `%ZZ` с входом — 400 `bad_request`;
  - тело 200 КБ — 413;
  - `Content-Encoding: unknown-encoding` — 415;
  - `GET /api/unknown` без входа — 404 на dev- и прод-сервере;
  - `PUT /api/clients` с входом — 404;
  - непойманная ошибка: прод-сервер сценария на своей временной БД, вход, затем в этой БД таблица `clients` переименовывается (`ALTER TABLE clients RENAME TO …` отдельным соединением `better-sqlite3`), `GET /api/clients` — 500 ровно `{"message":"internal_error"}`, тело без `no such table`, в выводе прод-сервера `no such table` и строки стека (`   at`). Обвязка собирает stdout и stderr вместе, поэтому в спецификации «лог сервера». Портится только временная БД прод-сервера сценария, dev-БД не трогается (решение прораба).

  Каждый проверяет точное тело и `Content-Type: application/json; charset=utf-8`, поэтому HTML не пройдёт.

- `tests/api/deploy/production-server.feature`: новый сценарий «Адрес, который не принимает обработчик прокси» — `GYMMASTER_TRUST_PROXY=::1.2.3.4`, готовый шаг «прод-сервер завершается с ненулевым кодом и сообщением о некорректной GYMMASTER_TRUST_PROXY» и новый шаг «в выводе прод-сервера нет стека ошибки» (нет строк `   at` и строк логгера Nest). Обвязка запускает `src/server/index.ts` через `NestFactory`, поэтому сценарий ловит регрессию с зоной Nest и `abortOnError`.
- `tests/api/auth/login-journal.feature`: новый сценарий-структура «Вход без тела или с битым телом» — три варианта тела, ответ 200 с точным телом, запись журнала `invalid_input` без email и без `secret-123`.
- Существующие сценарии не меняются. Строки таблицы из предложения ими не закреплены, это проверено поиском по `tests/api`.
- Новые шаги и обвязка:
  - `sendRawRequest` (`tests/_harness/commands/httpContract/rawRequest.ts`) получает сырое тело строкой. Сейчас тело всегда уходит через `JSON.stringify`;
  - шаги в `httpContract.steps.ts`:
    - запрос созданной учётки и запрос без входа с сырым телом;
    - запрос с JSON-телом заданного размера;
    - запрос с заголовком `Content-Encoding`;
    - у клиента созданной учётки идёт тренировка;
    - завершение этой тренировки с сырым телом;
    - тренировка не завершена;
    - проверка `Content-Type`, если нет готовой;
    - в БД прод-сервера сценария переименована таблица клиентов;
    - тело ответа не содержит текста;
    - в выводе прод-сервера есть текст и строки стека;
  - шаг в `productionServer.steps.ts`: в выводе прод-сервера нет стека ошибки;
  - шаги в `loginProtection.steps.ts` или `authJournal.steps.ts`: вход с адреса без тела или с сырым телом и проверка точного тела ответа входа.
- Тренер без роли администратора — созданная учётка сценария (`учётка сценария вошла в dev-сервер`), учётки `@scenario.test`, уборка штатная.

Vitest (`src/server/createApp.test.ts`, временная БД через `GYMMASTER_DB_PATH` до динамического импорта, как в `sessionIssue.test.ts`). Приложение — `Test.createTestingModule({ imports: [AppModule], controllers: [тестовый контроллер] })`, затем `createNestApplication(NEST_APP_OPTIONS)` и `configureApp`; запросы — настоящий HTTP через `fetch` на `listen(0)`. Покрывается то, что снаружи пока не достать: контроллеров доменов нет. Цепочку слоёв настоящего сервера (413, 415, `%ZZ`, неизвестный путь под `/api`, `X-Powered-By`, ошибка в старом маршрутизаторе) Vitest не повторяет — её держат API-сценарии (решение прораба по S4).

- `ApiExceptionFilter` — целиком, по `config.yaml`: единица покрытия — модуль. Ошибки бросает тестовый контроллер, без больших тел и `%ZZ`:
  - каждый `DomainError` — статус и тело, у `RateLimitedError` — `Retry-After`;
  - `HttpException` ниже 500 — тот же статус и код из текста статуса: `bad_request`, `forbidden`, `not_found`, `payload_too_large`, `unsupported_media_type`;
  - `HttpException` 5xx и обычная ошибка — 500 ровно `{"message":"internal_error"}`, без текста ошибки, `console.error` получает ошибку со стеком;
  - уже отправленные заголовки — ответ не переписывается, ошибка в `console.error`;
- guard: открытый маршрут (`@Public()`) без входа — 200; закрытый без cookie и с неизвестной сессией — 403 `{"error":"forbidden"}`; с сессией тренера `@CurrentTrainer()` отдаёт его `AuthContext`. Внедрение `Reflector` доказывает метаданные в Vitest;
- валидация: `@Body({ schema: validatorSchema(...) })` с отказом — 400 `{"error": <текст>}`; с успехом обработчик получает `value` валидатора; форма `urlencoded` не разбирается;
- путь вне `/api` доходит до обработчика `frontend`, а путь под `/api` — нет;
- `DatabaseService.db` и `.sqlite` — те же объекты, что `getDb()` и `getSqlite()`.

`validatorSchema` отдельно не тестируется: функция в одну ветку на исход и целиком проходит через тесты валидации выше.

Ручные проверки:

- `node --import ./scripts/register-ts.mjs` и собранный `dist/server`: `Reflect.getMetadata('design:paramtypes', AuthGuard)` равно `[Reflector]` (SWC и `tsc`);
- `npx eslint --fix` на `auth.guard.ts` не меняет импорт `Reflector`;
- `npm run build`, запуск `node dist/server/index.js` на временной БД и свободном порту: `/`, путь SPA и файл из `dist/client/assets` отдаются, `/api/unknown` — 404 JSON, вход и список клиентов работают, стартовые строки прежние. То же в копии проекта после `npm prune --omit=dev`;
- занятый порт: строки вывода и код 1;
- `GYMMASTER_TRUST_PROXY=::1.2.3.4` из `dist/server` (из исходников — API-сценарий): ровно одна строка `Некорректная переменная окружения GYMMASTER_TRUST_PROXY: invalid IP address: ::1.2.3.4`, код выхода 1;
- `npm run dev`: правка серверного файла перезапускает сервер, HMR фронтенда работает;
- `npm ls express` — одна версия;
- время старта dev-сервера до и после.

## Открытые вопросы

—
