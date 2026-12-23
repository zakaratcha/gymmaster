# Задачи

Окружение команд:

- Тесты, сборка и серверы — под Node 24: `export PATH=$HOME/.nvm/versions/node/v24.23.0/bin:$PATH`.
- OpenSpec — `PATH=$HOME/.nvm/versions/node/v22.20.0/bin:$PATH openspec …`.
- Один `.feature` — командой из `.agents/foreman.md`. `npm run test:api -- <путь>` и `npm run test:e2e -- <путь>` гоняют весь набор.
- Долгие прогоны — в фоне и по одному: у API и e2e общая dev-БД.
- Dev-сервер на 127.0.0.1:5173 запущен прорабом и перезапускается сам. Не останавливать без нужды. Если он упал и не поднялся, запустить свой (`npm run dev` под Node 24 на `data/gymmaster.db`) и оставить работать. Второй экземпляр без нужды не запускать: он занимает порт HMR 24678. Dev-БД не удалять и не пересоздавать. `git stash` не использовать.
- После 2.1 dev-сервер падает на импорте `exercisesService.ts` из `exercisesRoutes.ts` и поднимается сам после 4.3: свой не запускать, API-прогоны между 2.1 и 4.3 не делать.
- Поиск по коду — `git grep --untracked`; переименования — `git diff -M` с папкой или обоими путями.
- Спецификаций нет (`skip_specs: true`): все задачи технические. Контракт закрепляют существующие сценарии и 11 новых из группы 1; существующие сценарии не меняются. Коллекция Bruno не меняется: запросы и ответы API прежние.

## 1. Сценарии на непокрытые случаи — до переноса (техническая)

- [x] 1.1 Два новых шага (решение 9 дизайна):
  - `tests/_harness/apiSteps/exercises.steps.ts`: `я запрашиваю список упражнений через API с includeArchived {string}` — сырой `GET /api/exercises?includeArchived=<encodeURIComponent(значение)>` с cookie администратора через `sendRawRequest`, cookie — `buildCookieHeader(await ensureUserCookies('Администратор'))` (`roleCookie` из `httpContract.steps.ts` не экспортируется); ответ — в `this.httpResponse`, при статусе 200 список из тела — в `this.exercises`, иначе `this.exercises = undefined`;
  - `tests/_harness/apiSteps/exerciseHistory.steps.ts`: `я запрашиваю историю упражнения {string} у несуществующего клиента через API` — `readHistory` с id клиента `00000000-0000-0000-0000-000000000000`.

  Делается до любых правок `src/server`. Проверка: `npm run typecheck:e2e` зелёный; `git diff --stat HEAD -- src` пусто.

- [x] 1.2 Сценарии решения 9 по `.cursor/rules/gherkin.mdc` — 11 штук:
  - `tests/api/http-contract/error-responses.feature`: «Запрос упражнения без тела» (`POST /api/exercises`, `PATCH /api/exercises/00000000-0000-0000-0000-000000000000`), «Тело правки проверяется раньше поиска упражнения», «Неизвестная мера у отсутствующего упражнения»;
  - `tests/api/exercises/exercises.feature`: «Архивные не возвращаются при includeArchived не true» с примерами `1`, `TRUE`, `false`, пустое значение; рабочее «Жим» — шагом `Допустим существует упражнение "Жим"`;
  - `tests/api/exercise-history/exercise-history.feature`: «Несуществующий клиент»;
  - `tests/api/exercises/exercise-tags.feature`: «Отказ из-за меры при правке не меняет теги» с примерами «Неизвестная мера: power» и «Мера «Вес» уже есть».

  Проверка:
  - `git diff --stat HEAD -- src` пусто; `git diff HEAD -- tests/api` — только добавленные строки в четырёх файлах;
  - четыре файла целиком зелёные командой API из `.agents/foreman.md` на старом коде, 11 новых сценариев — `passed`;
  - мутации старого кода, по одной, каждая возвращается до следующей (`git diff -- src` снова пуст), падает указанный сценарий:
    - в `validateCreateExerciseInput` и `validateUpdateExerciseInput` тело не объект — разбирать как `{}` вместо отказа → «Запрос упражнения без тела»;
    - в `PATCH /:id` `exercisesRoutes.ts` ответ 404 по `getExerciseById` перед проверкой тела → «Тело правки проверяется раньше поиска упражнения»;
    - в `updateExercise` `resolveMeasures` раньше поиска упражнения → «Неизвестная мера у отсутствующего упражнения»;
    - `parseIncludeArchived` → `value !== undefined` → все примеры «Архивные не возвращаются…»;
    - в `getExerciseHistory` при отсутствующем клиенте продолжать с `clientName: ''` → «Несуществующий клиент»;
    - в `updateExercise` `replaceExerciseTags` раньше проверки мер → оба примера «Отказ из-за меры при правке не меняет теги»;
  - `npm run lint` зелёный (в нём gherkin-lint).

## 2. Модуль упражнений (техническая)

- [x] 2.1 `git mv` по таблице решения 1 дизайна: `exercisesService.ts` → `exercises.service.ts`, `exerciseMapper.ts` → `exercises.mapper.ts`, `exerciseTagsStore.ts` → `exerciseTags.service.ts`, `exerciseUsage.ts` → `exerciseUsage.service.ts`, `exerciseSeed.ts` → `exerciseSeed.service.ts` в `src/server/exercises/`. Дальнейшие правки — в этих файлах. Проверка: `git status` показывает пять `renamed:`.

- [x] 2.2 `exercises.mapper.ts` (решение 4): `ValidationResult` → `ValidatorResult` из `../common/validatorSchema.ts`; добавить `validateIncludeArchivedQuery`, перенести чистые `toExerciseTags` из `exerciseTags.service.ts` и `areMeasuresSame` из `exercises.service.ts` (экспорт); `formatMeasureInUseError` и `formatMeasureRecordedError` перенести в `src/server/measures/measures.mapper.ts` без изменений текста. Тексты валидаторов и логика прежние. Проверка: `git diff -M HEAD -- src/server/exercises/exerciseMapper.ts src/server/exercises/exercises.mapper.ts` — замена типа, добавленные и убранные объявления, без правок тел валидаторов; в маппере нет `DatabaseService`, `getDb`, `@Injectable`.

- [x] 2.3 Меры — отказы доменными ошибками (решение 7): `MeasuresService.resolve` возвращает `void` и бросает `ValidationError` с прежними текстами; `removeCustom` возвращает `void` и бросает `NotFoundError` / `ConflictError(formatMeasureRecordedError(…))` / `ConflictError(formatMeasureInUseError(…))`; удалить `DeleteCustomMeasureResult` и `MeasureUsage` из `measures.mapper.ts`. Порядок проверок, запросы и `.immediate()` прежние. Проверка: `git grep --untracked -nE "DeleteCustomMeasureResult|MeasureUsage\b|ok: false" -- src/server/measures` пусто; `git grep --untracked -n "\.immediate()" -- src/server/measures/measures.service.ts` — одна строка; `git grep --untracked -nE "from '\.\./(exercises|exerciseHistory|setValues)/" -- src/server/measures` пусто.

- [x] 2.4 `ExerciseTagsService` и `ExerciseUsageService` (решение 5): `@Injectable()`, `DatabaseService` в конструкторе (импорт значением), методы `findByExercise`, `findCustom`, `replaceForExercise` и `findUsedIds` с прежними параметрами; запросы — `this.database.db`; логика и комментарии прежние. Проверка: `git grep --untracked -nE "getDb|getSqlite" -- src/server/exercises/exerciseTags.service.ts src/server/exercises/exerciseUsage.service.ts` пусто; 4 и 2 запроса, у каждого условие или значение `trainerId`.

- [x] 2.5 `ExerciseSeedService` (решение 5): `@Injectable()`, конструктор `(database, exerciseTags: ExerciseTagsService, measuresService: MeasuresService)`, метод `add(trainerId, now)` с прежней логикой; реэкспорт `exerciseSeedNames` удалить. Проверка: `git grep --untracked -nE "getDb|bridge|exerciseSeedNames" -- src/server/exercises/exerciseSeed.service.ts` пусто.

- [x] 2.6 `ExercisesService` (решение 5): `@Injectable()`, конструктор `(database, exerciseTags, exerciseUsage, measuresService, setValuesService)`; методы `findAll` (async), `findOne`, `create`, `update`, `remove`, `findCustomTags`, `findCustomMeasures`, `removeCustomMeasure` с `trainer: AuthContext`; отказы — `NotFoundError`, отказ мер — из `resolve`; `create` и `update` — `this.database.sqlite.transaction(…).immediate()`, `remove` — обычная транзакция; порядок в `update` — поиск упражнения, `resolve`, записи; выравнивание — `this.setValuesService.alignForExercise`. Комментарии и порядок запросов прежние. Проверка: `git grep --untracked -nE "getDb|getSqlite|bridge|return undefined|ValidatorResult|ok: false" -- src/server/exercises/exercises.service.ts` пусто; `git grep --untracked -n "\.immediate()" -- src/server/exercises/exercises.service.ts` — две строки; 9 запросов с условием или значением `trainerId`.

- [x] 2.7 `ExercisesController` и `ExercisesModule` (решения 2, 3): контроллер `@Controller('exercises')` с методами в порядке `findAll`, `create`, `findCustomTags`, `findCustomMeasures`, `removeCustomMeasure` (`@HttpCode(204)`), `findOne`, `update`, `remove`, комментарий о порядке; `@Query('includeArchived', { schema: validatorSchema(validateIncludeArchivedQuery) })`; модуль — `imports: [MeasuresModule, SetValuesModule]`, четыре провайдера, без `exports`; `AppModule.imports` += `ExercisesModule`. Проверка: `npm run typecheck:server 2>&1 | grep -E "src/server/(exercises|measures)/" | grep -vE "exerciseSeed(Tags|Measures)\.ts|exercisesRoutes\.ts|\.bridge\.ts"` пусто (ошибки старых маршрутов, мостов и кода миграций уходят в группе 4); в контроллере нет `@Req`, `@Res`, `if`; `git grep --untracked -n exports -- src/server/exercises/exercises.module.ts` пусто.

## 3. Модуль истории упражнения (техническая)

- [x] 3.1 `git mv src/server/exerciseHistory/exerciseHistoryService.ts src/server/exerciseHistory/exerciseHistory.service.ts`; `exerciseHistory.mapper.ts` с чистой `groupHistoryRows` и типом `HistorySetRow` из сервиса, логика прежняя (решение 1); `ExerciseHistoryService` по решению 6: `@Injectable()`, конструктор `(database, setValuesService: SetValuesService)`, `findOne(trainer, clientId, exerciseId)` async, отказы — `NotFoundError`, значения — `this.setValuesService.findForSessionExercises`, тип `valuesBySet` — `ReadonlyMap<string, SessionSetValues>`. Проверка: `git status` показывает `renamed:`; `git grep --untracked -nE "getDb|bridge|return undefined|\| undefined>|function groupHistoryRows|type HistorySetRow" -- src/server/exerciseHistory/exerciseHistory.service.ts` пусто; в маппере нет `DatabaseService`, `getDb`, `@Injectable`; 3 запроса с `trainerId`.

- [x] 3.2 `ExerciseHistoryController` (`@Controller('clients/:clientId/exercise-history')`, `@Get(':exerciseId') findOne`) и `ExerciseHistoryModule` (`imports: [SetValuesModule]`); `AppModule.imports` += `ExerciseHistoryModule`. Проверка: `npm run typecheck:server 2>&1 | grep -E "src/server/exerciseHistory/" | grep -v exerciseHistoryRoutes` пусто.

## 4. Мосты, вызывающий код, удаление маршрутов Express (техническая)

- [x] 4.1 `src/server/exercises/exercises.bridge.ts` (решение 8): `insertExerciseSeed(trainerId, now)` и `replaceExerciseTags(trainerId, exerciseId, tags, now)` с прежними сигнатурами; `ExerciseSeedService` собирает локальная `createExerciseSeedService()` на одном `DatabaseService`, `ExerciseTagsService` в `replaceExerciseTags` создаётся на месте; сервисы создаются при вызове; другой мост не импортируется; комментарий о временности. Проверка: на уровне модуля в мосте только импорты и объявления функций; `git grep --untracked -n "\.bridge" -- src/server/exercises src/server/exerciseHistory src/server/measures src/server/setValues ':!*.bridge.ts'` — только `exerciseSeedTags.ts` и `exerciseSeedMeasures.ts` (код миграций): код на Nest мосты не импортирует.

- [x] 4.2 Мосты мер и значений (решение 8): из `measures.bridge.ts` удалить `listCustomMeasures`, `resolveMeasures`, `deleteCustomMeasure`; из `setValues.bridge.ts` — `alignStoredSets`; поправить комментарии о вызывающих. Проверка: для каждой оставшейся функции мостов `git grep --untracked -n "<имя>" -- src ':!src/server/measures/measures.bridge.ts' ':!src/server/setValues/setValues.bridge.ts'` находит вызов.

- [x] 4.3 Вызывающий код и старые маршруты:
  - импорт из `exercises.bridge.ts`: `trainers/trainersAdminService.ts`, `db/devTrainers.ts`, `exercises/exerciseSeedTags.ts`;
  - Vitest `trainers/trainersAdminService.test.ts`, `db/devTrainers.test.ts`: `exerciseSeedNames` — из `../../services/exercises/exerciseSeed.models.ts`;
  - удалить `exercises/exercisesRoutes.ts`, `exerciseHistory/exerciseHistoryRoutes.ts`, их импорты и `apiRouter.use` в `routes.ts`.

  Проверка:
  - `git diff HEAD -- src/server/trainers src/server/db src/server/exercises/exerciseSeedTags.ts src/server/exercises/exerciseSeedMeasures.ts src/server/exercises/exerciseNames.ts` — только строки импорта;
  - `npm run typecheck`;
  - `npx eslint --fix` на изменённых файлах `src/server`, затем импорты `ExercisesService`, `ExerciseTagsService`, `ExerciseUsageService`, `ExerciseSeedService`, `ExerciseHistoryService`, `MeasuresService`, `MeasureUsageService`, `SetValuesService`, `DatabaseService` остались без `type`; `npm run lint` зелёный;
  - `npm test` зелёный.

- [x] 4.4 Контракт на dev-сервере (сервер перезапустился с правками). По одному файлу командой API из `.agents/foreman.md`: все `tests/api/exercises/*.feature`, `tests/api/exercise-history/exercise-history.feature`, `tests/api/http-contract/error-responses.feature`, `unauthorized.feature`, `success-status.feature`, `tests/api/set-values/set-values.feature`, `tests/api/admin/admin-trainers.feature`. Проверка: все зелёные, включая 11 сценариев из 1.2.

- [x] 4.5 Отказ до первой записи: временно заменить `.immediate()` у `create`, затем у `update` в `exercises.service.ts` на прямое выполнение тела без транзакции; прогнать `tests/api/exercises/exercise-measures.feature` и `exercise-tags.feature`; вернуть. С транзакцией порядок записей не виден: «Отказ из-за меры при правке не меняет теги» ловит отсутствие отката, а не запись раньше отказа. Проверка: без транзакции ни один сценарий не падает. Упал — запись идёт раньше отказа: исправить порядок в `exercises.service.ts` (поиск упражнения и `resolve` раньше записей) и повторить задачу. После возврата транзакции `git grep --untracked -n "\.immediate()" -- src/server/exercises/exercises.service.ts` — две строки.

## 5. Правило и документация (техническая)

- [x] 5.1 `.cursor/rules/server-modules.mdc` по решению 10: порядок маршрутов в контроллере, экспорт провайдера только вместе с первым потребителем в Nest (у `ExercisesModule` нет `exports`), приведение параметра запроса схемой без отказа; ссылка на `src/server/exercises/` в абзаце образцов; пример `.immediate()` — из `ExercisesService.create` вместо `DeleteCustomMeasureResult`. Остальные пункты не меняются. Проверка: каждое имя из новых примеров находится `git grep --untracked` в `src/server/exercises`: `custom-measures`, `ExerciseSeedService`, `validateIncludeArchivedQuery`; в правиле нет `exports: [ExerciseSeedService]`; `git grep -n DeleteCustomMeasureResult -- .cursor` пусто.

- [x] 5.2 `docs/code/README.md` (решение 11): `ExercisesModule`, `ExerciseHistoryModule` в описании `app.module.ts`; в «Перенесённые домены» — упражнения (стартовый набор — внутренний провайдер) и история с маппером, мост `exercises.bridge.ts`; строка о мостах мер и значений — без упражнений и истории. Проверка: каждая относительная ссылка в новых строках указывает на существующий путь (`ls` от `docs/code/`); `npm run lint` зелёный.

## 6. Итоговая проверка (техническая)

- [x] 6.1 `npm run typecheck`, `npm run lint`, `npm test`. Проверка: все зелёные.

- [x] 6.2 Полный `npm run test:api` в фоне. Проверка: зелёный, 730 сценариев (719 и 11 из 1.2). `git diff --stat HEAD -- tests` — только файлы из 1.1 и 1.2, с одними добавлениями.

- [x] 6.3 После 6.2, не параллельно с ним, по одному файлу командой e2e из `.agents/foreman.md`: все файлы `tests/e2e/exercises/` и `tests/e2e/clients/exercise-history.feature`, `exercise-history-filter.feature`. Полный `npm run test:e2e`, которого требует `openspec/config.yaml`, не запускается: решение пользователя — полный прогон только у части задач переноса. Проверка: все сценарии девяти файлов зелёные.

- [x] 6.4 Прод-сборка, миграции, учётка и сервер из сборки. Тесты из исходников (SWC) их не проверяют.
  - Подготовка: `npm run build`; временный каталог в scratchpad, `GYMMASTER_DB_PATH=<каталог>/test.db`, свободный порт.
  - `prod:db:migrate`, затем `printf '%s\n' "$PASS" | … npm run prod:admin:create -- smoke@scenario.test`; вывод сохранить.
  - Снимок: по каждому упражнению учётки — теги и меры (скрипт на `better-sqlite3`).
  - Удалить таблицы `exercise_tags`, `exercise_measures`, `custom_measures`; `prod:db:migrate` дважды, после каждого — снимок, вывод сохранить.
  - `node dist/server/index.js` в фоне с тем же `GYMMASTER_DB_PATH` и `PORT`; запросы скриптом `curl`, cookie `gm_session` из `Set-Cookie` ответа `POST /api/login` — заголовком `Cookie:`.

  Проверка:
  - у новой учётки 14 упражнений, у каждого теги и меры; в выводе `prod:db:migrate` и `prod:admin:create` только строки `console.*` из `src/server/db/migrate.ts`, `src/server/trainers/adminCli.ts` и строки npm, без предупреждений и ошибок Node, Nest, внедрения;
  - после удаления таблиц и миграции снимок совпадает с исходным; третий запуск миграции не меняет ни снимок, ни вывод;
  - `POST /api/exercises` с тегами и своей мерой — 201; `PATCH` — 200 с новым названием и тегами; `GET /api/exercises/custom-tags` и `custom-measures` — свой тег и мера; `DELETE` своей меры — 409 «Мера «…» стоит в упражнениях: …»; `DELETE` неиспользованного упражнения — `deleted`; упражнение из завершённой тренировки клиента — `DELETE` даёт `archived`, `GET /api/clients/<клиент>/exercise-history/<упражнение>` — 200 с этой тренировкой;
  - в выводе сервера нет ошибок внедрения и запуска;
  - процесс остановлен, временный каталог удалён.

- [x] 6.5 Остатки старых имён: `git grep --untracked -nE "exercisesRoutes|exercisesService\.ts|exerciseMapper|exerciseTagsStore|exerciseUsage\.ts|exerciseHistoryRoutes|exerciseHistoryService\.ts" -- ':!openspec/changes/archive' ':!openspec/changes/exercises-history-nest-modules'`. Проверка: пусто.

- [x] 6.6 Отчёт реализатора:
  - по строке `файл:строка` на каждый запрос новых сервисов и провайдеров с условием по `trainerId` (у `insert` — значение `trainerId`);
  - таблица методов «прежнее имя → новое» (решения 5 и 7);
  - результат 4.5;
  - замеченные неудобные места логики — строкой каждое, без правок.

  Проверка: 19 строк запросов — `exercises.service.ts` 9, `exerciseTags.service.ts` 4, `exerciseUsage.service.ts` 2, `exerciseSeed.service.ts` 1, `exerciseHistory.service.ts` 3; каждая указанная строка содержит `trainerId`; в таблице 15 методов сервисов и 2 метода мер (`resolve`, `removeCustom` — смена результата на ошибки).
