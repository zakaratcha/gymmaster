# Задачи

Окружение команд:

- Тесты, сборка и серверы — под Node 24: `export PATH=$HOME/.nvm/versions/node/v24.23.0/bin:$PATH`.
- OpenSpec — `PATH=$HOME/.nvm/versions/node/v22.20.0/bin:$PATH openspec …`.
- Один `.feature` — командой из `.agents/foreman.md`. `npm run test:api -- <путь>` и `npm run test:e2e -- <путь>` гоняют весь набор. Один unit-файл — `npx vitest run --config vitest.unit.config.ts <путь>`.
- Долгие прогоны — в фоне, отдельным процессом, по одному: вывод и код выхода — в файлы в scratchpad (`… > <файл>.log 2>&1; echo $? > <файл>.exit`). У API и e2e общая dev-БД: не запускать одновременно. Во время прогонов API и e2e файлы в `src/` не править: dev-сервер перезапустится.
- Dev-сервер на 127.0.0.1:5173 запущен прорабом и перезапускается сам при правках. Не останавливать без нужды. Если он упал и не поднялся, запустить свой (`npm run dev` под Node 24 на `data/gymmaster.db`) и оставить работать. Второй экземпляр без нужды не запускать: он занимает порт HMR 24678. Dev-БД не удалять и не пересоздавать. `git stash` не использовать: рабочее дерево общее.
- После правки `src/` перед прогоном `.feature` дождаться перезапуска: `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5173/api/workout-sessions/active` отвечает `403`.
- После 2.1 dev-сервер падает на импорте `workoutSessionsService.ts` из старых маршрутизаторов и поднимается сам после 3.2: свой не запускать, API-прогоны между 2.1 и 3.2 не делать.
- Поиск по коду — `git grep --untracked`; переименования — `git diff -M` с папкой или обоими путями.
- `npm run typecheck` (и `npm run lint`, который его включает) — только с 3.2, где переключён весь вызывающий код, включая `splitTagsTransaction.test.ts`. В группе 2 — `npm run typecheck:server` с фильтром по затронутым файлам.
- Спецификаций нет (`skip_specs: true`): все задачи технические. Контракт закрепляют существующие сценарии и 10 новых из группы 1; существующие сценарии не меняются. Коллекция Bruno не меняется: запросы и ответы API прежние.

## 1. Пробелы контракта — до переноса, на старом коде (техническая)

- [x] 1.1 Сценарии решения 8 дизайна по `.cursor/rules/gherkin.mdc`, готовыми шагами — 10 штук:
  - `tests/api/http-contract/error-responses.feature`, после сценариев планов: «Запрос тренировки без тела» (`POST`, `PATCH`), «Тело тренировки проверяется раньше поиска клиента и тренировки» (`POST`, `PATCH`, `complete`; шаг `с сырым телом '<тело>'`, тело — колонкой «Примеров»: в `{"unmarkedSets":"remove"}` двойные кавычки), «Параметр splitTag проверяется раньше поиска клиента», «Недоступное упражнение у отсутствующей тренировки»;
  - `tests/api/workout-sessions/workout-sessions.feature`: «Старт с несуществующим планом при идущей тренировке», «Недоступное упражнение в завершённой тренировке», «Отказ значений второго упражнения не меняет тренировку».

  Делается до любых правок `src/server`. Проверка: `git diff --stat HEAD -- src` пусто; `git diff HEAD -- tests` — только добавленные строки в двух файлах; оба файла целиком зелёные командой API из `.agents/foreman.md`, 10 новых сценариев — `passed`; `npm run lint` зелёный (в нём gherkin-lint).

- [x] 1.2 Мутации старого кода для сценариев 1.1 — по одной, каждая возвращается до следующей (`git diff -- src` снова пуст); после каждой дождаться перезапуска dev-сервера и прогнать затронутый файл. Проверка — падает указанный сценарий:
  - в `validateCreateWorkoutSessionInput` и `validateUpdateWorkoutSessionInput` тело не объект — разбирать как `{}` → оба примера «Запрос тренировки без тела»;
  - в `POST /` `workoutSessionsRoutes.ts` до проверки тела ответить 404, если `listCompletedWorkoutSessions(req.auth!, clientId)` вернул `undefined`; в `PATCH /:sessionId` и `POST /:sessionId/complete` — 404 по `getWorkoutSessionById` до проверки тела → три примера «Тело тренировки проверяется раньше…»;
  - в `GET /` та же проверка клиента раньше проверки `splitTag` → «Параметр splitTag проверяется раньше поиска клиента»;
  - в `updateWorkoutSession` `assertExercisesAvailable` раньше `getWorkoutSessionRow` → «Недоступное упражнение у отсутствующей тренировки»; `assertExercisesAvailable` после чтения строки, но раньше проверки `completed` → «Недоступное упражнение в завершённой тренировке»;
  - в `createWorkoutSession` проверка идущей тренировки раньше проверки плана → «Старт с несуществующим планом при идущей тренировке»;
  - в `updateWorkoutSession` функцию тела транзакции вызвать саму, без `transaction(…)` (вызов `transaction(…)()` без `.immediate()` по-прежнему откатывает и ничего не уронит), и проверять значения каждого упражнения прямо перед его вставкой, после удаления упражнений → «Отказ значений второго упражнения не меняет тренировку». Каждая из двух правок по отдельности сценарий не роняет — записать это в отчёт.

- [x] 1.3 Unit-тест одновременного старта (решение 8 дизайна) в `src/server/workoutSessions/cancelWorkoutSession.test.ts`: новый `describe('createWorkoutSession')`, `DbApi` += `create`, `alreadyInProgressError`, `insertClient`, `poolTags`, `activeSessions`. Случаи отмены не меняются. Проверка:
  - файл зелёный командой unit-файла;
  - мутации старого кода, по одной, с возвратом: в `catch` вокруг транзакции `createWorkoutSession` пробросить ошибку без `isActiveSessionUniqueError` → тест падает (`SqliteError` вместо отказа); перед транзакцией при `input.splitTag` вызвать `ensureSplitTag(auth.trainerId, clientId, input.splitTag, new Date().toISOString())` → тест падает (второй тег в пуле). Падение обеих подтверждает, что второй старт прошёл обычную проверку и дошёл до уникального индекса; если какая-то не падает — остановиться и вернуть задачу планировщику с выводом теста;
  - `splitTagsTransaction.test.ts` не меняется: «отказ записи тренировки откатывает добавление тега в пул» уже закрепляет откат тега при отказе после его записи;
  - `npm test` и `npm run lint` зелёные; `git diff --stat HEAD -- src` — только этот тест.

## 2. Модуль тренировок (техническая)

- [x] 2.1 `git mv` по решению 1: `workoutSessionsService.ts` → `workoutSessions.service.ts`, `workoutSessionsMapper.ts` → `workoutSessions.mapper.ts`, `cancelWorkoutSession.test.ts` → `workoutSessions.service.test.ts` (все в `src/server/workoutSessions/`). Дальнейшие правки — в этих файлах. Проверка: `git status` показывает три `renamed:`.

- [x] 2.2 `workoutSessions.mapper.ts` (решение 4): `ValidationResult` → `ValidatorResult` из `../common/validatorSchema.ts`; новый `validateSplitTagFilterQuery` (`undefined` → `undefined`, строка, в том числе пустая, — она же, иначе «Некорректный тег»); перенести из сервиса с экспортом `toPublicWorkoutSession`, `isActiveSessionUniqueError` и типы `StoredSet`, `ResolvedSet`, `SessionContentRows`, `SessionExercisePlace`, `UnmarkedExercises`. Проверка: `git diff -M HEAD -- src/server/workoutSessions/workoutSessionsMapper.ts src/server/workoutSessions/workoutSessions.mapper.ts` — замена типа, `validateSplitTagFilterQuery` и добавленные объявления, тела валидаторов тела и тексты прежние; в маппере нет `DatabaseService`, `getDb`, `@Injectable`.

- [x] 2.3 `PlansModule` += `exports: [PlansService]` (решение 2). Проверка: `git diff HEAD -- src/server/plans/plans.module.ts` — одна добавленная строка `exports`.

- [x] 2.4 `WorkoutSessionsService` (решение 5): `@Injectable()`, конструктор `(database, splitTagsService, measuresService, setValuesService, plansService)` (импорт значением); публичные и приватные методы по таблице решения 5 с `trainer: AuthContext`; отказы — `NotFoundError`, `ValidationError` с прежними текстами, `ConflictError` с прежними кодами; три своих класса ошибок удалить; `async` / `await` в прежних местах; `create` и `update` — `this.database.sqlite.transaction(…).immediate()`, `complete` — `this.database.sqlite.transaction(…)()`; план, теги, меры и значения подходов — внедрёнными сервисами; `setValueOf(trainerId, measureId)` с условием `sessionSetValues.trainerId`. Порядок запросов и проверок, недостижимая проверка старта, внутренние `Error('Failed to …')` и комментарии прежние. Проверка:
  - `git grep --untracked -nE "getDb|getSqlite|bridge|InputError|AlreadyInProgressError|CompletedError|return undefined" -- src/server/workoutSessions/workoutSessions.service.ts` пусто;
  - `git grep --untracked -n "\.immediate()" -- src/server/workoutSessions/workoutSessions.service.ts` — две строки; `ConflictError(` — пять строк (две `workout_session_already_in_progress`, три `workout_session_completed`);
  - 26 запросов с условием или значением `trainerId` (решение 5), в том числе подзапрос `setValueOf`.

- [x] 2.5 Контроллеры и модуль (решения 2, 3): `WorkoutSessionsController` (`clients/:clientId/workout-sessions`; `active` и `latest-completed` объявлены раньше `:sessionId` с комментарием о причине; `complete` — `@HttpCode(200)`, `cancel` — `@HttpCode(204)`; `splitTag` — `@Query('splitTag', { schema: validatorSchema(validateSplitTagFilterQuery) })`) и `ActiveWorkoutSessionsController` (`workout-sessions`, `@Get('active') findAllActive`); `WorkoutSessionsModule` — `imports: [SplitTagsModule, MeasuresModule, SetValuesModule, PlansModule]`, оба контроллера, `WorkoutSessionsService` в `providers`, без `exports`; `AppModule.imports` += `WorkoutSessionsModule`. Проверка: `npm run typecheck:server 2>&1 | grep -E "src/server/(workoutSessions|plans)/" | grep -vE "Routes\.ts|service\.test\.ts"` пусто (старые маршрутизаторы и тесты переключаются в группе 3); в контроллерах нет `@Req`, `@Res`, `if`; `git grep --untracked -n exports -- src/server/workoutSessions/workoutSessions.module.ts` пусто.

## 3. Мосты, вызывающий код, удаление маршрутов Express (техническая)

- [x] 3.1 Мосты (решение 6): удалить `src/server/plans/plans.bridge.ts`, `src/server/setValues/setValues.bridge.ts`, `src/server/splitTags/splitTags.bridge.ts`; из `measures.bridge.ts` удалить `readExerciseMeasures` и ставший лишним импорт, комментарий — только миграции. `exercises.bridge.ts` не трогать. Проверка: `git grep --untracked -n "\.bridge" -- src` — только файлы `measures.bridge.ts`, `exercises.bridge.ts` и их импорты в `devTrainers.ts`, `exerciseSeedMeasures.ts`, `exerciseSeedTags.ts`; каждая оставшаяся функция мостов (`replaceExerciseMeasures`, `insertExerciseSeed`, `replaceExerciseTags`) находит вызов вне мостов.

- [x] 3.2 Вызывающий код и старые маршруты:
  - удалить `workoutSessionsRoutes.ts`, `activeWorkoutSessionsRoutes.ts`; в `routes.ts` — их импорты и `apiRouter.use`, остаётся `apiRouter.use(authRouter)`;
  - `workoutSessions.service.test.ts` по решению 7: сервис из `Test.createTestingModule({ imports: [DatabaseModule, WorkoutSessionsModule] })` — в `loadDbApi`, после того как задан `GYMMASTER_DB_PATH`, как в `splitTagsTransaction.test.ts` (`DatabaseService` открывает соединение в конструкторе, прямые выборки `getDb()` теста идут в ту же БД), отказы — `NotFoundError` и `ConflictError` с кодами, успех отмены — `undefined`, `describe` — `cancel` и `create`;
  - `splitTagsTransaction.test.ts` по решению 7: `imports: [DatabaseModule, PlansModule, WorkoutSessionsModule]`, `createWorkoutSession` — стрелка на `WorkoutSessionsService.create`.

  Проверка:
  - `git diff -M HEAD -- src/server/workoutSessions/cancelWorkoutSession.test.ts src/server/workoutSessions/workoutSessions.service.test.ts` — импорты, `DbApi`, сборка модуля и форма отказов; тексты `it`, данные и сверка строк прежние;
  - `git diff HEAD -- src/server/splitTags/splitTagsTransaction.test.ts` — только импорты, тип `DbApi` и сборка модуля в `loadDbApi`; строки `expect` и `it` не меняются;
  - `npm run typecheck`;
  - `npx eslint --fix` на изменённых файлах `src/server`, затем импорты `WorkoutSessionsService`, `PlansService`, `SplitTagsService`, `MeasuresService`, `SetValuesService`, `DatabaseService` остались без `type`; `npm run lint` зелёный;
  - `npm test` зелёный: `workoutSessions.service.test.ts` и `splitTagsTransaction.test.ts` — все случаи `passed`.

- [x] 3.3 Контракт на dev-сервере (сервер перезапустился с правками). По одному файлу командой API из `.agents/foreman.md`: все `tests/api/workout-sessions/*.feature`, `tests/api/set-values/set-values.feature`, `tests/api/split-tags/split-tags.feature`, `tests/api/plans/plans.feature`, `tests/api/exercise-history/exercise-history.feature`, `tests/api/http-contract/error-responses.feature`, `unauthorized.feature`, `success-status.feature`, `http-behavior.feature`. Проверка: все зелёные, включая 10 сценариев из 1.1.

- [x] 3.4 Откат и путь индекса на новом сервисе — по одной правке с возвратом:
  - у `create` вызвать функцию тела саму, без `transaction(…)` (не `transaction(…)()`: та тоже откатывает) → падают случай `create` в `workoutSessions.service.test.ts` и «отказ записи тренировки откатывает добавление тега в пул» в `splitTagsTransaction.test.ts`;
  - в `catch` вокруг транзакции `create` пробросить ошибку без `isActiveSessionUniqueError` → падает случай `create`;
  - перед транзакцией `create` при `input.splitTag` вызвать `this.splitTagsService.ensure(…)` → падает случай `create`;
  - в `update` вызов функции тела без `transaction(…)` и проверка значений каждого упражнения перед его вставкой → падает «Отказ значений второго упражнения не меняет тренировку» (файл `workout-sessions.feature` после перезапуска dev-сервера).

  Проверка: каждая правка роняет указанное; не упал случай `create` при второй или третьей правке — второй старт отсекает обычная проверка: вернуть `await` в прежние места (решение 5) и повторить. После возврата `git grep --untracked -n "\.immediate()" -- src/server/workoutSessions/workoutSessions.service.ts` — две строки, `npm test` и `workout-sessions.feature` зелёные.

## 4. Правило и документация (техническая)

- [x] 4.1 `.cursor/rules/server-modules.mdc` по решению 9: абзац образцов; «Область применения» — в `apiRouter` только вход; из пункта о `findOptional` убрать фразу о мосте; образец модуля без `exports` — `src/server/exerciseHistory/`, у планов — чтение «если есть» и значение по умолчанию; пункты о мостах — потребители вне контейнера, примеры `replaceExerciseTags` и мост упражнений вместо мостов тегов и значений подходов; новые пункты — два контроллера в одном модуле, нарушение ограничения БД → `ConflictError` с распознаванием в маппере. Проверка: каждое имя из примеров находится `git grep --untracked` в `src/server`: `replaceExerciseTags`, `createMeasuresService`, `replaceExerciseMeasures`, `ActiveWorkoutSessionsController`, `isActiveSessionUniqueError`, `findOptional`; `git grep -nE "ensureSplitTag|setValues\.bridge|старых маршрутах|Старые домены" -- .cursor/rules/server-modules.mdc` пусто; в абзаце образцов `src/server/exerciseHistory/` назван образцом модуля без `exports`, а `git grep -nE "без .exports.[^.]*src/server/plans/" -- .cursor/rules/server-modules.mdc` пусто — связки «без `exports`» с планами нет.

- [x] 4.2 `docs/code/README.md` по решению 10. Проверка: каждая относительная ссылка в изменённых строках указывает на существующий путь (`ls` от `docs/code/`); `git grep -nE "workoutSessionsRoutes|workoutSessionsService|(plans|setValues|splitTags)\.bridge|на старых маршрутах" -- docs/code` пусто; в разделе «Старые маршруты `apiRouter`» нет фразы про 403 на неизвестный путь (`git grep -n "403" -- docs/code/README.md` не находит строк этого раздела), раздел говорит, что остался только вход, `requireAuth` — на его отдельных маршрутах, остальные пути под `/api` — к контроллерам Nest; `npm run lint` зелёный.

## 5. Итоговая проверка (техническая)

- [x] 5.1 `npm run typecheck`, `npm run lint`, `npm test`. Проверка: все зелёные.

- [x] 5.2 Полный `npm run test:api` в фоне (больше 9 минут). Проверка: код выхода 0, 758 сценариев (748 и 10 из 1.1), все `passed`. `git diff --stat HEAD -- tests` — только два файла из 1.1, с одними добавлениями. После прогона `timeout 60 npm run test:cleanup -- --dry-run` — `Учётки сценария: 0` и код 0.

- [x] 5.3 После 5.2, не параллельно с ним, полный `npm run test:e2e` в фоне (около 41 минуты; решение пользователя — у этой задачи полный прогон нужен). Упавший сценарий перезапустить отдельно командой e2e из `.agents/foreman.md` и разобрать причину по выводу и коду, не списывая на случайность; причину и исход — в отчёт. Проверка: код выхода 0, 788 сценариев `passed` (или падения, каждое из которых разобрано, исправлено и зелёное при отдельном прогоне, — тогда полный прогон повторить); затем `timeout 60 npm run test:cleanup -- --dry-run` — `Учётки сценария: 0`.

- [x] 5.4 Прод-сборка и сервер из сборки. Тесты из исходников (SWC) их не проверяют.
  - Подготовка: `npm run build`; временный каталог в scratchpad, `GYMMASTER_DB_PATH=<каталог>/test.db`, свободный порт; `npm run prod:db:migrate`, `printf '%s\n' "$PASS" | … npm run prod:admin:create -- smoke@scenario.test`.
  - `node dist/server/index.js` в фоне с тем же `GYMMASTER_DB_PATH` и `PORT`, вывод — в файл; запросы скриптом `curl`, cookie `gm_session` из `Set-Cookie` ответа `POST /api/login` — заголовком `Cookie:`.
  - Клиент — `POST /api/clients`; упражнение — из `GET /api/exercises` с мерами «Вес» и «Повторы»; план — `POST …/plans` на завтра с тегом `ноги` и подходом `weight 80, reps 8`.

  Проверка:
  - `POST /api/clients/<клиент>/workout-sessions` с `plannedWorkoutId` — 201, тег `ноги`, подход неотмеченный с целью; повторный старт `{"splitTag":"верх"}` — 409 `workout_session_already_in_progress`; `GET /api/workout-sessions/active` — эта тренировка с именем клиента; `GET …/workout-sessions/active` — она же;
  - `PATCH` тренировки с подходом `done` и значениями `80 × 8` — 200; `POST …/complete` без тела — 200 `completed`; повторное — 200 с тем же `completedAt`;
  - старт `{"splitTag":"Ноги"}` — 201 с тегом `ноги`; `PATCH` с подходом `done` `100 × 5`; завершение — 200; `GET …/<вторая>/previous` — первая тренировка; `GET …/latest-completed` — вторая;
  - `GET …/workout-sessions` — две тренировки, `volumeKg` 500 и 640; `?splitTag=ноги` — обе;
  - старт `{"splitTag":"кардио"}` — 201; `DELETE` — 204 с пустым телом; повторный `DELETE` — 404 `not_found`;
  - в выводе сервера нет ошибок внедрения и запуска;
  - процесс остановлен, временный каталог удалён.

- [x] 5.5 Остатки старых имён и зависимостей. Проверка:
  - `git grep --untracked -nE "workoutSessionsRoutes|activeWorkoutSessionsRoutes|workoutSessionsService\.ts|workoutSessionsMapper|WorkoutSession(Input|AlreadyInProgress|Completed)Error|(plans|setValues|splitTags)\.bridge" -- ':!openspec/changes/archive' ':!openspec/changes/workout-sessions-nest-module' ':!src/services'` пусто;
  - `git grep --untracked -n "from '\.\./workoutSessions/" -- src/server ':!*.test.ts'` пусто: модули, от которых зависят тренировки, их не импортируют;
  - `git grep -n "WorkoutSessionsModule" -- src/server/app.module.ts` находит импорт и строку в `imports`.

- [x] 5.6 Отчёт реализатора:
  - таблица методов «прежнее имя → новое» (решение 5);
  - по строке `файл:строка` на каждый запрос `workoutSessions.service.ts` к таблицам с `trainerId` (у вставки — значение `trainerId`, у подзапроса — своя строка) и что добавлено к условиям (`setValueOf`);
  - результаты мутаций 1.2, 1.3 и 3.4, в том числе что каждая из двух правок двойной мутации по отдельности сценарий не роняет;
  - замеченные неудобные места логики — строкой каждое, без правок (в том числе повтор `INVALID_SET` в сервисе и маппере, недостижимая проверка старта).

  Проверка: 26 строк запросов; каждая указанная строка содержит `trainerId`; в таблице методов 24 строки решения 5.
