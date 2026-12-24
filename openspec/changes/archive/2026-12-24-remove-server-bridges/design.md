# Дизайн

## Текущее состояние

- `src/server/db/client.ts` — `getSqlite()` / `getDb()`: одно соединение на процесс, открывается при первом вызове по `getDbPath()`. `DatabaseService` (`db/database.service.ts`) — класс без параметров конструктора, поля `db = getDb()`, `sqlite = getSqlite()`. Поэтому `new DatabaseService()` вне Nest и экземпляр из `DatabaseModule` (`@Global()`) работают на одном соединении.
- `src/server/db/migrate.ts`:
  - `runSqlMigration`, `hasColumn`, `runSqlMigrationUnlessColumn`, `runSqlMigrationIfColumn`, `hasTable`, `runSqlMigrationUnlessTable(filename, table, fill: () => void)` берут соединение из `getSqlite()`;
  - `runSqlMigrationUnlessTable`: в `sqlite.transaction(…)()` — `!hasTable` → `exec(sql)` → `fill()`;
  - `migrate()`: 0001–0006 → 0007 → 0009 → 0010 → 0011 (`exercise_tags`, `tagExistingSeedExercises`) → 0012 (`exercise_measures`, `setExistingExerciseMeasures`) → 0013 → `normalizeStoredExerciseNames()`;
  - `main()` при прямом запуске: `migrate()`, затем `Database migrated: ${getSqlite().name}`.
- `src/server/exercises/exerciseSeedTags.ts`:
  - `tagExistingSeedExercises()` читает все `exercises` через `getDb()`;
  - для названий из `exerciseSeed` вызывает `replaceExerciseTags` из `exercises.bridge.ts` → `new ExerciseTagsService(new DatabaseService()).replaceForExercise(…)`.
- `src/server/exercises/exerciseSeedMeasures.ts` — `setExistingExerciseMeasures()`:
  - читает `exercises` через `getDb()`;
  - для каждого упражнения вызывает `replaceExerciseMeasures` из `measures/measures.bridge.ts` → `new MeasuresService(db, new MeasureUsageService(db)).replaceForExercise(…)`;
  - меры: стартового набора или `defaultMeasures`.
- `src/server/exercises/exerciseNames.ts` — `normalizeStoredExerciseNames()`: своя транзакция на `getSqlite()`, сырой SQL.
- `src/server/db/devTrainers.ts`:
  - `devTrainerExists`, `seedDevTrainers`, `findExposedDevTrainerEmails` работают на `getDb()` / `getSqlite()`;
  - `seedDevTrainers` в транзакции вставляет тренера и вызывает `insertExerciseSeed` из `exercises.bridge.ts` → `ExerciseSeedService(db, ExerciseTagsService, MeasuresService(db, MeasureUsageService)).add(…)`.
- Вызывающие:
  - `index.ts`: `parseServerConfig` → `configureSessionCookie` → предупреждение о `cookieSecure` → `migrate()` → `findExposedDevTrainerEmails()` → предупреждение о `changeme` → `createApp`;
  - `dev.ts`: `migrate()` → `seedDevTrainers()` → `main()`;
  - `trainers/adminCli.ts` `run`: `parseAdminCliArgs` → проверка email → `migrate()` → `createTrainersContext()`;
  - `package.json`: `db:migrate`, `prod:db:migrate` (прямой запуск `migrate.ts`).
- `migrate()` и функции dev-учёток вызывают unit-тесты (`git grep --untracked`):
  - `auth/authJournal.test.ts` — напрямую;
  - через `api.migrate` в `loadDbApi`: `auth/passwordChange.test.ts`, `auth/sessionIssue.test.ts`, `splitTags/splitTagsTransaction.test.ts`, `trainers/trainers.service.test.ts`, `workoutSessions/workoutSessions.service.test.ts`, `db/devTrainers.test.ts` (ещё `seedDevTrainers`, `findExposedDevTrainerEmails`), `tests/_harness/commands/scenarioAccounts/scenarioAccountsDb.test.ts`;
  - `createApp.test.ts` — напрямую, до `Test.createTestingModule`.

  Все они берут модули динамическим импортом после того, как зададут `GYMMASTER_DB_PATH`.

- Сервисы в unit-тестах перенесённых доменов собирают `Test.createTestingModule` или `createTrainersContext`; ручной сборки `new …Service(` в тестах нет (`git grep`).
- Покрытие API-сценариями — предложение, «Входит», последний пункт. Сбой заполнения таблицы не проверяет ни один тест.
- Мосты упоминают `.cursor/rules/server-modules.mdc` (вводный абзац, два пункта с примерами) и `docs/code/README.md` (строки об упражнениях и мерах). Пример контекста без HTTP в правиле вызывает `migrate();`.
- `eslint`: `@typescript-eslint/consistent-type-imports` (`prefer: 'type-imports'`).

## Ограничения

- Прежние SQL, порядок миграций, признаки применения, границы транзакций, тексты вывода, порядок действий при старте (предложение, «Входит»).
- Параметр `database: DatabaseService` обязателен, значения по умолчанию нет. Общего помощника сборки сервисов нет (решения прораба).
- Получение доступа к БД в общем соединении (`client.ts`) и вход не меняются (предложение, «Не входит»).
- В unit-тестах меняется только способ передать БД.
- `npm run typecheck` — только с задачи, где переключён весь вызывающий код, включая тесты и обвязку.

## Решения

### 1. Сигнатуры

| Функция                                    | Было                                  | Стало                                                                    |
| ------------------------------------------ | ------------------------------------- | ------------------------------------------------------------------------ |
| `migrate`                                  | `()`                                  | `(database: DatabaseService)`                                            |
| `runSqlMigration`                          | `(filename)`                          | `(database, filename)`                                                   |
| `hasColumn` / `hasTable`                   | `(table, …)`                          | `(database, table, …)`                                                   |
| `runSqlMigrationUnlessColumn` / `IfColumn` | `(filename, table, column)`           | `(database, filename, table, column)`                                    |
| `runSqlMigrationUnlessTable`               | `(filename, table, fill: () => void)` | `(database, filename, table, fill: (database: DatabaseService) => void)` |
| `tagExistingSeedExercises`                 | `()`                                  | `(database: DatabaseService)`                                            |
| `setExistingExerciseMeasures`              | `()`                                  | `(database: DatabaseService)`                                            |
| `normalizeStoredExerciseNames`             | `()`                                  | `(database: DatabaseService)`                                            |
| `devTrainerExists`                         | `(email)`                             | `(database, email)`                                                      |
| `seedDevTrainers`                          | `()`                                  | `(database: DatabaseService)`                                            |
| `findExposedDevTrainerEmails`              | `()`                                  | `(database: DatabaseService)`                                            |

- Параметр первый. Внутри: `database.sqlite` вместо `getSqlite()`, `database.db` вместо `getDb()`.
- Параметр получают только функции, которые обращаются к БД. `readMigration(filename)` читает файл и не меняется: неиспользуемый параметр запрещает `noUnusedParameters` (`tsconfig.base.json`).
- `fill` получает `database`, а не замыкание: `migrate` передаёт функции по ссылке, как сейчас.

  ```ts
  runSqlMigrationUnlessTable(database, "0011_exercise_tags.sql", "exercise_tags", tagExistingSeedExercises);
  ```

- `runSqlMigrationUnlessTable` вызывает `fill(database)` там же, где `fill()`: внутри транзакции, после `exec`.
- Импорт `DatabaseService`:
  - значением — где класс создаётся через `new`: точки входа, `migrate.ts` (`main()`), тесты (динамическим импортом, как уже в `createApp.test.ts` и `scenarioAccountsDb.test.ts`);
  - `import type` — где класс только в сигнатуре: `exerciseSeedTags.ts`, `exerciseSeedMeasures.ts`, `exerciseNames.ts`, `devTrainers.ts` (правило eslint `consistent-type-imports`).

  Правило о внедряемых классах (`server-modules.mdc`, последний пункт) касается конструкторов провайдеров Nest; здесь функции.

Альтернатива: параметр `{ db, sqlite }` или голые `Database` / drizzle — тогда сервисы, которые принимают `DatabaseService`, создать не из чего.
Альтернатива: значение по умолчанию `= new DatabaseService()` — зависимость не видна в вызове (решение прораба).

### 2. Сервисы через `new` у трёх мест

Сервис создаётся один раз на вызов функции верхнего уровня, до цикла, на переданном `database`:

- `tagExistingSeedExercises`: `const exerciseTags = new ExerciseTagsService(database);`, в цикле — `exerciseTags.replaceForExercise(…)`;
- `setExistingExerciseMeasures`: `const measuresService = new MeasuresService(database, new MeasureUsageService(database));`;
- `seedDevTrainers`: `const exerciseSeed = new ExerciseSeedService(database, new ExerciseTagsService(database), new MeasuresService(database, new MeasureUsageService(database)));`, в транзакции — `exerciseSeed.add(id, now)`.

Создание сервисов ничего не пишет и не открывает: вынос из цикла поведение не меняет. Запись идёт внутри транзакции вызывающего, на том же соединении. Порядок чтений и записей прежний.

Альтернатива: общий помощник сборки сервисов — мест три, состав разный (решение прораба).
Альтернатива: контекст Nest (`createApplicationContext`) — миграции выполняются до старта приложения; dev-сервер и команды создают контекст после миграций.

### 3. Точки входа

Один `const database = new DatabaseService();` в том месте, где сейчас первый вызов открывает БД:

- `index.ts`: после предупреждения о `cookieSecure`, перед `migrate(database)`; затем `findExposedDevTrainerEmails(database)`.
- `dev.ts`: перед `migrate(database)`; затем `seedDevTrainers(database)`.
- `adminCli.ts` `run`: после проверки email, `migrate(new DatabaseService())`. Сервис учёток по-прежнему берётся из `createTrainersContext()`: его `DatabaseService` из `DatabaseModule` работает на том же соединении.
- `migrate.ts` `main()`: `const database = new DatabaseService(); migrate(database); console.info(\`Database migrated: ${database.sqlite.name}\`);`.

Вывод и коды выхода прежние: строки и момент открытия БД те же.

### 4. Удаление мостов

- Удаляются `src/server/exercises/exercises.bridge.ts` и `src/server/measures/measures.bridge.ts`.
- В `migrate.ts`, `devTrainers.ts` и `src/server/exercises/` не остаётся `getDb` / `getSqlite` и импорта `db/client.ts`.
- `client.ts`, `DatabaseService` и `auth/` не меняются.

### 5. Тесты: способ передать БД

Тест создаёт `DatabaseService` сам, после динамического импорта, в том же месте, где сейчас вызывает `migrate()`:

- в `loadDbApi` поле `migrate` остаётся `migrate(): void`, его значение — `() => migrate(new DatabaseService())`. Вызовы `api.migrate()` в тестах не меняются;
- `devTrainers.test.ts`: так же `seedDevTrainers` и `findExposedDevTrainerEmails` в `api`;
- `authJournal.test.ts` и `createApp.test.ts`: `migrate(new DatabaseService())`; `DatabaseService` берётся тем же динамическим импортом.

Тесты входа меняются только этим вызовом (предложение, «Входит»). Случаи и проверки прежние.

### 6. Unit-тест сбоя заполнения — `src/server/db/migrate.test.ts`

Тест новый: у `migrate` своего теста нет, `devTrainers.test.ts` проверяет учётки. Единица покрытия — `runSqlMigrationUnlessTable`, через публичный `migrate`, без экспорта.

- Своя временная БД через `GYMMASTER_DB_PATH`, модули — динамическим импортом, как в соседних тестах.
- Подготовка, до первого `migrate`:
  - SQL файлов `0001`–`0007` и `0010` из `src/server/db/migrations` по порядку прямо на `database.sqlite`. `0009` пропускается: она удаляет `planned_exercises.rest_seconds`, которой в нынешней `0004` нет, и падает на `no such column`. `migrate` выполняет её только при наличии колонки (`runSqlMigrationIfColumn`), обвязка тоже её пропускает (`tests/_harness/commands/productionServer/setColumnsDatabase.ts`);
  - тренер; его упражнения: «Жим лёжа» (стартовый набор, не в архиве), «Планка» (стартовый набор, в архиве, мера `time` отличает её от мер по умолчанию), «Тяга сумо» (не из набора).
- Причина отказа — данные самой БД, без мока: упражнение с `trainer_id` несуществующего тренера, вставленное при `PRAGMA foreign_keys = OFF`. Затем `foreign_keys = ON`. Вставка тега или меры для него нарушает внешний ключ `trainer_id → trainers`. Причина устраняется удалением этого упражнения.
- Один тест, шаги по порядку:
  1. Битое упражнение с названием из набора («Отжимания»). `migrate` бросает. Таблиц `exercise_tags` и `exercise_measures` нет.
  2. Битое удалено, добавлено битое с названием не из набора. `migrate` бросает: теги такое упражнение пропускают, падает 0012. `exercise_tags` есть и заполнена: «Жим лёжа» и «Планка» — теги набора, у «Тяги сумо» тегов нет. `exercise_measures` и `custom_measures` нет.
  3. Битое удалено. `migrate` проходит. Меры: «Жим лёжа» — `weight, reps`, «Планка» — `time`, «Тяга сумо» — `weight, reps` по `position`. Теги прежние.
  4. Снимок БД: схема из `sqlite_master` и все строки всех таблиц в порядке `rowid`. Ещё один `migrate`, снимок равен прежнему.

  Так одним тестом закрыты обе таблицы, без удвоения.

- Мутация, на которой тест падает: в `runSqlMigrationUnlessTable` `fill` вызывается после транзакции. На шаге 1 тогда остаётся пустая `exercise_tags`. Проверяется на старом коде и после правок.
- Остаётся зелёным после правок: меняется только способ передать БД в тесте (решение 5).

Альтернатива: подмена `MeasuresService.prototype.replaceForExercise` через `vi.spyOn` — отказ не из БД, на старом коде шпион подменяет класс внутри моста.
Альтернатива: отдельная БД на каждую таблицу (`vi.resetModules`) — удваивает подготовку и тест.

### 7. Правило и документация

- `.cursor/rules/server-modules.mdc`:
  - во вводном абзаце вместо мостов — «Код вне контейнера (миграции, dev-учётки) — по `src/server/db/migrate.ts` и `src/server/db/devTrainers.ts`»;
  - два пункта о мостах заменяет один: код, который работает до старта Nest, получает `DatabaseService` обязательным параметром от точки входа, нужные сервисы создаёт сам через `new` на нём, пишет внутри транзакции вызывающего на том же соединении; точка входа создаёт один `DatabaseService` там, где открывается БД. Пример — `setExistingExerciseMeasures`;
  - в примере контекста без HTTP: `migrate(new DatabaseService());`.
- `docs/code/README.md`: в строке об упражнениях и строке о мерах мосты заменяются на «миграции и создание dev-учёток создают сервисы сами на переданном `DatabaseService`, внутри своих транзакций». Строку о служебных командах дополнить: точка входа передаёт миграциям `DatabaseService`.

### Обходы и допущения

- `adminCli.ts` создаёт `DatabaseService` для миграций отдельно от контекста Nest: соединение общее (`client.ts`), передавать экземпляр в контекст незачем.
- Запросы миграций к `exercises`, `exercise_tags`, `exercise_measures` без условия по `trainerId` — исключение (решение прораба): миграция правит данные всех тренеров. Запись тегов и мер идёт с `trainerId` строки упражнения.
- Тест сбоя временно выключает `foreign_keys`, чтобы вставить упражнение несуществующего тренера: другого способа вызвать отказ вставки из самой БД без правки схемы нет.

## Риски

- Пропущен вызов без `database` → `npm run typecheck` (параметр обязателен) после задачи переключения.
- `DatabaseService` создан раньше, чем задан путь к БД (импорт, верх модуля) → создание только в точке входа после разбора окружения или аргументов. В тестах — после динамического импорта. Проверяется прод-сборкой на временной БД и unit-тестами с временными БД.
- `import type` для класса, который точка входа создаёт через `new` → ошибка проверки типов (`TS1361`), ловит `typecheck`.
- Порядок в `index.ts` сдвинулся → запуск сервера из сборки: предупреждения и их порядок прежние.
- Dev-сервер прораба падает во время правок → поднимется сам. Если не поднялся — запустить свой под Node 24 на `data/gymmaster.db`.

## Миграция и откат

Схема и данные не меняются. Откат — возврат коммита.

## Стратегия проверки

- `.feature` не создаются и не меняются; новых шагов и harness-блоков нет. Поведение закрепляют существующие API-сценарии:
  - баз до обновления: `exercise-tags-migration`, `exercise-measures-migration`, `exercise-name-migration`, `set-values-migration`, `legacy-sets` — заполнение 0011 и 0012, приведение названий, без повтора после перезапуска;
  - `deploy/production-server.feature`, сценарии учёток и команд `admin:*` — старт сервера и команды по исходникам.
- UI-тесты не нужны: наблюдаемого пользователем следствия нет. Регресс справочника упражнений проверяет e2e одного файла `tests/e2e/exercises/exercise-directory.feature` (решение пользователя: полный e2e не нужен).
- Vitest:
  - новый `migrate.test.ts` покрывает `runSqlMigrationUnlessTable` целиком, через публичный `migrate`, без экспорта. Её контракт — четыре шага теста: откат создания таблицы при отказе заполнения (шаги 1, 2), создание с заполнением (шаг 2 для тегов, шаг 3 для мер), повтор после исправления данных (шаги 2, 3), пропуск уже созданной таблицы (шаг 4). Логика нетривиальна: транзакция охватывает DDL и заполнение кодом домена. Ловит вынос заполнения из транзакции и потерю признака применения;
  - `devTrainers.test.ts` — создание dev-учёток со стартовым набором на новой БД и поиск учёток с `changeme` после переключения;
  - остальные тесты (решение 5) — что точки входа в тестах передают БД.
- `npm run typecheck` — ловит вызовы без `database` и `import type` у создаваемого класса.
- `npm run lint`, `npm test`, полный `npm run test:api` — общий регресс.
- Прод-сборка на временной БД (`GYMMASTER_DB_PATH`): `npm run build`; `prod:db:migrate` дважды — вывод прежний, дампы после первого и второго запуска равны; `prod:admin:create`; `node dist/server/index.js` на свободном порту — с учёткой `first-admin@local` с паролем `changeme` (создана `prod:admin:create -- first-admin@local`) появляется предупреждение. Ловит то, чего нет в исходниках: импорты и `import type` в сборке `tsc`, порядок открытия БД в собранных точках входа.
- Поиск: мостов нет (`git ls-files -co --exclude-standard | grep "\.bridge\."` пусто, `git grep --untracked -nP '\.bridge|(^|[^а-яё])[Мм]ост' -- .cursor docs/code src/server` пусто); `git grep --untracked -nwE 'getDb|getSqlite' -- src/server ':!*.test.ts'` (целые слова: без `getDbPath` в `backup.ts` и `config.ts`) — только `db/client.ts`, `db/database.service.ts`, `auth/`.

## Открытые вопросы

—
