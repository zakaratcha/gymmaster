# Каркас кода и архитектура (стартовый набросок)

Подробную продуктовую спеки см. в [docs/spec/](../spec/).

## Структура `src/`

| Каталог     | Роль                                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------------- |
| `blocks/`   | Компоненты по **БЭМ** и в **React-договорённости имён**: папка **PascalCase** = файл **Block.tsx** и SCSS **Block.scss**. |
| `services/` | Клиентские обращения к API, адаптеры данных без разметки.                                                                 |

## Слои `services/`

Домен — папка, часть — по суффиксу (см. правило `service-layers`):

| Суффикс           | Что внутри                                                                      |
| ----------------- | ------------------------------------------------------------------------------- |
| `*.service.ts`    | Бизнес-логика для компонентов и сторов; без разметки и без прямых HTTP-вызовов. |
| `*.client.ts`     | URL и вызовы API; ответ сервера не преобразуется.                               |
| `*.models.ts`     | Типы, интерфейсы, константы.                                                    |
| `*.typeguards.ts` | Тайпгарды домена.                                                               |
| `*.utils.ts`      | Чистые функции; покрываются `*.utils.test.ts`.                                  |

Общий транспорт — `services/api/`: `api.service.ts` (вызовы) и `ApiClient` (базовый класс клиентов). Общие утилиты — `services/util/`: `format.utils.ts`, `typeGuards/isArray.ts` (один гард на файл).

## Структура `tests/`

| Каталог                               | Роль                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `e2e/`                                | Gherkin-файлы `*.feature` (сценарии), по фичам в подпапках.                                                                                                                                                                                                                                                                                                                                             |
| `_harness/config/`                    | [cucumber.yml](../../tests/_harness/config/cucumber.yml), [env.ts](../../tests/_harness/config/env.ts) — конфиг раннера и базовый URL/режим браузера.                                                                                                                                                                                                                                                   |
| `_harness/` (корень)                  | [world.ts](../../tests/_harness/world.ts), [hooks.ts](../../tests/_harness/hooks.ts) — `CustomWorld`, запуск и закрытие Chromium.                                                                                                                                                                                                                                                                       |
| `_harness/classes/`                   | Базовые [Block](../../tests/_harness/classes/Block.ts) и [Page](../../tests/_harness/classes/Page.ts) (объекты страниц и блоков UI на Playwright).                                                                                                                                                                                                                                                      |
| `_harness/pages/`                     | Page object на экран/маршрут; в каждой подпапке `*.page.ts` и при необходимости `*.steps.ts`.                                                                                                                                                                                                                                                                                                           |
| `_harness/blocks/`                    | Объекты виджетов (как на фронте); `*.block.ts` + при необходимости `*.steps.ts`.                                                                                                                                                                                                                                                                                                                        |
| `_harness/commonSteps/`               | Общие step definitions, не привязанные к конкретной странице или блоку (`*.steps.ts`).                                                                                                                                                                                                                                                                                                                  |
| `_harness/commands/`                  | Вспомогательные команды (данные, API и т.п.).                                                                                                                                                                                                                                                                                                                                                           |
| `_harness/commands/productionServer/` | Прод-точка входа в API-тестах: `src/server/index.ts` по исходникам (запуск — через `sourceProcess`) со своей временной БД, свободным портом и окружением сценария (без `NODE_ENV`, `PORT`, `GYMMASTER_*` родителя); учётка — через `adminCli.ts create` до старта; вывод процесса, журнал входов из него, сырой `fetch` для `Set-Cookie`. `After` в `hooks.api.ts` завершает процесс и удаляет каталог. |
| `_harness/commands/trainersContext/`  | Один контекст Nest без HTTP на процесс Cucumber ([trainersContext.ts](../../tests/_harness/commands/trainersContext/trainersContext.ts)): сервис учёток — для учёток ролей сценария, `DatabaseService` — для удаления учёток и упражнений сценария. Создаётся при первом обращении, закрывает `AfterAll` в `hooks.ts` и `hooks.api.ts`; скрипт очистки `test:cleanup` создаёт и закрывает свой.         |
| `_harness/commands/sourceProcess/`    | Запуск `.ts`-файла дочерним процессом `node` по исходникам: аргументы с абсолютным file URL [scripts/register-ts.mjs](../../scripts/register-ts.mjs) и окружение без `NODE_OPTIONS`, чтобы загрузчик не подключался дважды. Через него прод-сервер и `adminCli.ts create` в `productionServer`, `adminCli.ts grant` для администратора сценария.                                                        |

Подключение шагов в Cucumber: сначала явно `world.ts` и `hooks.ts`, далее glob’ы `commonSteps/**/*.steps.ts`, `pages/**/*.steps.ts`, `blocks/**/*.steps.ts` (см. конфиг).

## TypeScript

- Общая строгость задаётся [tsconfig.base.json](../../tsconfig.base.json): от него наследуются [tsconfig.json](../../tsconfig.json) (клиент + корневой `vite.config.ts`) и сборка прод-сервера [`tsconfig.server.json`](../../tsconfig.server.json). Для IDE при работе только в `src/server/` используется [src/server/tsconfig.json](../../src/server/tsconfig.json).

- Корневой `tsconfig` задаёт режим **`strict`** и проверку SPA (фронт без серверных файлов в `include`; папка `src/server/` в `exclude`).
- Выход прод-сервера: **`dist/server/index.js`** (`npm run build` → `vite build && tsc -p tsconfig.server.json && node scripts/copy-server-assets.mjs`).

- Тесты: отдельно [tests/tsconfig.json](../../tests/tsconfig.json) и команды **`typecheck:e2e`** / общий **`typecheck`** (см. подраздел E2E ниже).
- Запуск по исходникам (dev-сервер, служебные команды, Cucumber и дочерние процессы обвязки) — через [scripts/register-ts.mjs](../../scripts/register-ts.mjs): он подключает загрузчик `@swc-node/register` с настройками из [tsconfig.loader.json](../../tsconfig.loader.json) и включает source maps Node, чтобы стек указывал на строки `.ts`. `target` ES2022, `experimentalDecorators`, `emitDecoratorMetadata` и `sourceMap` загрузчика задаются только в `tsconfig.loader.json`; проверку типов он не делает. Если конфиг не разберётся, загрузчик молча возьмёт свои умолчания (ES2018, без декораторов) — это ловит тест [tsLoaderConfig.test.ts](../../tests/_harness/config/tsLoaderConfig.test.ts).

## БЭМ и `@bem-react/classname`

- Имя **блока** в коде совпадает с именем компонента (`LoginForm`, `Profile` и т.д.).
- Строки `className` собираются только через **`cn`** из **`@bem-react/classname`**; селекторы в **`.scss`** соответствуют тому же неймингу (`LoginForm`, `LoginForm-Main`, … для React-схемы пакета). Стили блока оформляются вложенными селекторами по БЭМ-сущностям (`&-Element`, `&_modifier`).

## Сервер: каркас NestJS

Сервер — на NestJS: все пути под `/api` обслуживают контроллеры Nest, Express остаётся платформой Nest и отдаёт фронтенд.

### Сборка приложения — `createApp.ts` и `app.module.ts`

- [createApp.ts](../../src/server/createApp.ts): `createApp({ frontend, trustProxy, authSettings })` — общая сборка прод- ([index.ts](../../src/server/index.ts)) и dev-сервера ([dev.ts](../../src/server/dev.ts)), они различаются `trustProxy`, отдачей фронтенда и настройками входа; `authSettings` обязателен, приложение собирается от `AppModule.forRoot(authSettings)`. `configureApp` ставит слои по порядку: без `X-Powered-By` и `trust proxy` на экземпляре Express → JSON-парсер (`application/json`, `application/merge-patch+json`; `urlencoded` не разбирается) → слой битого JSON → `cookieParser` → обработчики `frontend` (запросы к `/api` их обходят) → глобальный префикс `api` → `init()`. `NEST_APP_OPTIONS`: без встроенного парсера, `abortOnError: false`, логгер только `warn`, `error`, `fatal`.
- [app.module.ts](../../src/server/app.module.ts): `AppModule.forRoot(authSettings)` подключает настройки входа ([authSettings.module.ts](../../src/server/auth/authSettings.module.ts), глобальный `AuthSettingsModule.forRoot`, токен `AUTH_SETTINGS`); `AppModule` подключает `DatabaseModule`, `AuthModule` и модули перенесённых доменов (`ClientsModule`, `SplitTagsModule`, `MeasuresModule`, `SetValuesModule`, `ExercisesModule`, `ExerciseHistoryModule`, `PlansModule`, `WorkoutSessionsModule`, `TrainersModule`), глобальный фильтр `ApiExceptionFilter` и пайп `StandardSchemaValidationPipe` (отказ схемы — `ValidationError`).

### Общее — `common/`

- [domainErrors.ts](../../src/server/common/domainErrors.ts): `NotFoundError` (404 `{"error":"not_found"}`), `ValidationError` (400 `{"error": текст}`), `ForbiddenError` (403 `{"error":"forbidden"}`), `ConflictError` (409 `{"error": код}`), `RateLimitedError` (429 `{"error": текст}` и `Retry-After`).
- [apiException.filter.ts](../../src/server/common/apiException.filter.ts): `ApiExceptionFilter` переводит любую ошибку в JSON — доменную по таблице выше, `HttpException` ниже 500 — статус и код из текста статуса (`bad_request`, `forbidden`, `not_found`, `payload_too_large`, `unsupported_media_type`), остальное — 500 `{"message":"internal_error"}`, а ошибка со стеком — в `console.error`. Сюда же попадают ошибки разбора тела.
- [invalidJsonBody.middleware.ts](../../src/server/common/invalidJsonBody.middleware.ts): битый JSON доходит до маршрута как `null`, маршрут отвечает своей проверкой тела.
- [validatorSchema.ts](../../src/server/common/validatorSchema.ts): `validatorSchema(validate*Input)` — валидатор как Standard Schema для `@Body({ schema })`; отказ — 400 `{"error": текст валидатора}`.

### `DatabaseModule` и `DatabaseService`

[database.module.ts](../../src/server/db/database.module.ts) — глобальный модуль, экспортирует [DatabaseService](../../src/server/db/database.service.ts): `db` (drizzle) и `sqlite` — то же соединение, что `getDb()` и `getSqlite()` из [client.ts](../../src/server/db/client.ts).

### Вход: guard, `@Public()` и `@CurrentTrainer()`

- [auth.guard.ts](../../src/server/auth/auth.guard.ts): `AuthGuard` — глобальный guard (`APP_GUARD` в [auth.module.ts](../../src/server/auth/auth.module.ts)). Читает сессию из cookie через `SessionsService`, без входа — 403 `{"error":"forbidden"}`. Стоит раньше пайпов: вход проверяется до валидации тела.
- [public.decorator.ts](../../src/server/auth/public.decorator.ts): `@Public()` на обработчике или контроллере открывает маршрут без входа.
- [currentTrainer.decorator.ts](../../src/server/auth/currentTrainer.decorator.ts): `@CurrentTrainer()` — `AuthContext` вошедшего тренера.
- Внедряемые классы (`Reflector`, `DatabaseService`) импортируются значением, не `import type`: иначе нет метаданных для внедрения.

### Перенесённые домены

- Клиенты — первый домен на Nest: [src/server/clients/](../../src/server/clients/) — `ClientsModule`, `ClientsController`, `ClientsService`, маппер с валидаторами.
- Пул тегов клиента: [src/server/splitTags/](../../src/server/splitTags/) — `SplitTagsModule`, `SplitTagsController`, `SplitTagsService` (в `exports`: его внедряют планы и тренировки), маппер с валидаторами тела и параметра `tag`.
- Меры упражнений: [src/server/measures/](../../src/server/measures/) — `MeasuresModule` без маршрутов, `MeasuresService` (свои меры тренера, меры упражнений, их проверка и замена, удаление своей меры) в `exports`, маппер с чистыми функциями мер и текстами отказа в удалении своей меры. Поиск записанных значений своей меры — внутренний провайдер `MeasureUsageService`, наружу не отдаётся. Отказы мер — `ValidationError` (неизвестная мера, занятое название), `NotFoundError` и `ConflictError` (удаление стоящей или записанной своей меры).
- Значения подходов: [src/server/setValues/](../../src/server/setValues/) — `SetValuesModule` без маршрутов, зависит от мер (`imports: [MeasuresModule]`); `SetValuesService` (проверка, чтение, запись и выравнивание при смене мер упражнения) в `exports`, маппер с разбором поля `values`. Отказ значений подхода — `ValidationError`.
- Упражнения: [src/server/exercises/](../../src/server/exercises/) — `ExercisesModule` зависит от мер и значений подходов (`imports: [MeasuresModule, SetValuesModule]`), `ExercisesController` (маршруты своих тегов и мер объявлены раньше `:id`), `ExercisesService`, маппер с валидаторами тела и параметра `includeArchived`. Теги упражнений (`ExerciseTagsService`) и поиск использования (`ExerciseUsageService`) — внутренние провайдеры; стартовый набор — `exports: [ExerciseSeedService]`, его внедряет `TrainersService`. Миграция тегов ([exerciseSeedTags.ts](../../src/server/exercises/exerciseSeedTags.ts)) и создание dev-учёток до старта приложения создают сервисы тегов и стартового набора сами на переданном `DatabaseService`, внутри своих транзакций.
- История упражнения клиента: [src/server/exerciseHistory/](../../src/server/exerciseHistory/) — `ExerciseHistoryModule` зависит от значений подходов (`imports: [SetValuesModule]`), `ExerciseHistoryController`, `ExerciseHistoryService`, маппер с группировкой подходов по тренировкам.
- Планы клиента: [src/server/plans/](../../src/server/plans/) — `PlansModule` зависит от тегов типа дня, мер и значений подходов (`imports: [SplitTagsModule, MeasuresModule, SetValuesModule]`), `PlansController`, `PlansService`, маппер с валидаторами тела и параметра `period` и сборкой ответа плана; `exports: [PlansService]` — его внедряют тренировки. Отказы — `NotFoundError` (клиент или план не найдены) и `ValidationError` («Упражнение недоступно», значения подходов). Тренировки читают план через `PlansService.findOptional`: отсутствие плана — `undefined`, а не отказ, в том числе внутри транзакции старта.
- Вход: [src/server/auth/](../../src/server/auth/) — `AuthModule`: `AuthController` (вход и выход с `@Public()`, текущий пользователь, смена своего пароля), `AuthService`, `SessionsService`, `RateLimitsService` и `AuthJournalService` — один экземпляр на приложение; `exports: [RateLimitsService, AuthJournalService]` — их внедряет `AdminActionLimitGuard`. Настройки — `AUTH_SETTINGS` от точки входа (флаг `Secure`, срок сессии, лимиты, файл журнала). Cookie сессии ставит и снимает контроллер через `@Res({ passthrough: true })` и помощники [sessionCookie.ts](../../src/server/auth/sessionCookie.ts). Неудачный вход — результат `{ ok: false, error }` с ответом 200; отказы — `RateLimitedError`, `ValidationError` и `ForbiddenError`.
- Учётки тренеров: [src/server/trainers/](../../src/server/trainers/) — `TrainersModule` зависит от упражнений и входа (`imports: [ExercisesModule, AuthModule]`), `TrainersController` под `/api/admin/trainers`, `TrainersService` (стартовый набор новой учётки — через внедрённый `ExerciseSeedService`), маппер с валидаторами тела. Роль администратора платформы — `PlatformAdminGuard` на всём контроллере ([platformAdmin.guard.ts](../../src/server/trainers/platformAdmin.guard.ts)), лимит действий администратора — `AdminActionLimitGuard` на создании, смене статуса и сбросе пароля ([adminActionLimit.guard.ts](../../src/server/trainers/adminActionLimit.guard.ts)). Отказы — `ConflictError` (занятый email), `ValidationError` (своя учётка) и `NotFoundError`. Команды `admin:*` и тестовая обвязка берут сервисы из контекста Nest без HTTP — `createTrainersContext` ([trainers.context.ts](../../src/server/trainers/trainers.context.ts)) с настройками входа по умолчанию: окружение не читается, файла журнала нет.
- Тренировки клиента: [src/server/workoutSessions/](../../src/server/workoutSessions/) — `WorkoutSessionsModule` зависит от тегов типа дня, мер, значений подходов и планов (`imports: [SplitTagsModule, MeasuresModule, SetValuesModule, PlansModule]`), два контроллера — `WorkoutSessionsController` под `/api/clients/:clientId/workout-sessions` (`active` и `latest-completed` объявлены раньше `:sessionId`) и `ActiveWorkoutSessionsController` (`/api/workout-sessions/active`), `WorkoutSessionsService`, маппер с валидаторами тела и параметра `splitTag`, сборкой ответа тренировки и распознаванием нарушения уникального индекса идущей тренировки; `exports` у модуля нет. Отказы — `NotFoundError`, `ValidationError` и `ConflictError` (`workout_session_already_in_progress`, `workout_session_completed`).
- Миграции ([exerciseSeedMeasures.ts](../../src/server/exercises/exerciseSeedMeasures.ts)) и создание dev-учёток ([devTrainers.ts](../../src/server/db/devTrainers.ts)) создают сервисы мер и стартового набора сами на переданном `DatabaseService`, внутри своих транзакций.
- Устройство домена на Nest, в том числе при переносе, — правило [server-modules.mdc](../../.cursor/rules/server-modules.mdc).

## Запуск и порты

- **`npm run dev`** — один процесс Nest + Vite (HMR фронта, перезапуск процесса при правках через `node --watch`: Node следит за всеми модулями, которые загрузил процесс, в том числе за `vite.config.ts`). Порт по умолчанию **5173**, переопределение переменной **`PORT`**.
- **`npm run build`** — статика клиента в `dist/client`, прод-сборка сервера в `dist/server` (из `src/server/`), затем [scripts/copy-server-assets.mjs](../../scripts/copy-server-assets.mjs) копирует SQL-миграции в `dist/server/db/migrations`: `migrate.ts` читает их из каталога `migrations` рядом со своим модулем, поэтому сборка не обращается к `src/`.
- **`npm start`** — прод: API + статика с `dist/client`; порт по умолчанию **3000** (или **`PORT`**), адрес прослушивания по умолчанию **`127.0.0.1`** (или **`GYMMASTER_HOST`**). Окружение разбирает `parseServerConfig` ([serverConfig.utils.ts](../../src/server/serverConfig.utils.ts)); переменные — в README, «Переменные окружения».
- Служебные команды: **`db:migrate`**, **`db:backup`**, **`admin:create|admin:grant|admin:revoke`** — по исходникам через `node --import ./scripts/register-ts.mjs` (dev и тесты); **`prod:db:migrate`**, **`prod:db:backup`**, **`prod:admin:create|prod:admin:grant|prod:admin:revoke`** — те же модули из `dist/server` через `node`, для установки без dev-зависимостей. Команды `admin:*` берут сервис учёток из контекста Nest без HTTP ([trainers.context.ts](../../src/server/trainers/trainers.context.ts)) после миграций. `DatabaseService` миграциям передаёт точка входа: команда, старт сервера или dev-сервер ([migrate.ts](../../src/server/db/migrate.ts)).

### E2E

- **`npm run test:e2e`** — [Cucumber-js](https://github.com/cucumber/cucumber-js) + [Playwright](https://playwright.dev/) (Chromium). Сценарии: `tests/e2e/**/*.feature`. TypeScript для support-кода и шагов подгружается через **`NODE_OPTIONS='--import ./scripts/register-ts.mjs'`** (см. скрипт в [`package.json`](../../package.json)).
- Перед первым запуском на машине: **`npm run playwright:install`** — скачивание Chromium для Playwright.
- Приложение должно быть **доступно по HTTP** (обычно отдельный терминал **`npm run dev`** на `http://127.0.0.1:5173`). Адрес задаётся переменной **`E2E_BASE_URL`** (по умолчанию `http://127.0.0.1:5173`). Для отладки с окном браузера: **`E2E_HEADLESS=false`**.
- Проверка типов harness и шагов: **`npm run typecheck:e2e`**; полная проверка проекта, включая клиент и сервер: **`npm run typecheck`**.

Язык сценариев в фичах: русский (`# language: ru` в `*.feature`). Утверждения на стороне Playwright — **`expect`** из **`@playwright/test`** (web-first).

**Пример.** Сценарий [auth.feature](../../tests/e2e/auth/auth.feature): главная страница ([Main.page.ts](../../tests/_harness/pages/Main/Main.page.ts), шаги [Main.steps.ts](../../tests/_harness/pages/Main/Main.steps.ts)), блоки формы входа и профиля ([LoginForm.block.ts](../../tests/_harness/blocks/LoginForm/LoginForm.block.ts), [Profile.block.ts](../../tests/_harness/blocks/Profile/Profile.block.ts) и соответствующие `*.steps.ts`).

Зависимости в **`package.json`** задаются **точными** версиями без `^`/`~`; в репозитории хранится **`package-lock.json`**.

### Юнит-тесты

- **`npm test`** — [Vitest](https://vitest.dev/) в окружении node; конфиг [vitest.unit.config.ts](../../vitest.unit.config.ts), файлы `src/**/*.test.ts`.
- Покрываются чистые функции слоя `utils`: `*.utils.ts` → `*.utils.test.ts` рядом.
- **`npm run test:watch`** — те же тесты в watch-режиме.

## Общая спека продукта

См. [05-tech-and-data](../spec/05-tech-and-data.md): React + TypeScript, далее MobX; Node + монолит + SQLite во время развития продукта. **MobX** в этом каркасе пока не подключён — после появления состояния вынести провайдер/корень стора отдельным шагом.
