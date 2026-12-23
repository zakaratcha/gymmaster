# Задачи

Окружение команд:

- Тесты, сборка и серверы — под Node 24: `export PATH=$HOME/.nvm/versions/node/v24.23.0/bin:$PATH`.
- OpenSpec — `PATH=$HOME/.nvm/versions/node/v22.20.0/bin:$PATH openspec …`.
- Один `.feature` — командой из `.agents/foreman.md`. `npm run test:api -- <путь>` и `npm run test:e2e -- <путь>` гоняют весь набор.
- Долгие прогоны — в фоне и по одному: у API и e2e общая dev-БД.
- Dev-сервер на 127.0.0.1:5173 запущен прорабом и перезапускается сам. Не останавливать без нужды. Если он упал и не поднялся, запустить свой (`npm run dev` под Node 24 на `data/gymmaster.db`) и оставить работать. Второй экземпляр без нужды не запускать: он занимает порт HMR 24678. Dev-БД не удалять и не пересоздавать. `git stash` не использовать.
- После 2.1 dev-сервер и обвязка падают на импорте `trainersAdminService.ts` / `trainerMapper.ts` и поднимаются после 3.3: свой сервер не запускать, API- и e2e-прогоны между 2.1 и 3.3 не делать.
- Поиск по коду — `git grep --untracked`; переименования — `git diff -M` с папкой или обоими путями.
- `npm run typecheck` — с 3.3, где переключён весь вызывающий код, включая обвязку. До этого — `npm run typecheck:server`, ошибки только в файлах, которые ещё не переключены.
- Спецификаций нет (`skip_specs: true`): все задачи технические. Контракт закрепляют существующие сценарии, 8 новых из группы 1 и автотест команды; существующие сценарии не меняются. Коллекция Bruno не меняется: запросы и ответы API прежние.

## 1. Контракт и команда — до переноса (техническая)

- [x] 1.1 Обвязка для новых сценариев (решение 11 дизайна):
  - заполнитель `своя учётка` в `PLACEHOLDER_FACTORIES` (`tests/_harness/commands/httpContract/routeRequests.ts`) — id учётки роли через `authClient.getCurrentUser`; `parseRoute` там же — метод до первого пробела, путь целиком после него: в имени заполнителя пробел;
  - команды `resetOwnTrainerPassword`, `resetMissingTrainerPassword` в `tests/_harness/commands/admin/trainers.ts`;
  - шаги в `tests/_harness/apiSteps/adminTrainers.steps.ts`: `я сбрасываю пароль собственной учётки на {string} через API`, `я сбрасываю пароль несуществующей учётки на {string}`, `я вхожу через API как администратор с его паролем`, `созданы учётки сценария видов {string} и {string}`, `список учёток через API упорядочен по email`; поле `ApiWorld` для email учёток шага подготовки.

  Делается до любых правок `src`. Проверка: `npm run typecheck:e2e` зелёный; `git diff --stat HEAD -- src` пусто.

- [x] 1.2 Сценарии решения 11 по `.cursor/rules/gherkin.mdc` — 8 штук:
  - `tests/api/http-contract/admin.feature`: «Действие администратора без тела» (`POST`, `PATCH …/missing/status`, `PUT …/missing/password`), «Тело проверяется раньше отказа своей учётки» (`PATCH`, `PUT` с `{своя учётка}`);
  - `tests/api/admin/admin-trainers.feature`: «Сброс собственного пароля через API», «Сброс пароля несуществующей учётки», «Список учёток упорядочен по email».

  Проверка:
  - `git diff --stat HEAD -- src` пусто; `git diff HEAD -- tests/api` — только добавленные строки в двух файлах;
  - оба файла целиком зелёные командой API из `.agents/foreman.md` на старом коде, 8 новых сценариев — `passed`;
  - мутации старого кода, по одной, каждая возвращается до следующей (`git diff -- src` снова пуст), падает указанный сценарий:
    - в трёх маршрутах `trainersAdminRoutes.ts` до проверки тела: `req.body === undefined` → 400 `{"error":"Некорректное тело запроса"}` → все пять примеров обеих структур;
    - в `PATCH /:id/status` и `PUT /:id/password` до проверки тела: `id === req.auth!.trainerId` → 400 `SELF_TRAINER_ERROR`; id нет в `listOtherTrainers(req.auth!)` → 404 → примеры `missing` дают 404, примеры `{своя учётка}` — текст своей учётки;
    - в `resetTrainerAccountPassword` убрать проверку своей учётки → «Сброс собственного пароля через API»;
    - в `resetTrainerAccountPassword` убрать проверку `findTrainerRow` → «Сброс пароля несуществующей учётки»;
    - в `listOtherTrainers` убрать `orderBy` → «Список учёток упорядочен по email»;
  - `npm run lint` зелёный (в нём gherkin-lint).

- [x] 1.3 База завершения процесса: `tests/api/admin/admin-trainers.feature` командой API из `.agents/foreman.md` без `--force-exit` под `timeout 600` на старом коде. Проверка: код выхода записан в отчёт; ожидается 0. Если не 0 — причина строкой в отчёт: дальше в 3.4 и 5.2 сравнивать с этой базой.

- [x] 1.4 `src/server/trainers/adminCli.test.ts` по решению 12: команда дочерним процессом на временной БД, `{ code, stdout, stderr }` целиком через `toEqual` по таблице «Вывод команды сейчас»; десять случаев по порядку; у случая занятого email stdin открыт и пуст, процесс убивается по своему таймауту раньше таймаута случая; таймаут случая 30 с. Проверка:
  - `git diff --stat HEAD -- src ':!src/server/trainers/adminCli.test.ts'` пусто;
  - `npx vitest run --config vitest.unit.config.ts src/server/trainers/adminCli.test.ts` зелёный на старом коде;
  - мутации, по одной, с возвратом: `console.info('[Nest] x')` в начале `run` → падают все случаи; вызов `trainerEmailExists` после `readPassword`, до `validatePassword` → падает случай занятого email (`code: null`); `migrate()` раньше проверки email → падает `create bad`; `process.exit(error.exitCode)` → `process.exit(2)` → падают все отказы.

## 2. Модуль учёток (техническая)

- [x] 2.1 `git mv` по таблице решения 1: `trainersAdminService.ts` → `trainers.service.ts`, `trainersAdminService.test.ts` → `trainers.service.test.ts`, `trainerMapper.ts` → `trainers.mapper.ts`, `adminActionLimit.ts` → `adminActionLimit.guard.ts`, `adminActionLimit.test.ts` → `adminActionLimit.guard.test.ts`, `src/server/middleware/requirePlatformAdmin.ts` → `src/server/trainers/platformAdmin.guard.ts`. Пути импорта в `src/server/auth/authRoutes.ts` и `authService.ts` — на `../trainers/trainers.mapper.ts`. Проверка: `git status` показывает шесть `renamed:`; `git diff HEAD -- src/server/auth` — только две строки импорта.

- [x] 2.2 `trainers.mapper.ts` (решение 5): `ValidationResult` → `ValidatorResult` из `../common/validatorSchema.ts`. Проверка: `git diff -M HEAD -- src/server/trainers/trainerMapper.ts src/server/trainers/trainers.mapper.ts` — только замена типа и импорт; в маппере нет `DatabaseService`, `getDb`, `@Injectable`.

- [x] 2.3 `ExercisesModule` += `exports: [ExerciseSeedService]` (решение 2). Проверка: `git diff HEAD -- src/server/exercises/exercises.module.ts` — одна добавленная строка `exports`.

- [x] 2.4 `TrainersService` (решение 6): `@Injectable()`, конструктор `(database, exerciseSeedService)` (импорт значением); методы по таблице решения 6; `isEmailTaken` — публичный, первый запрос `create`; отказы — `ConflictError`, `ValidationError(SELF_TRAINER_ERROR)`, `NotFoundError`; `setPlatformAdmin` → `boolean`; транзакции через `this.database.sqlite.transaction(…)()`, стартовый набор — `this.exerciseSeedService.add`. Порядок запросов, хеширования и записей, комментарии прежние. Проверка: `git grep --untracked -nE "getDb|getSqlite|bridge|ok: false|ok: true|reason" -- src/server/trainers/trainers.service.ts` пусто; `git grep --untracked -n "trainerId" -- src/server/trainers/trainers.service.ts` — условия по `sessions.trainerId` ровно в двух удалениях сессий, остальные строки — `trainer.trainerId` в `findAll` и `rejectOwnAccount`.

- [x] 2.5 Guard'ы (решение 3): `PlatformAdminGuard` в `platformAdmin.guard.ts`, `AdminActionLimitGuard` в `adminActionLimit.guard.ts`; лимитеры — `getRateLimits()` при каждом вызове с комментарием о причине; отказ — `RateLimitedError` с прежним текстом и `toRetryAfterSeconds`. Проверка: `git grep --untracked -nE "Response|NextFunction|next\(|res\." -- src/server/trainers/*.guard.ts` пусто; `getRateLimits()` вызывается внутри `canActivate`, а не в конструкторе или на уровне модуля; unit-тестом это закрепляется в 3.3.

- [x] 2.6 `TrainersController` и `TrainersModule` (решения 2, 4): `@Controller('admin/trainers')`, `@UseGuards(PlatformAdminGuard)` у класса, `@UseGuards(AdminActionLimitGuard)` у `create`, `updateStatus`, `resetPassword`, `@HttpCode(204)` у `resetPassword`; модуль — `imports: [ExercisesModule]`, без `exports`; `AppModule.imports` += `TrainersModule`. Проверка: `npm run typecheck:server 2>&1 | grep -E "src/server/(trainers|exercises)/" | grep -vE "trainersAdminRoutes|adminCli\.ts|\.test\.ts"` пусто (ошибки старого маршрутизатора, команды и тестов уходят в группе 3); в контроллере нет `@Req`, `@Res`, `if`; `git grep --untracked -n exports -- src/server/trainers/trainers.module.ts` пусто.

## 3. Контекст, команда, обвязка, удаление маршрутов Express (техническая)

- [x] 3.1 `src/server/trainers/trainers.context.ts` (решение 7): `TrainersContextModule` (`imports: [DatabaseModule, TrainersModule]`), `createTrainersContext()` с `logger: ['error', 'fatal']` и `abortOnError: false`. Проверка: `npm run typecheck:server 2>&1 | grep trainers.context` пусто.

- [x] 3.2 Команда и маршруты (решение 8):
  - `adminCli.ts`: `migrate()` → `createTrainersContext()` → `context.get(TrainersService)` → `finally` `context.close()`; `trainerEmailExists` и импорт `getDb`, `trainers`, `eq` удалить; `ConflictError` и `NotFoundError` → прежние `AdminCliError`;
  - удалить `trainers/trainersAdminRoutes.ts`, его импорт и `apiRouter.use('/admin/trainers', …)` в `routes.ts`;
  - комментарий `exercises.bridge.ts`: стартовый набор — только dev-учётки.

  Проверка:
  - `npx vitest run --config vitest.unit.config.ts src/server/trainers/adminCli.test.ts` зелёный, `adminCli.test.ts` не менялся (`git diff HEAD -- src/server/trainers/adminCli.test.ts` пусто);
  - `git grep --untracked -nE "getDb|from 'drizzle-orm'" -- src/server/trainers/adminCli.ts` пусто;
  - `git diff HEAD -- src/server/exercises/exercises.bridge.ts` — только комментарий.

- [x] 3.3 Unit-тесты и обвязка (решения 9, 10):
  - `trainers.service.test.ts`, `adminActionLimit.guard.test.ts` — способ создания зависимостей и форма отказа; случаи и проверки строк, журнала, `Retry-After` и счётчиков прежние;
  - `adminActionLimit.guard.test.ts` (решение 10): `describe('AdminActionLimitGuard')` вместо `describe('limitAdminAction')`; один guard на все случаи создаётся в теле `describe`, до `configureRateLimits` в `beforeEach`; новый случай «берёт лимитеры при каждом запросе» — 30 действий, `configureRateLimits(PROD_RATE_LIMIT_CONFIG)`, 31-е пропущено;
  - `tests/_harness/commands/trainersContext/trainersContext.ts`; `AfterAll` с `closeTrainersContext()` в `tests/_harness/hooks.ts` и `hooks.api.ts`;
  - `scenarioAccountsDb.ts` с параметром `database`; `scenarioAccounts.ts`, `deleteScenarioTrainerExercises.ts`, шаг `у созданного тренера нет упражнений`, `BeforeAll` — по решению 9; `cleanupScenarioAccounts.ts` со своим контекстом; `scenarioAccountsDb.test.ts` — `DatabaseService` из контекста.

  Проверка:
  - `git diff -M HEAD -- src/server/trainers/trainersAdminService.test.ts src/server/trainers/trainers.service.test.ts` и `… adminActionLimit.test.ts adminActionLimit.guard.test.ts` — прежние названия `it` и проверки строк БД, журнала и счётчиков не меняются; меняются загрузка зависимостей, ожидания результата или исключения, имя `describe` теста лимита и добавляется один случай «берёт лимитеры при каждом запросе»;
  - `git grep --untracked -nE "\bgetDb\b|trainersAdminService" -- tests/_harness ':!tests/_harness/commands/scenarioAccounts/scenarioAccountsDb.test.ts'` пусто; `git grep --untracked -n "createApplicationContext" -- src tests` — только `trainers.context.ts`;
  - `npm run typecheck`;
  - `npx eslint --fix` на изменённых файлах, затем импорты `TrainersService`, `DatabaseService`, `ExerciseSeedService` и guard'ов остались без `type`; `npm run lint` зелёный;
  - `npm test` зелёный: `trainers.service.test.ts`, `adminActionLimit.guard.test.ts`, `scenarioAccountsDb.test.ts`, `adminCli.test.ts` — все случаи `passed`;
  - мутация: в `AdminActionLimitGuard` взять `getRateLimits()` в конструкторе в поле и читать его в `canActivate` → `npx vitest run --config vitest.unit.config.ts src/server/trainers/adminActionLimit.guard.test.ts` падает на случае «берёт лимитеры при каждом запросе»; вернуть, тест зелёный, `git grep --untracked -n "getRateLimits" -- src/server/trainers/adminActionLimit.guard.ts` — импорт и один вызов внутри `canActivate`;
  - `git grep --untracked -n "limitAdminAction" -- src` пусто.

- [x] 3.4 Контракт на dev-сервере (сервер перезапустился с правками). По одному файлу командой API из `.agents/foreman.md`: `tests/api/admin/admin-trainers.feature`, `tests/api/admin/admin-rate-limit.feature`, `tests/api/http-contract/admin.feature`, `unauthorized.feature`, `error-responses.feature`, `tests/api/deploy/production-server.feature`. Затем `tests/api/admin/admin-trainers.feature` без `--force-exit` под `timeout 600`; `timeout 60 npm run test:cleanup -- --dry-run`. Проверка: все файлы зелёные, включая 8 сценариев из 1.2; код без `--force-exit` равен базе из 1.3; очистка печатает счётчики и выходит с кодом 0.

## 4. Правило и документация (техническая)

- [x] 4.1 `.cursor/rules/server-modules.mdc` по решению 13: guard на контроллере и на методе; контекст без HTTP; пример `ExerciseSeedService` в `exports` вместо устаревшего; абзац образцов. Остальные пункты не меняются. Пункт о контексте без HTTP — формулировкой решения 13: контекст создаётся после того, как задан путь к БД, у команды — после миграций; закрывает его вызывающий: команда и скрипт очистки — в `finally`, процесс Cucumber — в `AfterAll`. Проверка: каждое имя из новых примеров находится `git grep --untracked` в `src/server`: `PlatformAdminGuard`, `AdminActionLimitGuard`, `createTrainersContext`, `exports: [ExerciseSeedService]`; пункт о контексте называет все три места закрытия (`finally` у команды и скрипта очистки, `AfterAll` у Cucumber) и не требует миграций от обвязки; `git grep -nF "ещё вне Nest и вызывают его через мост" -- .cursor/rules` пусто; в абзаце образцов «модуль без `exports`» ссылается на `src/server/plans/`.

- [x] 4.2 `docs/code/README.md` по решению 14. Проверка: каждая относительная ссылка в новых строках указывает на существующий путь (`ls` от `docs/code/`); `git grep -nE "trainersAdmin|trainerMapper|requirePlatformAdmin" -- docs/code` пусто; `git grep -nF "exports: [ExerciseSeedService]" -- docs/code/README.md` находит строку упражнений, и в ней нет «у модуля нет»; `npm run lint` зелёный.

## 5. Итоговая проверка (техническая)

- [x] 5.1 `npm run typecheck`, `npm run lint`, `npm test`. Проверка: все зелёные.

- [x] 5.2 Полный `npm run test:api` в фоне. Проверка: зелёный, 748 сценариев (740 и 8 из 1.2). `git diff --stat HEAD -- tests/api` — только два файла из 1.2, с одними добавлениями. После прогона `timeout 60 npm run test:cleanup -- --dry-run` — `Учётки сценария: 0` и код 0.

- [x] 5.3 После 5.2, не параллельно с ним, по одному файлу командой e2e из `.agents/foreman.md`: `tests/e2e/admin/admin.feature`, `tests/e2e/exercises/exercise-directory.feature`, `tests/e2e/exercises/exercise-deletion.feature` (шаг `у созданного тренера нет упражнений` с асинхронным удалением из контекста). Полный `npm run test:e2e`, которого требует `openspec/config.yaml`, не запускается: решение пользователя — полный прогон только у части задач переноса. Проверка: все сценарии трёх файлов зелёные, в том числе все сценарии `exercise-deletion.feature`; затем `timeout 60 npm run test:cleanup -- --dry-run` — `Учётки сценария: 0`.

- [x] 5.4 Команды из сборки. Тесты из исходников (SWC) сборку не проверяют.
  - Подготовка: `npm run build`; временный каталог в scratchpad, `GYMMASTER_DB_PATH=<каталог>/test.db`.
  - Без терминала (stdin — пароль или пусто): вызовы таблицы «Вывод команды сейчас» дизайна через `npm run prod:admin:create|grant|revoke --silent -- <email>` или `node dist/server/trainers/adminCli.js …`.
  - Терминал — `script -qec "stty -g; node dist/server/trainers/adminCli.js create <email>; echo EXIT=\$?; stty -g" /dev/null`, ввод с паузой перед каждой строкой: совпадающие пароли; несовпадающие; `\003` на первом запросе.

  Проверка:
  - stdout, stderr и коды совпадают с таблицей; строк `[Nest]` нет;
  - терминал: совпадающие — `EXIT=0`, `Создан администратор …`; несовпадающие — `Пароли не совпадают`, `EXIT=1`; `\003` — `EXIT=130`; введённый пароль в выводе не встречается; в каждом прогоне две строки `stty -g` равны;
  - каждый процесс завершился сам (под `timeout 60`, код не 124).

- [x] 5.5 Сервер из сборки: `node dist/server/index.js` в фоне на временной БД из 5.4 (администратор создан там) и свободном `PORT`; запросы скриптом `curl`, cookie `gm_session` из `Set-Cookie` ответа `POST /api/login` — заголовком `Cookie:`. Проверка:
  - `POST /api/admin/trainers` с `smoke-<n>@scenario.test` — 201; вход этой учёткой и `GET /api/exercises` — 14 упражнений;
  - `PATCH …/<id>/status` `blocked` — 200 `status: blocked`; `PUT …/<id>/password` — 204;
  - `GET /api/admin/trainers/unknown` — 404 `{"error":"not_found"}`;
  - создания до 31-го действия: 31-е — 429 с текстом «Слишком много действий администратора. Повторите через несколько минут» и `Retry-After` — положительное число;
  - в выводе сервера нет ошибок внедрения и запуска; процесс остановлен, временный каталог удалён.

- [x] 5.6 Остатки старых имён: `git grep --untracked -nE "trainersAdminRoutes|trainersAdminService|trainerMapper|adminActionLimit\.ts|limitAdminAction|requirePlatformAdmin" -- ':!openspec/changes/archive' ':!openspec/changes/trainers-nest-module'`; мост: `git grep --untracked -n "insertExerciseSeed" -- src ':!src/server/exercises/exercises.bridge.ts'` — только `src/server/db/devTrainers.ts`. Проверка: первое пусто, второе — одна строка вызова.

- [x] 5.7 Отчёт реализатора:
  - таблица методов «прежнее имя → новое» (решение 6);
  - `файл:строка` на каждый запрос к таблице с колонкой `trainerId`: удаление сессий в `updateStatus` и `resetPassword` (`trainers.service.ts`), удаление упражнений (`deleteScenarioTrainerExercises.ts`), подсчёт по таблицам (`scenarioAccountsDb.ts`);
  - коды завершения из 1.3 и 3.4;
  - замеченные неудобные места логики — строкой каждое, без правок.

  Проверка: в таблице 8 строк решения 6; каждая указанная строка содержит `trainerId`.
