# Задачи

Окружение команд:

- Тесты, сборка и серверы — под Node 24: `export PATH=$HOME/.nvm/versions/node/v24.23.0/bin:$PATH`.
- OpenSpec — `PATH=$HOME/.nvm/versions/node/v22.20.0/bin:$PATH openspec …`.
- Один `.feature` — командой из `.agents/foreman.md`. `npm run test:api -- <путь>` и `npm run test:e2e -- <путь>` гоняют весь набор.
- Долгие прогоны — в фоне и по одному: у API и e2e общая dev-БД.
- Dev-сервер на 127.0.0.1:5173 запущен прорабом и перезапускается сам. Не останавливать без нужды. Если он упал и не поднялся, запустить свой (`npm run dev` под Node 24 на `data/gymmaster.db`) и оставить работать. Второй экземпляр без нужды не запускать: он занимает порт HMR 24678. Dev-БД не удалять и не пересоздавать. `git stash` не использовать.
- Спецификаций нет (`skip_specs: true`): все задачи технические. Контракт закрепляют существующие сценарии и 3 новых из группы 1. Существующие сценарии не меняются.

## 1. Сценарии на непокрытые случаи — до переноса (техническая)

- [x] 1.1 Добавить сценарии решения 9 дизайна готовыми шагами, без новых шагов и harness-блоков, по `.cursor/rules/gherkin.mdc`:
  - в конец `tests/api/exercises/exercise-measures.feature`: «У меры есть значения в идущей тренировке», «Мера записана в завершённой тренировке и стоит в упражнении»;
  - в `tests/api/set-values/set-values.feature` после «Меры сменились у идущей тренировки»: «Оставшаяся мера идущей тренировки сохраняется».

  Делается до любых правок `src/server`: сценарии должны пройти на старом коде.

  Проверка:
  - `git diff --stat HEAD -- src` пусто;
  - `git diff HEAD -- tests` — только добавленные строки в этих двух файлах;
  - оба файла целиком зелёные командой API из `.agents/foreman.md`, 3 новых сценария — `passed`;
  - мутация на старом коде, по одной, каждая возвращается до следующей (`git diff -- src` снова пуст):
    - в `measureUsage.ts` `hasRecordedValues` вернуть `false` после первого запроса — падает «У меры есть значения в идущей тренировке»;
    - в `deleteCustomMeasure` проверку `recorded` поставить после проверки `used` — падает «Мера записана в завершённой тренировке и стоит в упражнении»;
    - в `alignActiveSessionSets` передать `alignSetValues(measures, values)` и как `targetValues` — падает «Оставшаяся мера идущей тренировки сохраняется»;
  - `npm run lint` (gherkin-lint) зелёный.

## 2. Модуль мер (техническая)

- [x] 2.1 `git mv` (решение 1): `src/server/exercises/exerciseMeasuresStore.ts` → `src/server/measures/measures.service.ts`, `src/server/setValues/measureUsage.ts` → `src/server/measures/measureUsage.service.ts`. Дальнейшие правки — в этих файлах. Проверка: `git status` показывает два `renamed:`.

- [x] 2.2 `src/server/measures/measures.mapper.ts` (решение 3): `toCustomMeasure` (экспорт), `toStoredMeasure`, `toMeasureColumns`, типы `MeasureUsage`, `DeleteCustomMeasureResult` — перенос из `measures.service.ts` без изменений логики. Проверка: после 2.4 `npm run typecheck:server 2>&1 | grep -E "src/server/measures/"` пусто; в маппере нет `getDb`, `DatabaseService`, `@Injectable`.

- [x] 2.3 `measureUsage.service.ts` (решение 4): `@Injectable() class MeasureUsageService` с `DatabaseService` в конструкторе (импорт значением); методы `findRecordedExercises(trainerId, customMeasureId)`, `hasRecordedValues(trainerId, customMeasureId)`, `removeEmptyValues(trainerId, customMeasureId)`; запросы — `this.database.db`; в каждый из 4 запросов добавить `eq(<sessionSetValues|plannedSetValues>.trainerId, trainerId)`. Логика и комментарии прежние. Проверка: `git grep --untracked -nE "getDb|getSqlite" -- src/server/measures` пусто после 2.4; 4 запроса с `trainerId` (`git grep --untracked -n trainerId -- src/server/measures/measureUsage.service.ts`).

- [x] 2.4 `measures.service.ts` (решение 4): `@Injectable() class MeasuresService` с `DatabaseService` и `MeasureUsageService` в конструкторе (импорт значением); методы `findCustom`, `findByExercise`, `resolve`, `replaceForExercise`, `removeCustom` с прежними параметрами; `resolve` возвращает `ValidatorResult` из `../common/validatorSchema.ts`; `removeCustom` — `this.database.sqlite.transaction(…).immediate()`, вызовы `this.measureUsage.*` с `trainerId`, условие `eq(exerciseMeasures.trainerId, trainerId)` в запросе упражнений с мерой. Порядок запросов, тексты и формы результата прежние.

  Проверка:
  - `git grep --untracked -nE "from '\.\./(setValues|exercises)/" -- src/server/measures` пусто;
  - `git grep --untracked -n "\.immediate()" -- src/server/measures/measures.service.ts` — одна строка;
  - 8 запросов к таблицам с `trainerId`, каждый с условием или значением `trainerId`.

- [x] 2.5 `src/server/measures/measures.module.ts` (решение 2): `MeasuresModule` — `providers: [MeasuresService, MeasureUsageService]`, `exports: [MeasuresService]`; `AppModule.imports` += `MeasuresModule`. Проверка: `npm run typecheck:server 2>&1 | grep -E "src/server/measures/"` пусто; `MeasureUsageService` не в `exports`.

## 3. Модуль значений подходов (техническая)

- [x] 3.1 `git mv` (решение 1): `src/server/setValues/setValuesStore.ts` → `setValues.service.ts`, `setValuesMapper.ts` → `setValues.mapper.ts`. Проверка: `git status` показывает два `renamed:`.

- [x] 3.2 `setValues.mapper.ts` (решение 5): `SetValuesParseResult` → `ValidatorResult<readonly RawSetValue[]>`; перенести из сервиса чистую `findRepeated` (экспорт) и типы `SessionSetValues`, `ExerciseMeasures` (экспорт). Текст `Поле values…` и логика прежние. Проверка: `git diff -M HEAD -- src/server/setValues/setValuesMapper.ts src/server/setValues/setValues.mapper.ts` — замена типа и добавленные перенесённые объявления.

- [x] 3.3 `setValues.service.ts` (решение 6): `@Injectable() class SetValuesService` с `DatabaseService` и `MeasuresService` в конструкторе (импорт значением); методы `resolve`, `assertDoneFilled`, `findForPlannedExercises`, `findForSessionExercises`, `addToPlannedSet`, `addToSessionSet`, `alignForExercise` с прежними параметрами; приватные `readExerciseName`, `assertMeasuresKnown` (через `this.measuresService.findCustom`), `alignPlannedSets`, `alignActiveSessionSets`; чистые функции мер — из `../measures/measures.mapper.ts`; `SetValuesInputError` удалить, 5 отказов — `ValidationError` с прежними текстами; в двух `delete` выравнивания добавить `eq(<plannedSetValues|sessionSetValues>.trainerId, trainerId)`. Проверка: `git grep --untracked -nE "getDb|getSqlite|SetValuesInputError" -- src/server/setValues` пусто; 9 запросов с `trainerId`.

- [x] 3.4 `src/server/setValues/setValues.module.ts` (решение 2): `SetValuesModule` — `imports: [MeasuresModule]`, `providers: [SetValuesService]`, `exports: [SetValuesService]`; `AppModule.imports` += `SetValuesModule`. Проверка: `npm run typecheck:server 2>&1 | grep -E "src/server/(measures|setValues)/"` пусто; `git grep --untracked -n forwardRef -- src/server` пусто.

## 4. Мосты и вызывающий код (техническая)

- [x] 4.1 `measures.bridge.ts` и `setValues.bridge.ts` (решение 8): функции с прежними именами и сигнатурами (`listCustomMeasures`, `readExerciseMeasures`, `resolveMeasures`, `replaceExerciseMeasures`, `deleteCustomMeasure`; `resolveSetValues`, `assertDoneSetFilled`, `readPlannedSetValues`, `readSessionSetValues`, `insertPlannedSetValues`, `insertSessionSetValues`, `alignStoredSets`), каждая — один вызов метода сервиса из локальной `create…Service()`; сервисы создаются при вызове; мост значений не импортирует мост мер; комментарий о временности моста. Проверка: на уровне модуля в мостах только импорты и объявления функций; `git grep --untracked -n "bridge" -- src/server/measures src/server/setValues` — мосты не импортируются из файлов модулей.

- [x] 4.2 Вызывающий код (решения 7, 8): только пути импорта в `exercises/exercisesService.ts`, `exercises/exerciseSeed.ts`, `exercises/exerciseSeedMeasures.ts`, `exerciseHistory/exerciseHistoryService.ts`, `plans/plansService.ts`, `plans/plansMapper.ts`, `workoutSessions/workoutSessionsService.ts`, `workoutSessions/workoutSessionsMapper.ts`; в `plans/plansRoutes.ts` (2 места) и `workoutSessions/workoutSessionsRoutes.ts` (1 место) `SetValuesInputError` → `ValidationError` из `../common/domainErrors.ts`.

  Проверка:
  - `git diff HEAD -- src/server/exercises src/server/exerciseHistory src/server/plans src/server/workoutSessions ':!src/server/exercises/exerciseMeasuresStore.ts'` — только строки импорта и три условия `instanceof` (перенесённый в 2.1 файл исключён);
  - `npm run typecheck`;
  - `npx eslint --fix` на файлах `src/server/measures`, `src/server/setValues` и `src/server/app.module.ts`, затем импорты `MeasuresService`, `MeasureUsageService`, `SetValuesService`, `DatabaseService` остались без `type`; `npm run lint` зелёный;
  - `npm test` зелёный: `trainersAdminService.test.ts` и `devTrainers.test.ts` пишут стартовый набор через мост мер на своей БД. Создание сервиса только при вызове проверяет 4.1, а не Vitest.

- [x] 4.3 Контракт на dev-сервере. По одному файлу командой API из `.agents/foreman.md`: `tests/api/set-values/set-values.feature`, `set-values-migration.feature`, `tests/api/exercises/exercise-measures.feature`, `exercise-measures-migration.feature`, `exercise-seed.feature`, `exercise-tags-migration.feature`, `exercise-name-migration.feature`, `tests/api/admin/admin-trainers.feature`, `tests/api/exercise-history/exercise-history.feature`. Проверка: все зелёные, включая 3 сценария из 1.1. Ловят тексты 400 значений подходов через `ValidationError`, ответы удаления меры, выравнивание, неизменность завершённых тренировок, меры стартового набора и миграции через мосты.

## 5. Правило и документация (техническая)

- [x] 5.1 `.cursor/rules/server-modules.mdc` по решению 10: модуль без маршрутов и `exports`, направление зависимостей без `forwardRef`, внутренний провайдер, чистые функции и типы в маппере, `.immediate()`, мост сервиса с зависимостями и вызов из миграций; примеры из `src/server/measures/` и `src/server/setValues/`. Существующие пункты не меняются. Только то, что есть в коде.

  Проверка: каждое имя из новых примеров находится `git grep --untracked` в `src/server/measures` или `src/server/setValues`: `exports: [MeasuresService]`, `imports: [MeasuresModule]`, `MeasureUsageService`, `toStoredMeasure`, `.immediate()`, `createMeasuresService`; в правиле нет `forwardRef` как рекомендуемого приёма, репозиториев, DTO-классов.

- [x] 5.2 `docs/code/README.md`, раздел «Сервер: каркас NestJS» (решение 11): `MeasuresModule` и `SetValuesModule` в описании `app.module.ts`; в «Перенесённые домены» — меры и значения подходов со ссылками на папки и мосты. Проверка: каждая относительная ссылка в новых строках указывает на существующий путь (`ls` от `docs/code/`); `npm run lint` зелёный.

## 6. Итоговая проверка (техническая)

- [x] 6.1 `npm run typecheck`, `npm run lint`, `npm test`. Проверка: все зелёные.

- [x] 6.2 Полный `npm run test:api` в фоне. Проверка: зелёный, 719 сценариев (716 и 3 из 1.1). `git diff --stat HEAD -- tests` — только два файла из 1.1, с одними добавлениями.

- [x] 6.3 После 6.2, не параллельно с ним, по одному файлу командой e2e из `.agents/foreman.md`: `tests/e2e/exercises/exercise-measures.feature`, `tests/e2e/clients/workout-measures.feature`, `tests/e2e/clients/plan-editor-measures.feature`, `tests/e2e/clients/completed-workout-measures.feature`. Полный `npm run test:e2e`, которого требует `openspec/config.yaml`, не запускается: решение пользователя — полный прогон только у части задач переноса. Проверка: все сценарии четырёх файлов зелёные.

- [x] 6.4 Прод-сборка, миграции и учётка из сборки. Тесты из исходников (SWC) их не проверяют.
  - Подготовка: `npm run build`; временный каталог в scratchpad, свободный порт.
  - `GYMMASTER_DB_PATH=<каталог>/test.db npm run prod:db:migrate` дважды; вывод каждого запуска сохранить.
  - `printf '%s\n' "$PASS" | GYMMASTER_DB_PATH=… npm run prod:admin:create -- smoke@scenario.test`; вывод сохранить.
  - `node dist/server/index.js` в фоне с тем же `GYMMASTER_DB_PATH` и `PORT`; запросы скриптом `curl`, cookie `gm_session` из `Set-Cookie` ответа `POST /api/login` — заголовком `Cookie:`.

  Проверка:
  - второй `prod:db:migrate` ничего не меняет: вывод совпадает с первым; в выводе миграций и `prod:admin:create` только строки, которые печатают `console.*` в `src/server/db/migrate.ts` и `src/server/trainers/adminCli.ts`, и строки npm; нет предупреждений и ошибок Node, Nest, внедрения и `reflect-metadata`;
  - `GET /api/exercises` — стартовые упражнения, у каждого непустой `measures`;
  - `POST /api/exercises` со своей мерой `{"name":"Амплитуда","kind":"integer"}` — успех, мера в ответе;
  - `POST /api/clients`, затем план с подходом этого упражнения и значением своей меры — успех, `GET` плана возвращает значение;
  - `DELETE` своей меры — 409 с текстом «Мера «Амплитуда» стоит в упражнениях: …»;
  - в выводе сервера нет ошибок внедрения и запуска;
  - процесс остановлен, временный каталог удалён.

- [x] 6.5 Остатки старых имён: `git grep --untracked -nE "exerciseMeasuresStore|setValuesStore|setValuesMapper|setValues/measureUsage|SetValuesInputError" -- ':!openspec/changes/archive' ':!openspec/changes/measures-set-values-nest-modules'`. Проверка: пусто.

- [x] 6.6 Отчёт реализатора:
  - по строке `файл:строка` на каждый запрос `measures.service.ts`, `measureUsage.service.ts`, `setValues.service.ts` с условием по `trainerId` (у `insert` — значение `trainerId`);
  - таблица методов «прежнее имя → новое» (решения 4 и 6);
  - замеченные неудобные места логики выравнивания, проверки значений и удаления меры — строкой каждое, без правок.

  Проверка: в отчёте 21 строка запросов — `measures.service.ts` 8 (`findCustom`, `findByExercise`, `replaceForExercise` — `insert` своей меры, `delete` и `insert` мер упражнения, `removeCustom` — `select` меры, `select` упражнений с мерой, `delete` меры), `measureUsage.service.ts` 4, `setValues.service.ts` 9 (`readExerciseName`, `findForPlannedExercises`, `findForSessionExercises`, 2 `insert`, `alignPlannedSets` — `select` и `delete`, `alignActiveSessionSets` — `select` и `delete`); каждая указанная строка содержит `trainerId`; в таблице 15 методов.
