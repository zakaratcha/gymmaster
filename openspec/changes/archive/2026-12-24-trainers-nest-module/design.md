# Дизайн

## Текущее состояние

- `src/server/trainers/trainersAdminRoutes.ts` — `trainersAdminRouter` (`requireAuth`, `requirePlatformAdmin` на весь маршрутизатор), смонтирован в `src/server/routes.ts` под `/admin/trainers`. Маршруты: `GET /`, `POST /` (`limitAdminAction`), `PATCH /:id/status` (`limitAdminAction`), `PUT /:id/password` (`limitAdminAction`).
  - порядок: вход → роль → лимит → проверка тела → сервис. `POST` → 201 `{ trainer }`, `PATCH` → 200 `{ trainer }`, `PUT` → 204;
  - `readId` → 400 «Некорректный id» недостижим: Express не сопоставляет параметр пути с пустым сегментом;
  - маршрутизатор с `requireAuth` отвечает 403 и на неизвестный путь внутри себя.
- `src/server/trainers/trainersAdminService.ts` — функции на `getDb()` / `getSqlite()`:
  - `listOtherTrainers(auth)` — `ne(trainers.id, auth.trainerId)`, `orderBy(asc(email), asc(id))`;
  - `createTrainerAccount(input, { platformAdmin })` — выборка по email (есть → 409) → `hashPassword` → транзакция: вставка учётки, `insertExerciseSeed` (`exercises.bridge.ts`) → `{ ok: true, trainer }`; ошибка уникальности email из транзакции → 409;
  - `setPlatformAdmin(email, platformAdmin)` — `normalizeEmail` → выборка → `{ ok: false, reason: 'not_found' }` | `{ ok: true, changed }`; правка только при изменении;
  - `updateTrainerAccountStatus(auth, id, input)` — своя учётка → 400 → `findTrainerRow` → 404 → транзакция: правка статуса, при `blocked` удаление сессий;
  - `resetTrainerAccountPassword(auth, id, input)` — своя учётка → 400 → `findTrainerRow` → 404 → `hashPassword` → транзакция: правка пароля, удаление сессий;
  - экспорт `TRAINER_EMAIL_CONFLICT_ERROR`, `SELF_TRAINER_ERROR`.
- `src/server/trainers/trainerMapper.ts` — валидаторы тела (`validateCreateTrainerInput`, `validateUpdateTrainerStatusInput`, `validateResetTrainerPasswordInput`), `validatePassword`, `isValidEmail`, `normalizeEmail`, `toAdminTrainer`, `validateChangeOwnPasswordInput` (его и другие функции импортируют `src/server/auth/authRoutes.ts` и `authService.ts`), локальный `ValidationResult<T>`, структурно равный `ValidatorResult<T>` из `common/validatorSchema.ts`. Не объект в теле → «Проверьте введённые данные».
- `src/server/trainers/adminActionLimit.ts` — `limitAdminAction`: `getRateLimits().adminAction` на каждый запрос → при ограничении `writeAuthJournal({ event: 'rate_limited', limit: 'admin_action', email, address: readClientAddress(req) })` и 429 с `Retry-After` (`toRetryAfterSeconds`), иначе `record` и `next()`. `configureRateLimits` пересоздаёт лимитеры: dev-сервер вызывает его после импорта модулей (`src/server/dev.ts:21`).
- `src/server/middleware/requirePlatformAdmin.ts` — `isPlatformAdmin(req.auth?.roles)` из `src/services/trainers/trainers.utils.ts`, иначе 403 `{"error":"forbidden"}`; других потребителей нет.
- `src/server/trainers/adminCli.ts` — `parseAdminCliArgs` → `normalizeEmail` / `isValidEmail` → `migrate()` → команда. Создание: `trainerEmailExists` (свой запрос к `getDb()`) → `readPassword` (скрытый ввод с повтором в терминале, первая строка stdin без терминала) → `validatePassword` → `createTrainerAccount`. Выдача и снятие — `setPlatformAdmin`. Успех — `console.info` (stdout), отказ — `console.error` (stderr), коды 0, 1, 130 (отмена ввода).
- Вызовы команды: `package.json` (`admin:*`, `prod:admin:*`), `tests/_harness/commands/admin/scenarioAdmin.ts` (`grant` для администратора сценария), `tests/_harness/commands/productionServer/productionServer.ts` (`create` до старта прод-сервера сценария).
- Вывод команды сейчас (временная БД, пустой stdin):

  | Вызов                                    | stdout                                               | stderr                                                                             | Код |
  | ---------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------- | --- |
  | без аргументов                           | —                                                    | `Использование: npm run [prod:]admin:create\|admin:grant\|admin:revoke -- <email>` | 1   |
  | `create bad`                             | —                                                    | `Некорректный email: bad` (файла БД нет)                                           | 1   |
  | `create Owner@Example.com`, stdin пароль | `Создан администратор owner@example.com`             | —                                                                                  | 0   |
  | `create owner@example.com` (занят)       | —                                                    | `Учётка с таким email уже существует`                                              | 1   |
  | `create x@example.com`, stdin `short`    | —                                                    | `Пароль должен быть не короче 8 символов`                                          | 1   |
  | `grant` (роль есть)                      | `Роль platform_admin уже выдана owner@example.com`   | —                                                                                  | 0   |
  | `revoke` (роль есть)                     | `Роль platform_admin снята у owner@example.com`      | —                                                                                  | 0   |
  | `revoke` (роли нет)                      | `У учётки owner@example.com нет роли platform_admin` | —                                                                                  | 0   |
  | `grant` (роли нет)                       | `Роль platform_admin выдана owner@example.com`       | —                                                                                  | 0   |
  | `grant ghost@example.com`                | —                                                    | `Учётка ghost@example.com не найдена`                                              | 1   |

- Обвязка:
  - `tests/_harness/commands/scenarioAccounts/scenarioAccounts.ts` — `createTrainerAccount` из сервиса для учёток ролей; `deleteScenarioAccountsByEmail`, `deleteScenarioAccountsCreatedBefore` (синхронные) в `After` и `BeforeAll` (`tests/_harness/hooks.ts`, `hooks.api.ts`);
  - `scenarioAccountsDb.ts` — удаление и подсчёт учёток с доменом `@scenario.test` через `getDb()`; Vitest `scenarioAccountsDb.test.ts` вызывает его функции на временной БД;
  - `tests/_harness/commands/exercises/deleteScenarioTrainerExercises.ts` — синхронный, `getDb()`, вызывается шагом `у созданного тренера нет упражнений` (`apiSteps/exerciseArchive.steps.ts`);
  - `tests/_harness/scripts/cleanupScenarioAccounts.ts` (`npm run test:cleanup`) — `countScenarioAccounts`, `deleteAllScenarioAccounts`.
- `DatabaseService` оборачивает синглтоны `getDb()` / `getSqlite()`: своего соединения нет, `close()` контекста SQLite не закрывает. `DatabaseModule` — `@Global()`.
- `ExercisesModule` без `exports`; `ExerciseSeedService.add(trainerId, now)` синхронный, зависит от внутреннего `ExerciseTagsService` и `MeasuresService`. Мост `insertExerciseSeed` вызывают сервис учёток и `src/server/db/devTrainers.ts`.
- Глобальный `AuthGuard` (`APP_GUARD`) ставит `req.auth`; `false` из guard → `ForbiddenException` → `ApiExceptionFilter` → 403 `{"error":"forbidden"}`. `RateLimitedError` фильтр переводит в 429 с `Retry-After`. Пайп `StandardSchemaValidationPipe` (`APP_PIPE`) проверяет тело после всех guard'ов.
- `NEST_APP_OPTIONS` в `createApp.ts`: `logger: ['warn', 'error', 'fatal']`, `abortOnError: false`.
- Загрузчик по исходникам (`tsconfig.loader.json`) и `tests/tsconfig.json` включают `experimentalDecorators` и `emitDecoratorMetadata`; Cucumber идёт с `forceExit: true` (`tests/_harness/config/cucumber*.yml`).
- Покрытие API-сценариями — предложение, «Входит», последний пункт.

## Ограничения

- Поведение HTTP, данных и команд прежнее, кроме 404 вместо 403 на неизвестный путь под `/api/admin/trainers` (предложение, «Влияние»). Существующие сценарии не меняются.
- Устройство — решения прораба (предложение, «Входит»); правило `.cursor/rules/server-modules.mdc`.
- Порядок чтений, хеширования и записей, границы транзакций прежние.
- В `src/server/auth` меняются только пути импорта; `devTrainers.ts`, миграции и остальные мосты не меняются.
- Без абстракций «на вырост» (решение пользователя).

## Решения

### 1. Файлы

`git mv`, затем правка на месте:

| Было                                               | Стало                                                |
| -------------------------------------------------- | ---------------------------------------------------- |
| `src/server/trainers/trainersAdminService.ts`      | `src/server/trainers/trainers.service.ts`            |
| `src/server/trainers/trainersAdminService.test.ts` | `src/server/trainers/trainers.service.test.ts`       |
| `src/server/trainers/trainerMapper.ts`             | `src/server/trainers/trainers.mapper.ts`             |
| `src/server/trainers/adminActionLimit.ts`          | `src/server/trainers/adminActionLimit.guard.ts`      |
| `src/server/trainers/adminActionLimit.test.ts`     | `src/server/trainers/adminActionLimit.guard.test.ts` |
| `src/server/middleware/requirePlatformAdmin.ts`    | `src/server/trainers/platformAdmin.guard.ts`         |

- Новые: `trainers/trainers.module.ts`, `trainers/trainers.controller.ts`, `trainers/trainers.context.ts`, `trainers/adminCli.test.ts`, `tests/_harness/commands/trainersContext/trainersContext.ts`.
- Удаляется: `trainers/trainersAdminRoutes.ts`.
- `adminCli.ts`, `adminCli.models.ts`, `adminCli.utils.ts` остаются на месте; `bruno/` не меняется.
- Итоговые имена не совпадают с шаблоном проверки старых имён (`trainersAdminRoutes|trainersAdminService|trainerMapper|adminActionLimit\.ts|limitAdminAction|requirePlatformAdmin`): `adminActionLimit.guard.ts` и `adminActionLimit.guard.test.ts` в него не попадают.
- История классов по сходству содержимого не прослеживается, как в прошлых переносах.

### 2. Модули

```ts
@Module({
  imports: [ExercisesModule],
  controllers: [TrainersController],
  providers: [TrainersService],
})
export class TrainersModule {}
```

- `ExercisesModule` += `exports: [ExerciseSeedService]`: первый потребитель в Nest (правило).
- `AppModule.imports` += `TrainersModule`.
- У `TrainersModule` нет `exports`: в Nest его сервис никто не внедряет. Контекст без HTTP берёт сервис `context.get(TrainersService)`, а `get` по умолчанию ищет во всём графе модулей.
- Зависимость в одну сторону: `trainers → exercises`; упражнения учётки не импортируют.

Альтернатива: `TrainersService` в `exports` для контекста — `get` экспорта не требует, это подготовка «на вырост».

### 3. Guard'ы

```ts
// platformAdmin.guard.ts
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    return isPlatformAdmin(context.switchToHttp().getRequest<Request>().auth?.roles);
  }
}

// adminActionLimit.guard.ts
@Injectable()
export class AdminActionLimitGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const auth = req.auth!;
    const adminAction = getRateLimits().adminAction; // при каждом запросе: dev-сервер меняет конфигурацию после импорта
    const limit = adminAction.check(auth.trainerId);
    if (limit.limited) {
      writeAuthJournal({ event: "rate_limited", limit: "admin_action", email: auth.email, address: readClientAddress(req) });
      throw new RateLimitedError(ADMIN_ACTION_RATE_LIMITED_ERROR, toRetryAfterSeconds(limit.retryAfterMs));
    }

    adminAction.record(auth.trainerId);
    return true;
  }
}
```

- `false` у роли — 403 `{"error":"forbidden"}` через `ForbiddenException` и фильтр, как у `AuthGuard`.
- Порядок Nest: глобальный `AuthGuard` → guard контроллера → guard метода → пайп тела. Это прежний порядок «вход → роль → лимит → тело».
- Комментарий в лимите объясняет, почему лимитеры берутся при каждом запросе.
- Зависимостей нет; в `providers` guard'ы не входят: `@UseGuards(Class)` создаёт их в модуле контроллера.

Альтернативы:

- лимитеры и журнал провайдерами Nest — отдельная задача переноса входа (предложение, «Не входит»);
- один guard с ролью и лимитом и метаданными метода — смешивает две проверки, у списка лимита нет;
- роль через `@Roles()` и `Reflector` — роль одна, у неё один потребитель.

### 4. Контроллер

```ts
@Controller('admin/trainers')
@UseGuards(PlatformAdminGuard)
export class TrainersController {
  constructor(private readonly trainersService: TrainersService) {}

  @Get() findAll(@CurrentTrainer() trainer): Promise<AdminTrainersResponse>
  @Post() @UseGuards(AdminActionLimitGuard) create(@Body({ schema: validatorSchema(validateCreateTrainerInput) }) input): Promise<AdminTrainerResponse>
    // this.trainersService.create(input, { platformAdmin: false })
  @Patch(':id/status') @UseGuards(AdminActionLimitGuard) updateStatus(trainer, @Param('id') id, @Body({ schema: validatorSchema(validateUpdateTrainerStatusInput) }) input): Promise<AdminTrainerResponse>
  @Put(':id/password') @UseGuards(AdminActionLimitGuard) @HttpCode(204) resetPassword(trainer, id, @Body({ schema: validatorSchema(validateResetTrainerPasswordInput) }) input): Promise<void>
}
```

- Статусы: `POST` — 201 по умолчанию Nest, `PUT` — `@HttpCode(204)`, как сейчас.
- Без тела `@Body` получает `undefined`, валидатор отвечает «Проверьте введённые данные».
- Проверки пустого id не переносятся (решение прораба).
- Статичных путей рядом с `:id` нет.

### 5. `trainers.mapper.ts`

- `ValidationResult<T>` удаляется, все функции возвращают `ValidatorResult<T>` из `../common/validatorSchema.ts`. Логика и тексты прежние.
- Остальные функции, в том числе `validateChangeOwnPasswordInput` для входа, — без изменений; `src/server/auth/authRoutes.ts` и `authService.ts` меняют только путь импорта.

### 6. `TrainersService`

Конструктор (внедряемые классы — импорт значением): `TrainersService(database: DatabaseService, exerciseSeedService: ExerciseSeedService)`.

Методы (прежнее имя → новое):

| Было                                           | Стало                                                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `listOtherTrainers(auth)`                      | `findAll(trainer)` → `AdminTrainersResponse`                                                     |
| `createTrainerAccount(input, options)`         | `create(input, options)` → `AdminTrainerResponse`; занятый email — `ConflictError`               |
| `updateTrainerAccountStatus(auth, id, input)`  | `updateStatus(trainer, id, input)` → `AdminTrainerResponse`                                      |
| `resetTrainerAccountPassword(auth, id, input)` | `resetPassword(trainer, id, input)` → `void`                                                     |
| `setPlatformAdmin(email, platformAdmin)`       | `setPlatformAdmin(email, platformAdmin)` → `boolean` (изменилась ли роль); нет — `NotFoundError` |
| `trainerEmailExists(email)` в `adminCli.ts`    | `isEmailTaken(email)` → `boolean`                                                                |
| `findTrainerRow(id)`                           | приватный `findRow(id)`                                                                          |
| `rejectOwnAccount(auth, id)`                   | приватный `rejectOwnAccount(trainer, id)`: `void`, своя учётка — `ValidationError`               |

- `create` начинает с `this.isEmailTaken(input.email)`: это тот же запрос, что был первым в `createTrainerAccount`, и тот же, что делала команда. Порядок прежний: выборка → `hashPassword` → транзакция `this.database.sqlite.transaction(…)()`: вставка учётки, `this.exerciseSeedService.add(id, now)`. Ошибка уникальности email из транзакции → `ConflictError(TRAINER_EMAIL_CONFLICT_ERROR)`; `isEmailUniqueError` остаётся функцией модуля сервиса: она разбирает ошибку SQLite, а не данные домена.
- `updateStatus` и `resetPassword` вызывают `this.rejectOwnAccount` первым; прежний `resetTrainerAccountPassword` делал ту же проверку тем же сравнением, только своей строкой. Дальше `findRow` → `NotFoundError` → (у сброса `hashPassword`) → транзакция, как сейчас.
- `setPlatformAdmin`: прежние `normalizeEmail`, выборка, сравнение, правка; `{ ok: false }` → `throw new NotFoundError()`, `{ ok: true, changed }` → `changed`.
- `TRAINER_EMAIL_CONFLICT_ERROR` и `SELF_TRAINER_ERROR` остаются экспортом сервиса: их читают тест и команда.
- Публичные методы маршрутов принимают `trainer: AuthContext`, как у других доменов.
- `trainerId` есть только у `sessions`: две выборки с условием по нему — удаление сессий в `updateStatus` и `resetPassword`. Таблица `trainers` — данные платформы, не тренера: выборки по `id` и `email` без условия по `trainerId`, как сейчас.

Альтернативы:

- `create` возвращает `AdminTrainer`, контроллер оборачивает в `{ trainer }` — логика в контроллере против правила; ответ-обёртку возвращают сервисы других доменов;
- `setPlatformAdmin` → `'granted' | 'unchanged'` — решение прораба: `boolean`;
- проверка «email занят» в команде своим запросом через `DatabaseService` — запрос учёток вне сервиса учёток (решение прораба: в сервис).

### 7. Контекст без HTTP — `trainers.context.ts`

```ts
@Module({ imports: [DatabaseModule, TrainersModule] })
class TrainersContextModule {}

/** Сервисы учёток без HTTP: команды `admin:*` и тестовая обвязка. Вызывающий закрывает контекст. */
export async function createTrainersContext(): Promise<INestApplicationContext> {
  return await NestFactory.createApplicationContext(TrainersContextModule, {
    logger: ["error", "fatal"],
    abortOnError: false,
  });
}
```

- Узкий модуль: только БД и учётки с их зависимостями (упражнения, меры, значения подходов); `AuthModule` и фильтры не нужны.
- `logger: ['error', 'fatal']` — в выводе команды только ошибки Nest (решение прораба). `abortOnError: false` — ошибка сборки графа бросается, а не завершает процесс, как в `NEST_APP_OPTIONS`.
- БД открывает `DatabaseService` при создании контекста, поэтому вызывающий создаёт контекст после того, как задан путь к БД и выполнены миграции.
- Прежние решения отвергали `createApplicationContext` для мостов: там он строил бы второй граф модулей в процессе сервера. Здесь контекст создаётся в своих процессах — команды, Cucumber, скрипта очистки и Vitest-теста обвязки, — где графа сервера нет.

Альтернативы:

- `AppModule` целиком — фильтры, пайпы, `AuthModule` и все домены ради одного сервиса;
- `new TrainersService(new DatabaseService(), …)` вручную, как в мостах — мост для кода вне Nest, а здесь решение прораба: сервисы из контекста;
- своя функция создания в команде и в обвязке — две копии одной настройки (решение прораба: одна).

### 8. Команда `adminCli.ts`

- `trainerEmailExists`, импорт `getDb`, `trainers`, `eq` удаляются.
- `run`: `parseAdminCliArgs` → email → `migrate()` → `const context = await createTrainersContext()` → `try { … context.get(TrainersService) … } finally { await context.close(); }`. Аргументы и email проверяются раньше, чем открывается БД: при неверном email файла БД нет.
- `createAdmin(trainersService, email)`: `isEmailTaken` → `AdminCliError(TRAINER_EMAIL_CONFLICT_ERROR)` до запроса пароля → `readPassword` → `validatePassword` → `create(…, { platformAdmin: true })`. `ConflictError` из `create` (гонка с другим процессом) → `AdminCliError(error.error)`.
- `changePlatformAdmin(trainersService, email, platformAdmin)`: `NotFoundError` → `AdminCliError(\`Учётка ${email} не найдена\`)`; `changed` выбирает текст, как сейчас. Другие ошибки не перехватываются.
- Отмена ввода (`AdminCliError` с кодом 130) и `Пароли не совпадают` бросаются внутри `try`: контекст закрывается и при отказе. Внешний `try` / `catch` с `console.info`, `console.error` и `process.exit` прежний.

### 9. Обвязка

- `tests/_harness/commands/trainersContext/trainersContext.ts` — один контекст на процесс Cucumber:

  ```ts
  let context: Promise<INestApplicationContext> | undefined;

  function getTrainersContext(): Promise<INestApplicationContext> {
    context ??= createTrainersContext();
    return context;
  }

  export async function harnessTrainersService(): Promise<TrainersService>;
  export async function harnessDatabase(): Promise<DatabaseService>;
  export async function closeTrainersContext(): Promise<void>; // закрывает, если создавался, и забывает
  ```

- `AfterAll` в `tests/_harness/hooks.ts` и `hooks.api.ts` — `await closeTrainersContext()`.
- `scenarioAccountsDb.ts`: функции принимают первым параметром `database: DatabaseService` и работают через `database.db`; остаются синхронными; условие по домену `@scenario.test` прежнее.
- `scenarioAccounts.ts`:
  - `createRoleAccount` — `(await harnessTrainersService()).create(…)`; исключение → прежняя ошибка «Не удалось создать учётку роли «<роль>»: <текст>» с исходной ошибкой в `cause`;
  - `deleteRegisteredAccounts` и `deleteLeftoverScenarioAccounts` — `async`, `harnessDatabase()`; `withScenarioAccountsCleanup` ждёт удаления в `finally`; `BeforeAll` ждёт `deleteLeftoverScenarioAccounts`.
- `deleteScenarioTrainerExercises` — `async`, `harnessDatabase()`; шаг `у созданного тренера нет упражнений` ждёт его. Запрос прежний.
- `cleanupScenarioAccounts.ts` — свой контекст: `createTrainersContext()` → `run(args, context.get(DatabaseService))` → `finally` `context.close()`; вывод и код выхода прежние.
- `scenarioAccountsDb.test.ts` — `DatabaseService` из `createTrainersContext()` после `migrate()`, контекст закрывается в `afterAll`; функции модуля получают его первым аргументом. Наполнение фикстур через `getDb()`, проверки и случаи прежние.

Альтернативы:

- функции `scenarioAccountsDb.ts` сами берут контекст и становятся `async` — модуль удаления знал бы о жизни контекста Cucumber, а его Vitest-тест поднимал бы контекст обвязки;
- контекст на сценарий — сотни сборок графа за прогон.

### 10. Unit-тесты

Меняются способ создания зависимостей и форма отказа (решение прораба); случаи и проверки строк в БД, журнала, `Retry-After` и счётчиков прежние.

- `trainers.service.test.ts`: `Test.createTestingModule({ imports: [DatabaseModule, TrainersModule] })`, сервис — `moduleRef.get(TrainersService)`; `DbApi.service: TrainersService`. Ожидания: `create` → `{ trainer: … }`; занятый email → `rejects.toThrow(ConflictError)` и `error` равен `TRAINER_EMAIL_CONFLICT_ERROR`; `setPlatformAdmin` → `true` / `false`; нет учётки → `rejects.toThrow(NotFoundError)`. Сбой сида — прежний `rejects.toThrow('seed failed')`.
- `adminActionLimit.guard.test.ts`: `describe('AdminActionLimitGuard')` вместо `describe('limitAdminAction')` — иначе поиск старых имён найдёт `limitAdminAction`. Один guard на все случаи создаётся в теле `describe`, до `configureRateLimits` в `beforeEach`; `guard.canActivate(context)`, `context` — объект с `switchToHttp().getRequest()`, который отдаёт прежний запрос. Пропуск — `true`; отказ — `RateLimitedError` с прежним текстом и `retryAfterSeconds` 900; журнал — прежняя строка без пароля из тела, ровно одна на отказ.
- Новый случай «берёт лимитеры при каждом запросе»: 30 действий одного администратора, `configureRateLimits(PROD_RATE_LIMIT_CONFIG)`, 31-е действие пропущено (`true`). Прежние случаи захват лимитеров в конструкторе не ловят: у каждого свой администратор, и счётчики разных ключей не пересекаются. Новый случай падает, если guard взял лимитеры в конструкторе или при импорте: 31-е действие получает `RateLimitedError`.

### 11. Сценарии на непокрытые случаи — до переноса

Пишутся и прогоняются на старом коде, остаются зелёными после переноса.

- `tests/api/http-contract/admin.feature`, в конец, готовыми шагами («для запроса … с телом "—" подготовлены данные как администратор», «я отправляю подготовленный запрос как администратор», «ответ имеет статус 400», «тело ответа ровно '{"error":"Проверьте введённые данные"}'»):
  - `Структура сценария: Действие администратора без тела: <метод> <путь>` — `POST /api/admin/trainers`, `PATCH /api/admin/trainers/missing/status`, `PUT /api/admin/trainers/missing/password`. Учётки `missing` нет: 400 вместо 404 закрепляет и проверку тела раньше поиска учётки;
  - `Структура сценария: Тело проверяется раньше отказа своей учётки: <метод> <путь>` — `PATCH /api/admin/trainers/{своя учётка}/status`, `PUT /api/admin/trainers/{своя учётка}/password`.
- Новый заполнитель `своя учётка` в `PLACEHOLDER_FACTORIES` (`tests/_harness/commands/httpContract/routeRequests.ts`): id учётки роли — `requestAs(role, authClient.getCurrentUser)` → `trainer.id`. `{учётка}` и `{своя учётка}` не пересекаются: поиск идёт по имени в фигурных скобках.
- В имени заполнителя пробел, а `parseRoute` в том же файле делил маршрут по каждому пробелу и обрезал путь `/api/admin/trainers/{своя учётка}/status`. Поэтому `parseRoute` берёт метод до первого пробела, а путь — целиком после него; маршруты без пробела в пути разбираются как раньше. Имя заполнителя без пробела (`своя-учётка`) не потребовало бы правки разбора, но выбивалось бы из словаря, где имена — слова через пробел (`статус учётки`, `пароль учётки`).
- `tests/api/admin/admin-trainers.feature`, после «Смена статуса несуществующей учётки»:
  - `Сценарий: Сброс собственного пароля через API` — `Когда я сбрасываю пароль собственной учётки на "temp-pass-1" через API`, `И я проверяю текущего пользователя через API`, `И я вхожу через API как администратор с его паролем` → `То API возвращает ошибку 400 с текстом "Нельзя изменить собственную учётку"`, `И текущий пользователь по-прежнему авторизован`, `И вход через API успешен`;
  - `Сценарий: Сброс пароля несуществующей учётки` — `Когда я сбрасываю пароль несуществующей учётки на "temp-pass-1"` → `То API возвращает ошибку 404 с текстом "not_found"`;
  - `Сценарий: Список учёток упорядочен по email` — `Допустим созданы учётки сценария видов "order-b" и "order-a"`, `Когда я запрашиваю список учёток тренеров через API` → `То список учёток через API упорядочен по email`.
- Новые команды в `tests/_harness/commands/admin/trainers.ts`: `resetOwnTrainerPassword(password)` (как `blockOwnTrainerAccount`), `resetMissingTrainerPassword(password)` (`MISSING_TRAINER_ID`, как `setMissingTrainerStatus`).
- Новые шаги в `tests/_harness/apiSteps/adminTrainers.steps.ts`:
  - `я сбрасываю пароль собственной учётки на {string} через API`, `я сбрасываю пароль несуществующей учётки на {string}` — отказ в `setApiError`, как у шагов смены статуса;
  - `я вхожу через API как администратор с его паролем` — `loginWithCredentials` с email и паролем `requireTestUser('Администратор')` в `this.authResult`; сессию администратора не трогает, как вход созданного тренера; в отличие от шага входа созданного тренера `this.lastError` не сбрасывает: отказ сброса проверяется после входа;
  - `созданы учётки сценария видов {string} и {string}` — по порядку `createTrainerAsAdmin(createScenarioEmail(вид), …)`; email сохраняются в мире сценария (новое поле `ApiWorld`);
  - `список учёток через API упорядочен по email` — без ошибки; email списка равны своей копии, отсортированной сравнением строк; обе учётки шага подготовки в списке.
- Учётки `order-b` создаётся раньше `order-a`: без сортировки список идёт в порядке вставки, и `order-a-…` окажется после `order-b-…`.

Итого 8 сценариев (5 примеров структур и 3 сценария): 740 + 8 = 748.

### 12. Автотест команды — до переноса

`src/server/trainers/adminCli.test.ts` (Vitest), пишется и проходит на старом коде.

- Временный каталог на файл теста, `GYMMASTER_DB_PATH` в нём; запуск `execFile` / `spawn` с `process.execPath`, `['--import', <file URL scripts/register-ts.mjs>, 'src/server/trainers/adminCli.ts', …args]`, окружение без `NODE_OPTIONS` (как `sourceProcess.ts`), `cwd` — корень репозитория. Пароль — в stdin с переводом строки, после чего stdin закрывается; у вызовов без пароля stdin закрыт сразу, кроме случая занятого email.
- Случай занятого email: stdin открыт и пуст до конца процесса (`OPEN_EMPTY_STDIN`). При закрытом stdin команда без терминала сразу читает пустой пароль, и неверный порядок «пароль → проверка email → проверка пароля» дал бы тот же вывод: правильный порядок не отличался бы от неверного. С открытым stdin неверный порядок ждёт ввода; процесс убивается по своему таймауту (`PROCESS_TIMEOUT_MS` — на 5 с меньше таймаута случая), и в сравнении виден `code: null` вместо 1.
- Каждый случай сверяет `{ code, stdout, stderr }` целиком через `toEqual`. Ожидаемые значения — таблица «Вывод команды сейчас»; строки вывода заканчиваются `\n`.
- Случаи по порядку на одной БД: без аргументов; `create bad` (после него файла БД нет); `create Owner@Example.com` с паролем; `create owner@example.com` (занят; stdin открыт и пуст — проверка email раньше чтения пароля); `create x@example.com` с `short`; `revoke` (роль есть) → снята; `revoke` повторно → нет роли; `grant` → выдана; `grant` повторно → уже выдана; `grant ghost@example.com` → не найдена.
- Таймаут случая — 30 с: каждый вызов компилирует исходники загрузчиком, после переноса ещё и собирает контекст Nest.
- Скрытый ввод в терминале здесь не проверяется: у дочернего процесса нет терминала. Его проверяет прод-проверка через `script` (Стратегия проверки).

### 13. Правило `.cursor/rules/server-modules.mdc`

- Абзац образцов: guard'ы и контекст без HTTP — по `src/server/trainers/`.
- Новые пункты с примерами из `src/server/trainers/`:
  - проверка доступа к маршрутам домена — guard в папке домена (`<name>.guard.ts`): на всём контроллере — `@UseGuards` у класса (`PlatformAdminGuard`), на отдельных действиях — у метода (`AdminActionLimitGuard`). Порядок: глобальный `AuthGuard` → guard контроллера → guard метода → пайп тела. Отказ guard'а — `false` (403) или доменная ошибка (`RateLimitedError` → 429 с `Retry-After`);
  - сервисы домена вне HTTP (служебная команда, тестовая обвязка) — контекст `NestFactory.createApplicationContext` от узкого модуля (`DatabaseModule` и модуль домена) через одну функцию (`createTrainersContext`), логи Nest — только ошибки; сервис — `context.get(…)`, `exports` для этого не нужен. Контекст создаётся после того, как задан путь к БД, у команды — после миграций; закрывает его вызывающий: команда и скрипт очистки — в `finally`, процесс Cucumber — в `AfterAll`.
- Пункт «Провайдер попадает в `exports` вместе с первым потребителем в Nest…»: пример меняется на действующий — `ExerciseSeedService` в `exports` у `ExercisesModule`, его внедряет `TrainersService`; код модуля в примере — с `exports`. Абзац образцов: «модуль без `exports`» переходит от упражнений к планам (`PlansModule` без `exports`).
- Остальные пункты не меняются.

### 14. `docs/code/README.md`

- `app.module.ts`: `TrainersModule` в списке модулей.
- «Перенесённые домены»: учётки (`src/server/trainers/` — модуль, контроллер под `/api/admin/trainers`, сервис, маппер, guard'ы роли и лимита, контекст без HTTP для команд и обвязки); в строке упражнений — `exports: [ExerciseSeedService]` вместо «`exports` у модуля нет», мост стартового набора — только для dev-учёток.
- Таблица `tests/`: новый `_harness/commands/trainersContext/`; строки `productionServer` и `sourceProcess` не меняются.
- Служебные команды: `admin:*` берут сервис учёток из контекста Nest без HTTP.
- Комментарий моста `exercises.bridge.ts`: стартовый набор — только dev-учётки.

## Обходы и допущения

- Guard'ы берут лимитеры и журнал прежними функциями модулей входа, а не внедрением: вход переносится отдельной задачей (предложение, «Не входит»).
- `req.auth!` в guard'е лимита: его ставит `AuthGuard`, который срабатывает раньше; прежний код делал то же.
- Мост `insertExerciseSeed` остаётся для `devTrainers.ts`: dev-учётки создаются до старта приложения (предложение, «Не входит»).
- Выборки таблицы `trainers` без условия по `trainerId`: у неё нет этой колонки, учётки — данные платформы.

## Риски

- Строки Nest в выводе команды или зависший процесс → обвязка и прод-сценарий получают лишний вывод или ждут. Мера: `adminCli.test.ts` сверяет вывод целиком и ждёт завершения; прод-проверка команд; `scenarioAdmin.ts` вызывает `grant` в сценариях администратора полного `test:api`.
- Контекст открывает БД до миграций или при неверном email → БД без таблиц или лишний файл. Мера: случай `create bad` (файла нет); прод-проверка на пустой временной БД.
- Порядок guard'ов и пайпа сбит (лимит раньше роли, тело раньше лимита) → 429 тренеру без роли или невалидные запросы не тратят лимит. Мера: `tests/api/http-contract/admin.feature` («Роль проверяется раньше лимита», «Невалидные запросы администратора тратят лимит»).
- Лимитеры захвачены guard'ом заранее, а не взяты в `canActivate` → после `configureRateLimits` guard считает старыми лимитерами. Захват при импорте модуля guard'а ловит `tests/api/admin/admin-rate-limit.feature` на dev-сервере («Действие после истечения ограничения» ждёт 15 минут вместо 3 с). Захват в конструкторе сценарий не ловит: `src/server/dev.ts` вызывает `configureRateLimits(DEV_RATE_LIMIT_CONFIG)` раньше `createApp`, и guard получает уже лимитеры dev. Его ловит новый случай `adminActionLimit.guard.test.ts` (решение 10).
- Тело проверяется после «своей учётки» или поиска учётки → 400 с другим текстом или 404. Мера: структуры решения 11.
- Контекст Cucumber не закрыт или создаётся на каждый вызов → утечка или медленный прогон; процесс держит открытый дескриптор. Мера: прогон одного файла без `--force-exit` завершается сам; `npm run test:cleanup -- --dry-run` завершается сам.
- Внедрение не собирается (`import type` у класса, `ExerciseSeedService` не в `exports`) → сервер не стартует. Мера: любой API-сценарий; `trainers.service.test.ts` собирает `TrainersModule`; `dist/server/index.js`.
- Сборка теряет метаданные внедрения в `dist` → команда `prod:admin:*` падает. Мера: прод-проверка команд из сборки.
- Неизвестный путь под `/api/admin/trainers` теперь 404 и тренеру без роли → ожидаемое изменение; `http-contract/admin.feature` и `unauthorized.feature` проверяют только известные пути.

## Миграция и откат

Миграций данных и правок SQL нет. Откат — revert коммита изменения.

## Стратегия проверки

- API-сценарии:
  - 8 новых сценариев решения 11 в `tests/api/http-contract/admin.feature` и `tests/api/admin/admin-trainers.feature`; заполнитель `своя учётка` и разбор пути после первого пробела в `parseRoute`, две команды и пять шагов в обвязке; новых harness-блоков нет. Зелёные до переноса и после; на старом коде каждый ловит свою мутацию (задача 1.3);
  - остальной контракт закрепляют `tests/api/admin/*.feature`, `tests/api/http-contract/*.feature`, `tests/api/deploy/production-server.feature` (команда `create` до старта прод-сервера);
  - полный `npm run test:api`: 748 сценариев.
- Vitest:
  - `adminCli.test.ts` покрывает команду целиком как процесс: разбор аргументов, проверку email до открытия БД, проверку занятого email до пароля, пароль из stdin, тексты, разделение stdout и stderr, коды выхода. Нетривиально — порядок шагов и каналы вывода, а после переноса — чистый вывод при поднятом контексте Nest. Не проверяет терминальный ввод;
  - `trainers.service.test.ts` — `create` и `setPlatformAdmin` целиком, прежние случаи на сервисе из модуля: ловит ошибку внедрения и откат при сбое сида;
  - `adminActionLimit.guard.test.ts` — guard целиком: порог, отказ, независимость администраторов, журнал без пароля и новый случай — лимитеры берутся при каждом запросе (ловит захват в конструкторе, который сценарий лимита не ловит);
  - `scenarioAccountsDb.test.ts` — прежние случаи с `DatabaseService` из контекста.
- UI-тесты не нужны: наблюдаемого следствия в UI нет. Работу фронтенда админки и обвязку в e2e проверяют `tests/e2e/admin/admin.feature`, `tests/e2e/exercises/exercise-directory.feature` и `tests/e2e/exercises/exercise-deletion.feature` командой одного файла из `.agents/foreman.md`. Последний — единственный из прогоняемых с шагом `у созданного тренера нет упражнений`: он проверяет, что шаг дожидается асинхронного `deleteScenarioTrainerExercises` с БД из контекста; полный e2e не нужен (решение пользователя).
- Завершение процессов: файл `tests/api/admin/admin-trainers.feature` командой API из `.agents/foreman.md` без `--force-exit` под `timeout 600` — код 0, не 124. База — тот же прогон на старом коде (задача 1.3). `npm run test:cleanup -- --dry-run` под `timeout 60` — код 0.
- `npm run typecheck` — с задачи, где переключён весь вызывающий код, включая обвязку; раньше — `npm run typecheck:server` без ошибок в затронутых файлах. `npm run lint`, `npm test`.
- Поиски — `git grep --untracked`; переименования — `git diff -M` с папкой или обоими путями.
- Прод-сборка, временная БД в scratchpad (`GYMMASTER_DB_PATH`):
  - `prod:admin:create|grant|revoke` и отказы — вывод и коды по таблице «Вывод команды сейчас»;
  - скрытый ввод через `script -qec "stty -g; node dist/server/trainers/adminCli.js create …; echo EXIT=$?; stty -g" /dev/null`, ввод с паузами (`sleep` перед каждым паролем: обработчик снимается после первой строки, и остаток того же куска ввода теряется): совпадающие пароли — код 0, пароль в выводе не встречается; несовпадающие — `Пароли не совпадают`, код 1; `\003` — код 130; обе строки `stty -g` в каждом прогоне равны;
  - `node dist/server/index.js` на свободном порту: вход администратором, создание учётки — 201, у неё 14 упражнений, блокировка — 200, сброс пароля — 204, 31-е действие — 429 с `Retry-After`.
- Старых имён нет: `git grep --untracked -nE "trainersAdminRoutes|trainersAdminService|trainerMapper|adminActionLimit\.ts|limitAdminAction|requirePlatformAdmin"` вне `openspec/changes/archive` и папки изменения пусто.
- Отчёт: таблица методов «прежнее имя → новое» (решение 6); `файл:строка` на каждый запрос к таблице с колонкой `trainerId`: две в `trainers.service.ts` (удаление сессий), одна в `deleteScenarioTrainerExercises.ts`, подсчёт по таблицам в `scenarioAccountsDb.ts`.

## Открытые вопросы

—
