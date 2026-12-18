# Задачи

Порядок: сначала клиент перестаёт пользоваться отдыхом (группы 1–2), потом сервер, общие модели и база (группа 3). Так после каждой задачи приложение собирается и запускается: пока есть потребители, модели и колонка на месте, и сервер не пишет в удалённую колонку.

## 1. Редактор плана без поля «Отдых»

- [x] 1.1 `src/blocks/PlannedWorkoutEditor/`: удалить
  - `PlannedRestInput` с его `id` `plan-rest-…`;
  - поле `rest` черновика, `setRest`, `handleRestChange`;
  - разбор и ошибку «Отдых для «…»…», импорт `parsePlanRestInput`;
  - стили `-Rest` в `.scss`.

  Упражнение уходит на сервер как `{ exerciseId, sets }`: в `PlannedExerciseInput` поле `restSeconds` пока необязательное. Сам `plans.utils.ts` удаляет 2.1. Задача техническая: требования `workout/plan-rest` «Поле отдыха в редакторе плана», «Некорректный отдых в редакторе плана», «План без отдыха в редакторе» сняты. Проверка: `npm run typecheck` и `npm run lint:styles` зелёные, `grep -niE 'rest|отдых' src/blocks/PlannedWorkoutEditor` пуст.

- [x] 1.2 e2e редактора плана:
  - `tests/e2e/clients/planned-workouts.feature`: удалить сценарии «Отдых в мм:сс сохраняется», «Отдых в секундах сохраняется», «Очистка поля убирает отдых», «Некорректный формат отдыха», «Отдых вне диапазона», «Правка плана без отдыха»;
  - удалить шаги поля «Отдых» в `tests/_harness/pages/PlannedWorkoutList/PlannedWorkoutList.steps.ts` и локаторы и методы поля «Отдых» в `tests/_harness/blocks/PlannedWorkoutEditor/PlannedWorkoutEditor.block.ts`.

  Given-шаги плана «… и отдыхом {int} с» и «… без отдыха» в `PlannedWorkoutEditor.steps.ts` и параметр `restSeconds` в `browserPlans.ts` остаются до 2.3: первый шаг ещё использует `workout-current-exercise.feature`.

  Задача техническая. Проверка:
  - `npm run typecheck:e2e` зелёный;
  - `npm run test:e2e` с `planned-workouts.feature` зелёный;
  - `grep -nE '[Оо]тдых' tests/e2e/clients/planned-workouts.feature tests/_harness/pages/PlannedWorkoutList/PlannedWorkoutList.steps.ts tests/_harness/blocks/PlannedWorkoutEditor/PlannedWorkoutEditor.block.ts` пуст.

## 2. Тренировка и вкладки без отдыха

- [x] 2.1 Удалить отдых из тренировки, вкладок и состояния по design.
  - `WorkoutSession.tsx`:
    - автостарт в `markSet` — `advanceIfPlanClosed` остаётся;
    - `resolveRestDuration`, рендер `WorkoutSessionRest`, импорты.
  - Элементы:
    - элемент `src/blocks/WorkoutSession/Rest/` целиком;
    - проп `rest` у `WorkoutSession-CurrentExercise`;
    - хвост отдыха в `WorkoutSession-PlanContext`;
    - элемент `src/blocks/ActiveWorkoutTabs/Phase/` и его вывод из `ActiveWorkoutTabs-Tab` с комментарием;
    - проп `sessionId` у `Tab` — он нужен только `Phase` — вместе с его передачей в `ActiveWorkoutTabs.tsx`.
  - Стор и сервисы:
    - `src/stores/workoutRest.store.ts` с тестом;
    - вызов `retain` и комментарий в `workoutTabs.store.ts`;
    - `workoutRest.models.ts`, `workoutRest.utils.ts` с тестом;
    - `isWorkoutRest` в `workoutSessions.typeguards.ts`;
    - `readWorkoutRests`, `saveWorkoutRest`, `clearWorkoutRest`, `workoutRestStorageKey`, `readWorkoutRest` и константу `WORKOUT_REST_STORAGE_KEY_PREFIX` в `workoutSessions.service.ts`. Без этих функций константа не используется, и `noUnusedLocals` ломает typecheck. Свою константу префикса задача 4.1 заводит заново;
    - `src/services/plans/plans.utils.ts` и `plans.utils.test.ts` целиком.

  Требования `workout/current-exercise` «Метка и план текущего упражнения»; требования `workout/rest-timer` сняты. Проверка: `npm run typecheck`, `npm run lint:es`, `npm run lint:styles` и `npm test` зелёные.

- [x] 2.2 e2e тренировки.
  - Удалить `tests/e2e/clients/workout-rest.feature`.
  - `workout-current-exercise.feature`: удалить «Упражнение с плана с отдыхом».
  - `workout-sets-compact.feature`: сценарий «Пять подходов на экране телефона во время отдыха» переименовать в «Пять подходов на экране телефона после отметки подхода», шаг «блок отдыха показывает…» убрать, остальные проверки оставить.
  - `workout-exercise-picker.feature`: «Ввод и отдых не сбрасываются» → «Ввод не сбрасывается». Шаг блока отдыха заменить проверкой, что у подхода 1 «Присед» видно действие «Снять отметку». Взять существующий шаг, если он есть.
  - Harness:
    - удалить шаги, локаторы и методы отдыха в `tests/_harness/blocks/WorkoutSession/WorkoutSession.block.ts`, `.steps.ts`;
    - удалить метку фазы в `tests/_harness/blocks/ActiveWorkoutTabs/ActiveWorkoutTabs.block.ts`, `.steps.ts`: `phase`, `expectPhase`, `expectPhaseBadge`, `expectNoPhase` и их шаги;
    - шаг `проходит {int} секунд` и часы страницы остаются: их используют `client-list.feature` и `exercise-directory.feature`.

  Требования:
  - `workout/current-exercise` «Метка и план текущего упражнения»: сценарии «Упражнение с плана» и «Добавленное упражнение вне плана» уже покрыты в `workout-current-exercise.feature`, сверить формулировки;
  - `workout/current-exercise` «Подходы текущего упражнения помещаются на экран телефона»: все три сценария;
  - `workout/exercise-picker` «Добавленное упражнение и ввод тренировки»: оба сценария.

  Проверка:
  - `npm run typecheck:e2e` зелёный;
  - `npm run test:e2e` с `tests/e2e/clients/workout-*.feature` и `active-workout-tabs.feature` зелёный;
  - `grep -rnE 'Пора|[Pp]hase|фаз|блок отдыха' tests/e2e tests/_harness/blocks` пуст.

- [x] 2.3 Удалить Given-шаги плана «у клиента {string} есть план {string} с подходами {string} и отдыхом {int} с» и «… без отдыха» в `tests/_harness/blocks/PlannedWorkoutEditor/PlannedWorkoutEditor.steps.ts` и параметр `restSeconds` в `tests/_harness/commands/plans/browserPlans.ts`. План уходит в API без поля. Задача техническая. Проверка:
  - `npm run typecheck:e2e` зелёный;
  - `grep -rnE 'restSeconds|[Оо]тдых' tests/e2e tests/_harness/blocks tests/_harness/pages tests/_harness/commands` пуст;
  - `npm run test:e2e` с `planned-workouts.feature` и `workout-current-exercise.feature` зелёный.

- [x] 2.4 Удалить код harness, который после 1.2–2.3 не использует ни одна фича (возврат от реализатора):
  - шаги «редактор плана показывает ошибку {string}» и «редактор плана остаётся открытым» в `tests/_harness/pages/PlannedWorkoutList/PlannedWorkoutList.steps.ts`. Шаг «редактор плана показывает ошибку» без параметра остаётся: его использует `planned-workouts.feature`;
  - `tests/_harness/commands/plans/browserPlans.ts` целиком: единственную функцию `createPlanInBrowserSession` больше никто не вызывает;
  - методы блоков, которые вызывали только удалённые шаги, например `PlannedWorkoutEditorBlock.expectErrorText`. Сверить поиском и удалить, если других вызовов нет.

  Шаг «табы {string} и {string} показывают точку идущей тренировки перед именем» и `ActiveWorkoutTabsBlock.expectLiveDot` остаются: их использует сценарий из 2.5.

  Задача техническая. Проверка:
  - `npm run typecheck:e2e` и `npm run lint:es` зелёные;
  - каждый удалённый текст шага не встречается ни в одной `.feature` (`grep -rn` по тексту шага в `tests/e2e`);
  - `grep -rn 'createPlanInBrowserSession\|expectErrorText' tests` пуст или находит только оставшиеся вызовы.

- [x] 2.5 Сценарий «Точка на табах двух тренировок» в `tests/e2e/clients/active-workout-tabs.feature` (ревью спеки, S7):
  - подготовка — как в сценарии «Старт у второго клиента добавляет вкладку в порядке старта»: тренировки «Анна Иванова» с плана «ноги» и «Борис Петров» с плана «верх», затем открыта вкладка «Анна»;
  - действие — «я открываю вкладку активной тренировки "Борис"»;
  - проверки:
    - существующий шаг «табы "Анна" и "Борис" показывают точку идущей тренировки перед именем»;
    - новый шаг «главная вкладка не показывает точку» с методом `ActiveWorkoutTabsBlock.expectNoLiveDot`: вычисленный `::before` у таба «Главная» — `content: none` или ширина 0. Метод — зеркало `expectLiveDot`.

  Требование `shell/workout-tabs` «Точка идущей тренировки на табе». Проверка:
  - `npm run typecheck:e2e` зелёный;
  - `npm run test:e2e` с `active-workout-tabs.feature` зелёный;
  - если временно убрать `live` у табов тренировок в `ActiveWorkoutTabs.tsx`, сценарий красный; если передать `live` и главной вкладке — тоже красный.

## 3. API планов и база без отдыха

- [x] 3.1 Сервер, схема и общие модели по design:
  - `plansMapper.ts`: убрать `parseRestSeconds`, чтение `restSeconds` и поле в `ValidatedPlannedExerciseInput` — тип равен `PlannedExerciseInput`;
  - `plansService.ts`: убрать `restSeconds` из `toPublicPlan` и из вставки упражнения плана;
  - `src/server/db/schema.ts`: убрать `restSeconds` из `planned_exercises`. Колонка в БД до 3.2 остаётся, она допускает `NULL`, сервер в неё не пишет;
  - `src/services/plans/plans.models.ts`: убрать `restSeconds` из `PlannedExercise` и `PlannedExerciseInput`, `PLAN_REST_SECONDS_MIN/MAX`, `PlanRestInputResult`;
  - `restSeconds: null` в фикстурах `completionSummary.utils.test.ts` и `workoutComparison.utils.test.ts`.

  Требования `workout/planned-workout`: «Упражнение плана без отдыха в ответах API», «Поле restSeconds в запросе плана». Проверка: `npm run typecheck:client`, `npm run typecheck:server` и `npm test` зелёные. `typecheck:e2e` чинит 3.3: шаги API отдыха ещё ссылаются на поле. Поведение проверяет 3.3.

- [x] 3.2 Миграция по design. Задача техническая.
  - новый `src/server/db/migrations/0009_drop_planned_exercise_rest.sql`: `ALTER TABLE planned_exercises DROP COLUMN rest_seconds;`;
  - в `migrate.ts` — функция `runSqlMigrationIfColumn(filename, table, column)`: в транзакции применяет SQL, только если колонка есть. Её вызов для `0009` стоит на месте вызова `0008`;
  - вызов `0008` и файл `0008_planned_exercise_rest.sql` удалить.

  Проверка — одноразовым скриптом из scratchpad, он не коммитится:
  - **Копия dev-БД с отдыхом.** Скопировать `data/gymmaster.db` через `better-sqlite3` `.backup()`, а не `cp`: рядом лежит WAL. Скопировать до правки `migrate.ts`, иначе колонку удалит первый же старт. В копию через SQL вставить связанные строки: тренер, клиент, упражнение, план, два упражнения плана с `rest_seconds` 90 и `NULL`, подходы к ним.
  - Дважды выполнить `GYMMASTER_DB_PATH=<копия> npm run db:migrate`. После каждого запуска:
    - `pragma table_info(planned_exercises)` без `rest_seconds`;
    - число строк `planned_workouts`, `planned_exercises`, `planned_sets` как до миграции;
    - `integrity_check` — `ok`, `foreign_key_check` пуст.
  - **Пустая БД.** Дважды выполнить `GYMMASTER_DB_PATH=<scratchpad>/empty.db npm run db:migrate`, колонки нет.
  - **База до колонки.** `tests/api/workout-sessions/legacy-sets.feature` поднимает сервер на базе после миграций `0001…0006`, там колонки нет и `0009` ничего не делает. Этот файл зелёный в `npm run test:api` задачи 3.3.

- [x] 3.3 API-тесты.
  - `tests/api/plans/plans.feature`: удалить сценарии «Создание плана с отдыхом», «План без отдыха», «Обновление упражнений меняет отдых», «Обновление тега сохраняет отдых», «Некорректный отдых при обновлении не меняет план» и четыре строки с `restSeconds` в таблице ошибок создания.
  - Добавить сценарии `workout/planned-workout`:
    - «Созданный план без отдыха»;
    - «Создание плана с отдыхом в запросе»;
    - «Некорректный отдых в запросе не отклоняет создание» — Структура сценария со значениями `0`, `3601`, `90.5`, `"90"`;
    - «Отдых в запросе обновления игнорируется».
  - `tests/api/workout-sessions/workout-sessions.feature`: сценарий «Отдых в плане тренировки» заменить на «План в ответе тренировки без отдыха».
  - Шаги в `tests/_harness/apiSteps/plans.steps.ts` и `workoutSessions.steps.ts`:
    - новые проверки «не содержит поля restSeconds» — по сырому JSON ответа, что ключа нет совсем: `Object.hasOwn` или `not.toHaveProperty`, а не `toEqual`/`toMatchObject`;
    - проверка подхода упражнения плана — существующие подходящие шаги переиспользовать;
    - шаги отдыха удалить: «создан план с упражнением с отдыхом {int}», «… содержит отдых {int}», «… без отдыха», «у первого упражнения плана тренировки отдых {int}», «план в ответе тренировки содержит у упражнения {string} отдых {int}».
  - Сценарии — от учёток `@scenario.test` из `Предыстории` файлов.

  Требования `workout/planned-workout`: все сценарии обоих требований. Проверка:
  - `npm run typecheck:e2e` и `npm run test:api` зелёные;
  - если временно вернуть в маппер проверку `restSeconds`, сценарий «Некорректный отдых в запросе не отклоняет создание» красный;
  - если временно вернуть `restSeconds: null` в `toPublicPlan`, сценарий «Созданный план без отдыха» красный;
  - `grep -rnE 'restSeconds|[Оо]тдых' tests/api tests/_harness/apiSteps` находит только новые сценарии и шаги о том, что поля нет.

- [x] 3.4 Коллекция Bruno `src/server/plans/bruno/`: убрать `restSeconds` из тел запросов и примеров ответов в `create.bru`, `update.bru`, `get-by-id.bru`, `list.bru`. Задача техническая. Проверка: `grep -n restSeconds src/server/plans/bruno/*.bru` пуст, тела запросов — валидный JSON (`node -e` над блоками `body:json`).

## 4. Старые записи отдыха в браузере

- [x] 4.1 В `src/services/workoutSessions/workoutSessions.service.ts` — функция `removeLegacyRestStorage()` по design:
  - собрать ключи с префиксом `gymmaster:workoutRest:`, затем удалить;
  - недоступное хранилище — тихий выход;
  - новая неэкспортируемая константа префикса `gymmaster:workoutRest:` с комментарием, что это ключи упразднённого отдыха. Старую константу удалила 2.1.

  Вызов — в `src/main.tsx` до `createRoot`. Vitest `src/services/workoutSessions/workoutSessions.service.test.ts` через `vi.stubGlobal('sessionStorage', …)`. Ключи в тесте записаны строками с префиксом `gymmaster:workoutRest:`: тест проверяет именно тот префикс, который писала прежняя версия. Этот файл — исключение для итогового поиска. Сценарии теста:
  - удаляет все ключи с префиксом, в том числе три подряд;
  - не трогает `gymmaster:workoutFocus:*`, `gymmaster:workoutFact:*` и чужие ключи;
  - без записей ничего не делает;
  - при хранилище, которое бросает на доступе, не бросает.

  Задача техническая. Проверка:
  - `npm test` зелёный;
  - если заменить реализацию на удаление внутри обхода по индексу, тест «три подряд» красный.

## 5. Документация

- [x] 5.1 `docs/spec/` по design:
  - `ui/01-shell-and-navigation.md` — схема и описание таба без метки фазы;
  - `ui/02-trainer-screens.md` — схема редактора без «Отдых» и абзац о нём;
  - `ui/04-active-workout-tab.md` — цель, схема, план текущего упражнения без « · отдых», раздел «Отдых между подходами», ссылка на метку фазы, открытый вопрос об индикаторе отдыха;
  - `ui/README.md` — строка 04 без «отдых»;
  - `02-personas-and-use-cases.md` (UC-02), `03-functional-requirements.md` (PLAN-002), `05-tech-and-data.md` — без отдыха среди расширений, RPE и прочее остаются.

  Задача техническая. Проверка: `grep -rnE '[Оо]тдых|Пора|rest-timer|plan-rest|фаз' docs` пуст, ссылки на соседние файлы `docs/spec/ui/` не битые.

## 6. Итоговая проверка

- [x] 6.1 Поиск по шаблону из design: `grep -rnE 'restSeconds|rest_seconds|workoutRest|WorkoutRest|Rest\b|[Оо]тдых|Пора|[Pp]hase|фаз' src tests docs .storybook` находит только:
  - `0009_drop_planned_exercise_rest.sql` и её вызов в `migrate.ts`;
  - префикс в `removeLegacyRestStorage` и тест `workoutSessions.service.test.ts`;
  - API-сценарии и шаги `workout/planned-workout` о том, что поля `restSeconds` нет, — в `tests/api/plans/plans.feature`, `tests/api/workout-sessions/workout-sessions.feature`, `tests/_harness/apiSteps/`.

  Отдельно `grep -rn 'plan-rest' src` пуст: регистрозависимый шаблон его не ловит. Задача техническая. Проверка: вывод обеих команд в отчёте.

- [x] 6.2 Скриншоты ширины 390 px. Снимать одноразовым скриптом Playwright из scratchpad при запущенном `npm run dev`, от учётки `@scenario.test`, потом убрать её (`npm run test:cleanup`). Скрипт в репозиторий не коммитится. Файлы в `openspec/changes/remove-workout-rest/report/`:
  - `workout-after-mark.png` — вкладка тренировки с плана после «Отметить выполненным» у подхода 1 из 2+: нет блока отдыха, на табе тренировки нет метки;
  - `plan-editor.png` — редактор плана с упражнением: нет поля «Отдых».

  Задача техническая. Проверка: оба файла есть, на них видно сказанное.

- [x] 6.3 Полный прогон: `npm run lint`, `npm test`, `npm run test:api`, `npm run test:e2e` целиком. Задача техническая. Проверка: все четыре команды зелёные, `npm run test:cleanup` после прогонов не находит учёток сценария.
