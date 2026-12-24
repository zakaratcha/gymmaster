# Дизайн

## Текущее состояние

- Маршруты входа — Express: `src/server/auth/authRoutes.ts` (`POST /login`, `POST /logout`, `GET /current-user`, `PUT /current-user/password`), подключены через `apiRouter` (`src/server/routes.ts`) в `configureApp` (`src/server/createApp.ts`) раньше контроллеров Nest. На закрытых маршрутах стоит `requireAuth` (`src/server/middleware/requireAuth.ts`); других потребителей у `apiRouter` и `requireAuth` нет.
- `authService.ts` и `sessionStore.ts` — функции на `getDb()` / `getSqlite()`, принимают `Response` и сами ставят cookie (`setSessionCookie` в `createSession` и `changeOwnPassword`). Резервы лимита берутся синхронно в начале `login` и `changeOwnPassword`; `fail()` — только по результату проверки, `finally` снимает резерв.
- Состояние уровня модуля: `configureSessionCookie` (`sessionStore.ts`), `configureRateLimits` / `getRateLimits` (`rateLimits.ts`), `configureAuthJournal` (`authJournal.ts`). `dev.ts` ставит его в `main()` после загрузки модулей; `index.ts` — только `Secure`. `SESSION_TTL_DAYS` разбирается при импорте `constants.ts` через `Number.parseInt`, проверка — в `sessionMaxAgeMs()` при каждом входе (`Number.isInteger` и `≥ 1`). Вход отвечает 500 только при `abc`, `0`, пустой строке; `7d` → 7, `30abc` → 30, ` 30` → 30, `+30` → 30, `1e3` → 1 и значения больше 36500 сейчас работают.
- `npm run dev` — `node --watch … src/server/dev.ts` (`package.json`): после `process.exit(1)` наблюдатель не завершается, а ждёт правок файлов.
- `AuthGuard` (`auth.guard.ts`) и `AdminActionLimitGuard` (`trainers/adminActionLimit.guard.ts`) — уже Nest, но вызывают `findTrainerBySessionToken`, `getRateLimits`, `writeAuthJournal`, `readClientAddress` напрямую. `AuthModule` содержит только `APP_GUARD`.
- `revokeSessionsForTrainer` (`sessionStore.ts`) потребителей не имеет: учётки удаляют сессии сами в `TrainersService`.
- `createTrainersContext` (`trainers/trainers.context.ts`) собирает `DatabaseModule` и `TrainersModule`; им пользуются команды `admin:*`, обвязка Cucumber (`tests/_harness/commands/trainersContext/trainersContext.ts`) и скрипт очистки.
- `OPTIONS` на маршруты входа отвечает Express Router (200 со списком методов); у путей Nest — 404 от обработчика Nest (проверено на dev-сервере).
- Прод-сервер разбирает окружение в `parseServerConfig` (`serverConfig.utils.ts`) до открытия БД и печатает `error.message` без стека. Dev-сервер открывает БД на верхнем уровне `dev.ts`, до `main()`.

## Ограничения

- Всё, что перечислено в предложении как прежнее: тексты, статусы, тела, заголовки, cookie, журнал, лимиты, транзакции, порядок проверок и сообщений.
- Резерв лимита — синхронно до первого `await` от входа в метод сервиса.
- Один экземпляр лимитов, журнала и сессий на приложение: guard лимита действий администратора и вход делят счётчики и журнал.
- Команды `admin:*` и `db:*` не читают `SESSION_TTL_DAYS`; контекст учёток не создаёт файл журнала.
- Без новых пакетов, без `@nestjs/config` и `@nestjs/throttler`.
- `better-sqlite3`: транзакции синхронные, внутри без `await` (правило о серверных модулях).

## Решения

### Настройки входа — глобальный модуль с `forRoot`

`AuthSettingsModule.forRoot(settings)` (`auth/authSettings.module.ts`) — `@Global`, отдаёт значение по токену `AUTH_SETTINGS`. Тип и значения — `auth/authSettings.models.ts`:

```ts
export type AuthSettings = {
  readonly cookieSecure: boolean;
  readonly sessionTtlDays: number;
  readonly rateLimits: RateLimitConfig;
  /** Файл-копия журнала; нет — журнал только в лог процесса. */
  readonly journalFilePath?: string;
};
export const DEFAULT_SESSION_TTL_DAYS = 30;
export const MAX_SESSION_TTL_DAYS = 36_500;
export const DEFAULT_AUTH_SETTINGS: AuthSettings = {
  cookieSecure: true,
  sessionTtlDays: DEFAULT_SESSION_TTL_DAYS,
  rateLimits: PROD_RATE_LIMIT_CONFIG,
};
export const AUTH_SETTINGS = Symbol("AUTH_SETTINGS");
```

Внедрение — `@Inject(AUTH_SETTINGS) private readonly settings: AuthSettings`.

Почему: `AuthModule` статический, его импортируют `AppModule` и `TrainersModule`; значение времени запуска статическому модулю даёт только глобальный провайдер, зарегистрированный один раз в корне. Это обычный для Nest приём `forRoot` с `global: true`.

Альтернативы:

- `AuthModule.forRoot(settings)` — `TrainersModule` пришлось бы импортировать его с настройками или через `forFeature`; при двух вызовах — два экземпляра лимитов.
- `ConfigurableModuleBuilder` — порождает `forRootAsync`, `OPTIONS_TYPE` и токен модуля ради одного синхронного значения; «на вырост».
- `@nestjs/config` — исключён решением прораба; окружение разбирает уже `parseServerConfig`.
- Отдельный токен на каждую настройку — бриф требует один типизированный объект; четыре токена без выигрыша.
- Класс-токен `AuthSettings` с `useValue` без `@Inject` — подменяет тип классом без поведения ради удобства внедрения; в проекте не встречается.

Корень приложения: `AppModule.forRoot(settings)` — статический метод возвращает `{ module: AppModule, imports: [AuthSettingsModule.forRoot(settings)] }`; остальные импорты остаются в декораторе `AppModule`. `createApp({ frontend, trustProxy, authSettings })` — `authSettings` обязателен, `NestFactory.create(AppModule.forRoot(options.authSettings), …)`. `configureApp` не меняется, кроме удаления `apiRouter`.

- `index.ts`: `{ ...DEFAULT_AUTH_SETTINGS, cookieSecure: config.cookieSecure, sessionTtlDays: config.sessionTtlDays }`.
- `dev.ts`: `{ cookieSecure: false, sessionTtlDays, rateLimits: DEV_RATE_LIMIT_CONFIG, journalFilePath: data/dev-auth-journal.log }`.
- `createTrainersContext()`: модуль контекста импортирует `AuthSettingsModule.forRoot(DEFAULT_AUTH_SETTINGS)`, `DatabaseModule`, `TrainersModule`. Окружение не читается, файла журнала нет.

### `SESSION_TTL_DAYS`

- `parseSessionTtlDays(value: string | undefined): number` в `serverConfig.utils.ts`: `undefined` → `DEFAULT_SESSION_TTL_DAYS`; иначе `/^\d+$/` и `1…MAX_SESSION_TTL_DAYS`, отказ — `invalidVariable('SESSION_TTL_DAYS', value)`. Как `parsePort`.
- `parseServerConfig` добавляет `sessionTtlDays` последним полем: прочие отказы и их порядок прежние. `ServerConfig` получает поле.
- `dev.ts` первым действием, до `new DatabaseService()`, разбирает переменную тем же `parseSessionTtlDays`; отказ — `console.error(error.message)`, `process.exit(1)`, как `readServerConfig` в `index.ts`.
- Строгость разбора — решение прораба (строгий разбор, как у `PORT`); то, что сервер с неверным значением не стартует, — решение пользователя.
- Альтернатива — разбирать в `dev.ts` через `parseServerConfig`: он проверил бы `GYMMASTER_*`, которые dev-сервер не читает.

### Провайдеры `AuthModule`

```ts
@Module({
  controllers: [AuthController],
  providers: [AuthService, SessionsService, RateLimitsService, AuthJournalService, { provide: APP_GUARD, useClass: AuthGuard }],
  exports: [RateLimitsService, AuthJournalService],
})
export class AuthModule {}
```

`TrainersModule` — `imports: [ExercisesModule, AuthModule]`: `AdminActionLimitGuard` внедряет `RateLimitsService` и `AuthJournalService`. Экспорт — вместе с первым потребителем по правилу проекта; `SessionsService` наружу не нужен (`AuthGuard` — внутри модуля).

Прежнее → новое:

| Прежнее                                                                                                                                            | Новое                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `authRoutes.ts`, `authRouter`                                                                                                                      | `auth.controller.ts`, `AuthController`                                                                                                        |
| `authService.ts`: `login`, `changeOwnPassword`, `logout`, `getCurrentTrainer`                                                                      | `auth.service.ts`, `AuthService`: `login`, `changePassword`, `logout`, `findCurrent`                                                          |
| `authContextFromTrainerRow`                                                                                                                        | `toAuthContext` в `auth.mapper.ts`; туда же разбор полей тела входа                                                                           |
| `accountLimitKey` (локальная)                                                                                                                      | `toAccountLimitKey` в `auth.mapper.ts`, экспортируется: её берёт unit-тест синхронного резерва                                                |
| `readClientAddress` (`authService.ts`)                                                                                                             | `readClientAddress` и `@ClientAddress()` в `clientAddress.decorator.ts`                                                                       |
| `readSessionToken` (`authService.ts`)                                                                                                              | `readSessionToken` в `sessionCookie.ts`, `@SessionToken()` в `sessionToken.decorator.ts`                                                      |
| `sessionStore.ts`: `cleanupExpiredSessions`, `issueSession`, `replacePasswordAndIssueSession`, `deleteSessionByToken`, `findTrainerBySessionToken` | `sessions.service.ts`, `SessionsService`: `removeExpired`, `issue`, `replacePasswordAndIssue`, `remove`, `findTrainer`                        |
| `createSession`                                                                                                                                    | удаление истёкших и `issue` в `AuthService.login`                                                                                             |
| `revokeSessionsForTrainer`                                                                                                                         | удаляется: потребителей нет                                                                                                                   |
| `setSessionCookie`, `clearSessionCookie`, `configureSessionCookie`, `SessionCookieConfig`                                                          | `setSessionCookie(res, token, settings)`, `clearSessionCookie(res, settings)` в `sessionCookie.ts`; `AuthSettings.cookieSecure`               |
| `constants.ts`: `SESSION_COOKIE`, `SESSION_TTL_DAYS`, `sessionMaxAgeMs`                                                                            | `SESSION_COOKIE` в `sessionCookie.ts`; `parseSessionTtlDays`; `sessionTtlMs(settings)` в `authSettings.utils.ts`                              |
| `rateLimits.ts`: `RateLimits`, `getRateLimits`, `configureRateLimits`                                                                              | `rateLimits.service.ts`, `RateLimitsService` (поля `loginAccount`, `loginAddress`, `passwordCheck`, `adminAction`); `AuthSettings.rateLimits` |
| `authJournal.ts`: `writeAuthJournal`, `configureAuthJournal`, `AuthJournalConfig`                                                                  | `authJournal.service.ts`, `AuthJournalService.write`; `AuthSettings.journalFilePath`                                                          |
| `routes.ts`, `middleware/requireAuth.ts`                                                                                                           | удаляются                                                                                                                                     |

`authSettings.utils.ts` с одной чистой функцией `sessionTtlMs` — её используют `SessionsService` (срок в БД) и `sessionCookie.ts` (`Max-Age`): срок считается в одном месте.

### Сервисы без `Request` и `Response`

- `SessionsService(database, settings)`: все запросы — через `this.database`; `issue` и `replacePasswordAndIssue` — синхронные транзакции `this.database.sqlite.transaction`, логика и результаты прежние (`string | undefined`; `{ ok: true, token } | { ok: false, reason: 'stale' | 'not-issued' }`). `findTrainer` удаляет сессию заблокированной учётки.
- `RateLimitsService(settings, journal)` создаёт четыре `RateLimiter` в конструкторе; `onEvicted` пишет `rate_limit_overflow` через `AuthJournalService`. Новый экземпляр — пустые счётчики.
- `AuthJournalService(settings)`: в конструкторе создаёт каталог файла журнала, если путь задан; `write(entry)` — прежняя строка в `console.warn` и в файл.
- `AuthService`:
  - `login(body: unknown, clientAddress: string): Promise<LoginOutcome>`, `LoginOutcome = { ok: true; trainer; token } | { ok: false; error }`. Разбор полей, нормализация email, журнал некорректного ввода, расчёт ключей и оба резерва — синхронно до первого `await`. Отказ по лимиту — журнал `rate_limited` и `throw new RateLimitedError(...)`. Дальше — прежний `verifyLogin`: `removeExpired`, чтение учётки, `verifyPassword`, `issue`; `fail()` только по результату проверки, `finally` снимает резервы.
  - `changePassword(auth, input, clientAddress): Promise<string>` — токен новой сессии. Резерв синхронно первым действием; отказ — `RateLimitedError`. Неверный текущий пароль и устаревший хэш — `ValidationError('Неверный текущий пароль')`, нет учётки и сессия не выдана — `ForbiddenError`. В `catch` резерв `fail()` только при `ValidationError`, затем исключение пробрасывается; `finally` снимает резерв.
  - `logout(token: string | undefined): Promise<void>`, `findCurrent(auth): CurrentTrainerResponse`.
- `ForbiddenError` в `common/domainErrors.ts`: 403 `{"error":"forbidden"}`.

### Контроллер и cookie

```ts
@Controller()
export class AuthController {
  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() body: unknown, @ClientAddress() address: string, @Res({ passthrough: true }) res: Response): Promise<AuthResult> { … }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@SessionToken() token: string | undefined, @Res({ passthrough: true }) res: Response): Promise<void> { … }

  @Get('current-user')
  findCurrent(@CurrentTrainer() trainer: AuthContext): CurrentTrainerResponse { … }

  @Put('current-user/password')
  @HttpCode(204)
  async changePassword(
    @CurrentTrainer() trainer: AuthContext,
    @Body({ schema: validatorSchema(validateChangeOwnPasswordInput) }) input: ValidatedChangeOwnPasswordInput,
    @ClientAddress() address: string,
    @Res({ passthrough: true }) res: Response
  ): Promise<void> { … }
}
```

- `@Res({ passthrough: true })` — штатный способ Nest поставить cookie и вернуть значение обработчика; Nest сам отправляет тело и статус из `@HttpCode`. Атрибуты cookie — только в `sessionCookie.ts`; контроллер внедряет `AUTH_SETTINGS` и передаёт их туда.
- Вход: успех — `setSessionCookie`, ответ `{ ok: true, trainer }` без токена; неудача — `{ ok: false, error }`. Ветвление на успехе — не обработка отказа: отказы (429) — исключения.
- Выход: `logout(token)`, затем `clearSessionCookie` — порядок прежний.
- Порядок смены пароля: `AuthGuard` → пайп тела → сервис (лимит, пароль) — совпадает с прежним «вход → тело → лимит → пароль».
- Вход проверяет поля сам, без `schema`: отказ схемы дал бы 400, а контракт — 200 `{ ok: false }` и строка журнала.
- `OPTIONS` и неизвестные методы на этих путях — 404 обработчика Nest без отдельного кода.
- Альтернативы: interceptor, ставящий cookie по полю результата, — прячет побочный эффект и токен в ответе обработчика; сервис с `Response` — запрещено правилом и брифом; `@Res()` без `passthrough` — ручная отправка ответа, обход `@HttpCode` и фильтра.

### Guard'ы

- `AuthGuard(reflector, sessions)`: `readSessionToken(req)` → `sessions.findTrainer(token)` → `req.auth = toAuthContext(row)`.
- `AdminActionLimitGuard(rateLimits, journal)`: тот же код, лимитер — `this.rateLimits.adminAction`, адрес — `readClientAddress(req)`. Комментарий о взятии лимитеров при каждом запросе удаляется.

### Правило и документация

- `server-modules.mdc`: убрать абзац об `apiRouter`; добавить образец `src/server/auth/` — настройки через глобальный модуль с `forRoot` и токеном, cookie в контроллере через `@Res({ passthrough: true })` и помощники `sessionCookie.ts` (исключение из «без `@Res`»), неудача как результат, а не ошибка, `@Public()`; `createTrainersContext` с настройками по умолчанию.
- `docs/code/README.md`: раздел «Старые маршруты `apiRouter`» убрать; `createApp`, `AppModule.forRoot`, `AuthModule`, `ForbiddenError`, вход в «Перенесённых доменах»; фраза об ошибках старых маршрутов в `ApiExceptionFilter`.
- README: строка `SESSION_TTL_DAYS` — допустимые значения (целое от 1 до 36500, только цифры) и одна фраза: с другим значением сервер не стартует, значение стоит проверить перед обновлением. Все формы не перечисляются.
- Bruno: `auth/bruno/login.bru` — тело 429 без `ok`; пути файлов коллекции не меняются.

### Обходы и допущения

- `@Res({ passthrough: true })` в контроллере — отступление от правила «без `@Res`»: cookie — часть HTTP-ответа, ставить её больше негде без побочного канала; правило дополняется.
- `req.auth` и расширение `Express.Request` (`authContext.ts`) остаются — следующая задача (предложение).
- `getDb` / `getSqlite` остаются в `db/client.ts` и `DatabaseService` — следующая задача.
- `createTrainersContext` поднимает `AuthModule` с контроллером и `APP_GUARD`, которые без HTTP не используются, — цена одного экземпляра лимитов; отдельный модуль только с лимитами и журналом разрезал бы домен входа на два модуля ради контекста.
- Допущение: Nest не отвечает 200 на `OPTIONS` путей своих контроллеров — проверено на `/api/clients`.

## Риски

- Резерв уедет за `await` при переносе (например, `await` разбора тела или асинхронный разбор email) → случаи «резерв берётся синхронно при вызове»; параллельные случаи такой сдвиг не ловят; мутация «резерв после первого `await`».
- Исключение учитывается как неудача (`fail()` в общем `catch`) → «снимает резервы при исключении» для входа и смены пароля; мутация.
- Два экземпляра `RateLimitsService` (провайдер в `TrainersModule` или `forRoot` у `AuthModule`) → unit-тест общего экземпляра guard'а и входа; мутация.
- `Set-Cookie` отличается от прежнего (порядок атрибутов, `Expires` при снятии, `Max-Age`) → сценарии `session-cookie.feature`, `production-server.feature`, сравнение заголовков прод-сборки со старой сборкой.
- Express 5 `clearCookie` игнорирует `maxAge`: передача общих опций не меняет снятие → то же сравнение заголовков.
- Точка входа забыла передать настройки → `authSettings` обязателен в `CreateAppOptions`, `typecheck`.
- Dev-сервер с неверным `SESSION_TTL_DAYS` доходит до Vite и занимает порт HMR → проверка идёт первой строкой `dev.ts`; сценарий запускает dev-сервер с временной БД и своим портом, при таймауте обвязка убивает процесс.
- Внедряемые классы импортированы как `import type` → прод-сборка и проверка из `dist`.
- `SESSION_TTL_DAYS` из окружения разработчика просочится в сценарии прод-сервера → обвязка снимает её с окружения потомка, как `PORT` и `GYMMASTER_*`.

## Миграция и откат

Данные и схема не меняются. Откат — возврат коммита. После обновления не стартует развёртывание с любым значением `SESSION_TTL_DAYS` вне допустимых: и где вход уже отвечает 500 (`abc`, `0`, пустая строка), и где он сейчас работает за счёт нестрогого разбора (`7d`, `30abc`, ` 30`, `+30`, `1e3`, больше 36500). Перед обновлением значение надо проверить; README называет допустимые значения.

## Стратегия проверки

### API-сценарии до переноса (на старом коде)

Проходят на старом коде, остаются зелёными после переноса:

- `tests/api/auth/auth.feature`:
  - «Повторный вход прекращает прежнюю сессию»: тренер сценария вошёл, сессия запомнена; он входит снова; запрос текущего пользователя с прежней сессией — 403, с новой — 200. Шаги запоминания и запроса с прежней сессией — из `password.feature` («Прежняя сессия перестаёт действовать»), при необходимости — шаг входа той же учётки повторно.
  - «Истёкшая сессия не принимается»: тренер сценария вошёл; новый шаг `Допустим сессия созданного тренера истекла` ставит `expires_at` его сессий в прошлое через `DatabaseService` контекста обвязки (`trainersContext.ts`); запрос текущего пользователя — 403.
- `tests/api/auth/password.feature` — «Тело проверяется раньше ограничения»: после 5 неверных текущих паролей смена на `short` — 400 «Пароль должен быть не короче 8 символов», а не 429. Шаги существующие.

Уже закреплены, не дублируются: выход удаляет сессию на сервере (`auth.feature`, «Выход через API сбрасывает сессию» — кэш cookie обвязки не обновляется по `Set-Cookie`); `Retry-After` у 429 входа (`login-protection.feature:9`).

### API-сценарии изменений (вместе с ними)

- `tests/api/auth/login-protection.feature` — «Тело отказа по ограничению без поля ok» (`auth/login-protection`). Новый шаг входа созданной учётки сырым запросом, сохраняющий ответ для `ответ имеет статус` / `тело ответа ровно` из `httpContract.steps.ts`; `Retry-After` — существующим шагом или его вариантом для сырого ответа.
- `tests/api/http-contract/error-responses.feature` — структура «`OPTIONS` на маршруте входа» по четырём путям: `Когда я отправляю запрос "OPTIONS /api/login" без входа` → 404, JSON, `{"error":"not_found"}`.
- `tests/api/deploy/production-server.feature` (`deploy/production-server`):
  - структура «Прод-сервер с некорректным сроком сессии» по `abc`, `0`, `30abc`, `36501`, пустой строке: код 1, сообщение со значением, без стека, файла БД нет;
  - «Срок сессии из переменной» (`SESSION_TTL_DAYS=7` → `Max-Age=604800`) и «Наибольший срок сессии» (`36500` → вход успешен, `Max-Age=3153600000`);
  - «Dev-сервер с некорректным сроком сессии»: сценарий запускает `src/server/dev.ts` по исходникам без наблюдателя `node --watch`, с временной БД и своим `PORT`; проверяет сообщение, что порт не слушается, файла БД нет, стека нет, и дополнительно — код 1 этого процесса. Под `npm run dev` наблюдатель после отказа остаётся ждать правок, поэтому код выхода — не часть требования;
  - «Создание учётки при некорректном сроке сессии»: команда создания с `SESSION_TTL_DAYS=abc`, затем вход в прод-сервер без переменной.
- Новые шаги и обвязка: код выхода ровно 1; файл БД прод-сервера не создан; `Max-Age` с числом; запуск dev-сервера по исходникам (`src/server/dev.ts`) с временной БД и свободным портом — обобщение запуска в `productionServer.ts` точкой входа; создание учётки командой с переменными окружения сценария; `SESSION_TTL_DAYS` в `STRIPPED_ENV`.
- Существующие сценарии не меняются: шаги 429 входа читают текст через `readApiErrorMessage`, а не `ok`.

UI-тесты не нужны: форма входа читает только `error`, остальное поведение для пользователя прежнее. Полный `npm run test:e2e` — регрессия входа, выхода, смены пароля и админки (решение пользователя).

### Vitest

- `serverConfig.utils.test.ts` — `parseSessionTtlDays` целиком и `parseServerConfig` с полем: нет переменной → 30; `1`, `030`, `36500`; отказ с текстом для `''`, `0`, `36501`, `abc`, `30abc`, ` 30`, `+30`, `1e3`, `-1`. Нетривиально: граница, запись только цифрами.
- `AuthService` (`authJournal.test.ts`) — модуль целиком через `Test.createTestingModule({ imports: [AuthSettingsModule.forRoot(DEFAULT_AUTH_SETTINGS), DatabaseModule, AuthModule] })`, новый модуль в каждом случае (пустые счётчики); случаи прежние, отказ 429 — `RateLimitedError` с текстом и `retryAfterSeconds`, 400 — `ValidationError`. Нетривиально: резервы, порядок адрес/email, журнал, отсутствие bcrypt при отказе. «Снимает резервы при исключении» — `vi.spyOn(sessions, 'issue')` / `replacePasswordAndIssue` бросает один раз.
- Новые случаи `AuthService` «резерв берётся синхронно при вызове» — для входа и для смены пароля: модуль с настройками, где у `loginAddress` и `loginAccount` (вход) и у `passwordCheck` (смена) `maxEvents: 1`; метод вызывается без `await`, и в том же синхронном участке теста прямой `reserve` у `RateLimitsService` модуля отклонён по каждому ключу: у входа — и `toClientAddressKey(address)`, и `toAccountLimitKey(email)` из `auth.mapper.ts` (не копия в тесте), у смены — `trainerId`. Нужны потому, что параллельные случаи не ловят резерв после `await` микрозадачи: все резервы всё равно берутся до первого `bcrypt.compare`.
- `SessionsService` (`sessionIssue.test.ts`, `passwordChange.test.ts`) — `issue` и `replacePasswordAndIssue` целиком: хэш, статус, откат; случаи прежние.
- `RateLimiter` (`rateLimiter.test.ts`) — без изменений.
- `AdminActionLimitGuard` (`adminActionLimit.guard.test.ts`) — guard из тестового модуля; «берёт лимитеры при каждом запросе» заменяется: у нового экземпляра `RateLimitsService` счётчики пустые; в модуле `AuthModule` + `TrainersModule` 30 записей в `adminAction` экземпляра, который получает `AuthService` (`moduleRef.select(AuthModule).get(RateLimitsService)`), — guard из `TrainersModule` (`get(AdminActionLimitGuard, { strict: false })`) отклоняет 31-е действие.
- `createApp.test.ts` — `AppModule.forRoot(DEFAULT_AUTH_SETTINGS)`, сессия через `SessionsService`; случаи прежние.
- Мутации (проверяются и возвращаются копией файла): резерв после первого `await` в `login` и `changePassword`; `fail()` при любом исключении; `RateLimitsService` в `providers` у `TrainersModule`. Каждая роняет хотя бы один тест.

### Сборка и ручная проверка

`npm run build`, `node dist/server/index.js` на временной БД и свободном порту по брифу: вход, текущий пользователь, смена пароля, прежняя cookie 403, выход; `Set-Cookie` против старой сборки; 11 неверных входов — 429 с `Retry-After`; строки `auth-journal` в stderr; `SESSION_TTL_DAYS=abc|0|` — код 1, сообщение, файла БД нет; `=7` — `Max-Age=604800`; `prod:admin:create` с `abc` работает. Ловит потерю метаданных внедрения и расхождения, которые видны только в сборке.

## Открытые вопросы

—
