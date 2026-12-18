# Дизайн

## Текущее состояние

- **База.** Колонку `planned_exercises.rest_seconds` с `CHECK(rest_seconds IS NULL OR rest_seconds BETWEEN 1 AND 3600)` добавляет миграция `src/server/db/migrations/0008_planned_exercise_rest.sql`. Её запускает `migrate()` в `src/server/db/migrate.ts` при каждом старте через `runSqlMigrationUnlessColumn`: SQL применяется, если колонки нет. Учёта применённых миграций нет, порядок задаёт только список вызовов в `migrate()`. В drizzle-схеме колонке соответствует `restSeconds` (`src/server/db/schema.ts:100`).
- **SQLite.** better-sqlite3 12.10.0 со встроенным SQLite 3.53.1. Проверено на копии dev-БД: `ALTER TABLE planned_exercises DROP COLUMN rest_seconds` проходит, хотя на колонке стоит её собственный `CHECK`. `integrity_check` после этого — `ok`, `foreign_key_check` пуст. В текущей dev-БД нет ни одного упражнения плана: сценарии убирают за собой.
- **Сервер.**
  - `plansMapper.ts`: `parseRestSeconds` проверяет поле, тип `ValidatedPlannedExerciseInput` расширяет `PlannedExerciseInput` полем `restSeconds`.
  - `plansService.ts`: `toPublicPlan` отдаёт `restSeconds`, вставка упражнения плана его пишет.
  - Все мапперы сервера (`src/server/*/*Mapper.ts`) читают только известные поля через `readRecordField`, а незнакомые поля молча пропускают.
  - План в ответе тренировки строится тем же типом `PlannedWorkout`.
- **Модели и утилиты клиента.**
  - `src/services/plans/plans.models.ts`: `PlannedExercise.restSeconds`, `PlannedExerciseInput.restSeconds?`, `PLAN_REST_SECONDS_MIN/MAX`, `PlanRestInputResult`.
  - `plans.utils.ts`: в файле только `parsePlanRestInput` и `formatPlanRestText`. Их тест — `plans.utils.test.ts`.
- **Редактор плана** `src/blocks/PlannedWorkoutEditor/`:
  - в черновике упражнения поле `rest`;
  - метод `setRest`;
  - внутренний компонент `PlannedRestInput`;
  - разбор и ошибка «Отдых для «…»…» при сохранении;
  - стили `PlannedWorkoutEditor-Rest` в `.scss`.
- **Тренировка.**
  - `WorkoutSession.tsx`: `markSet` запускает `workoutRests.start(…)` через `shouldAutoStartRest` и `resolveRestDuration`; в слот `rest` элемента `CurrentExercise` рендерится `WorkoutSessionRest`.
  - `WorkoutSession-CurrentExercise.tsx` принимает проп `rest`.
  - `WorkoutSession-PlanContext.tsx` дописывает к плану « · отдых N с» через `formatPlanRestText`.
  - Элемент `src/blocks/WorkoutSession/Rest/` — `.tsx` и `.scss`.
- **Состояние отдыха.**
  - `src/stores/workoutRest.store.ts` с тестом: при загрузке модуля подписывается на `visibilitychange`.
  - `workoutTabs.store.ts:105-106` вызывает `workoutRests.retain`.
  - `src/services/workoutSessions/workoutRest.models.ts`, `workoutRest.utils.ts` с тестом.
  - `isWorkoutRest` в `workoutSessions.typeguards.ts`.
  - `readWorkoutRests`, `saveWorkoutRest`, `clearWorkoutRest` и префикс `gymmaster:workoutRest:` в `workoutSessions.service.ts`.
- **Вкладки.** Элемент `src/blocks/ActiveWorkoutTabs/Phase/` выводится из `ActiveWorkoutTabs-Tab.tsx`.
- **Точка входа.** `src/main.tsx` рендерит `App`. Отдельного места для действий при запуске нет.
- **Vitest.** `vitest.unit.config.ts`, окружение `node`. `sessionStorage` в тестах подменяется через `vi.stubGlobal` (пример — `workoutFact.store.test.ts:147`).
- **Тесты.**
  - e2e: `tests/e2e/clients/workout-rest.feature`.
  - Сценарии отдыха в `planned-workouts.feature`, `workout-current-exercise.feature`, `workout-exercise-picker.feature`, `workout-sets-compact.feature`.
  - API: сценарии отдыха в `tests/api/plans/plans.feature` (в том числе строки таблицы ошибок с `restSeconds`) и `tests/api/workout-sessions/workout-sessions.feature`.
  - Harness: шаги и локаторы отдыха в `WorkoutSession`, `ActiveWorkoutTabs`, `PlannedWorkoutEditor`, `PlannedWorkoutList`, `commands/plans/browserPlans.ts` (параметр `restSeconds`), `apiSteps/plans.steps.ts`, `apiSteps/workoutSessions.steps.ts`.
  - Шаг `проходит {int} секунд` и часы страницы используют и другие фичи (`client-list.feature`, `exercise-directory.feature`).
- **Bruno.** `restSeconds` в `src/server/plans/bruno/create.bru`, `update.bru`, `get-by-id.bru`, `list.bru`.

## Ограничения

- Данные отдыха не переносятся (решение пользователя).
- Миграция:
  - идемпотентна;
  - на БД с колонкой удаляет её и сохраняет остальные данные планов;
  - на пустой БД колонки нет;
  - повторный старт колонку не возвращает.
- Поведение тренировки, плана, вкладок и сводки помимо отдыха не меняется (предложение).
- Правила проекта:
  - слои сервиса: хранилище браузера — в `*.service.ts`;
  - `*.utils.ts` — только чистые функции;
  - БЭМ: элемент удаляется вместе со своим `.scss`.
- Сценарии API и e2e работают от учёток `@scenario.test` и убирают за собой.

## Решения

- **Порядок работ.** Сначала клиент перестаёт пользоваться отдыхом: редактор плана, затем тренировка, вкладки, стор, `workoutRest.*`, `plans.utils.ts`. Потом в одной группе идут сервер, drizzle-схема, общие модели и миграция.
  - Так после каждой задачи typecheck и запуск приложения проходят. `PLAN_REST_SECONDS_*` и `restSeconds` уходят из моделей, когда их уже никто не импортирует. `plans.utils.ts` импортирует константы как значения, и Vite не соберёт модуль без них.
  - Колонку удаляет миграция уже после того, как сервер перестал в неё писать.
  - Альтернатива: сначала сервер и модели, потом клиент. Отклонена: между задачами не собирается ни серверный typecheck (`tsconfig.server.json` включает `src/services/**/*.utils.ts`), ни клиент.
  - Альтернатива: сначала миграция. Отклонена: сервер до правки пишет `rest_seconds` в удалённую колонку, и e2e промежуточных задач упадут.
- **Миграция удаления колонки.**
  - Новый файл `0009_drop_planned_exercise_rest.sql`: `ALTER TABLE planned_exercises DROP COLUMN rest_seconds;`.
  - Новая функция `runSqlMigrationIfColumn(filename, table, column)` в `migrate.ts` — зеркало `runSqlMigrationUnlessColumn`: в транзакции применяет SQL, только если колонка есть. Её вызов стоит на месте вызова `0008`.
  - Вызов `0008` и файл `0008_planned_exercise_rest.sql` удаляются, история остаётся в git.
  - Итог: на свежей БД `0009` ничего не делает, на старой удаляет колонку, повторный старт ничего не меняет.
  - `restSeconds` уходит из drizzle-схемы.
  - Альтернатива: оставить `0008` и после неё запускать `0009`. Отклонена: каждый старт добавлял бы колонку и тут же пересобирал таблицу.
  - Альтернатива: убрать вызов `0008`, но оставить её файл. Отклонена: мёртвый файл миграции, который никто не запускает, сбивает с толку.
  - Альтернатива: пересоздать таблицу вручную (`CREATE … ; INSERT … SELECT; DROP; RENAME`). Отклонена: `DROP COLUMN` поддерживается и проверен на копии dev-БД.
- **`restSeconds` в запросе API планов** — игнорируется при любом значении (`workout/planned-workout`).
  - Из маппера уходят `parseRestSeconds` и поле в `ValidatedPlannedExerciseInput`: тип становится равен `PlannedExerciseInput`.
  - Это общая конвенция мапперов — незнакомые поля не читаются. Отдельного кода для `restSeconds` нет.
  - Альтернатива: отклонять запрос с `restSeconds` ошибкой 400. Отклонена:
    - ломает страницу старой версии, открытую до обновления сервера, — она шлёт `restSeconds: null`;
    - расходится с тем, как сервер обходится с остальными незнакомыми полями.
- **Модели и утилиты клиента.**
  - Из `plans.models.ts` уходят `restSeconds`, `PLAN_REST_SECONDS_*` и `PlanRestInputResult`.
  - `plans.utils.ts` и `plans.utils.test.ts` удаляются целиком: других функций в них нет.
- **Редактор плана.**
  - Удаляются `PlannedRestInput`, `rest` из черновика, `setRest`, `handleRestChange`, разбор и ошибка отдыха, стили `-Rest`.
  - Упражнение уходит на сервер как `{ exerciseId, sets }`.
- **Тренировка.**
  - Удаляются: элемент `Rest/`, проп `rest` у `CurrentExercise`, автостарт в `markSet` (переход по упражнениям `advanceIfPlanClosed` остаётся), хвост отдыха в `PlanContext`.
  - Удаляются `workoutRest.store.ts` с тестом, `workoutRest.models.ts`, `workoutRest.utils.ts` с тестом, `isWorkoutRest`, `readWorkoutRests`, `saveWorkoutRest`, `clearWorkoutRest` и их константа префикса. Иначе она остаётся без использования, и `noUnusedLocals` ломает typecheck. Очистка заводит свою константу.
  - Из `workoutTabs.store.ts` уходят вызов `retain` и комментарий о нём.
  - На вкладках удаляется элемент `Phase/` и его вывод из `Tab`.
- **Старые записи в `sessionStorage`.**
  - В `workoutSessions.service.ts` новая функция `removeLegacyRestStorage()`. Она удаляет все ключи с префиксом `gymmaster:workoutRest:`: сначала собирает ключи, потом удаляет. При удалении во время обхода индексы `sessionStorage.key(i)` сдвигаются, и часть ключей пропускается.
  - Недоступное хранилище — тихий выход, как у соседних функций.
  - Вызов — в `src/main.tsx` до `createRoot`.
  - Константа префикса с комментарием «ключи упразднённого отдыха» и тест очистки — упоминания отдыха в коде вне истории миграций (предложение). Тест пишет ключи строками с этим префиксом: он проверяет ровно тот префикс, который писала прежняя версия.
  - Убрать записи решил пользователь, способ выбрал планировщик (предложение).
  - Альтернатива: ничего не чистить — записи живут до закрытия вкладки браузера. Отклонена: противоречит решению пользователя убрать состояние таймеров в браузере.
  - Альтернатива: удалять все ключи `gymmaster:*`, кроме известных. Отклонена: молча сотрёт ключ, который добавят позже и забудут внести в список.
  - Альтернатива: вызывать из модуля стора тренировок. Отклонена: это побочный эффект при импорте, а точка входа — очевидное место для действий при запуске.
- **Спецификации и документация.**
  - `docs/spec/` правится вручную:
    - `ui/01-shell-and-navigation.md` — таб без метки фазы;
    - `ui/02-trainer-screens.md` — схема редактора без «Отдых»;
    - `ui/04-active-workout-tab.md` — без раздела «Отдых между подходами», без отдыха в цели, схеме и открытых вопросах;
    - `ui/README.md`;
    - `02-personas-and-use-cases.md` (UC-02), `03-functional-requirements.md` (PLAN-002), `05-tech-and-data.md` — без отдыха среди расширений.
  - Постоянные спеки меняет архивация изменения, не реализатор.
- **Bruno.** `restSeconds` убирается из тел и примеров ответов `create.bru`, `update.bru`, `get-by-id.bru`, `list.bru`.

### Обходы и допущения

- Допущение: из браузеров записи отдыха убирает однократная очистка при запуске. Причина: `sessionStorage` живёт до закрытия вкладки браузера, новых записей никто не пишет.
- Допущение: функцию очистки и её вызов можно удалить отдельным изменением, когда вкладок старой версии не останется. Причина: в этом изменении она нужна, срок её жизни пользователь не задавал.

## Риски

- Пропущенное упоминание отдыха (шаг, локатор, поле в фикстуре) → итоговый поиск по шаблону из задач плюс typecheck и полные прогоны e2e и API. Неиспользуемый шаг Gherkin typecheck не ловит, поэтому удаляемые шаги сверяются поиском по `.feature`.
- `DROP COLUMN` на БД с данными отдыха ведёт себя иначе, чем на пустой копии → отдельная проверка миграции на копии dev-БД с заполненным `rest_seconds`.
- Сценарий без блока отдыха перестаёт проверять раскладку при отметке подхода → сценарий «…после отметки подхода» сохраняет проверку подходов 1–5 и их действий.
- Удаление шага `проходит {int} секунд` или часов страницы сломает чужие фичи → они остаются: их используют `client-list.feature` и `exercise-directory.feature`.

## Миграция и откат

- Вперёд: при старте сервера `0009` удаляет колонку, значения отдыха теряются (решение пользователя).
- Откат кода на прошлую версию: её `0008` добавит колонку заново пустой, отдых у планов будет не задан. Данные отдыха не восстанавливаются.

## Стратегия проверки

- **API** (`npm run test:api`), `tests/api/plans/plans.feature`:
  - удаляются сценарии «Создание плана с отдыхом», «План без отдыха», «Обновление упражнений меняет отдых», «Обновление тега сохраняет отдых», «Некорректный отдых при обновлении не меняет план» и четыре строки с `restSeconds` в таблице ошибок создания;
  - добавляются сценарии `workout/planned-workout`: «Созданный план без отдыха», «Создание плана с отдыхом в запросе», «Некорректный отдых в запросе не отклоняет создание» (Структура сценария со значениями 0, 3601, 90.5, "90"), «Отдых в запросе обновления игнорируется»;
  - ловят: 400 от недоудалённой проверки, `restSeconds` в ответе, потерю подходов при лишнем поле.
- **API**, `tests/api/workout-sessions/workout-sessions.feature`: сценарий «Отдых в плане тренировки» заменяется на «План в ответе тренировки без отдыха».
- **Шаги API** (`apiSteps/plans.steps.ts`, `apiSteps/workoutSessions.steps.ts`):
  - новые: «упражнение {string} плана через API не содержит поля restSeconds», «упражнение {string} плана через API содержит подход {int}×{float}», «план в ответе тренировки содержит упражнение {string} без поля restSeconds». Перед добавлением сверить с имеющимися шагами чтения плана и переиспользовать подходящие;
  - удаляются шаги отдыха: «создан план с упражнением с отдыхом», «… содержит отдых», «… без отдыха», «у первого упражнения плана тренировки отдых», «… в ответе тренировки содержит … отдых».
- **e2e** (`npm run test:e2e`):
  - удаляется `tests/e2e/clients/workout-rest.feature`;
  - `planned-workouts.feature`: удаляются пять сценариев отдыха и «Правка плана без отдыха»;
  - `workout-current-exercise.feature`: удаляется «Упражнение с плана с отдыхом»;
  - `workout-sets-compact.feature`: сценарий «…во время отдыха» переименовывается в «…после отметки подхода» без шага блока отдыха;
  - `workout-exercise-picker.feature`: «Ввод и отдых не сбрасываются» → «Ввод не сбрасывается». Шаг блока отдыха заменяется проверкой «Снять отметку» у подхода 1, существующим шагом отметки, если он есть.
- **Harness e2e:**
  - удаляются шаги и локаторы отдыха в `WorkoutSession.block/steps`, `ActiveWorkoutTabs.block/steps` (метка фазы), `PlannedWorkoutEditor.block/steps`, `PlannedWorkoutList.steps`;
  - удаляются Given-шаги плана «…и отдыхом N с» и «…без отдыха»;
  - удаляется параметр `restSeconds` в `browserPlans.ts`.
  - Новых шагов и блоков в e2e нет.
  - Новых UI-сценариев нет. Убранное UI не даёт поведения, которое можно проверить, кроме отсутствия. Его подтверждают скриншоты и итоговый поиск, а не тест на отсутствие.
- **Vitest** (`npm test`):
  - удаляются `workoutRest.store.test.ts`, `workoutRest.utils.test.ts`, `plans.utils.test.ts`;
  - в `completionSummary.utils.test.ts` и `workoutComparison.utils.test.ts` убирается `restSeconds: null` из фикстур;
  - новый тест — `removeLegacyRestStorage` целиком, через `vi.stubGlobal('sessionStorage', …)`:
    - удаляет все ключи с префиксом, в том числе несколько подряд — ловит пропуск ключей при сдвиге индексов;
    - не трогает другие ключи `gymmaster:*` и чужие ключи;
    - без записей ничего не делает;
    - при недоступном хранилище не бросает.
  - Нетривиальность — обход живой коллекции с удалением.
- **Точка идущей тренировки** (`shell/workout-tabs`): её единственная проверка была в удаляемом `workout-rest.feature`. Новый сценарий «Точка на табах двух тренировок» в `active-workout-tabs.feature` использует существующий шаг «табы … показывают точку…» с `expectLiveDot` и новый шаг «главная вкладка не показывает точку» с `expectNoLiveDot`. Точка — псевдоэлемент `::before` модификатора `ActiveWorkoutTabs-Tab_live`, поэтому проверка идёт по вычисленным стилям, как в `expectLiveDot`.
- **Миграция:**
  - на копии dev-БД (`GYMMASTER_DB_PATH`) с вставленными упражнениями плана с непустым `rest_seconds`: дважды запустить `migrate`, проверить, что колонки нет, число планов, упражнений и подходов не изменилось, `integrity_check` — `ok`;
  - на пустой БД: после `migrate` колонки нет.
  - Ловит: возврат колонки при повторном старте, потерю строк, неприменимость `DROP COLUMN` на данных.
- **Поиск:** `grep -rnE 'restSeconds|rest_seconds|workoutRest|WorkoutRest|Rest\b|[Оо]тдых|Пора|[Pp]hase|фаз' src tests docs .storybook` (шаблон регистрозависимый: `rest` в `...rest` и `restored`, «пора» в «корпоратив» — не отдых; сейчас ложных совпадений нет) находит только `0009_drop_planned_exercise_rest.sql`, её вызов в `migrate.ts`, префикс в `removeLegacyRestStorage` и её тест `workoutSessions.service.test.ts`, API-сценарии и шаги `workout/planned-workout` о том, что поля `restSeconds` нет. Спека `workout/planned-workout` тоже называет `restSeconds`: правило для этого поля пользователь велел записать в спеку. До архивации в `openspec/specs` ещё лежат старые `rest-timer` и `plan-rest`: проверку спек делают по дельтам изменения.
- **Скриншоты** ширины телефона (390 px) в `openspec/changes/remove-workout-rest/report/`:
  - `workout-after-mark.png` — тренировка после отметки подхода: нет блока отдыха, на табе нет метки;
  - `plan-editor.png` — редактор плана без поля «Отдых».
- **Итог:** `npm run lint`, `npm test`, `npm run test:api`, `npm run test:e2e` целиком.

## Открытые вопросы

—
