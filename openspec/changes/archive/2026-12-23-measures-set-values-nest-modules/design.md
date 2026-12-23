# Дизайн

## Текущее состояние

- `src/server/exercises/exerciseMeasuresStore.ts` — функции на `getDb()` / `getSqlite()`:
  - чистые: `toCustomMeasure` (не экспортируется), `toStoredMeasure`, `toMeasureColumns`;
  - `listCustomMeasures(trainerId)`, `readExerciseMeasures(trainerId, exerciseId?)` — запросы с `trainerId`;
  - `resolveMeasures(trainerId, inputs): ValidationResult<…>` — тип из `exercises/exerciseMapper.ts`, структурно равный `ValidatorResult` из `common/validatorSchema.ts`;
  - `replaceExerciseMeasures(trainerId, exerciseId, measures, now)` — синхронная, вызывается в транзакции записи упражнения и в стартовом наборе;
  - `deleteCustomMeasure(trainerId, id): DeleteCustomMeasureResult` — своя транзакция `.immediate()`: мера тренера → `findRecordedExercises` (`recorded`) → упражнения с мерой (`used`, с `hasRecordedValues`) → `deleteEmptyValues` → удаление. Запрос упражнений с мерой — `where(eq(exerciseMeasures.customMeasureId, id))` **без `trainerId`**.
- `src/server/setValues/measureUsage.ts` — `findRecordedExercises`, `hasRecordedValues` (2 запроса), `deleteEmptyValues`: все **без `trainerId`**, нужны только `deleteCustomMeasure`.
- `src/server/setValues/setValuesStore.ts`:
  - `SetValuesInputError extends Error` — 5 текстов отказа (`Неизвестная мера`, `нет меры`, `указана дважды`, `должно быть`, `Заполните`);
  - `resolveSetValues`, `assertDoneSetFilled`, `readPlannedSetValues`, `readSessionSetValues`, `insertPlannedSetValues`, `insertSessionSetValues`, `alignStoredSets` (+ приватные `readExerciseName`, `findRepeated`, `assertMeasuresKnown`, `alignPlannedSets`, `alignActiveSessionSets`);
  - в выравнивании `delete plannedSetValues where plannedSetId` и `delete sessionSetValues where sessionSetId` — **без `trainerId`**;
  - импортирует `listCustomMeasures`, `toMeasureColumns`, `toStoredMeasure` из хранилища мер — вместе с импортом `measureUsage.ts` в хранилище мер это взаимная зависимость папок.
- `src/server/setValues/setValuesMapper.ts` — `RawSetValue`, `parseSetValues` с локальным `SetValuesParseResult`, структурно равным `ValidatorResult`.
- Вызывающий код (`git grep`):
  - `exercises/exercisesService.ts` — все функции мер, `alignStoredSets`, тип `DeleteCustomMeasureResult`;
  - `exercises/exerciseSeed.ts` (`insertExerciseSeed`: учётка в админке и `prod:admin:create`, `db/devTrainers.ts`) и `exercises/exerciseSeedMeasures.ts` (миграция в транзакции `db/migrate.ts`) — `replaceExerciseMeasures`;
  - `plans/plansService.ts`, `workoutSessions/workoutSessionsService.ts` — `readExerciseMeasures` и функции значений, тип `SessionSetValues`; `exerciseHistory/exerciseHistoryService.ts` — `readSessionSetValues`;
  - `plans/plansMapper.ts`, `workoutSessions/workoutSessionsMapper.ts` — `parseSetValues`, `RawSetValue`;
  - `plans/plansRoutes.ts:72`, `:123`, `workoutSessions/workoutSessionsRoutes.ts:44` — `instanceof SetValuesInputError` → `res.status(400).json({ error: error.message })`.
- `DatabaseModule` глобальный; `DatabaseService` при создании берёт `getDb()` и `getSqlite()` — одно кешированное соединение. `@nestjs/common` сам импортирует `reflect-metadata` (`node_modules/@nestjs/common/index.js`).
- Vitest `trainersAdminService.test.ts` и `devTrainers.test.ts` вызывают `insertExerciseSeed` на своей БД; `GYMMASTER_DB_PATH` задаётся до всех динамических импортов, поэтому создание сервиса при импорте моста они не ловят.
- Покрытие API-сценариями (проверено по `tests/api/exercises/exercise-measures.feature`, `tests/api/set-values/set-values.feature`, `tests/api/admin/admin-trainers.feature`):
  - закреплены: удаление неиспользуемой, чужой, готовой меры; `used` по рабочим и архивным упражнениям без значений и со значениями в плане; `recorded` для меры, убранной из упражнения; пустые значения в завершённой тренировке; выравнивание плана (с оставшейся мерой) и идущей тренировки (все меры убраны, цели тоже); неизменность завершённой тренировки; все 5 текстов отказа значений, `Поле values…`, мера другого тренера; меры стартового набора новой учётки;
  - не закреплены: `used` со значениями только в идущей тренировке (второй запрос `hasRecordedValues`); порядок `recorded` раньше `used`, когда мера и записана, и стоит в упражнении; значение и цель оставшейся меры в идущей тренировке при смене мер;
  - мера, записанная в завершённой тренировке только в цели, через API недостижима: завершение удаляет невыполненные подходы, у выполненного все значения при отметке заполнены, цель равна значениям плана на старте, записанное значение стереть нельзя, выравнивание меняет значение и цель вместе. Ветка `targetValue` переносится как есть.

## Ограничения

- Поведение HTTP и данных прежнее (предложение, «Функциональности»). Существующие сценарии не меняются.
- Направление зависимостей `setValues → measures`, без циклов и `forwardRef` (решение пользователя).
- Условие по `trainerId` — в каждом запросе к таблице с этой колонкой (решение пользователя); у всех таблиц доменов она есть (`db/schema.ts`).
- Функции синхронные и работают внутри транзакций вызывающего; границы транзакций, порядок чтений и записей, `.immediate()` у удаления меры прежние.
- Формы `{ ok, error }` у `resolve` и `DeleteCustomMeasureResult` прежние: их разбирает `exercisesService.ts` (решение прораба).
- БД не открывается при импорте моста: миграции, Vitest и прод-старт задают путь и выполняют миграции раньше первого обращения.
- Логика переносится как есть, без абстракций «на вырост» (решение пользователя).

## Решения

### 1. Состав папок

- `git mv`, затем правка на месте:
  - `src/server/exercises/exerciseMeasuresStore.ts` → `src/server/measures/measures.service.ts`;
  - `src/server/setValues/measureUsage.ts` → `src/server/measures/measureUsage.service.ts`;
  - `src/server/setValues/setValuesStore.ts` → `src/server/setValues/setValues.service.ts`;
  - `src/server/setValues/setValuesMapper.ts` → `src/server/setValues/setValues.mapper.ts`.
- Новые: `measures/measures.module.ts`, `measures/measures.mapper.ts`, `measures/measures.bridge.ts`, `setValues/setValues.module.ts`, `setValues/setValues.bridge.ts`.
- Контроллеров и `bruno/` нет: маршрутов нет.

- Git находит переименование по сходству содержимого. После перевода функций в классы сходство мало: в коммите изменения все четыре файла, включая `setValues.mapper.ts` при пороге по умолчанию, видны удалением и новым файлом, `git log --follow` и `git blame` у них начинаются с этого коммита. Так же было у сервисов клиентов и тегов типа дня (`74b2269`, `d6a82a1`). Изменение коммитится одним коммитом, как прошлые переносы.

Альтернативы:

- новые файлы и удаление старых — по истории равнозначно, отклонено решением прораба (`git mv`);
- два коммита: сначала переименования с правкой путей импорта, потом перевод на классы — история сохраняется, но перенос разбивается на коммит, который ничего не переносит, вопреки одному коммиту на изменение в прошлых переносах; история старых хранилищ доступна по их прежним путям.

### 2. Модули и направление зависимостей

```ts
@Module({ providers: [MeasuresService, MeasureUsageService], exports: [MeasuresService] })
export class MeasuresModule {}

@Module({ imports: [MeasuresModule], providers: [SetValuesService], exports: [SetValuesService] })
export class SetValuesModule {}
```

- `AppModule.imports` += `MeasuresModule`, `SetValuesModule`. Ошибка графа внедрения роняет запуск приложения — её ловит любой API-сценарий и прод-запуск.
- `MeasureUsageService` не экспортируется: снаружи нужен только результат удаления меры.
- `measures/` не импортирует ничего из `src/server/exercises/` и `src/server/setValues/`; `../../services/exercises/*` (общие модели и утилиты мер) — не серверный домен упражнений.

Альтернативы:

- поиск использования мер в `SetValuesModule`, меры импортируют его — цикл, нужен `forwardRef`, отклонено решением пользователя;
- общий модуль «меры и значения» — смешивает два домена, которые переносятся отдельно потребителями;
- `MeasureUsageService` в `exports` — открывает внутреннюю часть без потребителя.

### 3. `measures.mapper.ts` — чистые функции и типы

- `toCustomMeasure` (теперь экспортируется: им пользуется сервис), `toStoredMeasure`, `toMeasureColumns` — без изменений логики.
- Типы `MeasureUsage` и `DeleteCustomMeasureResult` — из хранилища мер, без изменений. `exercisesService.ts` импортирует `type DeleteCustomMeasureResult` из маппера.

### 4. `MeasuresService` и `MeasureUsageService`

- `@Injectable() class MeasuresService { constructor(private readonly database: DatabaseService, private readonly measureUsage: MeasureUsageService) {} }`; `@Injectable() class MeasureUsageService { constructor(private readonly database: DatabaseService) {} }`. Запросы — `this.database.db`, транзакция удаления — `this.database.sqlite.transaction((): DeleteCustomMeasureResult => { … }).immediate()`. Внедряемые классы импортируются значением.
- Методы (прежнее имя → новое):

  | Было                                                            | Стало                                                                   |
  | --------------------------------------------------------------- | ----------------------------------------------------------------------- |
  | `listCustomMeasures(trainerId)`                                 | `MeasuresService.findCustom(trainerId)`                                 |
  | `readExerciseMeasures(trainerId, exerciseId?)`                  | `MeasuresService.findByExercise(trainerId, exerciseId?)`                |
  | `resolveMeasures(trainerId, inputs)`                            | `MeasuresService.resolve(trainerId, inputs)`                            |
  | `replaceExerciseMeasures(trainerId, exerciseId, measures, now)` | `MeasuresService.replaceForExercise(…)`                                 |
  | `deleteCustomMeasure(trainerId, id)`                            | `MeasuresService.removeCustom(trainerId, id)`                           |
  | `findRecordedExercises(customMeasureId)`                        | `MeasureUsageService.findRecordedExercises(trainerId, customMeasureId)` |
  | `hasRecordedValues(customMeasureId)`                            | `MeasureUsageService.hasRecordedValues(trainerId, customMeasureId)`     |
  | `deleteEmptyValues(customMeasureId)`                            | `MeasureUsageService.removeEmptyValues(trainerId, customMeasureId)`     |

- `resolve` возвращает `ValidatorResult<readonly MeasureInput[]>` из `../common/validatorSchema.ts`; импорт `exerciseMapper.ts` удаляется. Тексты прежние.
- Условие по `trainerId` добавляется (на главной таблице запроса, как в существующих запросах с `join`):
  - `findRecordedExercises` — `eq(sessionSetValues.trainerId, trainerId)`;
  - `hasRecordedValues` — `eq(plannedSetValues.trainerId, …)` и `eq(sessionSetValues.trainerId, …)`;
  - `removeEmptyValues` — `eq(sessionSetValues.trainerId, …)`;
  - запрос упражнений с мерой в `removeCustom` — `eq(exerciseMeasures.trainerId, trainerId)`.

  Своя мера принадлежит одному тренеру (`removeCustom` сначала находит её с `trainerId`), а строки значений и мер упражнений пишутся с `trainerId` того же тренера — на корректных данных результат тот же.

- Порядок запросов, комментарии, `.immediate()` и формы результата прежние.

Альтернативы:

- `remove` вместо `removeCustom` и `findAll` вместо `findCustom` — неясно, что готовые меры не затронуты;
- тип результата оставить из `exerciseMapper.ts` — зависимость мер от упражнений, против решения прораба.

### 5. `setValues.mapper.ts`

- `RawSetValue`, `parseSetValues` — `SetValuesParseResult` заменяется на `ValidatorResult<readonly RawSetValue[]>`; текст и логика прежние.
- Чистая `findRepeated` переезжает из сервиса (экспортируется).
- Типы `SessionSetValues` и `ExerciseMeasures` (экспортируется) переезжают из сервиса. `workoutSessionsService.ts` импортирует `type SessionSetValues` из маппера.

### 6. `SetValuesService`

- `@Injectable() class SetValuesService { constructor(private readonly database: DatabaseService, private readonly measuresService: MeasuresService) {} }`; импорт мер — `MeasuresService` (значением) и чистые функции из `../measures/measures.mapper.ts`.
- Методы (прежнее имя → новое):

  | Было                                                                   | Стало                        |
  | ---------------------------------------------------------------------- | ---------------------------- |
  | `resolveSetValues(trainerId, exercise, inputs)`                        | `resolve(…)`                 |
  | `assertDoneSetFilled(trainerId, exerciseId, values, storedDoneValues)` | `assertDoneFilled(…)`        |
  | `readPlannedSetValues(trainerId, plannedExerciseIds)`                  | `findForPlannedExercises(…)` |
  | `readSessionSetValues(trainerId, sessionExerciseIds)`                  | `findForSessionExercises(…)` |
  | `insertPlannedSetValues(trainerId, plannedSetId, values)`              | `addToPlannedSet(…)`         |
  | `insertSessionSetValues(trainerId, sessionSetId, values)`              | `addToSessionSet(…)`         |
  | `alignStoredSets(trainerId, exerciseId, measures)`                     | `alignForExercise(…)`        |

  Приватные методы: `readExerciseName`, `assertMeasuresKnown` (вызывает `this.measuresService.findCustom`), `alignPlannedSets`, `alignActiveSessionSets`.

- `SetValuesInputError` удаляется; все 5 отказов — `throw new ValidationError(<прежний текст>)` из `../common/domainErrors.ts`.
- Условие по `trainerId` добавляется в выравнивании: `delete plannedSetValues where plannedSetId and trainerId`, `delete sessionSetValues where sessionSetId and trainerId`. `setId` получены чтением с тем же `trainerId` — результат тот же.
- Сигнатуры, порядок чтений и записей и комментарии прежние.

### 7. Класс ошибки на старых маршрутах

- `plansRoutes.ts` (2 места) и `workoutSessionsRoutes.ts` (1 место): `error instanceof SetValuesInputError` → `error instanceof ValidationError`, импорт из `../common/domainErrors.ts`. Ответ прежний: `error.message` у `ValidationError` — тот же текст.

Альтернатива: `instanceof DomainError` с `error.status` и `error.error` — меняет обработку и других доменных ошибок, вне объёма.

### 8. Мосты

```ts
// measures.bridge.ts
function createMeasuresService(): MeasuresService {
  const database = new DatabaseService();
  return new MeasuresService(database, new MeasureUsageService(database));
}

export function replaceExerciseMeasures(trainerId: string, exerciseId: string, measures: readonly MeasureInput[], now: string): void {
  createMeasuresService().replaceForExercise(trainerId, exerciseId, measures, now);
}
```

- `measures.bridge.ts`: `listCustomMeasures`, `readExerciseMeasures`, `resolveMeasures`, `replaceExerciseMeasures`, `deleteCustomMeasure`.
- `setValues.bridge.ts`: `resolveSetValues`, `assertDoneSetFilled`, `readPlannedSetValues`, `readSessionSetValues`, `insertPlannedSetValues`, `insertSessionSetValues`, `alignStoredSets`; своя `createSetValuesService()` собирает `SetValuesService(database, new MeasuresService(database, new MeasureUsageService(database)))`. Мост значений импортирует классы мер напрямую, не мост мер: мост не зависит от другого моста.
- Имена и сигнатуры функций прежние, логики нет: создание сервиса при вызове и один вызов метода. На уровне модуля только импорты и функции; комментарий о временности моста, как в `splitTags.bridge.ts`.
- Вызывающий код меняет только пути импорта (и класс ошибки, решение 7):
  - функции сервисов — из мостов;
  - `parseSetValues`, `RawSetValue` — из `setValues.mapper.ts`; `SessionSetValues` — из `setValues.mapper.ts`; `DeleteCustomMeasureResult` — из `measures.mapper.ts`.
- Миграция `setExistingExerciseMeasures` вызывает мост внутри транзакции `db/migrate.ts`: `new DatabaseService()` берёт то же соединение, запись идёт в той же транзакции.

Альтернативы:

- одна общая фабрика в мосте мер, которую импортирует мост значений, — мосты связаны между собой, удалять их пришлось бы вместе;
- вызов сервисов из старого кода через `NestFactory.createApplicationContext` — второй граф модулей, миграциям недоступен;
- экземпляр при импорте — открывает БД до задания пути и миграций.

### 9. Сценарии на непокрытые случаи — до переноса

Готовые шаги, новых шагов и harness-блоков нет. Пишутся и прогоняются на старом коде, остаются зелёными после переноса.

- `tests/api/exercises/exercise-measures.feature`, в конец файла:
  - `Сценарий: У меры есть значения в идущей тренировке` — упражнение «Махи» с мерой «Амплитуда» (`integer`), клиент «Анна», тренировка без плана, новый подход «Махи» «Амплитуда 45»; `Когда … удаляет свою меру "Амплитуда"`; `То API возвращает ошибку 409 с текстом "Мера «Амплитуда» стоит в упражнениях: «Махи». Сначала уберите её из них и сохраните упражнения. Значения меры в планах и идущих тренировках при этом пропадут"`, `И у созданного тренера через API свои меры:` — «Амплитуда» на месте. Ловит потерю второго запроса `hasRecordedValues` и лишнее условие в нём;
  - `Сценарий: Мера записана в завершённой тренировке и стоит в упражнении` — то же, плюс завершение тренировки; `То API возвращает ошибку 409 с текстом "Меру «Амплитуда» нельзя удалить: её значения записаны в завершённых тренировках с упражнениями: «Махи»"`. Ловит перестановку проверок `recorded` и `used`.
- `tests/api/set-values/set-values.feature`, после «Меры сменились у идущей тренировки»:
  - `Сценарий: Оставшаяся мера идущей тренировки сохраняется` — «Присед» с мерами «Вес», «Повторы», план «Вес 80, Повторы 8» и «Вес 90, Повторы 6», тренировка с плана, подход 1 «Вес 85, Повторы 10» `done`; `Когда … обновляет упражнение "Присед"` с `{ "measures": [{ "id": "reps" }, { "id": "time" }] }` и запрашивает тренировку; `То подходы "Присед" в тренировке через API:` — `Повторы 10, Время — | done | Повторы 8, Время —` и `Повторы 6, Время — | pending | Повторы 6, Время —`. Ловит потерю значений и целей оставшейся меры и путаницу значений с целями.

### 10. Правило `.cursor/rules/server-modules.mdc`

Дополняется только тем, что есть в коде, с примерами из `src/server/measures/` и `src/server/setValues/`:

- модуль без маршрутов: нет контроллера и `bruno/`, сервис — в `exports`; модуль подключается в `AppModule`;
- направление зависимостей: модуль импортирует модуль, чей сервис внедряет; циклов и `forwardRef` нет — общая часть уходит в модуль, от которого зависят оба;
- внутренний провайдер (`<name>.service.ts`, например `measureUsage.service.ts`) — в `providers`, не в `exports`;
- чистые функции и общие типы домена — в маппере; другие домены импортируют их оттуда напрямую;
- немедленная блокировка записи — `.immediate()` вместо вызова транзакции;
- мост сервиса с зависимостями: локальная функция собирает их через `new` на одном `DatabaseService`; мост не импортирует другой мост; мост вызывается и из миграций, внутри их транзакций.

Образцы в первом абзаце дополняются ссылкой на `src/server/measures/` и `src/server/setValues/` для модуля без маршрутов.

### 11. Документация `docs/code/README.md`

- Описание `app.module.ts`: модули перенесённых доменов — `ClientsModule`, `SplitTagsModule`, `MeasuresModule`, `SetValuesModule`.
- «Перенесённые домены»: меры упражнений (`src/server/measures/`, внутренний провайдер использования мер) и значения подходов (`src/server/setValues/`, зависят от мер); старые упражнения, история, планы, тренировки, стартовый набор и миграции вызывают их через `measures.bridge.ts` и `setValues.bridge.ts`.

## Обходы и допущения

- Мосты — временный обход: потребители ещё на Express и в миграциях, внедрения у них нет. Исправление первопричины — их перенос — вне объёма (предложение, «Не входит»); мост удаляется с переносом последнего потребителя. Миграции на Nest не переедут: мост мер для них может остаться, решит перенос упражнений.
- Сервисы в мостах создаются мимо контейнера Nest: состояния нет, соединение общее, экземпляр равнозначен внедрённому.
- Условие по `trainerId` ставится на главную таблицу запроса, а не на каждую таблицу `join`: так устроены существующие запросы (`readPlannedSetValues`, `readExerciseMeasures`), строки связанных таблиц пишутся с тем же `trainerId`.
- Ветка `targetValue` в поиске записанных значений через API недостижима для завершённых тренировок (текущее состояние) — сценарием не закрепляется, переносится как есть.
- История сервисов по `git log --follow` не прослеживается (решение 1): переименование не переживает перевода на классы, как у клиентов и тегов типа дня; прежняя история — по старым путям.
- `exercisesService.ts` разбирает `ValidatorResult` своим `ValidationResult` из `exerciseMapper.ts` — типы структурно равны, правка вне объёма.

## Риски

- Внедрение не собирается (`MeasureUsageService` не в `providers`, `import type` у класса после `eslint --fix`) → приложение не стартует или сборка `tsc` теряет метаданные. Мера: любой API-сценарий; запуск `dist/server/index.js`; проверка импортов без `type`.
- Мост открывает БД при импорте → прод-старт открывает БД до миграций. Мера: проверка задачи 4.1 — на уровне модуля в мостах только импорты и объявления функций. Вызов моста в транзакции миграции проверяет `tests/api/exercises/exercise-measures-migration.feature`: прод-миграция на пустой временной БД упражнений не содержит и мост не вызывает.
- Классы Nest впервые грузятся в командах миграции и создания учётки → новые строки или ошибки в выводе. Мера: `prod:db:migrate` дважды и `prod:admin:create` из сборки, сравнение вывода.
- Добавленное условие по `trainerId` или потерянный `.immediate()` меняют удаление меры → иные ответы 409/204. Мера: сценарии удаления меры в `exercise-measures.feature` (включая 2 новых); `.immediate()` — `git grep --untracked` в `measures.service.ts`.
- `instanceof` старого класса остаётся или ловится не тот класс → 500 вместо 400. Мера: сценарии текстов отказа в `set-values.feature` для создания и обновления плана и сохранения факта; `git grep --untracked SetValuesInputError` пусто.
- Выравнивание удаляет значения не того подхода → меняются планы или завершённые тренировки. Мера: сценарии «Меры сменились…» и новый из решения 9.

## Миграция и откат

Миграций данных и правок SQL нет. Откат — revert коммитов изменения.

## Стратегия проверки

- API-сценарии:
  - добавляются 3 сценария решения 9 в `tests/api/exercises/exercise-measures.feature` и `tests/api/set-values/set-values.feature`; новых шагов и harness-блоков нет. Зелёные до переноса и после;
  - остальной контракт закрепляют `tests/api/set-values/*.feature`, `tests/api/exercises/exercise-measures*.feature`, `exercise-seed.feature`, `exercise-tags-migration.feature`, `exercise-name-migration.feature`, `tests/api/admin/admin-trainers.feature` (меры стартового набора), `tests/api/exercise-history/exercise-history.feature` (чтение значений тренировок);
  - полный `npm run test:api`: 716 + 3 = 719 сценариев.
- Vitest новых тестов нет: логика не меняется, её поведение закреплено API-сценариями, а модульный тест устройства вызова не нужен. Существующие `trainersAdminService.test.ts` и `devTrainers.test.ts` пишут стартовый набор через мост мер на своей БД. Создание сервиса только при вызове они не проверяют — это проверка задачи 4.1.
- UI-тесты не нужны: наблюдаемого следствия в UI нет. Работу фронтенда с мерами и значениями проверяют `tests/e2e/exercises/exercise-measures.feature`, `tests/e2e/clients/workout-measures.feature`, `plan-editor-measures.feature`, `completed-workout-measures.feature` командой одного файла из `.agents/foreman.md`; полный e2e не нужен (решение пользователя).
- `npm run typecheck`, `npm run lint`, `npm test`. Полный `npm run typecheck` — с задачи 4.2, когда вызывающий код переключён; в группах 2 и 3 — `npm run typecheck:server` без ошибок в `src/server/measures/` и `src/server/setValues/`.
- Новые файлы до `git add` не отслеживаются: все поиски `git grep` — с `--untracked`.
- Прод-сборка: `npm run build`; на временной БД `prod:db:migrate` дважды (второй без изменений), `prod:admin:create`, `node dist/server/index.js` — стартовые упражнения с мерами, упражнение со своей мерой, план с её значением, 409 на удаление меры, пока она в упражнении. Ловит потерю метаданных в `tsc`, открытие БД мостом до миграций и новые строки в выводе команд.
- Зависимости: `git grep --untracked -nE "from '\.\./(setValues|exercises)/" -- src/server/measures` пусто.
- `git grep --untracked -nE "exerciseMeasuresStore|setValuesStore|setValuesMapper|setValues/measureUsage|SetValuesInputError"` вне `openspec/changes/archive` и папки изменения — пусто.
- Отчёт: по строке `файл:строка` на каждый из 21 запроса сервисов с условием или значением `trainerId` (`measures.service.ts` — 8, `measureUsage.service.ts` — 4, `setValues.service.ts` — 9) и таблица методов «прежнее имя → новое».

## Открытые вопросы

—
