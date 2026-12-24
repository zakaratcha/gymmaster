# Дизайн

## Текущее состояние

- Соединение — в переменных модуля `src/server/db/client.ts` (`let sqlite`, `let db`), `getSqlite()` при первом вызове читает `getDbPath()` (`db/config.ts`), создаёт каталог, открывает `better-sqlite3`, ставит `journal_mode = WAL` и `foreign_keys = ON`; `getDb()` оборачивает его в drizzle со схемой.
- `DatabaseService` (`db/database.service.ts`, `@Injectable()`) в полях берёт `getDb()` и `getSqlite()`; `DatabaseModule` — статический `@Global()` с `providers: [DatabaseService]`. Объект точки входа (`new DatabaseService()`) и провайдер Nest — разные объекты на одном соединении.
- Точки входа: `index.ts:34` и `dev.ts:36` — `new DatabaseService()` → `migrate` → `createApp` без БД; `db/migrate.ts:95` — `main()`; `trainers/adminCli.ts:161` — `migrate(new DatabaseService())`, затем `createTrainersContext()` без БД, `context.close()` в `finally`. Соединение никто не закрывает, процессы завершаются сами: у `better-sqlite3` нет открытых handle'ов цикла событий.
- Переменные окружения сервера (`index.ts:27`: `PORT`, `GYMMASTER_HOST`, `GYMMASTER_COOKIE_SECURE`, `GYMMASTER_TRUST_PROXY` в части разбора, `SESSION_TTL_DAYS`), срок сессии dev-сервера (`dev.ts:25`) и аргументы команды (`adminCli.ts:151–159`) проверяются до открытия БД: с некорректным значением файл БД не создаётся. Значение `trust proxy`, которое отвергает сам Express, обнаруживается в `createApp` — уже после открытия БД, как и сейчас.
- `createApp(options)` → `AppModule.forRoot(authSettings)`; `AppModule` статически импортирует `DatabaseModule`. `trainers.context.ts` — статический `TrainersContextModule` с `DatabaseModule`.
- Обвязка: `tests/_harness/commands/trainersContext/trainersContext.ts` — ленивый контекст на процесс Cucumber, `harnessDatabase()` = `context.get(DatabaseService)`, `closeTrainersContext()` из `AfterAll` (`hooks.ts`, `hooks.api.ts`). `tests/_harness/scripts/cleanupScenarioAccounts.ts` — свой контекст, закрывает в `finally`; из контекста берёт только `DatabaseService`. `scenarioAccountsDb.test.ts` создаёт контекст тоже только ради `context.get(DatabaseService)` (строки 145–146, 323–324).
- Unit-тесты: задают `GYMMASTER_DB_PATH` до динамических импортов; БД берут через `getDb`/`getSqlite` (6 файлов, предложение), `new DatabaseService()` (createApp, devTrainers, migrate, splitTagsTransaction, trainers.service, workoutSessions.service, scenarioAccountsDb) или `moduleRef.get(DatabaseService)`; модули Nest собирают с `DatabaseModule` (authJournal, passwordChange, sessionIssue, splitTagsTransaction, adminActionLimit.guard, trainers.service, workoutSessions.service). `authJournal.test.ts` собирает несколько тестовых модулей на одном соединении. `adminActionLimit.guard.test.ts` импортирует модули статически и задаёт `GYMMASTER_DB_PATH` после импортов.
- `configureApp(app, options)` принимает `CreateAppOptions` целиком, но использует только `trustProxy` и `frontend`; `createApp.test.ts` вызывает его напрямую.
- `createApp.test.ts:352` — «DatabaseService отдаёт соединение старых маршрутов» сравнивает с `getDb()`/`getSqlite()`.
- Вошедший тренер: `auth/authContext.ts` объявляет в глобальном `Express.Request` поля `auth`, `cookies`, `signedCookies`; файлы подключают его импортом ради побочного эффекта (`auth.guard.ts`, `sessionCookie.ts`, `adminActionLimit.guard.ts`, `platformAdmin.guard.ts`). Пишет `AuthGuard` (`req.auth = …`), читают `@CurrentTrainer()` (возвращает `AuthContext | undefined`), `PlatformAdminGuard` (`auth?.roles`), `AdminActionLimitGuard` (`req.auth!`). `@CurrentTrainer()` стоит только на маршрутах без `@Public()`.
- `cookies` и `signedCookies` уже объявляет `@types/cookie-parser` (`declare module "express"`, `Record<string, any>`); `readSessionToken` проверяет тип значения сам.
- `ApiExceptionFilter`: ошибка, не доменная и не `HttpException` ниже 500, — `console.error` и 500 `{"message":"internal_error"}`.
- Сборка: `"build": "vite build && tsc -p tsconfig.server.json && node scripts/copy-server-assets.mjs"`; `tsc` пишет в `dist/server` и `dist/services` (`rootDir: src`), старое не удаляет: в `dist/server` лежат `routes.js`, `middleware/` и др. Vite чистит `dist/client` (`emptyOutDir: true`).
- `git grep -nE "^(let|var) " -- src/server ':!*.test.ts'` находит только `client.ts`.

## Ограничения

- Поведение прежнее (предложение): API, вывод и коды выхода команд, порядок старта, прагмы, момент чтения `GYMMASTER_DB_PATH`, отсутствие файла БД при некорректной переменной.
- Сервисы внедряют `DatabaseService` по классу (`constructor(private readonly database: DatabaseService)`), правило `server-modules.mdc` это закрепляет — токен внедрения не меняется.
- Без обработки сигналов, `enableShutdownHooks`, новых пакетов, `@nestjs/config`.
- Код вне контейнера (миграции, dev-учётки) уже получает `DatabaseService` параметром — его сигнатуры не меняются.
- Nest вызывает хуки жизненного цикла (`onModuleDestroy`, `onApplicationShutdown`) и у провайдеров-значений: если у `DatabaseService` будет такой хук, `context.close()` закроет чужое соединение.

## Решения

### 1. `DatabaseService` открывает и хранит соединение

- `DatabaseService` без `@Injectable()`: Nest его не создаёт, только отдаёт переданный экземпляр. Конструктор приватный и принимает открытое соединение `better-sqlite3`; создаёт экземпляр только `static open(): DatabaseService` — читает `getDbPath()`, `ensureDbDirectory`, открывает, ставит прагмы, оборачивает в drizzle. Поля `sqlite`, `db` — как сейчас; метод `close()` закрывает соединение. Хуков жизненного цикла нет.
- `client.ts` удаляется, `getDb`/`getSqlite` исчезают. `config.ts` без изменений.
- Причина: открытие видно в коде одним именем (`DatabaseService.open()`), `new DatabaseService()` не компилируется; повторный вызов `open()` — явное второе соединение, его ищут поиском.
- Альтернативы:
  - фабрика-провайдер `useFactory: () => DatabaseService.open()` внутри `DatabaseModule` — у процесса два владельца (точка входа для миграций и Nest), миграции до старта Nest требуют своего соединения — отклонено;
  - отдельный токен `DATABASE` и `@Inject(DATABASE)` во всех сервисах — правка всех доменов ради того же результата — отклонено;
  - публичный конструктор, который открывает БД, — `new DatabaseService()` в тестах по-прежнему открывает соединение незаметно — отклонено (решение прораба: второе соединение не появляется молча).

### 2. Передача экземпляра в Nest — `DatabaseModule.forRoot(database)`

- `DatabaseModule` — `@Module({})` без провайдеров; `static forRoot(database: DatabaseService): DynamicModule` — `global: true`, `providers: [{ provide: DatabaseService, useValue: database }]`, `exports: [DatabaseService]`. Как `AuthSettingsModule.forRoot`.
- `AppModule` убирает `DatabaseModule` из статических `imports`; `AppModule.forRoot({ database, authSettings })` подключает `DatabaseModule.forRoot(database)` и `AuthSettingsModule.forRoot(authSettings)`. `CreateAppOptions` получает обязательный `database`; `createApp` принимает все параметры, как сейчас, и передаёт `database` и `authSettings` в `AppModule.forRoot`.
- `configureApp(app, options)` принимает только то, что использует: тип `ConfigureAppOptions` с `frontend` и `trustProxy`; `CreateAppOptions` = `ConfigureAppOptions` + `database` + `authSettings`. Иначе вызывающему `configureApp` (тест) пришлось бы передавать ненужную ему БД (решение прораба).
- `createTrainersContext(database: DatabaseService)` собирает корень динамически: `AuthSettingsModule.forRoot(DEFAULT_AUTH_SETTINGS)`, `DatabaseModule.forRoot(database)`, `TrainersModule`.
- Тесты собирают модули с `DatabaseModule.forRoot(database)` на соединении, открытом в тесте.
- Голый `DatabaseModule` в `imports` ничего не даёт: Nest падает при сборке с «can't resolve dependencies» у первого сервиса с `DatabaseService` — явная ошибка вместо второго соединения.
- Альтернатива: `@Global()` статический модуль и `app.get`-подмена после создания — подмена провайдера после сборки в Nest не поддерживается — отклонено.

### 3. Кто открывает и закрывает соединение

| Процесс                                               | Открывает                                                                                             | Закрывает                                                                                                                          |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Прод-сервер `index.ts`                                | после разбора конфига, до миграций                                                                    | не закрывает явно: соединение живёт до конца процесса, его освобождает ОС; при сбое старта — `process.exit(1)`, как сейчас         |
| Dev-сервер `dev.ts`                                   | после проверки срока сессии, до миграций                                                              | так же, как прод-сервер                                                                                                            |
| `db:migrate`, `prod:db:migrate` (`migrate.ts` `main`) | в начале `main`                                                                                       | `finally` в `main`, после вывода `Database migrated: …`                                                                            |
| `admin:*`, `prod:admin:*` (`adminCli.ts` `run`)       | после проверки аргументов и email, перед `try`; `migrate`, создание контекста и работа — внутри `try` | `finally`: контекст, если создан, затем `database.close()` — при любом сбое внутри `try` соединение закрывается                    |
| `test:cleanup`                                        | в начале скрипта, без контекста Nest                                                                  | `finally` вокруг `run`: `database.close()`                                                                                         |
| Процесс Cucumber (`trainersContext.ts`)               | при первом обращении — БД, затем контекст на ней                                                      | `closeTrainersContext()` из `AfterAll`: контекст, если создался, затем БД — БД закрывается и тогда, когда создание контекста упало |
| Unit-тест                                             | один раз на файл, в загрузчике модулей теста или `beforeAll` — после присваивания `GYMMASTER_DB_PATH` | `afterAll`: после `app.close()`/`moduleRef.close()`, до удаления каталога БД                                                       |

- Nest не владеет соединением: `app.close()` и `context.close()` его не закрывают (у `DatabaseService` нет хуков). Поэтому порядок «контекст, затем БД» безопасен: все пользователи соединения остановлены до его закрытия.
- `db:backup` открывает файл БД сам и закрывает (`backup.ts`) — не меняется.
- Скрипт очистки и `scenarioAccountsDb.test.ts` работают с `DatabaseService.open()` напрямую: им нужен только доступ к БД, контекст Nest собирал учётки, упражнения и вход без пользы (решение прораба). Вывод и коды выхода скрипта прежние. Контекст остаётся в обвязке Cucumber: там нужен `TrainersService`.
- Альтернатива для серверов — закрывать соединение в `onApplicationShutdown`: требует `enableShutdownHooks` или обработки сигналов, исключено прорабом.

### 4. Вошедший тренер в запросе

- `auth/authContext.ts`: тип `AuthContext` прежний; вместо `declare global` — неэкспортируемый символ-ключ, свой тип запроса `AuthRequest = Request & { [CURRENT_TRAINER]?: AuthContext }` и две функции от `ExecutionContext`:
  - `writeCurrentTrainer(context, trainer)` — вызывает только `AuthGuard`;
  - `readCurrentTrainer(context): AuthContext` — нет значения → `Error` с текстом о маршруте без `AuthGuard`; через `ApiExceptionFilter` это 500 и запись в лог.
- Читают: `@CurrentTrainer()` (возвращает `AuthContext`), `PlatformAdminGuard` (`readCurrentTrainer(context).roles`), `AdminActionLimitGuard` (без `!`). Импорты `authContext.ts` ради побочного эффекта удаляются.
- `cookies` в запросе типизирует `@types/cookie-parser` — типы подключённого слоя `cookieParser`, а не наше расширение; `readSessionToken` без изменений по логике.
- Причина: приведение `getRequest<AuthRequest>()` в одном файле, символ не даёт записать значение в обход функции.
- Альтернативы:
  - `WeakMap<Request, AuthContext>` в модуле — состояние уровня модуля — отклонено;
  - провайдер с `Scope.REQUEST` — весь граф зависимостей становится запросным — отклонено;
  - `AsyncLocalStorage` — глобальное состояние и новый приём ради одного значения — отклонено;
  - строковое поле `trainer` в своём типе — его может записать любой код с `Request` — отклонено.

### 5. Сборка

- `scripts/clean-server-build.mjs` — `fs.rmSync` для `dist/server` и `dist/services` (`recursive`, `force`), пути от корня проекта, как в `copy-server-assets.mjs`.
- `"build": "vite build && node scripts/clean-server-build.mjs && tsc -p tsconfig.server.json && node scripts/copy-server-assets.mjs"`.
- Альтернативы: `rm -rf` в команде — не кроссплатформенно; `rimraf` — новый пакет; `tsc --build --clean` — удаляет только известные ему выходы, лишние файлы остаются — отклонены.

### 6. `package.json` и прочие следы

- Серверные зависимости и команды проверяются поиском потребителей; кандидат — `drizzle-kit` (конфига drizzle-kit в репозитории нет). Убирается то, у чего нет потребителя; `reflect-metadata`, `rxjs` остаются. `express` остаётся: `express.static` в `index.ts`, типы в `createApp.ts` и `dev.ts`.
- Комментарии о старых маршрутах, мостах и переносе в `src/server` переписываются под текущее устройство. Реэкспорты и функции без потребителей в `src/server` удаляются, если относятся к переходу; иное — строкой в отчёте.

### 7. Документы

- `README.md`: стек — NestJS на Express; структура — `server/` как API на NestJS; строка `NODE_ENV` — по результату проверки на сборке (задача 6.1). Ожидание по спецификации `api/error-responses`: под `/api` стека нет никогда; для сбоя отдачи фронтенда проверяется.
- `docs/spec/05-tech-and-data.md`: в строке Backend — NestJS (платформа Express), в разработке исходники запускает `@swc-node/register`, в проде — сборка `tsc`. Остальное не трогается.
- `docs/code/README.md`: раздел `DatabaseModule и DatabaseService` — открытие `DatabaseService.open()`, `DatabaseModule.forRoot`, таблица владельцев кратко; вход — `authContext.ts` и функции чтения/записи; заголовок «Перенесённые домены» → «Домены», без «перенесённых» и «при переносе»; `createApp({ database, … })`, `AppModule.forRoot({ database, authSettings })`.
- `.cursor/rules/server-modules.mdc`: без языка переезда; соединение — один `DatabaseService.open()` на процесс у точки входа, `DatabaseModule.forRoot`, закрывает открывший; вошедший тренер — только `@CurrentTrainer()` и `readCurrentTrainer` в guard'ах, без `req.auth`; примеры `migrate(new DatabaseService())` → открытие, миграции, контекст с `database`, закрытие в `finally`.

### Обходы и допущения

- Серверы не закрывают соединение явно — закрытие при выходе процесса делает ОС; плавная остановка исключена прорабом.
- `cookies` в запросе типизирует расширение из `@types/cookie-parser` — это типы самого слоя `cookieParser`, своего расширения в коде нет.
- Голый `DatabaseModule` без `forRoot` не запрещён на уровне типов — ошибку даёт Nest при сборке модуля; отдельной защиты не добавляем.

## Риски

- `useDefineForClassFields` (цель ES2022) и SWC: инициализатор поля, зависящий от параметра конструктора, выполнится до присвоения параметра → `db` на `undefined` → оба поля присваиваются в теле конструктора.
- Ключ динамического модуля Nest по умолчанию строится по ссылке на объект модуля (`ByReferenceModuleOpaqueKeyFactory`): каждый вызов `DatabaseModule.forRoot(database)` — отдельный экземпляр модуля → корень подключает `forRoot` один раз, как `AuthSettingsModule.forRoot`; модули домена `DatabaseModule` не импортируют, он глобальный.
- Тест закрывает соединение раньше, чем закрыт модуль Nest → порядок в `afterAll`: модуль, затем БД.
- Тест со статическими импортами открывает БД до присваивания `GYMMASTER_DB_PATH` → открытие в `beforeAll`/загрузчике, а не на верхнем уровне до присваивания; `database.service.test.ts` ловит чтение пути при импорте.
- Команда перестанет завершаться сама, если что-то держит цикл событий → проверка `prod:admin:*` и `prod:db:migrate` на сборке с таймаутом.
- Пропущенный вызыватель `createTrainersContext()` без аргумента в обвязке → `npm run typecheck` (включает `tests/tsconfig.json`) и прогон API-сценариев.
- Поиск по коду пропустит неотслеживаемый файл → `git grep --untracked`.

## Миграция и откат

Данных и схемы не касается. Откат — возврат коммита; старая команда сборки снова перестанет удалять лишние файлы, на работу сервера это не влияет.

## Стратегия проверки

- `.feature` не создаются и не меняются: наблюдаемое поведение прежнее. UI-тесты не нужны: следствий, видимых пользователю, нет. Новых шагов и harness-блоков нет; меняются `trainersContext.ts` и `cleanupScenarioAccounts.ts`. Скрипт очистки проверяется сравнением вывода и кодов выхода с точкой до правок.
- Vitest — модули, которые покрываются целиком:
  - `db/database.service.ts` — новый `src/server/db/database.service.test.ts`. Логика нетривиальна: момент чтения пути, создание каталога, прагмы, закрытие — прежде это давал `client.ts`, прямо не проверял никто. Случаи: путь задан после импорта модуля, `open()` на несуществующем вложенном каталоге создаёт каталог и файл, `sqlite.name` — заданный путь; `journal_mode` — `wal`, `foreign_keys` — `1`; после `close()` `sqlite.open` — `false`. Мутации: нет WAL, нет `ensureDbDirectory`, путь читается при импорте модуля;
  - функции `authContext.ts` (`writeCurrentTrainer`, `readCurrentTrainer`) — через `createApp.test.ts` на настоящем приложении: запись `AuthGuard`, чтение `@CurrentTrainer()`, явная ошибка без тренера (случаи ниже);
  - существующие файлы — только способ получить БД (`DatabaseService.open()` один раз на файл, `database.db`/`database.sqlite`, `DatabaseModule.forRoot(database)`) и закрытие в `afterAll`; случаи и проверки прежние;
  - `createApp.test.ts`: вместо «DatabaseService отдаёт соединение старых маршрутов» — `createApp({ database, frontend: [], authSettings })` при шпионе на `DatabaseService.open`: `app.get(DatabaseService)` — тот же экземпляр, `open` не вызван, после `app.close()` соединение открыто (`database.sqlite.open`). Ловит мутации «приложение открывает своё соединение» (в `createApp`, `AppModule.forRoot` или `DatabaseModule.forRoot`) и «Nest закрывает чужое соединение»;
  - `trainers/trainers.context.test.ts` (новый): то же для `createTrainersContext(database)` — контекст на переданном экземпляре, `open` не вызван, после `context.close()` соединение открыто. Нужен, потому что обвязка и команды держатся на этом контексте, а мутация в нём не видна ни createApp-тесту, ни выводу команд;
  - мутация «`AuthGuard` не записывает тренера» ловится существующим случаем `createApp.test.ts` «с сессией тренера @CurrentTrainer() отдаёт его AuthContext» (и API-сценариями); реализатор подтверждает прогоном мутации. `adminActionLimit.guard.test.ts` создаёт запрос сам — тренера в него записывает `writeCurrentTrainer`, а не поле `auth`;
  - `createApp.test.ts`, новый случай: маршрут тестового контроллера с `@Public()` и `@CurrentTrainer()` — 500 `{"message":"internal_error"}`, ошибка в логе. Закрепляет явную ошибку вместо `undefined`; ловит мутацию «`readCurrentTrainer` возвращает `undefined`».
- `npm run typecheck` ловит оставшиеся вызовы `new DatabaseService()`, `createTrainersContext()` и `createApp` без БД, чтение `req.auth`.
- Поиск: `getDb|getSqlite|forwardRef` (с `-w`) в `src` и `tests` — пусто; в `.cursor` допустимы `forwardRef` в `component-exports.mdc` (React) и фраза «циклов и `forwardRef` нет» в `server-modules.mdc`; `req\.auth|namespace Express|express\.Router` в `src` и `tests`, `^(let|var) ` в `src/server` без тестов — пусто; `new DatabaseService(` в `src` и `tests` — одна строка в `database.service.ts`.
- Полные `npm run test:api` и `npm run test:e2e` — контракт API и сценарии на реальном dev-сервере с одним соединением.
- Сборка: лишний файл в `dist/server` и `dist/services` пропадает после `npm run build`, миграции на месте, `.js` в `dist/server` соответствуют не-тестовым `.ts` в `src/server`.
- Одно соединение: `/proc/<pid>/fd` у `node dist/server/index.js` на временной БД — файл БД открыт один раз; до правок — для сравнения (сейчас тоже один: `getSqlite` открывает однажды; проверка ловит регресс вида «приложение открыло своё»).
- `prod:db:migrate`, `prod:admin:*` на сборке завершаются сами с прежним выводом и кодом.
- Чистая установка по README на Node 22 — сборка и прод-команды без dev-зависимостей.
- `NODE_ENV`: на сборке без `NODE_ENV` и с `production` — сбой под `/api` и сбой отдачи фронтенда (`dist/client/index.html` своей сборки временно переименован и после проверки возвращён, копии `dist` нет); результат — в README.

## Открытые вопросы

—
