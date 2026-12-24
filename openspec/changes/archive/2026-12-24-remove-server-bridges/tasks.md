# Задачи

Окружение команд:

- Тесты, сборка и серверы — под Node 24: `export PATH=$HOME/.nvm/versions/node/v24.23.0/bin:$PATH`.
- OpenSpec — `PATH=$HOME/.nvm/versions/node/v22.20.0/bin:$PATH openspec …`.
- Один `.feature` — командой из `.agents/foreman.md`. `npm run test:api -- <путь>` и `npm run test:e2e -- <путь>` гоняют весь набор.
- Долгие прогоны — в фоне, отдельным процессом, вывод и код выхода — в файлах. API и e2e — по одному: у них общая dev-БД. Во время прогонов файлы в `src/` не править: dev-сервер перезапустится.
- Dev-сервер на 127.0.0.1:5173 запущен прорабом и перезапускается сам. Не останавливать без нужды. Пока не закончена группа 2, он может падать и подниматься. Если он упал и не поднялся, запустить свой (`npm run dev` под Node 24 на `data/gymmaster.db`) и оставить работать. Второй экземпляр без нужды не запускать: он занимает порт HMR 24678. Dev-БД не удалять и не пересоздавать.
- `git stash` не использовать. Мутации возвращать обратной правкой или копированием файла, не `git checkout`.
- Поиск по коду — `git grep --untracked`.
- `npm run typecheck` — с 2.4, где переключён весь вызывающий код, включая тесты и обвязку. До этого — `npm run typecheck:server`, ошибки только в файлах, которые ещё не переключены.
- Временные файлы и БД — в scratchpad. CLI `sqlite3` нет: снимок БД — скриптом Node на `better-sqlite3` из `node_modules` проекта (схема из `sqlite_master` и строки всех таблиц по `rowid`).
- Спецификаций нет (`skip_specs: true`): все задачи технические. Поведение закрепляют существующие API-сценарии и новый unit-тест из 1.1. `.feature` и коллекция Bruno не меняются.

## 1. До правок — на старом коде (техническая)

- [x] 1.1 `src/server/db/migrate.test.ts` по решению 6 дизайна:
  - временная БД, SQL `0001`–`0007` и `0010`, без `0009`;
  - тренер и упражнения «Жим лёжа», архивная «Планка», «Тяга сумо»;
  - битое упражнение несуществующего тренера при `foreign_keys = OFF`;
  - один тест из четырёх шагов: отказ 0011 — нет `exercise_tags` и `exercise_measures`; отказ 0012 — `exercise_tags` заполнена, нет `exercise_measures` и `custom_measures`; успех — меры и теги по упражнениям; ещё один `migrate` — снимок БД прежний;
  - `migrate` вызывается так, как его вызывают соседние тесты сейчас (`migrate()`).

  Проверка:
  - `git diff --stat HEAD -- src ':!src/server/db/migrate.test.ts'` пусто;
  - `npx vitest run --config vitest.unit.config.ts src/server/db/migrate.test.ts` зелёный;
  - мутация: в `runSqlMigrationUnlessTable` вызвать `fill()` после транзакции, а не внутри → тест падает на шаге 1 (`exercise_tags` есть). Вернуть обратной правкой, `git diff HEAD -- src/server/db/migrate.ts` пуст, тест зелёный.

- [x] 1.2 База команд и старта из сборки на старом коде: `npm run build`; временный каталог в scratchpad, `GYMMASTER_DB_PATH=<каталог>/base.db`:
  - `npm run prod:db:migrate --silent` дважды; stdout, stderr и код каждого — в файлы; снимок БД после первого и после второго запуска;
  - `printf 'changeme\n' | npm run prod:admin:create --silent -- first-admin@local` — stdout, stderr, код;
  - `node dist/server/index.js` в фоне на свободном `PORT`, ждать строку `GymMaster http://…`, остановить; вывод — в файл.

  Проверка:
  - оба запуска миграций — код 0, одна строка `Database migrated: <путь>`, stderr пуст, снимки равны;
  - создание — код 0, `Создан администратор first-admin@local`;
  - вывод сервера содержит `В БД есть активные dev-учётки с паролем changeme: first-admin@local. …` раньше строки `GymMaster http://…`;
  - файлы с выводом сохранены для 3.4.

## 2. Доступ к БД параметром, удаление мостов, правило и документация (техническая)

Задачи 2.1–2.4 — одной серией правок, без прогонов API и e2e между ними.

- [x] 2.1 Миграции по решениям 1, 2:
  - `migrate.ts`: `migrate` и функции, которые обращаются к БД (`runSqlMigration`, `hasColumn`, `runSqlMigrationUnlessColumn`, `runSqlMigrationIfColumn`, `hasTable`, `runSqlMigrationUnlessTable`), — с `database: DatabaseService` первым параметром; `readMigration(filename)` не меняется; `fill: (database: DatabaseService) => void`, вызов `fill(database)` в той же транзакции; `main()` — один `new DatabaseService()`, вывод `database.sqlite.name`;
  - `exerciseSeedTags.ts` — `new ExerciseTagsService(database)` до цикла;
  - `exerciseSeedMeasures.ts` — `new MeasuresService(database, new MeasureUsageService(database))` до цикла;
  - `exerciseNames.ts` — `database.sqlite`.

  Проверка:
  - `git grep --untracked -nwE 'getDb|getSqlite|client\.ts|bridge' -- src/server/db/migrate.ts src/server/exercises/exerciseSeedTags.ts src/server/exercises/exerciseSeedMeasures.ts src/server/exercises/exerciseNames.ts` пусто;
  - `git diff HEAD -- src/server/db/migrate.ts`: `readMigration` не тронута; SQL-файлы, их порядок, признаки (`table`, `column`) и места `transaction` не меняются;
  - `npm run typecheck:server 2>&1 | grep -E "migrate\.ts|exerciseSeed|exerciseNames"` — ошибок в этих файлах нет, кроме вызова `migrate()` без аргумента у ещё не переключённых вызывающих.

- [x] 2.2 `devTrainers.ts` по решениям 1, 2: `devTrainerExists`, `seedDevTrainers`, `findExposedDevTrainerEmails` с `database`; `ExerciseSeedService` создаётся один раз до цикла, `exerciseSeed.add(id, now)` — внутри прежней транзакции `database.sqlite.transaction(…)()`. Проверка: `git grep --untracked -nwE 'getDb|getSqlite|client\.ts|bridge' -- src/server/db/devTrainers.ts` пусто; порядок `devTrainerExists` → хеширование → транзакция прежний (`git diff`).

- [x] 2.3 Точки входа и мосты по решениям 3, 4:
  - `index.ts`, `dev.ts`, `trainers/adminCli.ts` — `DatabaseService` создаётся на месте прежнего `migrate()` и передаётся в `migrate` и функции dev-учёток;
  - удалить `src/server/exercises/exercises.bridge.ts` и `src/server/measures/measures.bridge.ts`.

  Проверка:
  - `git ls-files -co --exclude-standard | grep "\.bridge\."` пусто;
  - `git grep --untracked -nwE 'getDb|getSqlite' -- src/server ':!*.test.ts'` — только `db/client.ts`, `db/database.service.ts` и `auth/`;
  - в `index.ts` строки предупреждения о `cookieSecure` идут раньше `new DatabaseService()`, в `adminCli.ts` — проверка email раньше `new DatabaseService()`.

- [x] 2.4 Unit-тесты и обвязка по решению 5: `authJournal.test.ts`, `passwordChange.test.ts`, `sessionIssue.test.ts`, `createApp.test.ts`, `splitTagsTransaction.test.ts`, `trainers.service.test.ts`, `workoutSessions.service.test.ts`, `devTrainers.test.ts`, `migrate.test.ts` (из 1.1), `tests/_harness/commands/scenarioAccounts/scenarioAccountsDb.test.ts` — передают `new DatabaseService()`. Проверка:
  - `git diff HEAD -- '*.test.ts' ':!src/server/db/migrate.test.ts'` — только динамический импорт `DatabaseService` и аргумент вызовов `migrate`, `seedDevTrainers`, `findExposedDevTrainerEmails`; названия `it` и проверки не меняются;
  - `npm run typecheck` зелёный;
  - `npx eslint --fix` на изменённых файлах, затем по решению 1: значением `DatabaseService` импортирован в точках входа, в `migrate.ts` и динамическим импортом в тестах; `import type` — в `exerciseSeedTags.ts`, `exerciseSeedMeasures.ts`, `exerciseNames.ts`, `devTrainers.ts`, где класс только в сигнатуре; `npm run lint` зелёный;
  - `npm test` зелёный, в нём `migrate.test.ts`, `devTrainers.test.ts` (создание dev-учёток со стартовым набором на новой БД, поиск учёток с `changeme`), тесты входа;
  - мутация 1.1 повторно на новом коде: `fill(database)` после транзакции → `migrate.test.ts` падает на шаге 1; вернуть обратной правкой, тест зелёный.

- [x] 2.5 `.cursor/rules/server-modules.mdc` по решению 7: вводный абзац; два пункта о мостах — одним пунктом о коде вне контейнера с примером `setExistingExerciseMeasures`; пример контекста без HTTP — `migrate(new DatabaseService());`. Остальные пункты не меняются. Проверка: `git grep --untracked -nP '\.bridge|(^|[^а-яё])[Мм]ост' -- .cursor` пусто; каждое имя из нового пункта и примеров находится `git grep --untracked` в `src/server`: `setExistingExerciseMeasures(database`, `new MeasureUsageService(database)`, `migrate(new DatabaseService())` или `migrate(database)`.

- [x] 2.6 `docs/code/README.md` по решению 7. Проверка: `git grep --untracked -nP '\.bridge|(^|[^а-яё])[Мм]ост' -- docs/code` пусто; каждая относительная ссылка в изменённых строках указывает на существующий путь (`ls` от `docs/code/`); `npm run lint` зелёный.

- [x] 2.7 Dev-сервер после правок: `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5173/api/exercises` отвечает (не ошибка соединения). Если сервер прораба не поднялся — свой по окружению команд. Проверка: ответ 403 без входа; в выводе своего сервера, если он запускался, нет ошибок запуска.

## 3. Итоговая проверка (техническая)

- [x] 3.1 `npm run typecheck`, `npm run lint`, `npm test`. Проверка: все зелёные.

- [x] 3.2 Полный `npm run test:api` в фоне. Проверка: зелёный, 758 сценариев; среди них `exercise-tags-migration`, `exercise-measures-migration`, `exercise-name-migration`, `set-values-migration`, `legacy-sets`, `deploy/production-server`; `git diff --stat HEAD -- tests/api` пусто. После прогона `timeout 60 npm run test:cleanup -- --dry-run` — `Учётки сценария: 0` и код 0.

- [x] 3.3 После 3.2, не параллельно с ним: `tests/e2e/exercises/exercise-directory.feature` командой e2e из `.agents/foreman.md`. Полный `npm run test:e2e`, которого требует `openspec/config.yaml`, не запускается: решение пользователя — полный прогон только у части задач переноса. Проверка: все сценарии файла зелёные; затем `timeout 60 npm run test:cleanup -- --dry-run` — `Учётки сценария: 0`.

- [x] 3.4 Команды и старт из сборки — как в 1.2, на новой временной БД `<каталог>/new.db`, после `npm run build` с новым кодом. Проверка:
  - stdout, stderr и коды миграций и создания совпадают с 1.2 с точностью до пути БД;
  - снимок после второго `prod:db:migrate` равен снимку после первого;
  - вывод сервера совпадает с 1.2 с точностью до пути и порта, предупреждение о `first-admin@local` есть и стоит раньше строки `GymMaster http://…`;
  - каждый процесс завершился сам или остановлен, временный каталог удалён.

- [x] 3.5 Остатки: `git ls-files -co --exclude-standard | grep "\.bridge\."`; `git grep --untracked -nP '\.bridge|(^|[^а-яё])[Мм]ост' -- .cursor docs/code src/server`; `git grep --untracked -nwE 'getDb|getSqlite' -- src/server ':!*.test.ts'`. Проверка: первое и второе пусто; третье — только `db/client.ts`, `db/database.service.ts` и `auth/`.

- [x] 3.6 Отчёт реализатора:
  - `файл:строка` на каждый запрос миграций к таблице с колонкой `trainerId` без условия по ней — допустимое исключение (решение прораба): миграция правит данные всех тренеров;
  - результаты мутаций из 1.1 и 2.4;
  - замеченные неудобные места — строкой каждое, без правок.

  Проверка: каждая указанная строка — запрос к `exercises`, `exercise_tags` или `exercise_measures` в `exerciseSeedTags.ts`, `exerciseSeedMeasures.ts` или `exerciseNames.ts`.
