# Задачи

Окружение команд:

- Тесты, сборка и серверы — под Node 24: `export PATH=$HOME/.nvm/versions/node/v24.23.0/bin:$PATH`. OpenSpec — `PATH=$HOME/.nvm/versions/node/v22.20.0/bin:$PATH openspec …`.
- Один `.feature` — командой API из `.agents/foreman.md`; `npm run test:api -- <путь>` гоняет весь набор.
- Долгие прогоны — в фоне отдельным процессом, вывод и код выхода — в файлы scratchpad. API и e2e не запускать одновременно: общая dev-БД. Во время прогонов `src/` не править: dev-сервер перезапустится.
- Dev-сервер на 127.0.0.1:5173 запущен прорабом и перезапускается сам; в группе 2 он падает, пока правки не закончены, и поднимается после 2.4. API- и e2e-прогоны между 2.1 и 2.4 не делать. Если после 2.4 он не поднялся — запустить свой `npm run dev` под Node 24 на `data/gymmaster.db` и оставить работать. Второй экземпляр без нужды не запускать (порт HMR 24678). Dev-БД не удалять и не пересоздавать. `git stash` не использовать. Мутации возвращать копированием файла или обратной правкой, не `git checkout` и не во время прогонов.
- Поиск — `git grep --untracked`, целые имена — с `-w`; переименования — `git diff -M` с папкой или обоими путями.
- `npm run typecheck` — с 2.5, где переключён весь вызывающий код, включая unit-тесты. До этого — `npm run typecheck:server`, ошибки только в ещё не переключённых файлах.

## 1. Контракт и эталон — до переноса (техническая)

- [x] 1.1 Обвязка для сценариев пробелов (стратегия проверки дизайна):
  - шаг `Допустим сессия созданного тренера истекла` — `expires_at` всех сессий учётки в прошлое через `DatabaseService` из контекста обвязки (`tests/_harness/commands/trainersContext/trainersContext.ts`);
  - шаги повторного входа той же учётки и запроса текущего пользователя с запомненной прежней сессией — переиспользовать шаги `password.feature` («Прежняя сессия перестаёт действовать»), новые — только если подходящих нет. Результаты запросов прежней и новой сессией хранятся раздельно: успешный запрос сбрасывает `this.lastError` (`auth.steps.ts`), а сценарий не делится на два — счёт 5.2 точный.

  Делается до правок `src`. Проверка: `npm run typecheck:e2e` зелёный; `git diff --stat HEAD -- src` пусто.

- [x] 1.2 Сценарии пробелов по `.cursor/rules/gherkin.mdc` (сохраняют `auth/password` и поведение сессий):
  - `tests/api/auth/auth.feature`: «Повторный вход прекращает прежнюю сессию» (прежняя — 403, новая — 200), «Истёкшая сессия не принимается» (403);
  - `tests/api/auth/password.feature`: «Тело проверяется раньше ограничения» — после 5 неверных текущих паролей смена на `short` — 400 «Пароль должен быть не короче 8 символов».

  Проверка:
  - `git diff --stat HEAD -- src` пусто; `git diff HEAD -- tests/api` — только добавленные строки;
  - оба файла целиком зелёные командой API из `.agents/foreman.md` на старом коде;
  - мутации старого кода, по одной, с возвратом (после каждой `git diff -- src` пуст), падает указанный сценарий:
    - `issueSession` (`sessionStore.ts`) без удаления прежних сессий → «Повторный вход прекращает прежнюю сессию»;
    - `findTrainerBySessionToken` без условия `gt(sessions.expiresAt, now)` → «Истёкшая сессия не принимается»;
    - в `PUT /current-user/password` (`authRoutes.ts`) до проверки тела: `getRateLimits().passwordCheck.check(req.auth!.trainerId).limited` → 429 → «Тело проверяется раньше ограничения»;
  - `npm run lint:gherkin` зелёный.

- [x] 1.3 Эталон старой сборки для сравнения в 5.5. `npm run build` на старом коде; `node dist/server/index.js` в фоне на временной БД в scratchpad (`GYMMASTER_DB_PATH`) и свободном `PORT`, учётка — `prod:admin:create` с паролем из stdin. Скриптом `curl` записать в файл scratchpad: заголовки `Set-Cookie` входа и выхода; тело и заголовки ответа 11-го неверного входа; строки `auth-journal` из stderr. Затем сервер остановить. Проверка: файл эталона содержит оба `Set-Cookie` с `HttpOnly`, `SameSite=Lax`, `Secure`, `Path=/`, у входа — `Max-Age=2592000`; 11-й вход — 429 с `Retry-After`; `git diff --stat HEAD -- src` пусто.

## 2. Модуль входа (техническая; `deploy/production-server`: «Срок жизни сессии», «Некорректный срок жизни сессии», «Служебные команды не читают срок жизни сессии»; `auth/login-protection`: «Ограничение неудачных входов в учётку»)

- [x] 2.1 Настройки и общий код (решения «Настройки входа», «`SESSION_TTL_DAYS`» дизайна):
  - `ForbiddenError` в `common/domainErrors.ts` (403 `forbidden`);
  - `auth/authSettings.models.ts` (`AuthSettings`, `DEFAULT_AUTH_SETTINGS`, `DEFAULT_SESSION_TTL_DAYS`, `MAX_SESSION_TTL_DAYS`, `AUTH_SETTINGS`), `auth/authSettings.module.ts` (`AuthSettingsModule.forRoot`, `global: true`), `auth/authSettings.utils.ts` (`sessionTtlMs`);
  - `parseSessionTtlDays` в `serverConfig.utils.ts`, поле `sessionTtlDays` в `ServerConfig` и последним в `parseServerConfig`;
  - `serverConfig.utils.test.ts`: `parseSessionTtlDays` целиком по стратегии проверки и `parseServerConfig` с полем.

  Проверка: `npx vitest run --config vitest.unit.config.ts src/server/serverConfig.utils.test.ts` зелёный; мутации по одной с возвратом — убрать верхнюю границу; заменить `/^\d+$/` на `Number.parseInt` — падают случаи `36501` и `30abc`.

- [x] 2.2 Провайдеры по таблице «Прежнее → новое» дизайна; файлы с прежней историей — через `git mv` (`authService.ts` → `auth.service.ts`, `sessionStore.ts` → `sessions.service.ts`, `rateLimits.ts` → `rateLimits.service.ts`, `authJournal.ts` → `authJournal.service.ts`, `authRoutes.ts` → `auth.controller.ts`):
  - `AuthJournalService`, `RateLimitsService`, `SessionsService`, `AuthService` — `@Injectable()`, БД через `DatabaseService`, настройки через `@Inject(AUTH_SETTINGS)`; логика, тексты, порядок запросов и транзакции прежние; отказы — `RateLimitedError`, `ValidationError`, `ForbiddenError`; неудачный вход — результат;
  - `sessionCookie.ts` (`SESSION_COOKIE`, `readSessionToken`, `setSessionCookie`, `clearSessionCookie`), `clientAddress.decorator.ts` (`readClientAddress`, `@ClientAddress()`), `sessionToken.decorator.ts` (`@SessionToken()`), `auth.mapper.ts` (`toAuthContext`, `toAccountLimitKey` — экспортируется, разбор полей тела входа);
  - удалить `constants.ts`, `sessionCookie.models.ts`, `AuthJournalConfig`, `revokeSessionsForTrainer`.

  Проверка:
  - `git grep --untracked -nwE "getDb|getSqlite" -- src/server/auth ':!*.test.ts'` пусто;
  - `git grep --untracked -nE "from 'express'" -- src/server/auth ':!*.test.ts'` — только `auth.controller.ts`, `auth.guard.ts`, `*.decorator.ts`, `sessionCookie.ts`, `authContext.ts`;
  - в `AuthService.login` и `changePassword` до первого `await` стоят оба резерва (вход) и резерв (смена пароля) — видно чтением метода; закрепляется мутацией в 2.5;
  - `git diff -M HEAD -- src/server/auth` по каждому переименованию: тексты ошибок, строки журнала и условия запросов прежние.

- [x] 2.3 Контроллер, модуль, guard'ы (решения «Контроллер и cookie», «Провайдеры `AuthModule`», «Guard'ы»):
  - `AuthController` по эскизу дизайна: `@Public()` у входа и выхода, вход без `schema`, `@HttpCode(200)` / `@HttpCode(204)`, `@Res({ passthrough: true })`, cookie — только через `sessionCookie.ts`;
  - `AuthModule` с контроллером, провайдерами, `APP_GUARD` и `exports: [RateLimitsService, AuthJournalService]`; `TrainersModule.imports` += `AuthModule`;
  - `AuthGuard(reflector, sessions)`, `AdminActionLimitGuard(rateLimits, journal)`; комментарий о взятии лимитеров при каждом запросе удалить.

  Проверка: `npm run typecheck:server 2>&1 | grep -E "src/server/(auth|trainers)/" | grep -v "\.test\.ts"` пусто; в контроллере нет `@Req`, `if` на отказ, `res.status`; `git grep --untracked -n "RateLimitsService" -- src/server/trainers/trainers.module.ts` пусто.

- [x] 2.4 Сборка приложения и точки входа:
  - `AppModule.forRoot(settings)`; `createApp({ frontend, trustProxy, authSettings })` с обязательным `authSettings`; `apiRouter` из `configureApp` убрать; удалить `routes.ts`, `middleware/requireAuth.ts`;
  - `index.ts` — настройки из `ServerConfig`, `configureSessionCookie` убрать; порядок сообщений при старте прежний;
  - `dev.ts` — `parseSessionTtlDays` первым действием до `new DatabaseService()`, отказ — сообщение, код 1, без стека; настройки dev по дизайну; вызовы `configure*` убрать;
  - `createTrainersContext()` — `AuthSettingsModule.forRoot(DEFAULT_AUTH_SETTINGS)` в модуле контекста.

  Проверка: `npm run typecheck:server 2>&1 | grep -v "\.test\.ts"` без ошибок; dev-сервер поднялся (наблюдатель `node --watch` после падения перезапускает его только по правке загруженного файла; если правки 2.4 его не подняли — свой сервер по окружению команд): `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:5173/api/current-user` — 403; `git grep --untracked -nwE "authRouter|apiRouter|requireAuth|configureSessionCookie|configureRateLimits|getRateLimits|configureAuthJournal" -- src ':!*.test.ts'` пусто.

- [x] 2.5 Unit-тесты (стратегия проверки, Vitest): `authJournal.test.ts`, `passwordChange.test.ts`, `sessionIssue.test.ts`, `adminActionLimit.guard.test.ts`, `createApp.test.ts`, `trainers.service.test.ts` — зависимости через `Test.createTestingModule` с `AuthSettingsModule.forRoot`, новый модуль в каждом случае `authJournal.test.ts` и `adminActionLimit.guard.test.ts`; отказы — ожидание исключения с текстом и `retryAfterSeconds`. Прямые запросы к БД через `getDb` в тестах `src/server/auth` — через `DatabaseService` тестового модуля. Новые случаи «резерв берётся синхронно при вызове» для входа и смены пароля — по стратегии проверки дизайна. Два случая меняют смысл по дизайну: «снимает резервы при исключении» (вход и смена пароля) — сбой выдачи сессии; у смены пароля сбой `replacePasswordAndIssue` откатывает пароль, поэтому повторный вызов идёт с прежним текущим паролем; «берёт лимитеры при каждом запросе» заменяется случаями «у нового экземпляра лимитов счётчики пустые» и «guard и вход одного приложения пользуются одним экземпляром».

  Проверка:
  - `git diff -M HEAD -- src/server/auth src/server/trainers src/server/createApp.test.ts` по тестам: названия `it` прежние, кроме двух заменённых случаев и новых случаев синхронного резерва; проверки журнала, лимитов, `bcrypt.compare`, строк в БД не удалены и не ослаблены;
  - `git grep --untracked -nw "getDb" -- src/server/auth` пусто;
  - `npm run typecheck`, `npm test` зелёные;
  - мутации по одной с возвратом копией файла, каждая роняет хотя бы один случай (имя — в отчёт): `await Promise.resolve()` перед резервами в `AuthService.login`, затем в `changePassword` — падают случаи синхронного резерва; `await Promise.resolve()` между резервом адреса и резервом email в `login` — падает случай синхронного резерва входа (по ключу email); `fail()` в общем `catch` любого исключения у входа, затем у смены пароля; `RateLimitsService` (и `AuthJournalService`) в `providers` у `TrainersModule`.

## 3. Сценарии изменений поведения (`auth/login-protection`: «Ограничение неудачных входов в учётку»; `deploy/production-server`: все три новых требования; `api/error-responses`: «Неизвестный путь или метод под `/api`»)

- [x] 3.1 Обвязка: шаг входа созданной учётки сырым запросом с сохранением ответа для шагов `ответ имеет статус` и `тело ответа ровно` и проверки `Retry-After`; `SESSION_TTL_DAYS` в `STRIPPED_ENV` (`productionServer.ts`); код выхода ровно 1; файл БД прод-сервера не создан; `Max-Age` с числом; запуск dev-сервера по исходникам (`src/server/dev.ts`) с временной БД и свободным `PORT`, без наблюдателя `node --watch`, с остановкой процесса по таймауту; проверки сообщения, неслушаемого порта и кода 1 этого процесса; создание учётки командой с переменными окружения сценария. Проверка: `npm run typecheck:e2e` зелёный.

- [x] 3.2 Сценарии:
  - `tests/api/auth/login-protection.feature` — «Тело отказа по ограничению без поля ok»;
  - `tests/api/http-contract/error-responses.feature` — структура «`OPTIONS` на маршруте входа»: `/api/login`, `/api/logout`, `/api/current-user`, `/api/current-user/password` без входа → 404, JSON, `{"error":"not_found"}`;
  - `tests/api/deploy/production-server.feature` — «Срок сессии из переменной», «Наибольший срок сессии», структура «Прод-сервер с некорректным сроком сессии» (`abc`, `0`, `30abc`, `36501`, пусто), «Dev-сервер с некорректным сроком сессии», «Создание учётки при некорректном сроке сессии».

  Проверка:
  - три файла целиком зелёные командой API из `.agents/foreman.md`; `git diff HEAD -- tests/api` вне 1.2 и 3.2 — пусто, существующие сценарии не менялись;
  - мутации по одной с возвратом: в `ApiExceptionFilter` у `RateLimitedError` добавить `ok: false` в тело → падает «Тело отказа по ограничению без поля ok»; в `dev.ts` перенести разбор `SESSION_TTL_DAYS` после `new DatabaseService()` → падает «Dev-сервер с некорректным сроком сессии» (файл БД создан); в `createTrainersContext` взять срок через `parseSessionTtlDays(process.env.SESSION_TTL_DAYS)` → падает «Создание учётки при некорректном сроке сессии»;
  - `npm run lint:gherkin` зелёный.

- [x] 3.3 Коллекция Bruno: `src/server/auth/bruno/login.bru` — тело 429 `{ "error": … }` без `ok`. Проверка: `git grep -n '"ok": false, "error": "Слишком много' -- src/server` пусто; `git diff --stat HEAD -- src/server/*/bruno` — только `login.bru`.

## 4. Правило и документация (техническая)

- [x] 4.1 `.cursor/rules/server-modules.mdc` по разделу «Правило и документация» дизайна. Проверка: `git grep -nwE "apiRouter|routes\.ts" -- .cursor/rules` пусто; каждое имя из новых примеров (`AuthSettingsModule`, `AUTH_SETTINGS`, `setSessionCookie`, `@Res({ passthrough: true })`, `AuthController`) находится `git grep --untracked` в `src/server`; пункт «Без `@Req`, `@Res`» называет исключение для cookie входа.

- [x] 4.2 `docs/code/README.md` и `README.md`. Проверка: `git grep -nE "apiRouter|authRoutes|requireAuth|routes\.ts" -- docs/code` пусто; каждая относительная ссылка в новых строках указывает на существующий путь; строка `SESSION_TTL_DAYS` в `README.md` называет целое от 1 до 36500 только цифрами и одной фразой — что с другим значением сервер не стартует и значение стоит проверить перед обновлением, без перечисления форм; `npm run lint` зелёный.

## 5. Итоговая проверка (техническая)

- [x] 5.1 `npm run typecheck`, `npm run lint`, `npm test`. Проверка: все зелёные.

- [x] 5.2 Полный `npm run test:api` в фоне. Проверка: зелёный, 775 сценариев (758 и 17 новых: 3 из 1.2, 14 из 3.2); затем `timeout 60 npm run test:cleanup -- --dry-run` — `Учётки сценария: 0`, код 0.

- [x] 5.3 После 5.2, не параллельно, полный `npm run test:e2e` в фоне (решение пользователя). Упавший сценарий перезапустить отдельно командой e2e из `.agents/foreman.md` и разобрать причину в отчёте. Проверка: зелёный, 788 сценариев; затем `timeout 60 npm run test:cleanup -- --dry-run` — `Учётки сценария: 0`.

- [x] 5.4 Остатки старого:
  - `git grep --untracked -nwE "authRouter|apiRouter|requireAuth|configureSessionCookie|configureRateLimits|getRateLimits|configureAuthJournal" -- src tests docs .cursor` пусто;
  - `git grep --untracked -nwE "getDb|getSqlite" -- src/server ':!*.test.ts'` — только `db/client.ts` и `db/database.service.ts`;
  - `git grep --untracked -nE "from 'express'" -- src/server/auth ':!*.test.ts'` — только контроллер, guard, декораторы, `sessionCookie.ts` и `authContext.ts`.

  Проверка: вывод совпадает с ожидаемым.

- [x] 5.5 Сервер из сборки: `npm run build`, `node dist/server/index.js` в фоне на новой временной БД и свободном `PORT`, учётка — `prod:admin:create`; запросы скриптом `curl`. Проверка:
  - вход 200 `ok: true`; текущий пользователь 200; смена пароля 204; запрос с прежней cookie — 403; выход 204;
  - `Set-Cookie` входа и выхода совпадают с эталоном 1.3 с точностью до значения токена и даты; 11-й неверный вход — 429, тело `{"error":"Слишком много попыток входа. Повторите через несколько минут"}`, `Retry-After` положительный; строки `auth-journal` в stderr совпадают по полям с эталоном;
  - `SESSION_TTL_DAYS=abc`, `0` и пустая строка — код 1, сообщение `Некорректная переменная окружения SESSION_TTL_DAYS: "…"`, файла БД нет; `SESSION_TTL_DAYS=7` — `Max-Age=604800`;
  - `SESSION_TTL_DAYS=abc npm run prod:admin:create --silent -- <email>` с паролем из stdin — код 0;
  - в выводе сервера нет ошибок внедрения; процессы остановлены, временные каталоги удалены.

- [x] 5.6 Отчёт реализатора: таблица «прежнее имя → новое» по дизайну; `файл:строка` каждого запроса к `sessions` с условием по тренеру или токену (`SessionsService`, `TrainersService`); имена тестов, упавших на каждой мутации 1.2, 2.1, 2.5, 3.2; замеченные неудобные места логики — строкой каждое, без правок. Проверка: каждая указанная строка содержит `sessions.trainerId` или `sessions.id`; у каждой мутации назван упавший тест.
