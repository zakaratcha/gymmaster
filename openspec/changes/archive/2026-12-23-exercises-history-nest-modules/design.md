# Дизайн

## Текущее состояние

- `src/server/exercises/exercisesRoutes.ts` — 8 маршрутов на `exercisesRouter` с `requireAuth`, смонтирован в `src/server/routes.ts` под `/exercises`. Порядок: `GET /`, `POST /`, `GET /custom-tags`, `GET /custom-measures`, `DELETE /custom-measures/:id`, `GET /:id`, `PATCH /:id`, `DELETE /:id`.
  - `parseIncludeArchived(value) = value === 'true'`;
  - проверки `typeof id !== 'string' || id.length === 0` → 400 «Некорректный id» недостижимы: Express не сопоставляет `/:id` с пустым сегментом;
  - разбирает `undefined` → 404, `{ ok: false }` → 400, `DeleteCustomMeasureResult` → 404 / 409 с текстами `formatMeasureRecordedError` и `formatMeasureInUseError` из `exerciseMapper.ts` / 204.
- `src/server/exercises/exercisesService.ts` — функции на `getDb()` / `getSqlite()`:
  - `listExercises` (async, `await` запроса), `getExerciseById`, `createExercise` (`.immediate()`), `updateExercise` (`.immediate()`), `deleteExercise` (обычная транзакция), `listTrainerCustomTags`, `listTrainerCustomMeasures`, `deleteTrainerCustomMeasure`; приватные `readTags`, `readMeasures`, `areMeasuresSame`;
  - `createExercise`: в транзакции `resolveMeasures` → `{ ok: false }` до записи → `insert` → теги → меры;
  - `updateExercise`: в транзакции поиск своего упражнения (`undefined`) → `resolveMeasures` (`{ ok: false }`) → `update` → теги → при мерах: прежние меры, замена, новые меры, `alignStoredSets`, если состав сменился → `getExerciseById`;
  - меры и выравнивание — через `measures.bridge.ts` и `setValues.bridge.ts`.
- `exerciseMapper.ts` — `toPublicExercise`, `formatMeasureInUseError`, `formatMeasureRecordedError`, валидаторы тела создания и правки, локальный `ValidationResult<T>` (структурно равен `ValidatorResult<T>` из `common/validatorSchema.ts`). Не объект в теле → «Некорректное тело запроса».
- `exerciseTagsStore.ts` — приватная чистая `toExerciseTags`; `readExerciseTags(trainerId, exerciseId?)`, `listCustomTags(trainerId)`, `replaceExerciseTags(trainerId, exerciseId, tags, now)`.
- `exerciseUsage.ts` — `findUsedExerciseIds(trainerId, exerciseId?)`: 2 запроса.
- `exerciseSeed.ts` — `insertExerciseSeed(trainerId, now)` и реэкспорт `exerciseSeedNames` из `src/services/exercises/exerciseSeed.models.ts`. Вызывают `trainers/trainersAdminService.ts:106` и `db/devTrainers.ts:49` внутри своих транзакций; реэкспорт импортируют только Vitest `trainersAdminService.test.ts:43` и `devTrainers.test.ts:42`.
- Код миграций: `exerciseSeedTags.ts` (`replaceExerciseTags` из `exerciseTagsStore.ts`), `exerciseSeedMeasures.ts` (`replaceExerciseMeasures` из `measures.bridge.ts`), `exerciseNames.ts` (своя транзакция на `getSqlite()`); вызывает их `db/migrate.ts:78-81`.
- `src/server/exerciseHistory/` — `exerciseHistoryRoutes.ts` (`mergeParams`, недостижимая проверка «Некорректный id», `undefined` → 404) и `exerciseHistoryService.ts` (`getExerciseHistory`, async: клиент → упражнение → строки подходов → `readSessionSetValues` из `setValues.bridge.ts`; приватная чистая `groupHistoryRows`).
- Модули мер и значений: `MeasuresService.resolve` возвращает `ValidatorResult`, `removeCustom` — `DeleteCustomMeasureResult` (тип в `measures.mapper.ts` вместе с `MeasureUsage`, который используется только в нём).
- Вызовы мостов после переноса (`git grep`):
  - `measures.bridge.ts`: `readExerciseMeasures` — `plans/plansService.ts`, `workoutSessions/workoutSessionsService.ts`; `replaceExerciseMeasures` — `exerciseSeedMeasures.ts`; `listCustomMeasures`, `resolveMeasures`, `deleteCustomMeasure` — только упражнения;
  - `setValues.bridge.ts`: `readSessionSetValues` — ещё и тренировки; `alignStoredSets` — только упражнения.
- `createApp.ts:66`: `apiRouter` Express стоит перед контроллерами Nest; маршрутизатор с `requireAuth` отвечает 403 и на неизвестный путь внутри себя.
- `StandardSchemaValidationPipe` (`APP_PIPE`, `transform` по умолчанию `true`) передаёт в обработчик `result.value` валидатора: схема у `@Query` может не только проверять, но и приводить значение.
- Покрытие API-сценариями — предложение, «Входит», последний пункт.

## Ограничения

- Поведение HTTP и данных прежнее, кроме 404 вместо 403 на неизвестный путь без входа (предложение, «Влияние»). Существующие сценарии не меняются.
- Устройство модулей — решения прораба (предложение, «Входит»); правило `.cursor/rules/server-modules.mdc`.
- Условие по `trainerId` — в каждом запросе к таблице с этой колонкой (решение пользователя); код миграций — исключение (решение прораба).
- Границы транзакций, порядок чтений и записей, `.immediate()` у создания и правки прежние; отказ — до первой записи.
- Код миграций — функции вне контейнера, логика и имена файлов прежние (решение прораба).
- Без абстракций «на вырост» (решение пользователя).

## Решения

### 1. Файлы

`git mv`, затем правка на месте:

| Было                                                   | Стало                                                   |
| ------------------------------------------------------ | ------------------------------------------------------- |
| `src/server/exercises/exercisesService.ts`             | `src/server/exercises/exercises.service.ts`             |
| `src/server/exercises/exerciseMapper.ts`               | `src/server/exercises/exercises.mapper.ts`              |
| `src/server/exercises/exerciseTagsStore.ts`            | `src/server/exercises/exerciseTags.service.ts`          |
| `src/server/exercises/exerciseUsage.ts`                | `src/server/exercises/exerciseUsage.service.ts`         |
| `src/server/exercises/exerciseSeed.ts`                 | `src/server/exercises/exerciseSeed.service.ts`          |
| `src/server/exerciseHistory/exerciseHistoryService.ts` | `src/server/exerciseHistory/exerciseHistory.service.ts` |

- Новый маппер истории: `exerciseHistory/exerciseHistory.mapper.ts` — чистая `groupHistoryRows` и тип `HistorySetRow` из сервиса (экспорт), без БД и `@Injectable()`, по правилу; логика прежняя.

- Новые: `exercises/exercises.module.ts`, `exercises/exercises.controller.ts`, `exercises/exercises.bridge.ts`, `exerciseHistory/exerciseHistory.module.ts`, `exerciseHistory/exerciseHistory.controller.ts`.
- Удаляются: `exercises/exercisesRoutes.ts`, `exerciseHistory/exerciseHistoryRoutes.ts`.
- Не меняются по имени: `exerciseSeedTags.ts`, `exerciseSeedMeasures.ts`, `exerciseNames.ts`, `bruno/` обеих папок.
- Итоговые имена не совпадают с шаблоном проверки старых имён (`exercisesRoutes|exercisesService\.ts|exerciseMapper|exerciseTagsStore|exerciseUsage\.ts|exerciseHistoryRoutes|exerciseHistoryService\.ts`): `exerciseUsage.service.ts`, `exerciseHistory.service.ts`, поля `exercisesService` и `exerciseHistoryService` без `.ts` в него не попадают.
- История классов по сходству содержимого не прослеживается, как в прошлых переносах.

Альтернатива: `groupHistoryRows` в сервисе истории — против правила о чистых функциях в маппере; так же решено и для `areMeasuresSame` (решение 4).

### 2. Модули

```ts
@Module({
  imports: [MeasuresModule, SetValuesModule],
  controllers: [ExercisesController],
  providers: [ExercisesService, ExerciseTagsService, ExerciseUsageService, ExerciseSeedService],
})
export class ExercisesModule {}

@Module({
  imports: [SetValuesModule],
  controllers: [ExerciseHistoryController],
  providers: [ExerciseHistoryService],
})
export class ExerciseHistoryModule {}
```

- `AppModule.imports` += `ExercisesModule`, `ExerciseHistoryModule`.
- `exports` у модуля упражнений нет: теги, поиск использования и стартовый набор — внутренние провайдеры. Стартовый набор нужен учёткам, но они вне Nest и вызывают его через мост; экспорт добавит перенос учёток вместе с первым потребителем в Nest (решение прораба).
- Зависимости в одну сторону: `exercises → measures, setValues`, `exerciseHistory → setValues`; меры и значения подходов не импортируют упражнения.

Альтернативы:

- маршруты своих мер в модуле мер — порядок относительно `:id` зависел бы от порядка модулей (решение прораба);
- `ExerciseSeedService` в `exports` заранее — потребителя в Nest нет, подготовка «на вырост» (решение прораба);
- `ExerciseTagsService` в `exports` — потребителя в Nest нет.

### 3. Контроллеры

```ts
const includeArchivedQuery = { schema: validatorSchema(validateIncludeArchivedQuery) };

@Controller('exercises')
export class ExercisesController {
  constructor(private readonly exercisesService: ExercisesService) {}

  @Get()
  findAll(@CurrentTrainer() trainer: AuthContext, @Query('includeArchived', includeArchivedQuery) includeArchived: boolean): Promise<ExercisesListResponse>
  @Post() create(…, @Body({ schema: validatorSchema(validateCreateExerciseInput) }) input): ExerciseResponse
  // До `:id`: иначе `custom-tags` и `custom-measures` считались бы id упражнения.
  @Get('custom-tags') findCustomTags(trainer): CustomTagsResponse
  @Get('custom-measures') findCustomMeasures(trainer): CustomMeasuresResponse
  @Delete('custom-measures/:id') @HttpCode(204) removeCustomMeasure(trainer, @Param('id') id): void
  @Get(':id') findOne(trainer, id): ExerciseResponse
  @Patch(':id') update(trainer, id, @Body({ schema: validatorSchema(validateUpdateExerciseInput) }) input): ExerciseResponse
  @Delete(':id') remove(trainer, id): DeleteExerciseResponse
}

@Controller('clients/:clientId/exercise-history')
export class ExerciseHistoryController {
  @Get(':exerciseId') findOne(trainer, @Param('clientId') clientId, @Param('exerciseId') exerciseId): Promise<ExerciseHistoryResponse>
}
```

- Nest регистрирует обработчики контроллера в порядке объявления методов: `custom-tags`, `custom-measures` стоят раньше `:id`, комментарий о причине сохраняется.
- Статусы: `POST` — 201 и `DELETE :id` — 200 по умолчанию Nest, как сейчас; `DELETE custom-measures/:id` — `@HttpCode(204)`.
- Тело проверяется пайпом до вызова сервиса — раньше поиска упражнения, как сейчас. Без тела `@Body` получает `undefined`, валидатор отвечает «Некорректное тело запроса» (как у клиентов).
- `validateIncludeArchivedQuery(value: unknown): ValidatorResult<boolean>` в `exercises.mapper.ts` — всегда `{ ok: true, value: value === 'true' }`, без отказа.
- Проверки пустого id не переносятся (решение прораба).

Альтернативы для `includeArchived`:

- `ParseBoolPipe` — 400 на значения кроме `true`/`false` и `false` вместо списка без архивных на `1`, меняет поведение (решение прораба);
- `@Query() query` и разбор в сервисе — логика HTTP в сервисе, против правила;
- свой класс-пайп — лишний класс ради одной строки, когда схема у `@Query` уже принята правилом.

### 4. `exercises.mapper.ts`

- Без изменений логики: `toPublicExercise`, валидаторы создания и правки и их разбор полей.
- `ValidationResult<T>` удаляется, все функции — `ValidatorResult<T>` из `../common/validatorSchema.ts`.
- Добавляются: `validateIncludeArchivedQuery` (решение 3); чистые `toExerciseTags` (из `exerciseTagsStore.ts`, экспорт) и `areMeasuresSame` (из сервиса, экспорт) — правило: чистые функции домена в маппере.
- `formatMeasureInUseError`, `formatMeasureRecordedError` уходят в `measures.mapper.ts` (решение 7).

### 5. Сервисы упражнений

Конструкторы (внедряемые классы — импорт значением):

- `ExercisesService(database: DatabaseService, exerciseTags: ExerciseTagsService, exerciseUsage: ExerciseUsageService, measuresService: MeasuresService, setValuesService: SetValuesService)`;
- `ExerciseTagsService(database)`, `ExerciseUsageService(database)`;
- `ExerciseSeedService(database, exerciseTags: ExerciseTagsService, measuresService: MeasuresService)`.

Методы (прежнее имя → новое):

| Было                                                       | Стало                                                                   |
| ---------------------------------------------------------- | ----------------------------------------------------------------------- |
| `listExercises(auth, includeArchived)`                     | `ExercisesService.findAll(trainer, includeArchived)` (async)            |
| `getExerciseById(auth, id)`                                | `ExercisesService.findOne(trainer, id)`                                 |
| `createExercise(auth, input)`                              | `ExercisesService.create(trainer, input)`                               |
| `updateExercise(auth, id, input)`                          | `ExercisesService.update(trainer, id, input)`                           |
| `deleteExercise(auth, id)`                                 | `ExercisesService.remove(trainer, id)`                                  |
| `listTrainerCustomTags(auth)`                              | `ExercisesService.findCustomTags(trainer)`                              |
| `listTrainerCustomMeasures(auth)`                          | `ExercisesService.findCustomMeasures(trainer)`                          |
| `deleteTrainerCustomMeasure(auth, id)`                     | `ExercisesService.removeCustomMeasure(trainer, id)`                     |
| `readTags(auth, id)`, `readMeasures(auth, id)` (приватные) | приватные `readTags(trainerId, id)`, `readMeasures(trainerId, id)`      |
| `readExerciseTags(trainerId, exerciseId?)`                 | `ExerciseTagsService.findByExercise(trainerId, exerciseId?)`            |
| `listCustomTags(trainerId)`                                | `ExerciseTagsService.findCustom(trainerId)`                             |
| `replaceExerciseTags(trainerId, exerciseId, tags, now)`    | `ExerciseTagsService.replaceForExercise(…)`                             |
| `findUsedExerciseIds(trainerId, exerciseId?)`              | `ExerciseUsageService.findUsedIds(trainerId, exerciseId?)`              |
| `insertExerciseSeed(trainerId, now)`                       | `ExerciseSeedService.add(trainerId, now)`                               |
| `getExerciseHistory(auth, clientId, exerciseId)`           | `ExerciseHistoryService.findOne(trainer, clientId, exerciseId)` (async) |

- Публичные методы `ExercisesService` и `ExerciseHistoryService` принимают `trainer: AuthContext`, как клиенты и теги типа дня; внутренние провайдеры — `trainerId`, как меры: их вызывают мост и другие сервисы.
- Отказы:
  - `findOne`, `update`, `remove` — `throw new NotFoundError()` вместо `undefined`;
  - `create`, `update` — `this.measuresService.resolve` бросает `ValidationError` (решение 7); `ValidatorResult` и `{ ok: false }` из сервиса упражнений уходят, `create` и `update` возвращают `ExerciseResponse`; в `replaceForExercise` передаются проверенные меры из тела (`input.measures ?? defaultMeasures` у создания), а не `value` результата;
  - в `update` порядок прежний: поиск упражнения (404) → `resolve` (400) → записи; результат — `this.findOne(trainer, id)` внутри транзакции.
- Транзакции: `this.database.sqlite.transaction(…).immediate()` у `create` и `update`, обычный вызов у `remove`. Внутри — только синхронные методы; `findOne` синхронный.
- Выравнивание — `this.setValuesService.alignForExercise(trainer.trainerId, id, nextMeasures)`, меры — `this.measuresService.findByExercise`, `replaceForExercise`, `findCustom`, `removeCustom`.
- Условие по `trainerId` в каждом запросе (у вставки — в значениях), сейчас оно уже есть везде; ожидаемые запросы: `exercises.service.ts` — 9 (2 ветки списка, вставка, чтение, проверка и обновление при правке, чтение, удаление и обновление при удалении), `exerciseTags.service.ts` — 4, `exerciseUsage.service.ts` — 2, `exerciseSeed.service.ts` — 1, `exerciseHistory.service.ts` — 3 (клиент, упражнение, строки подходов с условием на `workoutSessions`, `sessionExercises`, `sessionSets`). Комментарии, порядок запросов и логика прежние.
- `exerciseSeedNames` больше не реэкспортируется: Vitest импортирует его из `src/services/exercises/exerciseSeed.models.ts`.

Альтернатива: оставить `ValidatorResult` у `create` и `update` и `if` в контроллере — против правила «отказ — доменная ошибка» (решение прораба).

### 6. `ExerciseHistoryService`

- `@Injectable()`, конструктор `(database: DatabaseService, setValuesService: SetValuesService)`.
- `findOne(trainer, clientId, exerciseId): Promise<ExerciseHistoryResponse>`: клиент или упражнение не найдены — `throw new NotFoundError()`; значения — `this.setValuesService.findForSessionExercises(trainer.trainerId, ids)`.
- `groupHistoryRows` и `HistorySetRow` — из `exerciseHistory.mapper.ts` (решение 1); тип `valuesBySet` — `ReadonlyMap<string, SessionSetValues>` из `../setValues/setValues.mapper.ts` вместо `ReturnType<typeof readSessionSetValues>`.
- Проверка клиента — своим запросом, как сейчас (общая проверка вне объёма, решение прораба).

### 7. Отказы мер — доменными ошибками

- `MeasuresService.resolve(trainerId, inputs): void` — `throw new ValidationError('Неизвестная мера: …')` / `ValidationError('Мера «…» уже есть')`, тексты прежние; ничего не пишет, как сейчас.
- `MeasuresService.removeCustom(trainerId, id): void`:
  - нет меры → `throw new NotFoundError()`;
  - `recorded` → `throw new ConflictError(formatMeasureRecordedError(name, exerciseNames))`;
  - `used` → `throw new ConflictError(formatMeasureInUseError(name, exercises, recorded))`;
  - иначе удаление. Порядок проверок, запросы и `.immediate()` прежние; отказ — до записи, ошибка откатывает транзакцию.
- `formatMeasureInUseError`, `formatMeasureRecordedError` переезжают в `measures.mapper.ts` без изменений текста; параметр `exercises` — `readonly Pick<ExerciseRow, 'archivedAt' | 'name'>[]`, как сейчас.
- `DeleteCustomMeasureResult` удаляется, `MeasureUsage` — вместе с ним: другого использования нет.
- Других вызовов `resolve` и `removeCustom` нет (мосты их больше не отдают, решение 8).

Альтернатива: оставить формы результата и разбирать их в `ExercisesService` — сервис упражнений переводил бы чужой результат в ошибки, тексты 409 остались бы у упражнений (решение прораба).

### 8. Мосты

```ts
// exercises.bridge.ts
function createExerciseSeedService(): ExerciseSeedService {
  const database = new DatabaseService();
  return new ExerciseSeedService(database, new ExerciseTagsService(database), new MeasuresService(database, new MeasureUsageService(database)));
}

export function insertExerciseSeed(trainerId: string, now: string): void {
  createExerciseSeedService().add(trainerId, now);
}

export function replaceExerciseTags(trainerId: string, exerciseId: string, tags: Partial<ExerciseTags>, now: string): void {
  new ExerciseTagsService(new DatabaseService()).replaceForExercise(trainerId, exerciseId, tags, now);
}
```

- `exercises.bridge.ts` — только для кода вне Nest: `insertExerciseSeed` (`trainersAdminService.ts`, `devTrainers.ts`) и `replaceExerciseTags` (`exerciseSeedTags.ts`); прежние имена и сигнатуры, логики нет, сервисы создаются при вызове, другой мост не импортируется. Сервис с зависимостями собирает локальная `createExerciseSeedService()` на одном `DatabaseService`, по правилу; `ExerciseTagsService` без зависимостей создаётся на месте, как `SplitTagsService` в `splitTags.bridge.ts`. Комментарий о временности, как у `splitTags.bridge.ts`.
- `measures.bridge.ts`: остаются `readExerciseMeasures`, `replaceExerciseMeasures`; удаляются `listCustomMeasures`, `resolveMeasures`, `deleteCustomMeasure` и ненужные импорты. Комментарий: вызывают планы, тренировки и миграции.
- `setValues.bridge.ts`: удаляется `alignStoredSets`; комментарий без упражнений и истории.
- Вызывающий код меняет только импорт: `trainersAdminService.ts`, `devTrainers.ts`, `exerciseSeedTags.ts` — из `exercises.bridge.ts`; Vitest — `exerciseSeedNames` из `exerciseSeed.models.ts`.

Альтернатива: мост мер вызывает `ExerciseSeedService` и учётки идут через него — мост одного домена создаёт сервис другого, удалять их пришлось бы вместе.

### 9. Сценарии на непокрытые случаи — до переноса

Пишутся и прогоняются на старом коде, остаются зелёными после переноса.

- `tests/api/http-contract/error-responses.feature`, после сценариев клиентов, готовыми шагами:
  - `Структура сценария: Запрос упражнения без тела: <метод> <путь>` — `POST /api/exercises`, `PATCH /api/exercises/00000000-0000-0000-0000-000000000000` → 400 `{"error":"Некорректное тело запроса"}`;
  - `Сценарий: Тело правки проверяется раньше поиска упражнения` — `PATCH …/00000000-…` с сырым телом `"{}"` → 400 `{"error":"Нет полей для обновления"}`;
  - `Сценарий: Неизвестная мера у отсутствующего упражнения` — `PATCH …/00000000-…` с сырым телом `'{"measures":[{"id":"power"}]}'` → 404 `{"error":"not_found"}`.
- `tests/api/exercises/exercises.feature`, после «Архивные упражнения возвращаются по includeArchived»:
  - `Структура сценария: Архивные не возвращаются при includeArchived не true` — «Планка» в архиве, «Жим» рабочий; `Когда я запрашиваю список упражнений через API с includeArchived "<значение>"`; `То ответ имеет статус 200`, `И список упражнений через API не содержит упражнение "Планка"`, `И список упражнений через API содержит упражнение "Жим"`. Примеры: `1`, `TRUE`, `false`, пустое значение.
  - Новый шаг в `tests/_harness/apiSteps/exercises.steps.ts`: сырой `GET /api/exercises?includeArchived=<encodeURIComponent(значение)>` с cookie администратора (`sendRawRequest` из `commands/httpContract/rawRequest.ts`, cookie — `buildCookieHeader(await ensureUserCookies('Администратор'))`: `roleCookie` из `httpContract.steps.ts` не экспортируется); ответ — в `this.httpResponse`, при 200 список — в `this.exercises`.
- `tests/api/exercise-history/exercise-history.feature`, после «Чужой клиент»:
  - `Сценарий: Несуществующий клиент` — `Когда я запрашиваю историю упражнения "Присед" у несуществующего клиента через API` → 404 `not_found`.
  - Новый шаг в `tests/_harness/apiSteps/exerciseHistory.steps.ts`: `readHistory` с id `00000000-0000-0000-0000-000000000000` и id упражнения.
- `tests/api/exercises/exercise-tags.feature`, после «Правка с неверными тегами», готовыми шагами:
  - `Структура сценария: Отказ из-за меры при правке не меняет теги` — «Тяга» с тегами `back` / `machine` / `дом`; правка `{ "name": "Другая", "muscleGroups": ["lats"], "customTags": ["зал"], "measures": <меры> }` → 400 `<ошибка>`; `И у созданного тренера через API упражнение "Тяга" с тегами:` прежними (поиск по прежнему названию закрепляет и название). Примеры: `[{ "id": "power" }]` — «Неизвестная мера: power»; `[{ "name": "вес", "kind": "decimal" }]` — «Мера «Вес» уже есть».

Итого 11 сценариев: 719 + 11 = 730.

### 10. Правило `.cursor/rules/server-modules.mdc`

Дополняется только новым, с примерами из `src/server/exercises/`:

- порядок маршрутов: обработчики контроллера регистрируются в порядке объявления методов, статичные пути (`custom-tags`, `custom-measures`) — раньше `:id`, в одном контроллере;
- внутренние провайдеры не экспортируются; экспорт появляется вместе с первым потребителем в Nest, а не заранее: `ExerciseSeedService` нужен учёткам, но они вызывают его через мост, поэтому у `ExercisesModule` нет `exports`;
- схема у `@Query` может приводить значение без отказа: `validateIncludeArchivedQuery` сводит `includeArchived` к `boolean`, штатный `ParseBoolPipe` не подходит, когда незнакомое значение не ошибка.

Отказ доменной ошибкой и откат транзакции ею в правиле уже есть — не дублируется.

Первый абзац образцов дополняется ссылкой на `src/server/exercises/`. Существующие пункты не меняются, кроме примера `.immediate()` с `DeleteCustomMeasureResult`: тип удаляется, пример берётся из `exercises.service.ts` (`create`).

### 11. `docs/code/README.md`

- `app.module.ts`: в списке модулей — `ExercisesModule`, `ExerciseHistoryModule`.
- «Перенесённые домены»: упражнения (`src/server/exercises/` — модуль, контроллер, сервис, маппер, внутренние провайдеры тегов, использования и стартового набора, мост для учёток и миграции тегов) и история упражнения клиента (`src/server/exerciseHistory/` — модуль, контроллер, сервис, маппер с группировкой подходов); строка о мостах мер и значений — без упражнений и истории; отказы мер — `ValidationError`, `NotFoundError`, `ConflictError`.

## Обходы и допущения

- `exercises.bridge.ts` — временный обход: учётки и миграции вне Nest. Исправление первопричины — их перенос — вне объёма (предложение, «Не входит»).
- Сервисы в мостах создаются мимо контейнера: состояния нет, соединение общее.
- Код миграций обходит условие по `trainerId`: работает по упражнениям всех тренеров (решение прораба).
- «Отказ — до первой записи» с транзакцией сценарии не видят: ошибка откатывает запись, сделанную раньше отказа, и «Отказ из-за меры при правке не меняет теги» на новом коде ловит отсутствие отката, а не порядок. Порядок проверяет только прогон без транзакции (Стратегия проверки).
- `ConflictError(code)` получает текст, а не код: так `ApiExceptionFilter` отдаёт его в `error`, как прежний 409.

## Риски

- Порядок методов контроллера сбит или `@Controller` с другим префиксом → `custom-tags` уходит в `findOne` с 404. Мера: сценарии «Список своих тегов», «Список своих мер», «Удаление неиспользуемой меры», `success-status.feature`.
- `includeArchived` приводится не так → архивные в списке или 400. Мера: новая структура сценария решения 9 и «Архивные упражнения возвращаются по includeArchived».
- Ошибка внутри транзакции не откатывает записанное (отказ перенесён после записи) → изменения при 400. Мера: «нет ни одного упражнения», новая структура сценария о тегах, «Правка с неверным списком мер».
- Порядок 404 / 400 в правке сбит → 400 на отсутствующее упражнение. Мера: «Неизвестная мера у отсутствующего упражнения».
- Тексты 409 изменены при переезде → иные ответы удаления меры. Мера: сценарии удаления меры в `exercise-measures.feature`.
- Внедрение не собирается или `import type` у класса → приложение не стартует или сборка `tsc` теряет метаданные. Мера: любой API-сценарий; запуск `dist/server/index.js`.
- Мост открывает БД при импорте или загрузка классов Nest меняет вывод команд → прод-миграция или создание учётки ломаются. Мера: прод-проверка на временной БД: `prod:db:migrate`, `prod:admin:create`, повторная миграция после удаления таблиц тегов и мер; `tests/api/exercises/exercise-tags-migration.feature`, `exercise-measures-migration.feature`, `exercise-seed.feature`, `tests/api/admin/admin-trainers.feature`.
- Неизвестный путь под `/api/exercises` без входа уже не 403 → ожидаемое изменение; `unauthorized.feature` проверяет только известные пути и остаётся зелёным.

## Миграция и откат

Миграций данных и правок SQL нет. Откат — revert коммита изменения.

## Стратегия проверки

- API-сценарии:
  - 11 новых сценариев решения 9 в `tests/api/http-contract/error-responses.feature`, `tests/api/exercises/exercises.feature`, `tests/api/exercises/exercise-tags.feature`, `tests/api/exercise-history/exercise-history.feature`; новые шаги — запрос списка с сырым `includeArchived` и история у несуществующего клиента; новых harness-блоков нет. Зелёные до переноса и после; на старом коде каждый ловит свою мутацию (задача 1);
  - остальной контракт закрепляют `tests/api/exercises/*.feature`, `tests/api/exercise-history/exercise-history.feature`, `tests/api/http-contract/*.feature`, `tests/api/set-values/set-values.feature` (выравнивание при смене мер), `tests/api/admin/admin-trainers.feature` (стартовый набор);
  - полный `npm run test:api`: 730 сценариев.
- Vitest новых тестов нет: логика не меняется и закреплена API-сценариями. `trainersAdminService.test.ts` и `devTrainers.test.ts` пишут стартовый набор через `exercises.bridge.ts` на своей БД; меняется только импорт `exerciseSeedNames`.
- UI-тесты не нужны: наблюдаемого следствия в UI нет. Работу фронтенда проверяют все файлы `tests/e2e/exercises/` и `tests/e2e/clients/exercise-history.feature`, `exercise-history-filter.feature` командой одного файла из `.agents/foreman.md`; полный e2e не нужен (решение пользователя).
- `npm run typecheck` — с задачи, где переключён весь вызывающий код; раньше — `npm run typecheck:server` без ошибок в затронутых папках. `npm run lint`, `npm test`.
- Поиски — `git grep --untracked`; переименования — `git diff -M` с папкой или обоими путями.
- Прод-сборка: `npm run build`; на временной БД (`GYMMASTER_DB_PATH`) `prod:db:migrate`, `prod:admin:create` — 14 упражнений с тегами и мерами, вывод без лишних строк; удалить `exercise_tags`, `exercise_measures`, `custom_measures`, `prod:db:migrate` — теги и меры на месте, третий запуск ничего не меняет; `node dist/server/index.js` на свободном порту — создание, правка, удаление и архивация упражнения, свои теги и меры, 409 на удаление стоящей меры, история упражнения.
- Отказ до первой записи: временно убрать транзакцию у `create`, затем у `update` и прогнать `exercise-measures.feature`, `exercise-tags.feature`. Ни один сценарий не падает. Упавший сценарий значит, что запись идёт раньше отказа: порядок исправляется в `exercises.service.ts`, прогон повторяется. Ловит записи раньше `resolve` и поиска упражнения, которые с транзакцией скрывает откат.
- Старых имён нет: `git grep --untracked -nE "exercisesRoutes|exercisesService\.ts|exerciseMapper|exerciseTagsStore|exerciseUsage\.ts|exerciseHistoryRoutes|exerciseHistoryService\.ts"` вне `openspec/changes/archive` и папки изменения пусто.
- Зависимости: `git grep --untracked -nE "from '\.\./(exercises|exerciseHistory)/" -- src/server/measures src/server/setValues` пусто; модули Nest не импортируют мосты.
- Отчёт: `файл:строка` на каждый запрос новых сервисов и провайдеров с условием или значением `trainerId` (19 по решению 5); таблица методов «прежнее имя → новое» (решения 5 и 7).

## Открытые вопросы

—
