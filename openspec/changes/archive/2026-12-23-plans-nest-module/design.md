# Дизайн

## Текущее состояние

- `src/server/plans/plansRoutes.ts` — `plansRouter` (`mergeParams`, `requireAuth`), смонтирован в `src/server/routes.ts` под `/clients/:clientId/plans`. Маршруты: `GET /`, `POST /`, `GET /:planId`, `PATCH /:planId`, `DELETE /:planId`.
  - проверки `readClientId` / `readPlanId` → 400 «Некорректный id клиента» / «Некорректный id» недостижимы: Express не сопоставляет параметр пути с пустым сегментом;
  - порядок в каждом маршруте: проверка `period` или тела → вызов сервиса; разбирает `undefined` → 404, `false` у удаления → 404, `PlanInputError` и `ValidationError` → 400 с `error.message`, `POST` → 201, `DELETE` → 204.
- `src/server/plans/plansService.ts` — функции на `getDb()` / `getSqlite()`:
  - `listPlans` (async): `hasClient` (async) → `listUpcomingPlanRows` или `listPastPlanRows` (async; в прошедших — `notExists` по `workoutSessions` с условием по `trainerId`) → `loadPlan` на каждую строку;
  - `getPlanById` (sync): `getPlanRow` → `loadPlan`; `undefined`, если строки нет. Вызывают маршрут чтения, `updatePlan` и тренировки: `workoutSessionsService.ts:250` (чтение тренировки) и `:505` (`readSourcePlan` при старте, внутри транзакции старта);
  - `createPlan` (async): `hasClient` → `assertExercisesAvailable` (async) → `.immediate()`: `ensureSplitTag` → вставка плана → `insertPlannedExercises` → после транзакции `getPlanRow` (нет — `Error('Failed to create plan')`) → `loadPlan`;
  - `updatePlan` (async): `getPlanRow` (нет — `undefined`) → при `exercises` повторно `getPlanById` (нет — `undefined`) и `assertExercisesAvailable` с упражнениями плана → `.immediate()`: при `splitTag` `ensureSplitTag` → `update` плана → при `exercises` удаление упражнений плана и `insertPlannedExercises` → после транзакции `getPlanRow` (нет — `undefined`) → `loadPlan`;
  - `deletePlan` (sync): `delete` → `changes > 0`;
  - `insertPlannedExercises`: меры — `readExerciseMeasures` один раз; на каждый подход вставка `plannedSets`, затем `resolveSetValues` и `insertPlannedSetValues`. Отказ значений подхода (`ValidationError` из `SetValuesService.resolve`) случается после вставки плана, упражнения и подхода — его держит только откат транзакции;
  - `assertExercisesAvailable` → `PlanInputError('Упражнение недоступно')`;
  - приватные чистые `formatLocalDate`, `toPublicPlan`, тип `PlanContentRows`;
  - мосты: `ensureSplitTag` (`splitTags.bridge.ts`), `readExerciseMeasures` (`measures.bridge.ts`), `readPlannedSetValues`, `insertPlannedSetValues`, `resolveSetValues` (`setValues.bridge.ts`).
- `src/server/plans/plansMapper.ts` — валидаторы тела создания и правки и `validateListPlansQuery(query: object)` (нет `period` → `upcoming`; не `upcoming` и не `past` → «Некорректный период»), локальный `ValidationResult<T>` — структурно равен `ValidatorResult<T>` из `common/validatorSchema.ts`. Не объект в теле → «Некорректное тело запроса».
- Вызовы мостов после переноса (`git grep`): `ensureSplitTag`, `readExerciseMeasures`, `resolveSetValues`, `assertDoneSetFilled`, `readSessionSetValues`, `insertSessionSetValues` — тренировки; `replaceExerciseMeasures` — `exerciseSeedMeasures.ts`; `readPlannedSetValues`, `insertPlannedSetValues` — только планы.
- `SplitTagsModule` без `exports`; `SplitTagsService.ensure(trainerId, clientId, tag, now)` синхронный. `MeasuresService.findByExercise`, `SetValuesService.resolve`, `findForPlannedExercises`, `addToPlannedSet` — синхронные, с условием по `trainerId`.
- `DatabaseModule` — `@Global()`: модулю планов его импортировать не нужно.
- `StandardSchemaValidationPipe` (`APP_PIPE`) вызывает схему и для отсутствующего параметра запроса (значение `undefined`) и передаёт в обработчик `result.value` (`node_modules/@nestjs/common/pipes/standard-schema-validation.pipe.js`, `transform`).
- `src/server/splitTags/splitTagsTransaction.test.ts` вызывает `createPlan` и `updatePlan` из `plansService.ts` и `createWorkoutSession` из тренировок; проверяет откат добавления тега в пул при отказе записи плана триггером.
- `createApp.ts`: `apiRouter` Express стоит перед контроллерами Nest; маршрутизатор с `requireAuth` отвечает 403 и на неизвестный путь внутри себя.
- Покрытие API-сценариями — предложение, «Входит», последний пункт.

## Ограничения

- Поведение HTTP и данных прежнее, кроме 404 вместо 403 на неизвестный путь без входа (предложение, «Влияние»). Существующие сценарии не меняются.
- Устройство модуля — решения прораба (предложение, «Входит»); правило `.cursor/rules/server-modules.mdc`.
- Условие по `trainerId` — в каждом запросе к таблице с этой колонкой, в том числе в подзапросах (решение пользователя).
- Границы транзакций, порядок чтений и записей, `.immediate()` у создания и правки прежние.
- В `workoutSessions/` меняется только импорт.
- Без абстракций «на вырост» (решение пользователя).

## Решения

### 1. Файлы

`git mv`, затем правка на месте:

| Было                               | Стало                               |
| ---------------------------------- | ----------------------------------- |
| `src/server/plans/plansService.ts` | `src/server/plans/plans.service.ts` |
| `src/server/plans/plansMapper.ts`  | `src/server/plans/plans.mapper.ts`  |

- Новые: `plans/plans.module.ts`, `plans/plans.controller.ts`, `plans/plans.bridge.ts`.
- Удаляется: `plans/plansRoutes.ts`.
- `bruno/` не меняется.
- Итоговые имена не совпадают с шаблоном проверки старых имён (`plansRoutes|plansService\.ts|plansMapper|PlanInputError`): `plans.service.ts`, `plans.mapper.ts`, поле `plansService` без `.ts` в него не попадают.
- История классов по сходству содержимого не прослеживается, как в прошлых переносах.

### 2. Модуль

```ts
@Module({
  imports: [SplitTagsModule, MeasuresModule, SetValuesModule],
  controllers: [PlansController],
  providers: [PlansService],
})
export class PlansModule {}
```

- `SplitTagsModule` += `exports: [SplitTagsService]`: первый потребитель в Nest (правило).
- `AppModule.imports` += `PlansModule`.
- У `PlansModule` нет `exports`: тренировки вне Nest и получают план через мост.
- Зависимости в одну сторону: `plans → splitTags, measures, setValues`; эти модули не импортируют планы.

Альтернатива: `PlansService` в `exports` заранее — потребителя в Nest нет, подготовка «на вырост».

### 3. Контроллер

```ts
const periodQuery = { schema: validatorSchema(validatePeriodQuery) };

@Controller('clients/:clientId/plans')
export class PlansController {
  constructor(private readonly plansService: PlansService) {}

  @Get() findAll(@CurrentTrainer() trainer, @Param('clientId') clientId, @Query('period', periodQuery) period: PlansListPeriod): Promise<PlansListResponse>
  @Post() create(trainer, clientId, @Body({ schema: validatorSchema(validateCreatePlanInput) }) input: ValidatedCreatePlanInput): Promise<PlanResponse>
  @Get(':planId') findOne(trainer, clientId, @Param('planId') planId): PlanResponse
  @Patch(':planId') update(trainer, clientId, planId, @Body({ schema: validatorSchema(validateUpdatePlanInput) }) input: ValidatedUpdatePlanInput): Promise<PlanResponse>
  @Delete(':planId') @HttpCode(204) remove(trainer, clientId, planId): void
}
```

- Статусы: `POST` — 201 по умолчанию Nest, `DELETE` — `@HttpCode(204)`, как сейчас.
- Тело и `period` проверяются пайпом до вызова сервиса — раньше поиска клиента и плана, как сейчас. Без тела `@Body` получает `undefined`, валидатор отвечает «Некорректное тело запроса».
- Статичных путей рядом с `:planId` нет: порядок методов на маршруты не влияет.
- Проверки пустого id не переносятся (решение прораба).

Альтернативы для `period`:

- `@Query() query` и прежний `validateListPlansQuery(query)` — схема на весь объект запроса, а правило проверяет параметр по имени, как `tag` и `includeArchived`;
- `DefaultValuePipe` и `ParseEnumPipe` — два пайпа и свой `exceptionFactory` ради текста «Некорректный период» вместо принятой правилом схемы.

### 4. `plans.mapper.ts`

- `ValidationResult<T>` удаляется, все функции — `ValidatorResult<T>` из `../common/validatorSchema.ts`.
- `validateListPlansQuery(query: object)` → `validatePeriodQuery(value: unknown): ValidatorResult<PlansListPeriod>`: `undefined` → `{ ok: true, value: 'upcoming' }`; `'upcoming'` или `'past'` → это значение; иначе (пустая строка, другая строка, массив, объект) → «Некорректный период». Логика прежняя: раньше значение тоже бралось как есть из `req.query.period`.
- Валидаторы тела и разбор полей — без изменений логики и текстов.
- Добавляются из сервиса, экспортом: чистые `formatLocalDate`, `toPublicPlan`, тип `PlanContentRows` (правило: чистые функции домена в маппере). Логика и комментарии прежние.

### 5. `PlansService`

Конструктор (внедряемые классы — импорт значением): `PlansService(database: DatabaseService, splitTagsService: SplitTagsService, measuresService: MeasuresService, setValuesService: SetValuesService)`.

Методы (прежнее имя → новое):

| Было                                                   | Стало                                                                         |
| ------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `listPlans(auth, clientId, period)`                    | `findAll(trainer, clientId, period)` (async)                                  |
| `getPlanById(auth, clientId, planId)` — для маршрута   | `findOne(trainer, clientId, planId)` (sync, `NotFoundError`)                  |
| `getPlanById(auth, clientId, planId)` — для тренировок | `findOptional(trainer, clientId, planId)` (sync, `PlanResponse \| undefined`) |
| `createPlan(auth, clientId, input)`                    | `create(trainer, clientId, input)` (async)                                    |
| `updatePlan(auth, clientId, planId, input)`            | `update(trainer, clientId, planId, input)` (async)                            |
| `deletePlan(auth, clientId, planId)`                   | `remove(trainer, clientId, planId)` (sync, `void`)                            |
| `hasClient(auth, clientId)`                            | приватный `hasClient(trainer, clientId)` (async)                              |
| `getPlanRow(auth, clientId, planId)`                   | приватный `findRow(trainer, clientId, planId)`                                |
| `loadPlan(auth, planRow)`                              | приватный `load(trainer, planRow)`                                            |
| `assertExercisesAvailable(auth, inputs, existingIds)`  | приватный `assertExercisesAvailable(trainer, inputs, existingIds)` (async)    |
| `listUpcomingPlanRows(auth, clientId)`                 | приватный `findUpcomingRows(trainer, clientId)` (async)                       |
| `listPastPlanRows(auth, clientId)`                     | приватный `findPastRows(trainer, clientId)` (async)                           |
| `insertPlannedExercises(auth, planId, inputs, now)`    | приватный `addExercises(trainer, planId, inputs, now)`                        |

- `findOptional` — прежний `getPlanById`: отсутствие плана — обычный случай для тренировок (решение прораба). `findOne` вызывает его и бросает `NotFoundError` на `undefined`. Имя — действие вне набора правила, по смыслу: найти, если есть.
- Отказы:
  - `findAll`, `create` — клиента нет → `throw new NotFoundError()`;
  - `update` — строки плана нет; при `exercises` повторное `this.findOptional` вернуло `undefined`; после транзакции строки нет → `NotFoundError`. Три проверки и их места прежние: логика переносится без переделки (решение прораба);
  - `remove` — `changes === 0` → `NotFoundError`;
  - `assertExercisesAvailable` → `throw new ValidationError('Упражнение недоступно')`; `PlanInputError` удаляется;
  - отказ значений подхода — `ValidationError` из `this.setValuesService.resolve`, как сейчас.
- `async` и `await` — в тех же местах, что сейчас (`hasClient`, `assertExercisesAvailable`, выборки списка): логика переносится как есть. Другого запроса между проверкой и транзакцией они не пропускают: запрос drizzle на better-sqlite3 выполняется синхронно и разрешается сразу (`QueryPromise.then` → `execute()`, `node_modules/drizzle-orm/sqlite-core/query-builders/select.js`), продолжение идёт микрозадачей, а новый HTTP-запрос — следующей макрозадачей. В `update` без `exercises` до транзакции `await` нет вовсе.
- Транзакции: `this.database.sqlite.transaction(…).immediate()` у `create` и `update`, комментарий о блокировке сохраняется. Внутри только синхронные вызовы: `this.splitTagsService.ensure`, вставки и правки через `this.database.db`, `this.addExercises` (`this.measuresService.findByExercise`, `this.setValuesService.resolve`, `this.setValuesService.addToPlannedSet`).
- `load` — `this.setValuesService.findForPlannedExercises`, `this.measuresService.findByExercise`; комментарий о синхронности сохраняется.
- Публичные методы принимают `trainer: AuthContext`, как клиенты и упражнения.
- Условие по `trainerId` уже есть в каждом запросе; ожидаемые 15 строк в `plans.service.ts`: клиент; строка плана; упражнения плана, подходы, упражнения каталога в `load`; упражнения в `assertExercisesAvailable`; предстоящие; прошедшие и подзапрос по `workoutSessions`; вставки упражнения и подхода в `addExercises`; вставка плана в `create`; правка плана и удаление его упражнений в `update`; удаление в `remove`. Порядок запросов, комментарии и логика прежние.

Альтернативы:

- один `findOne` с `undefined` и `if` в контроллере — против правила «отказ — доменная ошибка» (решение прораба);
- `findOne` бросает, а мост ловит `NotFoundError` — исключение как штатная ветка в каждом чтении тренировки, мост с логикой против правила;
- полностью синхронные `create` и `update` — внутри процесса поведение то же, но это переделка логики при переносе (решение прораба: переносить как есть).

### 6. Мост и вызывающий код

```ts
// plans.bridge.ts
function createPlansService(): PlansService {
  const database = new DatabaseService();
  const measuresService = new MeasuresService(database, new MeasureUsageService(database));
  return new PlansService(database, new SplitTagsService(database), measuresService, new SetValuesService(database, measuresService));
}

export function getPlanById(auth: AuthContext, clientId: string, planId: string): PlanResponse | undefined {
  return createPlansService().findOptional(auth, clientId, planId);
}
```

- Прежние имя и сигнатура; сервис создаётся при вызове; другой мост не импортируется; комментарий о временности, как у `splitTags.bridge.ts`: вызывают тренировки на старых маршрутах, в том числе внутри транзакции старта.
- `workoutSessionsService.ts`: импорт `getPlanById` из `../plans/plans.bridge.ts`, другие строки не меняются.
- Мосты других доменов:
  - `setValues.bridge.ts`: удаляются `readPlannedSetValues`, `insertPlannedSetValues`; комментарий — без планов;
  - `measures.bridge.ts`, `splitTags.bridge.ts`: функции остаются (тренировки, миграции); из комментариев уходят планы.
- `routes.ts`: удаляются импорт `plansRouter` и `apiRouter.use('/clients/:clientId/plans', …)`.

### 7. Unit-тест `splitTagsTransaction.test.ts`

Меняется только способ создания зависимостей (решение прораба):

- тип `PlansService` — класс из `../plans/plans.service.ts`; поля `DbApi.createPlan` / `updatePlan` — `PlansService['create']` / `PlansService['update']`, имена полей прежние;
- `Test.createTestingModule({ imports: [DatabaseModule, PlansModule] })`; `PlansService` и `SplitTagsService` — из `moduleRef.get`; `createPlan` / `updatePlan` — стрелки на методы сервиса, как `ensureSplitTag`;
- проверки и случаи прежние. Защитный `if (created === undefined)` удаляется, только если его отвергают `typecheck` или `lint`: `create` больше не возвращает `undefined`.

Модуль целиком вместо списка провайдеров: тест собирает те же зависимости, что сервер, и ловит ошибку внедрения в модуле планов.

### 8. Сценарии на непокрытые случаи — до переноса

Пишутся и прогоняются на старом коде, остаются зелёными после переноса.

- `tests/api/http-contract/error-responses.feature`, после сценариев тегов, готовыми шагами; клиент и план — `00000000-0000-0000-0000-000000000000` (далее `<нет>`):
  - `Структура сценария: Запрос плана без тела: <метод> <путь>` — `POST /api/clients/<нет>/plans`, `PATCH /api/clients/<нет>/plans/<нет>` → 400 `{"error":"Некорректное тело запроса"}`;
  - `Структура сценария: Тело плана проверяется раньше поиска клиента и плана: <метод> <путь>` — сырое тело `"{}"`: `POST …/plans` → 400 `{"error":"Поле plannedDate обязательно"}`, `PATCH …/plans/<нет>` → 400 `{"error":"Нет полей для обновления"}` (колонка `ошибка` в примерах; шаг `И тело ответа ровно '{"error":"<ошибка>"}'`);
  - `Сценарий: Параметр period проверяется раньше поиска клиента` — `GET /api/clients/<нет>/plans?period=all` → 400 `{"error":"Некорректный период"}`;
  - `Структура сценария: Недоступное упражнение у отсутствующего клиента или плана: <метод> <путь>` — `POST …/plans` с `'{"plannedDate":"2099-12-31","splitTag":"ноги","exercises":[{"exerciseId":"00000000-0000-0000-0000-000000000000","sets":[]}]}'`, `PATCH …/plans/<нет>` с `'{"exercises":[{"exerciseId":"00000000-0000-0000-0000-000000000000","sets":[]}]}'` → 404 `{"error":"not_found"}`.
- `tests/api/plans/plans.feature`:
  - после «Неизвестный период -> 400»: `Сценарий: Пустой период -> 400` — `Когда я запрашиваю список планов через API с периодом ""` → `То API возвращает ошибку 400 с текстом "Некорректный период"`;
  - после «Создание плана с архивным упражнением запрещено»:
    - `Сценарий: Отказ значений подхода при создании не оставляет плана и нового тега` — `Когда я создаю план через API с телом JSON:` `{ "plannedDate": "2099-12-31", "splitTag": "кардио", "exercises": [{ "exerciseId": "<exerciseId>", "sets": [{ "values": [{ "measureId": "reps", "value": 0 }] }] }] }` → `То API возвращает ошибку 400 с текстом "Значение меры «Повторы» должно быть положительным целым числом"`, `И у клиента через API нет предстоящих планов`, `И пул тегов клиента не содержит тег "кардио"`;
    - `Сценарий: Отказ значений подхода при правке не меняет план и пул тегов` — `Допустим создан план на дату "2099-12-31" с тегом "ноги"`; `Когда я обновляю созданный план через API с телом JSON:` `{ "plannedDate": "2099-11-30", "splitTag": "кардио", "exercises": [{ "exerciseId": "<exerciseId>", "sets": [{ "values": [{ "measureId": "reps", "value": 0 }] }] }] }` → та же ошибка 400, `И созданный план через API не изменился`, `И пул тегов клиента содержит только теги "ноги"`.
- Новые шаги в `tests/_harness/apiSteps/plans.steps.ts`:
  - `Then('у клиента через API нет предстоящих планов')` — `listPlans(requireClient.call(this))` из `commands/plans/plans.ts` равен `[]`;
  - `Then('созданный план через API не изменился')` — `getPlan(clientId, planId)` равен `this.plan` из шага создания (шаг правки при отказе `this.plan` не трогает).
- Шаги пула тегов — готовые из `splitTags.steps.ts` (`this.client` задаёт «существует клиент для плана»).
- Отказ значений подхода в обоих сценариях — из `resolve` внутри транзакции, после первых записей: сценарии ловят отсутствие отката. Тег «кардио» новый для пула, поэтому видно, попал ли он туда.

Итого 10 сценариев: 730 + 10 = 740.

### 9. Правило `.cursor/rules/server-modules.mdc`

Дополняется только новым, с примерами из `src/server/plans/`:

- чтение, для которого отсутствие записи — не отказ: отдельный синхронный метод возвращает `undefined` (`PlansService.findOptional`), `findOne` для маршрута опирается на него и бросает `NotFoundError`; мост отдаёт метод с `undefined`, без перехвата ошибок;
- схема у `@Query` получает и отсутствующий параметр (`undefined`) и задаёт значение по умолчанию: `validatePeriodQuery` — нет параметра → `upcoming`, неизвестное значение, в том числе пустое, — отказ.

Остальное (экспорт вместе с первым потребителем, мост сервиса с зависимостями, откат транзакции доменной ошибкой) в правиле уже есть — не дублируется. Первый абзац образцов дополняется ссылкой на `src/server/plans/`. Существующие пункты не меняются.

### 10. `docs/code/README.md`

- `app.module.ts`: в списке модулей — `PlansModule`.
- «Перенесённые домены»: планы (`src/server/plans/` — модуль, контроллер, сервис, маппер с валидаторами тела и `period`, мост `plans.bridge.ts` для тренировок); `SplitTagsModule` отдаёт `SplitTagsService`; строки о мостах тегов, мер и значений подходов — без планов.

## Обходы и допущения

- `plans.bridge.ts` — временный обход: тренировки вне Nest. Исправление первопричины — перенос тренировок — вне объёма (предложение, «Не входит»).
- Сервисы в мосте создаются мимо контейнера: состояния нет, соединение общее.
- Проверки плана в `update` переносятся как есть (решение прораба). Внутри процесса план не может исчезнуть между проверкой и транзакцией; при записи в тот же файл БД из другого процесса возможны неудобные исходы: без `exercises` тег правки остаётся в пуле при ответе 404; с `exercises` вставка упражнений в удалённый план падает на внешнем ключе внутри транзакции.
- Порядок «отказ значений подхода после первых записей» сохраняется: его держит только откат транзакции (решение прораба), проверка — прогоном без транзакции (Стратегия проверки).

## Риски

- Ошибка внутри транзакции не откатывает записанное → план или новый тег при 400. Мера: два новых сценария решения 8 и `splitTagsTransaction.test.ts`; прогон без транзакции обязан их уронить.
- `period` без параметра уходит в сервис как `undefined` или пустое значение принимается → иной список или 200. Мера: «Список показывает только предстоящие планы…», «Пустой период -> 400», «Параметр period проверяется раньше поиска клиента».
- `findOne` бросает там, где тренировкам нужен `undefined` → чтение тренировки без плана или старт без плана падает. Мера: мост на `findOptional`; `tests/api/workout-sessions/*.feature`, e2e `workout-sessions`, `nearest-plan`.
- Порядок 404 / 400 сбит (проверка упражнений раньше поиска клиента или плана) → 400 на отсутствующие. Мера: «Недоступное упражнение у отсутствующего клиента или плана».
- Внедрение не собирается, `import type` у класса или `SplitTagsService` не в `exports` → приложение не стартует. Мера: любой API-сценарий; `splitTagsTransaction.test.ts` собирает `PlansModule`; запуск `dist/server/index.js`.
- Мост открывает БД при импорте → прод-сервер падает при загрузке тренировок. Мера: старт тренировки с плана на сервере из сборки.
- Неизвестный путь под `/api/clients/…/plans` без входа уже не 403 → ожидаемое изменение; `unauthorized.feature` проверяет только известные пути и остаётся зелёным.

## Миграция и откат

Миграций данных и правок SQL нет. Откат — revert коммита изменения.

## Стратегия проверки

- API-сценарии:
  - 10 новых сценариев решения 8 в `tests/api/http-contract/error-responses.feature` и `tests/api/plans/plans.feature`; два новых шага в `tests/_harness/apiSteps/plans.steps.ts`; новых harness-блоков нет. Зелёные до переноса и после; на старом коде каждый ловит свою мутацию (задача 1.2);
  - остальной контракт закрепляют `tests/api/plans/plans.feature`, `tests/api/set-values/set-values.feature`, `tests/api/split-tags/split-tags.feature`, `tests/api/workout-sessions/*.feature` (старт с плана и план в тренировке через мост), `tests/api/http-contract/*.feature`;
  - полный `npm run test:api`: 740 сценариев.
- Vitest новых тестов нет: логика не меняется и закреплена API-сценариями. `splitTagsTransaction.test.ts` — прежние случаи на сервисе из модуля (решение 7); ловит ошибку внедрения в `PlansModule` и отсутствие отката тега при отказе записи плана.
- UI-тесты не нужны: наблюдаемого следствия в UI нет. Работу фронтенда проверяют `tests/e2e/clients/` `plan-editor-date-warning`, `plan-editor-exercises`, `plan-editor-measures`, `planned-workouts`, `past-plans`, `nearest-plan`, `set-copy-plan`, `set-fields-plan`, `workout-sessions` командой одного файла из `.agents/foreman.md`; полный e2e не нужен (решение пользователя).
- `npm run typecheck` — с задачи, где переключён весь вызывающий код; раньше — `npm run typecheck:server` без ошибок в затронутых файлах. `npm run lint`, `npm test`.
- Поиски — `git grep --untracked`; переименования — `git diff -M` с папкой или обоими путями.
- Откат: временно заменить `.immediate()` у `create`, затем у `update` прямым выполнением тела; вернуть. Без транзакции у `create` падают и «Отказ значений подхода при создании…», и случай unit-теста «отказ записи нового плана…»; у `update` — и «Отказ значений подхода при правке…», и «отказ изменения плана…». Сценарии ловят перенос `resolve` раньше первых записей: тогда без транзакции они не падают. Unit-тест падает при любом месте `resolve` (отказ даёт триггер) и ловит только потерю отката тега.
- Прод-сборка: `npm run build`; `node dist/server/index.js` на временной БД (`GYMMASTER_DB_PATH`) и свободном порту — создание плана с новым тегом и подходами, список по обоим периодам, правка, старт тренировки с этого плана (мост в сборке), удаление, повторное удаление — 404.
- Старых имён нет: `git grep --untracked -nE "plansRoutes|plansService\.ts|plansMapper|PlanInputError"` вне `openspec/changes/archive` и папки изменения пусто.
- Зависимости: `git grep --untracked -n "from '\.\./plans/" -- src/server/splitTags src/server/measures src/server/setValues ':!*.test.ts'` пусто; модули Nest не импортируют мосты.
- Отчёт: `файл:строка` на каждый запрос `plans.service.ts` с условием или значением `trainerId` (15 по решению 5); таблица методов «прежнее имя → новое» (решение 5).

## Открытые вопросы

—
