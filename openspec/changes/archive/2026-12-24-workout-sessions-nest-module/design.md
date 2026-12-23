# Дизайн

## Текущее состояние

- `src/server/routes.ts` — `apiRouter`: `authRouter`, `/workout-sessions` → `activeWorkoutSessionsRouter`, `/clients/:clientId/workout-sessions` → `workoutSessionsRouter`. `createApp.ts` ставит `apiRouter` перед контроллерами Nest; маршрутизатор с `requireAuth` отвечает 403 и на неизвестный путь внутри себя.
- `src/server/workoutSessions/workoutSessionsRoutes.ts` — `workoutSessionsRouter` (`mergeParams`, `requireAuth`), маршруты в порядке объявления: `POST /`, `GET /`, `GET /active`, `GET /latest-completed`, `GET /:sessionId`, `GET /:sessionId/previous`, `PATCH /:sessionId`, `POST /:sessionId/complete`, `DELETE /:sessionId`.
  - проверки `readClientId` / `readSessionId` → 400 «Некорректный id клиента» / «Некорректный id» недостижимы: Express не сопоставляет параметр пути с пустым сегментом;
  - порядок в маршруте: проверка тела (`validate*Input(req.body)`) или `splitTag` (`!== undefined && typeof !== 'string'` → 400 «Некорректный тег») → вызов сервиса;
  - `handleWorkoutSessionError`: `WorkoutSessionInputError` и `ValidationError` → 400 с `message`; `WorkoutSessionAlreadyInProgressError` → 409 `workout_session_already_in_progress`; `WorkoutSessionCompletedError` → 409 `workout_session_completed`; `undefined` → 404; `POST /` → 201, `complete` → 200, `DELETE` → 204 `end()`.
- `activeWorkoutSessionsRoutes.ts` — `GET /active` → `listActiveWorkoutSessions`.
- `src/server/workoutSessions/workoutSessionsService.ts` (903 строки) — функции на `getDb()` / `getSqlite()`:
  - чтения: `hasClient`, `getWorkoutSessionRow`, `getWorkoutSessionRowByStatus`, `findPreviousWorkoutSessionRow`, `listActiveWorkoutSessions`, `listCompletedWorkoutSessions` — async; `loadWorkoutSession` — sync (комментарий о синхронности), план — `getPlanById` (мост планов), значения — `readSessionSetValues`, меры — `readExerciseMeasures`;
  - `createWorkoutSession` (async): `hasClient` → `readSourcePlan` (sync, мост планов) → нет плана при `plannedWorkoutId` — `undefined` → нет плана и тега — `WorkoutSessionInputError('Укажите план тренировки или тег типа дня')` (недостижимо: валидатор требует одно из двух, а несуществующий план уже дал `undefined`) → `getWorkoutSessionRowByStatus('in_progress')` → `WorkoutSessionAlreadyInProgressError` → `.immediate()` транзакция `insertWorkoutSession` (план заново, `ensureSplitTag`, вставка тренировки, `insertSessionExercise` на каждое упражнение плана) в `try`: `isActiveSessionUniqueError` → `WorkoutSessionAlreadyInProgressError` → `false` (план удалён, пока ждали блокировку) — `undefined` → `getWorkoutSessionRow` (нет — `Error('Failed to create workout session')`) → `loadWorkoutSession`;
  - `updateWorkoutSession` (async): `getWorkoutSessionRow` (нет — `undefined`) → `completed` — `WorkoutSessionCompletedError` → `assertExercisesAvailable` (async, `WorkoutSessionInputError('Упражнение недоступно')`) → `.immediate()`: строка заново (нет — `Error('Failed to update workout session')`, `completed` — `WorkoutSessionCompletedError`) → `resolveSets` для всех упражнений (`readStoredSets`, `readExerciseMeasures`, `resolveSetValues`, `assertDoneSetFilled`; `WorkoutSessionInputError` с `INVALID_SET` / `UNPLANNED_SET_STATUS`) → удаление упражнений → `insertSessionExercise` → `update` `updatedAt` → после транзакции строка (нет — `undefined`) → `loadWorkoutSession`. Все значения проверяются до первой записи;
  - `completeWorkoutSession` (async): строка (нет — `undefined`) → при `in_progress` обычная транзакция `getSqlite().transaction(…)()`: `update` с условием `status = 'in_progress'`, `changes === 0` → выход; при `delete` `readUnmarkedExercises` до удаления подходов; удаление невыполненных подходов подзапросом id упражнений; `removeUnmarkedExercises` → строка заново (нет — `undefined`) → `loadWorkoutSession`;
  - `cancelWorkoutSession` (async): `delete` с условием `status = 'in_progress'` → `changes > 0` — `true` → строки нет — `undefined` → иначе `WorkoutSessionCompletedError`;
  - `setValueOf(measureId)` — подзапрос значения готовой меры для объёма в списке завершённых, без условия по `trainerId` (`workoutSessionsService.ts:358`); остальные 25 запросов к таблицам с `trainerId` его содержат (условие или значение вставки);
  - чистые: `toPublicWorkoutSession`, `isActiveSessionUniqueError`; типы `StoredSet`, `ResolvedSet`, `SessionContentRows`, `SessionExercisePlace`, `UnmarkedExercises`; константы `INVALID_SET`, `UNPLANNED_SET_STATUS`.
- `workoutSessionsMapper.ts` — валидаторы тела старта, правки и завершения, локальный `ValidationResult<T>` (структурно равен `ValidatorResult<T>` из `common/validatorSchema.ts`). Не объект в теле старта и правки → «Некорректное тело запроса»; завершение: `undefined` или нет поля → `keep`, не объект → «Некорректное тело запроса».
- Мосты (`git grep`): `plans.bridge.ts` (`getPlanById`), `setValues.bridge.ts` (4 функции), `splitTags.bridge.ts` (`ensureSplitTag`), `readExerciseMeasures` в `measures.bridge.ts` — вызывает только сервис тренировок. `replaceExerciseMeasures` — `exercises/exerciseSeedMeasures.ts`; `exercises.bridge.ts` — `db/devTrainers.ts`, `exercises/exerciseSeedTags.ts`.
- Сервисы Nest, которые нужны тренировкам: `SplitTagsService.ensure`, `MeasuresService.findByExercise`, `SetValuesService.resolve` / `assertDoneFilled` / `findForSessionExercises` / `addToSessionSet`, `PlansService.findOptional` — синхронные, с условием по `trainerId`. `SplitTagsModule`, `MeasuresModule`, `SetValuesModule` отдают свои сервисы; `PlansModule` — без `exports`. `DatabaseModule` — `@Global()`.
- `StandardSchemaValidationPipe` (`APP_PIPE`) вызывает схему и для отсутствующего тела или параметра запроса (`undefined`). Битый JSON отвечает 400 до маршрутов: `invalidJsonBody` в `createApp.ts`.
- Запрос drizzle на better-sqlite3 выполняется синхронно в `then` (`QueryPromise`): у двух одновременно вызванных `createWorkoutSession` обе обычные проверки идут до первой вставки, второй старт доходит до уникального индекса `uq_workout_sessions_trainer_client_active`.
- Unit-тесты: `cancelWorkoutSession.test.ts` (отмена, сверка строк в БД, отказы — `undefined` и `WorkoutSessionCompletedError`); `splitTags/splitTagsTransaction.test.ts` вызывает `createWorkoutSession` (откат тега триггером; старт с плана в написании пула). Прецедент имени: `trainersAdminService.test.ts` → `trainers.service.test.ts` при переносе учёток.
- Покрытие API-сценариями — предложение, «Входит», последний пункт.

## Ограничения

- Поведение HTTP и данных прежнее, кроме 404 вместо 403 на неизвестный путь (предложение, «Влияние»). Существующие сценарии не меняются.
- Устройство модуля и отказы — решения прораба (предложение, «Входит»); правило `.cursor/rules/server-modules.mdc`.
- Прежние: порядок чтений и проверок, транзакции и их вид, повторное чтение плана в транзакции старта, перевод нарушения уникального индекса в 409, условие на статус в `DELETE` и `UPDATE`, синхронная сборка ответа, повторное завершение без изменений.
- Условие по `trainerId` — в каждом запросе к таблице с этой колонкой, в том числе в подзапросах.
- Сервис не делится; без абстракций «на вырост» (решения прораба и пользователя).
- `npm run typecheck` — только с задачи, где переключён весь вызывающий код, включая `splitTagsTransaction.test.ts`.

## Решения

### 1. Файлы

`git mv`, затем правка на месте:

| Было                                                      | Стало                                                        |
| --------------------------------------------------------- | ------------------------------------------------------------ |
| `src/server/workoutSessions/workoutSessionsService.ts`    | `src/server/workoutSessions/workoutSessions.service.ts`      |
| `src/server/workoutSessions/workoutSessionsMapper.ts`     | `src/server/workoutSessions/workoutSessions.mapper.ts`       |
| `src/server/workoutSessions/cancelWorkoutSession.test.ts` | `src/server/workoutSessions/workoutSessions.service.test.ts` |

- Новые: `workoutSessions.module.ts`, `workoutSessions.controller.ts`, `activeWorkoutSessions.controller.ts`.
- Удаляются: `workoutSessionsRoutes.ts`, `activeWorkoutSessionsRoutes.ts`, `plans/plans.bridge.ts`, `setValues/setValues.bridge.ts`, `splitTags/splitTags.bridge.ts`.
- Тест переименовывается по прецеденту учёток: в нём и отмена, и новый случай старта (решение 8), оба — методы сервиса.
- `bruno/` не меняется.
- Итоговые имена не совпадают с шаблоном проверки старых имён (задача 5.5): `workoutSessions.service.ts`, `workoutSessions.mapper.ts` в него не попадают.
- История классов по сходству содержимого не прослеживается, как в прошлых переносах.

### 2. Модули

```ts
@Module({
  imports: [SplitTagsModule, MeasuresModule, SetValuesModule, PlansModule],
  controllers: [WorkoutSessionsController, ActiveWorkoutSessionsController],
  providers: [WorkoutSessionsService],
})
export class WorkoutSessionsModule {}
```

- `PlansModule` += `exports: [PlansService]`: первый потребитель в Nest (правило).
- `AppModule.imports` += `WorkoutSessionsModule` (после `PlansModule`).
- Без `exports`: потребителей нет.
- Зависимости в одну сторону: тренировки — конечный потребитель; ни один из четырёх модулей не импортирует тренировки.

Альтернатива: отдельный модуль для `/workout-sessions/active` — второй модуль ради одного маршрута с тем же сервисом.

### 3. Контроллеры

```ts
const splitTagQuery = { schema: validatorSchema(validateSplitTagFilterQuery) };

@Controller('clients/:clientId/workout-sessions')
export class WorkoutSessionsController {
  @Post() create(trainer, clientId, @Body({ schema: validatorSchema(validateCreateWorkoutSessionInput) }) input): Promise<WorkoutSessionResponse>
  @Get() findCompleted(trainer, clientId, @Query('splitTag', splitTagQuery) splitTag: string | undefined): Promise<CompletedWorkoutSessionsResponse>
  // До `:sessionId`: обработчики регистрируются в порядке объявления, иначе `active` и `latest-completed` считались бы id тренировки.
  @Get('active') findActive(trainer, clientId): Promise<WorkoutSessionActiveResponse>
  @Get('latest-completed') findLatestCompleted(trainer, clientId): Promise<WorkoutSessionLatestCompletedResponse>
  @Get(':sessionId') findOne(trainer, clientId, @Param('sessionId') sessionId): Promise<WorkoutSessionResponse>
  @Get(':sessionId/previous') findPrevious(trainer, clientId, sessionId): Promise<WorkoutSessionPreviousResponse>
  @Patch(':sessionId') update(trainer, clientId, sessionId, @Body({ schema: validatorSchema(validateUpdateWorkoutSessionInput) }) input): Promise<WorkoutSessionResponse>
  @Post(':sessionId/complete') @HttpCode(200) complete(trainer, clientId, sessionId, @Body({ schema: validatorSchema(validateCompleteWorkoutSessionInput) }) unmarkedSets: UnmarkedSetsChoice): Promise<WorkoutSessionResponse>
  @Delete(':sessionId') @HttpCode(204) cancel(trainer, clientId, sessionId): Promise<void>
}

@Controller('workout-sessions')
export class ActiveWorkoutSessionsController {
  @Get('active') findAllActive(@CurrentTrainer() trainer): Promise<ActiveWorkoutSessionsResponse>
}
```

- Статусы: `POST /` — 201 по умолчанию Nest; `complete` — `@HttpCode(200)` (иначе Nest ответит 201; так же `add` у тегов); `DELETE` — `@HttpCode(204)`, пустое тело.
- Тело и `splitTag` проверяются пайпом до вызова сервиса — раньше поиска клиента и тренировки, как сейчас. Без тела `@Body` получает `undefined`: валидаторы старта и правки отвечают «Некорректное тело запроса», завершения — `keep`.
- Проверки пустого id не переносятся (решение прораба).

### 4. `workoutSessions.mapper.ts`

- `ValidationResult<T>` удаляется, все функции — `ValidatorResult<T>`.
- Новый `validateSplitTagFilterQuery(value: unknown): ValidatorResult<string | undefined>`: `undefined` → `{ ok: true, value: undefined }`; строка, в том числе пустая, → она же; иначе (массив, объект) → «Некорректный тег». Логика прежняя: пустой тег сервис сводит к ключу `''` — без фильтра. Имя отличается от `validateSplitTagQuery` тегов: там параметр обязателен.
- Валидаторы тела — без изменений логики и текстов.
- Из сервиса, экспортом: `toPublicWorkoutSession`, `isActiveSessionUniqueError`; типы `StoredSet`, `ResolvedSet`, `SessionContentRows`, `SessionExercisePlace`, `UnmarkedExercises`. Логика и комментарии прежние.
- `setValueOf` в маппер не переходит: это часть запроса к БД, а не функция домена (решение 5).

### 5. `WorkoutSessionsService`

Конструктор (импорт значением): `(database: DatabaseService, splitTagsService: SplitTagsService, measuresService: MeasuresService, setValuesService: SetValuesService, plansService: PlansService)`.

Методы (прежнее имя → новое):

| Было                                                              | Стало                                                                     |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `listActiveWorkoutSessions(auth)`                                 | `findAllActive(trainer)` (async)                                          |
| `getActiveWorkoutSession(auth, clientId)`                         | `findActive(trainer, clientId)` (async)                                   |
| `getLatestCompletedWorkoutSession(auth, clientId)`                | `findLatestCompleted(trainer, clientId)` (async)                          |
| `listCompletedWorkoutSessions(auth, clientId, splitTag?)`         | `findCompleted(trainer, clientId, splitTag: string \| undefined)` (async) |
| `getWorkoutSessionById(auth, clientId, sessionId)`                | `findOne(trainer, clientId, sessionId)` (async)                           |
| `getPreviousWorkoutSession(auth, clientId, sessionId)`            | `findPrevious(trainer, clientId, sessionId)` (async)                      |
| `createWorkoutSession(auth, clientId, input)`                     | `create(trainer, clientId, input)` (async)                                |
| `updateWorkoutSession(auth, clientId, sessionId, input)`          | `update(trainer, clientId, sessionId, input)` (async)                     |
| `completeWorkoutSession(auth, clientId, sessionId, unmarkedSets)` | `complete(trainer, clientId, sessionId, unmarkedSets)` (async)            |
| `cancelWorkoutSession(auth, clientId, sessionId)`                 | `cancel(trainer, clientId, sessionId)` (async, `void`)                    |
| `hasClient`                                                       | приватный `hasClient` (async)                                             |
| `getWorkoutSessionRow`                                            | приватный `findRow` (async)                                               |
| `getWorkoutSessionRowByStatus`                                    | приватный `findRowByStatus` (async)                                       |
| `findPreviousWorkoutSessionRow`                                   | приватный `findPreviousRow` (async)                                       |
| `loadWorkoutSession`                                              | приватный `load` (sync)                                                   |
| `assertExercisesAvailable`                                        | приватный `assertExercisesAvailable` (async)                              |
| `insertSessionExercise`                                           | приватный `addExercise`                                                   |
| `readSourcePlan`                                                  | приватный `findSourcePlan`                                                |
| `insertWorkoutSession`                                            | приватный `insert` (`boolean`)                                            |
| `readStoredSets`                                                  | приватный `findStoredSets`                                                |
| `resolveSets`                                                     | приватный `resolveSets`                                                   |
| `readUnmarkedExercises`                                           | приватный `findUnmarkedExercises`                                         |
| `removeUnmarkedExercises`                                         | приватный `removeUnmarkedExercises`                                       |
| `setValueOf(measureId)`                                           | приватный `setValueOf(trainerId, measureId)`                              |

- Имена: `findOne`, `create`, `update` — по правилу; остальные — по действию (решение прораба). `GET /` — `findCompleted`, а не `findAll`: список только завершённых. `DELETE` — `cancel`, а не `remove`: удаляет только идущую, завершённую не трогает.
- Отказы:
  - каждое прежнее `return undefined` → `throw new NotFoundError()`: клиента нет (`findActive`, `findLatestCompleted`, `findCompleted`, `create`), плана нет при `plannedWorkoutId`, `insert` вернул `false`, строки нет (`findOne`, `findPrevious`, `update` до и после транзакции, `complete` до и после транзакции, `cancel`);
  - `WorkoutSessionInputError(текст)` → `ValidationError(текст)`: «Упражнение недоступно», `INVALID_SET`, `UNPLANNED_SET_STATUS` и недостижимое «Укажите план тренировки или тег типа дня» — переносится как есть (решение прораба не переносить касается только проверок id);
  - `WorkoutSessionAlreadyInProgressError` → `ConflictError('workout_session_already_in_progress')` — обе точки: обычная проверка и `catch` с `isActiveSessionUniqueError`;
  - `WorkoutSessionCompletedError` → `ConflictError('workout_session_completed')` — три точки: `update` до транзакции и в ней, `cancel`;
  - три класса ошибок удаляются; внутренние `Error('Failed to …')` остаются: это нарушение инварианта, а не отказ.
- `async` и `await` — в тех же местах, что сейчас. Это держит путь второго одновременного старта к уникальному индексу (решение 8); полностью синхронные проверки перед транзакцией его бы убрали.
- Транзакции: `create` — `this.database.sqlite.transaction(() => this.insert(…)).immediate()` в прежнем `try` / `catch`; `update` — `.immediate()`; `complete` — `this.database.sqlite.transaction(…)()`. Внутри только синхронные вызовы. Комментарии о блокировке, повторном чтении плана и повторном завершении сохраняются.
- Внедрённые сервисы вместо мостов: `this.plansService.findOptional(trainer, clientId, planId)?.plan` (в `findSourcePlan` и `load`), `this.splitTagsService.ensure`, `this.measuresService.findByExercise`, `this.setValuesService.resolve` / `assertDoneFilled` / `findForSessionExercises` / `addToSessionSet`.
- `setValueOf(trainerId, measureId)` += `and ${sessionSetValues.trainerId} = ${trainerId}` в подзапросе; вызовы в `findCompleted` передают `trainer.trainerId`. Результат для данных одного тренера прежний.
- Условие по `trainerId` — 26 запросов (25 прежних и подзапрос `setValueOf`): клиент; строка по id; строка по статусу; прошлая аналогичная; три чтения `load`; два чтения `assertExercisesAvailable`; список идущих (условие соединения и выборки); список завершённых (два соединения и выборка); подзапрос `setValueOf`; две вставки `addExercise`; вставка тренировки; `findStoredSets`; три запроса транзакции `update`; `findUnmarkedExercises`; удаление и правка `removeUnmarkedExercises`; правка, подзапрос id и удаление подходов в `complete`; удаление в `cancel`.
- Константы `INVALID_SET`, `UNPLANNED_SET_STATUS` остаются в сервисе: `INVALID_SET` повторяет одноимённую константу маппера, но объединение — улучшение, не перенос (строкой в отчёт).

Альтернативы:

- деление сервиса (чтения, запись, завершение) — отложено будущему рефакторингу (решение прораба);
- `findAll` / `remove` для списка завершённых и отмены — имена обещают больше, чем делают методы;
- синхронные `create` / `update` без `await` до транзакции — переделка логики при переносе, и второй одновременный старт перестанет доходить до индекса.

### 6. Мосты и вызывающий код

- Удаляются целиком: `plans.bridge.ts`, `setValues.bridge.ts`, `splitTags.bridge.ts`.
- `measures.bridge.ts`: удаляется `readExerciseMeasures` и неиспользуемый импорт `Measure`; в комментарии — только миграции (без тренировок и старых маршрутов). `createMeasuresService` и `replaceExerciseMeasures` прежние.
- `exercises.bridge.ts` не меняется.
- `routes.ts`: удаляются импорты и `apiRouter.use` обоих маршрутизаторов тренировок; остаётся `apiRouter.use(authRouter)`.

### 7. Unit-тесты

`workoutSessions.service.test.ts` (бывший `cancelWorkoutSession.test.ts`):

- сервис — `Test.createTestingModule({ imports: [DatabaseModule, WorkoutSessionsModule] })`, `moduleRef.get(WorkoutSessionsService)`; поля `DbApi.cancel` / `create` — стрелки на методы сервиса; `completedError` уходит;
- отказы: «не удаляет завершённую» — `rejects` `ConflictError` с `error: 'workout_session_completed'`; «не находит …» (три случая) — `rejects` `NotFoundError`; успех — `resolves.toBeUndefined()`;
- `describe` — по новым именам методов (`cancel`, `create`); тексты `it`, данные и сверка строк прежние.

`splitTagsTransaction.test.ts`:

- `imports: [DatabaseModule, PlansModule, WorkoutSessionsModule]`; `createWorkoutSession` — стрелка на `WorkoutSessionsService.create`, тип поля — `WorkoutSessionsService['create']`; `typeof import('…/workoutSessionsService.ts')` уходит;
- проверки и случаи прежние. Защитный `started?.` остаётся, если его не отвергают `typecheck` или `lint`.

Модуль целиком вместо списка провайдеров: тесты собирают те же зависимости, что сервер, и ловят ошибку внедрения.

### 8. Сценарии на непокрытые случаи — до переноса

Пишутся и прогоняются на старом коде, остаются зелёными после переноса. Новых шагов и harness-блоков нет: всё — готовыми шагами. Клиент и тренировка — `00000000-0000-0000-0000-000000000000` (далее `<нет>`).

`tests/api/http-contract/error-responses.feature`, после сценариев планов (7 сценариев):

- `Структура сценария: Запрос тренировки без тела: <метод> <путь>` — `POST /api/clients/<нет>/workout-sessions`, `PATCH /api/clients/<нет>/workout-sessions/<нет>` → 400 `{"error":"Некорректное тело запроса"}`;
- `Структура сценария: Тело тренировки проверяется раньше поиска клиента и тренировки: <метод> <путь>` — сырое тело и колонка `ошибка`: `POST …/workout-sessions` `{}` → «Укажите план тренировки или тег типа дня»; `PATCH …/workout-sessions/<нет>` `{}` → «Поле exercises должно быть массивом»; `POST …/workout-sessions/<нет>/complete` `{"unmarkedSets":"remove"}` → «Некорректный выбор для неотмеченных подходов»;
- `Сценарий: Параметр splitTag проверяется раньше поиска клиента` — `GET /api/clients/<нет>/workout-sessions?splitTag=a&splitTag=b` → 400 `{"error":"Некорректный тег"}`;
- `Сценарий: Недоступное упражнение у отсутствующей тренировки` — `PATCH /api/clients/<нет>/workout-sessions/<нет>` с `'{"exercises":[{"exerciseId":"00000000-0000-0000-0000-000000000000","sets":[]}]}'` → 404 `{"error":"not_found"}`.

`tests/api/workout-sessions/workout-sessions.feature` (3 сценария, Предыстория — клиент и план):

- после «Создание тренировки с чужим планом запрещено»: `Сценарий: Старт с несуществующим планом при идущей тренировке` — `Допустим создана тренировка через API`; `Когда я начинаю тренировку через API с телом JSON:` `{ "plannedWorkoutId": "00000000-0000-0000-0000-000000000000" }` → `То API возвращает ошибку 404`, `И API возвращает ошибку 404 с текстом "not_found"`;
- после «Завершённую тренировку нельзя обновить»:
  - `Сценарий: Недоступное упражнение в завершённой тренировке` — `Допустим создана тренировка через API`; `Когда я завершаю тренировку через API`, `И я обновляю тренировку через API с телом JSON:` `{ "exercises": [{ "exerciseId": "<invalidExerciseId>", "sets": [] }] }` → 409 с текстом `workout_session_completed`;
  - `Сценарий: Отказ значений второго упражнения не меняет тренировку` — `Допустим создана тренировка через API`; `Когда я обновляю тренировку через API с телом JSON:` первое упражнение `<firstExerciseId>` с подходом `weight 80, reps 8` (отличается от плана 80.5 × 8), второе `<secondExerciseId>` с подходом `weight 50, reps 0` → `То API возвращает ошибку 400 с текстом "Значение меры «Повторы» должно быть положительным целым числом"`, `И подходы тренировки через API не изменились`, `И тренировка через API в процессе`.

Unit, `cancelWorkoutSession.test.ts` (до переименования), новый `describe('createWorkoutSession')`:

- `it('второй одновременный старт клиента отклонён уникальным индексом и не оставляет свой тег в пуле')`: свой тренер и клиент без тренировки; `Promise.allSettled([create(auth, clientId, { splitTag: 'ноги' }), create(auth, clientId, { splitTag: 'кардио' })])`; ровно один `fulfilled` и один `rejected` с отказом «тренировка уже идёт» (сейчас — `WorkoutSessionAlreadyInProgressError`, после переноса — `ConflictError` с `error: 'workout_session_already_in_progress'`); у клиента одна строка `in_progress` с тегом успешного старта; пул тегов клиента — только тег успешного старта;
- `DbApi` += `create`, `alreadyInProgressError` (до переноса), `insertClient(auth)`, `poolTags(clientId)`, `activeSessions(clientId)` — прямые выборки `getDb()`, как `countRows`.
- Путь подтверждается мутациями (задача 1.3): без перевода нарушения индекса в отказ второй старт получает `SqliteError`; `ensureSplitTag` до транзакции — второй тег остаётся в пуле. Обе мутации падают, только если второй старт прошёл обычную проверку.
- Отказ старта после записи тега подменой БД уже закреплён: `splitTagsTransaction.test.ts`, «отказ записи тренировки откатывает добавление тега в пул».

Итого 10 API-сценариев: 748 + 10 = 758.

### 9. Правило `.cursor/rules/server-modules.mdc`

- Абзац образцов: мост — по `src/server/exercises/exercises.bridge.ts` и `src/server/measures/measures.bridge.ts` вместо `splitTags` и `setValues`; добавляется «модуль с двумя контроллерами и перевод нарушения уникального индекса в конфликт — по `src/server/workoutSessions/`». Модуль без `exports` — по `src/server/exerciseHistory/`: `PlansModule` теперь отдаёт `PlansService`; у планов остаются чтение, для которого отсутствие записи — не отказ, и значение по умолчанию у параметра запроса. Пример «экспорт вместе с первым потребителем» не дополняется планами: одного примера достаточно (решение прораба).
- «Область применения»: вместо «Старые домены в `apiRouter` … пока устроены по-прежнему» — в `apiRouter` остался только вход, он устроен по-прежнему до своего переноса.
- Пункт о `findOptional`: убирается «Мост отдаёт метод с `undefined`, ошибки не перехватывает»; пример про тренировки остаётся верным — теперь они внедряют `PlansService`.
- Пункт о мосте: потребитель — код вне контейнера Nest (миграции, создание dev-учёток до старта приложения), а не домены на старых маршрутах; пример `ensureSplitTag` заменяется на `replaceExerciseTags` из `exercises.bridge.ts`.
- Пункт о мосте с зависимостями: «мост значений подходов создаёт `MeasuresService` сам» → «мост упражнений создаёт `MeasuresService` сам, а не берёт его из `measures.bridge.ts`»; пример `createMeasuresService` / `replaceExerciseMeasures` остаётся (код не меняется).
- Новое, чего в правиле нет:
  - домен с двумя префиксами путей — один модуль и сервис, по контроллеру на префикс (`workoutSessions.controller.ts`, `activeWorkoutSessions.controller.ts`);
  - нарушение ограничения БД, которое означает конфликт, переводится в `ConflictError` в `catch` вокруг транзакции; распознаёт его чистая функция маппера (`isActiveSessionUniqueError`).
- Остальное (экспорт с первым потребителем, порядок маршрутов, `@HttpCode`, параметр запроса со схемой, транзакции) в правиле уже есть — не дублируется.

### 10. `docs/code/README.md`

- `app.module.ts`: `WorkoutSessionsModule` в списке модулей.
- «Перенесённые домены»: тренировки (`src/server/workoutSessions/` — модуль, два контроллера, сервис, маппер с валидаторами тела и `splitTag`; зависит от тегов, мер, значений подходов и планов); `PlansModule` отдаёт `PlansService`; из строк тегов и планов уходят мосты для тренировок; строка «Тренировки на старых маршрутах и миграции вызывают … через мосты» → миграции и dev-учётки через `measures.bridge.ts` (`replaceExerciseMeasures`) и `exercises.bridge.ts`.
- «Старые маршруты `apiRouter`»: в `apiRouter` остался только вход, `requireAuth` стоит на его отдельных маршрутах, остальные пути под `/api` уходят к контроллерам Nest (решение прораба). Фраза «Маршрутизатор с `requireAuth` отвечает 403 и на неизвестный путь внутри себя — до переноса домена» удаляется: такого маршрутизатора больше нет.

## Обходы и допущения

- Недостижимая проверка «Укажите план тренировки или тег типа дня» в `create` переносится с `ValidationError`: решение прораба не переносить касается только проверок id, улучшение логики вне объёма.
- `async` до транзакции в `create` и `update` сохраняется ради переноса как есть; на нём держится путь второго одновременного старта к индексу.
- `setValueOf` остаётся в сервисе: фрагмент SQL одного запроса, не функция домена.
- Внутренние `Error('Failed to …')` остаются 500: нарушение инварианта, не отказ.
- Мосты `replaceExerciseMeasures` и `exercises.bridge.ts` остаются: миграции и dev-учётки вне контейнера (предложение, «Не входит»).
- Мутация сценария «Отказ значений второго упражнения…» двойная: защит две (все значения проверяются до записи, и запись в транзакции), каждая одна держит сценарий.

## Риски

- `complete` отвечает 201 (умолчание Nest для `POST`) → `success-status.feature`, задача 5.4.
- `:sessionId` объявлен раньше `active` / `latest-completed` → 404 на них → «Активная тренировка возвращает созданную сессию», «Последняя завершённая…», `success-status.feature`.
- `PlansService` не в `exports`, `import type` у внедряемого класса → приложение не стартует или сборка теряет метаданные → любой API-сценарий; unit-тесты собирают `WorkoutSessionsModule`; сервер из сборки (5.4).
- Потерян перевод нарушения индекса или транзакция старта → новый unit-тест, `splitTagsTransaction.test.ts`, задача 3.4.
- Синхронные проверки до транзакции → unit-тест зелёный, но индекс не проверяет → мутации повторяются после переноса (3.4).
- Порядок 404 / 409 / 400 сбит → сценарии решения 8.
- `splitTag` массивом уходит в сервис или пустой тег отклоняется → «Тег передан несколько раз», «Пустой тег не фильтрует», «Параметр splitTag проверяется раньше поиска клиента».
- Завершение без тела отклоняется или идёт как `delete` → «Завершённая тренировка без невыполненных подходов», «Завершение возвращает статус…».
- Код на Nest импортирует удалённый мост → `typecheck`; задача 5.5.
- Неизвестный путь под тренировками без входа уже не 403 → ожидаемое изменение; `unauthorized.feature` проверяет только известные пути.

## Миграция и откат

Миграций данных и правок SQL нет. Откат — revert коммита изменения.

## Стратегия проверки

- API-сценарии:
  - 10 новых сценариев решения 8 в `tests/api/http-contract/error-responses.feature` и `tests/api/workout-sessions/workout-sessions.feature`; новых шагов и harness-блоков нет. Зелёные до переноса и после; на старом коде каждый ловит свою мутацию (задача 1.2);
  - остальной контракт: `tests/api/workout-sessions/*.feature`, `tests/api/set-values/set-values.feature`, `tests/api/split-tags/split-tags.feature`, `tests/api/plans/plans.feature`, `tests/api/exercise-history/exercise-history.feature`, `tests/api/http-contract/*.feature`;
  - полный `npm run test:api`: 758 сценариев.
- Vitest:
  - `workoutSessions.service.test.ts` — `cancel` целиком (условие на статус в `DELETE`, отказы, каскад строк) и одновременный `create`: путь через уникальный индекс и откат тега при нём — гонку не воспроизвести HTTP-сценарием; ловит ошибку внедрения в `WorkoutSessionsModule`;
  - `splitTagsTransaction.test.ts` — прежние случаи; ловит потерю отката тега при отказе записи тренировки.
- UI-тесты не нужны: наблюдаемого следствия в UI нет. Полный `npm run test:e2e` — 788 сценариев (решение пользователя: у этой задачи нужен); упавший сценарий перезапускается отдельно и разбирается.
- `npm run typecheck` — с задачи 3.2; раньше — `npm run typecheck:server` без ошибок в затронутых файлах. `npm run lint`, `npm test`.
- Откат транзакций (задача 3.4): без транзакции у `create` (функция тела вызвана сама) падают новый unit-тест (тег второго старта в пуле) и «отказ записи тренировки…»; мутации пути индекса повторяются на новом сервисе.
- Прод-сборка: `npm run build`, `node dist/server/index.js` на временной БД — сценарий задачи 5.4; в логе нет ошибок внедрения.
- Мостов без потребителей нет (задача 3.1); старых имён нет, модули-зависимости не импортируют тренировки (задача 5.5).
- Отчёт: 26 запросов `workoutSessions.service.ts` с `trainerId` — `файл:строка`; таблица методов решения 5; что добавлено к условиям (`setValueOf`).

## Открытые вопросы

—
