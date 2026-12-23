# Задачи

Окружение команд:

- Тесты, сборка и серверы — под Node 24: `export PATH=$HOME/.nvm/versions/node/v24.23.0/bin:$PATH`.
- OpenSpec — `PATH=$HOME/.nvm/versions/node/v22.20.0/bin:$PATH openspec …`.
- Один `.feature` — командой из `.agents/foreman.md`. `npm run test:api -- <путь>` и `npm run test:e2e -- <путь>` гоняют весь набор.
- Долгие прогоны — в фоне и по одному: у API и e2e общая dev-БД.
- Dev-сервер на 127.0.0.1:5173 запущен прорабом и перезапускается сам. Не останавливать без нужды. Если он упал и не поднялся, запустить свой (`npm run dev` под Node 24 на `data/gymmaster.db`) и оставить работать. Второй экземпляр без нужды не запускать: он занимает порт HMR 24678. Dev-БД не удалять и не пересоздавать. `git stash` не использовать.
- После 2.1 dev-сервер падает на импорте `plansService.ts` из `plansRoutes.ts` и `workoutSessionsService.ts` и поднимается сам после 3.2: свой не запускать, API-прогоны между 2.1 и 3.2 не делать.
- Поиск по коду — `git grep --untracked`; переименования — `git diff -M` с папкой или обоими путями.
- `npm run typecheck:server` — это `tsc --noEmit -p tsconfig.server.json && tsc --noEmit -p tsconfig.server.tests.json`: пока первая команда падает (до 3.2), тесты сервера не проверяются. Ошибки типов `splitTagsTransaction.test.ts` впервые видны в 3.2 (`npm run typecheck`).
- Спецификаций нет (`skip_specs: true`): все задачи технические. Контракт закрепляют существующие сценарии и 10 новых из группы 1; существующие сценарии не меняются. Коллекция Bruno не меняется: запросы и ответы API прежние.

## 1. Сценарии на непокрытые случаи — до переноса (техническая)

- [x] 1.1 Два новых шага в `tests/_harness/apiSteps/plans.steps.ts` (решение 8 дизайна):
  - `у клиента через API нет предстоящих планов` — `listPlans(requireClient.call(this))` из `../commands/plans/plans` равен `[]`;
  - `созданный план через API не изменился` — `getPlan(clientId, planId)` (`requirePlan`) равен `this.plan`.

  Делается до любых правок `src/server`. Проверка: `npm run typecheck:e2e` зелёный; `git diff --stat HEAD -- src` пусто.

- [x] 1.2 Сценарии решения 8 по `.cursor/rules/gherkin.mdc` — 10 штук:
  - `tests/api/http-contract/error-responses.feature`, после сценариев тегов: «Запрос плана без тела» (`POST` и `PATCH`), «Тело плана проверяется раньше поиска клиента и плана» (`POST` — «Поле plannedDate обязательно», `PATCH` — «Нет полей для обновления»), «Параметр period проверяется раньше поиска клиента», «Недоступное упражнение у отсутствующего клиента или плана» (`POST` и `PATCH` → 404);
  - `tests/api/plans/plans.feature`: «Пустой период -> 400»; «Отказ значений подхода при создании не оставляет плана и нового тега»; «Отказ значений подхода при правке не меняет план и пул тегов».

  Проверка:
  - `git diff --stat HEAD -- src` пусто; `git diff HEAD -- tests/api` — только добавленные строки в двух файлах;
  - оба файла целиком зелёные командой API из `.agents/foreman.md` на старом коде, 10 новых сценариев — `passed`;
  - мутации старого кода, по одной, каждая возвращается до следующей (`git diff -- src` снова пуст), падает указанный сценарий:
    - в `validateCreatePlanInput` и `validateUpdatePlanInput` тело не объект — разбирать как `{}` вместо отказа → оба примера «Запрос плана без тела»;
    - в `POST /` `plansRoutes.ts` до проверки тела ответить 404, если `listPlans(req.auth!, clientId, 'upcoming')` вернул `undefined`; в `PATCH /:planId` — 404 по `getPlanById` до проверки тела → оба примера «Тело плана проверяется раньше…»;
    - в `GET /` та же проверка клиента через `listPlans` раньше `validateListPlansQuery` → «Параметр period проверяется раньше поиска клиента»;
    - в `validateListPlansQuery` пустая строка → `upcoming` → «Пустой период -> 400»;
    - `assertExercisesAvailable` раньше `hasClient` в `createPlan` и раньше `getPlanRow` в `updatePlan` → оба примера «Недоступное упражнение у отсутствующего клиента или плана»;
    - тело транзакции `createPlan` вызвать напрямую вместо `.immediate()` → «Отказ значений подхода при создании…»; то же в `updatePlan` → «Отказ значений подхода при правке…»;
  - `npm run lint` зелёный (в нём gherkin-lint).

## 2. Модуль планов (техническая)

- [x] 2.1 `git mv src/server/plans/plansService.ts src/server/plans/plans.service.ts` и `git mv src/server/plans/plansMapper.ts src/server/plans/plans.mapper.ts` (решение 1). Дальнейшие правки — в этих файлах. Проверка: `git status` показывает два `renamed:`.

- [x] 2.2 `plans.mapper.ts` (решение 4): `ValidationResult` → `ValidatorResult` из `../common/validatorSchema.ts`; `validateListPlansQuery(query)` → `validatePeriodQuery(value: unknown)` (`undefined` → `upcoming`, `upcoming` / `past` → значение, иначе «Некорректный период»); перенести из сервиса чистые `formatLocalDate`, `toPublicPlan` и тип `PlanContentRows` (экспорт). Тексты валидаторов и логика прежние. Проверка: `git diff -M HEAD -- src/server/plans/plansMapper.ts src/server/plans/plans.mapper.ts` — замена типа, `validatePeriodQuery` и добавленные объявления, без правок тел валидаторов тела; в маппере нет `DatabaseService`, `getDb`, `@Injectable`.

- [x] 2.3 `SplitTagsModule` += `exports: [SplitTagsService]` (решение 2). Проверка: `git diff HEAD -- src/server/splitTags/splitTags.module.ts` — одна добавленная строка `exports`.

- [x] 2.4 `PlansService` (решение 5): `@Injectable()`, конструктор `(database, splitTagsService, measuresService, setValuesService)` (импорт значением); методы и приватные методы по таблице решения 5 с `trainer: AuthContext`; `findOptional` — прежний `getPlanById`, `findOne` бросает `NotFoundError` на его `undefined`; остальные отказы — `NotFoundError`, «Упражнение недоступно» — `ValidationError`; `PlanInputError` удалить; `async` / `await` в прежних местах; `create` и `update` — `this.database.sqlite.transaction(…).immediate()`; теги, меры и значения подходов — внедрёнными сервисами (`ensure`, `findByExercise`, `resolve`, `findForPlannedExercises`, `addToPlannedSet`). Порядок запросов, проверки правки и комментарии прежние. Проверка: `git grep --untracked -nE "getDb|getSqlite|bridge|PlanInputError|ok: false" -- src/server/plans/plans.service.ts` пусто; `| undefined` в типах результата — только у `findOptional` и приватного `findRow`; `git grep --untracked -n "\.immediate()" -- src/server/plans/plans.service.ts` — две строки; 15 запросов с условием или значением `trainerId` (решение 5).

- [x] 2.5 `PlansController` и `PlansModule` (решения 2, 3): `@Controller('clients/:clientId/plans')`, методы `findAll` (`@Query('period', { schema: validatorSchema(validatePeriodQuery) })`), `create`, `findOne`, `update`, `remove` (`@HttpCode(204)`); модуль — `imports: [SplitTagsModule, MeasuresModule, SetValuesModule]`, `PlansService` в `providers`, без `exports`; `AppModule.imports` += `PlansModule`. Проверка: `npm run typecheck:server 2>&1 | grep -E "src/server/(plans|splitTags)/" | grep -v plansRoutes` пусто (ошибки старого маршрутизатора и тренировок уходят в группе 3); в контроллере нет `@Req`, `@Res`, `if`; `git grep --untracked -n exports -- src/server/plans/plans.module.ts` пусто.

## 3. Мост, вызывающий код, удаление маршрутов Express (техническая)

- [x] 3.1 `src/server/plans/plans.bridge.ts` (решение 6): `getPlanById(auth, clientId, planId): PlanResponse | undefined` → `findOptional`; сервис собирает локальная `createPlansService()` на одном `DatabaseService`; создаётся при вызове; другой мост не импортируется; комментарий о временности. Из `setValues.bridge.ts` удалить `readPlannedSetValues`, `insertPlannedSetValues`; из комментариев `setValues.bridge.ts`, `measures.bridge.ts`, `splitTags.bridge.ts` убрать планы. Проверка: на уровне модуля в мосте только импорты и объявления функций; для каждой оставшейся функции мостов `git grep --untracked -n "<имя>" -- src ':!src/server/*/*.bridge.ts'` находит вызов; `git grep --untracked -n "\.bridge" -- src/server/plans src/server/splitTags src/server/measures src/server/setValues ':!*.bridge.ts'` пусто: код на Nest мосты не импортирует.

- [x] 3.2 Вызывающий код и старые маршруты:
  - `workoutSessionsService.ts`: импорт `getPlanById` из `../plans/plans.bridge.ts`;
  - `splitTagsTransaction.test.ts` по решению 7: `PlansService` и `SplitTagsService` из модуля, собранного `imports: [DatabaseModule, PlansModule]`; поля `createPlan` / `updatePlan` — стрелки на `create` / `update`; проверки и случаи прежние;
  - удалить `plans/plansRoutes.ts`, его импорт и `apiRouter.use` в `routes.ts`.

  Проверка:
  - `git diff HEAD -- src/server/workoutSessions` — только строка импорта;
  - `git diff HEAD -- src/server/splitTags/splitTagsTransaction.test.ts` — только импорты, тип `DbApi`, сборка модуля в `loadDbApi` и, если его отвергли `typecheck` или `lint`, защитный `if (created === undefined)`; строки `expect` и `it` не меняются;
  - `npm run typecheck`;
  - `npx eslint --fix` на изменённых файлах `src/server`, затем импорты `PlansService`, `SplitTagsService`, `MeasuresService`, `MeasureUsageService`, `SetValuesService`, `DatabaseService` остались без `type`; `npm run lint` зелёный;
  - `npm test` зелёный, `splitTagsTransaction.test.ts` — все случаи `passed`.

- [x] 3.3 Контракт на dev-сервере (сервер перезапустился с правками). По одному файлу командой API из `.agents/foreman.md`: `tests/api/plans/plans.feature`, `tests/api/set-values/set-values.feature`, `tests/api/split-tags/split-tags.feature`, все `tests/api/workout-sessions/*.feature`, `tests/api/http-contract/error-responses.feature`, `unauthorized.feature`, `success-status.feature`. Проверка: все зелёные, включая 10 сценариев из 1.2.

- [x] 3.4 Откат: временно заменить `.immediate()` у `create` в `plans.service.ts` прямым выполнением тела; прогнать `tests/api/plans/plans.feature` и `npx vitest run src/server/splitTags/splitTagsTransaction.test.ts`; вернуть. То же у `update`. Проверка: без транзакции у `create` падают и сценарий «Отказ значений подхода при создании…», и случай unit-теста «отказ записи нового плана откатывает добавление тега в пул»; у `update` — и «Отказ значений подхода при правке…», и «отказ изменения плана откатывает добавление тега в пул». Сценарий не упал — `resolve` вызывается раньше первых записей: вернуть порядок прежнего кода (вставка плана, упражнения и подхода, затем `resolve`) и повторить задачу. После возврата `git grep --untracked -n "\.immediate()" -- src/server/plans/plans.service.ts` — две строки, оба прогона зелёные.

## 4. Правило и документация (техническая)

- [x] 4.1 `.cursor/rules/server-modules.mdc` по решению 9: чтение, для которого отсутствие записи — не отказ (`findOptional` и `findOne`, мост на `findOptional`); значение по умолчанию у параметра запроса от схемы (`validatePeriodQuery`); ссылка на `src/server/plans/` в абзаце образцов. Остальные пункты не меняются. Проверка: каждое имя из новых примеров находится `git grep --untracked` в `src/server/plans`: `findOptional`, `validatePeriodQuery`; `git diff HEAD -- .cursor/rules/server-modules.mdc` — только добавленные строки и правка абзаца образцов.

- [x] 4.2 `docs/code/README.md` (решение 10): `PlansModule` в описании `app.module.ts`; в «Перенесённые домены» — планы и мост `plans.bridge.ts`; `SplitTagsModule` отдаёт `SplitTagsService`; строки о мостах тегов, мер и значений подходов — без планов. Проверка: каждая относительная ссылка в новых строках указывает на существующий путь (`ls` от `docs/code/`); `git grep -n "plansRoutes\|plansService" -- docs/code` пусто; `npm run lint` зелёный.

## 5. Итоговая проверка (техническая)

- [x] 5.1 `npm run typecheck`, `npm run lint`, `npm test`. Проверка: все зелёные.

- [x] 5.2 Полный `npm run test:api` в фоне. Проверка: зелёный, 740 сценариев (730 и 10 из 1.2). `git diff --stat HEAD -- tests` — только файлы из 1.1 и 1.2, с одними добавлениями.

- [x] 5.3 После 5.2, не параллельно с ним, по одному файлу командой e2e из `.agents/foreman.md`: `tests/e2e/clients/plan-editor-date-warning.feature`, `plan-editor-exercises.feature`, `plan-editor-measures.feature`, `planned-workouts.feature`, `past-plans.feature`, `nearest-plan.feature`, `set-copy-plan.feature`, `set-fields-plan.feature`, `workout-sessions.feature`. Полный `npm run test:e2e`, которого требует `openspec/config.yaml`, не запускается: решение пользователя — полный прогон только у части задач переноса. Проверка: все сценарии девяти файлов зелёные.

- [x] 5.4 Прод-сборка и сервер из сборки. Тесты из исходников (SWC) их не проверяют.
  - Подготовка: `npm run build`; временный каталог в scratchpad, `GYMMASTER_DB_PATH=<каталог>/test.db`, свободный порт; `prod:db:migrate`, `printf '%s\n' "$PASS" | … npm run prod:admin:create -- smoke@scenario.test`.
  - `node dist/server/index.js` в фоне с тем же `GYMMASTER_DB_PATH` и `PORT`; запросы скриптом `curl`, cookie `gm_session` из `Set-Cookie` ответа `POST /api/login` — заголовком `Cookie:`.
  - Клиент — `POST /api/clients`; упражнение — первое из `GET /api/exercises`.

  Проверка:
  - `POST /api/clients/<клиент>/plans` на завтрашнюю дату с новым тегом и подходом по мерам упражнения — 201, тег в `GET …/split-tags`; второй план на `2000-01-01` — 201;
  - `GET …/plans` — только первый план; `GET …/plans?period=past` — только второй; `GET …/plans?period=` — 400 «Некорректный период»;
  - `PATCH …/plans/<первый>` с новой датой — 200 с этой датой;
  - `POST /api/clients/<клиент>/workout-sessions` с `plannedWorkoutId` первого плана — 201, тег и подходы плана в тренировке; `GET` этой тренировки — 200 с планом;
  - `DELETE …/plans/<первый>` — 204, повторный — 404 `not_found`;
  - в выводе сервера нет ошибок внедрения и запуска;
  - процесс остановлен, временный каталог удалён.

- [x] 5.5 Остатки старых имён: `git grep --untracked -nE "plansRoutes|plansService\.ts|plansMapper|PlanInputError" -- ':!openspec/changes/archive' ':!openspec/changes/plans-nest-module'`; зависимости: `git grep --untracked -n "from '\.\./plans/" -- src/server/splitTags src/server/measures src/server/setValues ':!*.test.ts'`. Проверка: оба пусто.

- [x] 5.6 Отчёт реализатора:
  - по строке `файл:строка` на каждый запрос `plans.service.ts` с условием по `trainerId` (у `insert` — значение `trainerId`, у подзапроса — своя строка);
  - таблица методов «прежнее имя → новое» (решение 5);
  - результат 3.4;
  - замеченные неудобные места логики — строкой каждое, без правок.

  Проверка: 15 строк запросов; каждая указанная строка содержит `trainerId`; в таблице 13 строк решения 5.
