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

## Запуск и порты

- **`npm run dev`** — один процесс Express + Vite (HMR фронта, перезапуск процесса при правках через `node --watch`: Node следит за всеми модулями, которые загрузил процесс, в том числе за `vite.config.ts`). Порт по умолчанию **5173**, переопределение переменной **`PORT`**.
- **`npm run build`** — статика клиента в `dist/client`, прод-сборка сервера в `dist/server` (из `src/server/`), затем [scripts/copy-server-assets.mjs](../../scripts/copy-server-assets.mjs) копирует SQL-миграции в `dist/server/db/migrations`: `migrate.ts` читает их из каталога `migrations` рядом со своим модулем, поэтому сборка не обращается к `src/`.
- **`npm start`** — прод: API + статика с `dist/client`; порт по умолчанию **3000** (или **`PORT`**), адрес прослушивания по умолчанию **`127.0.0.1`** (или **`GYMMASTER_HOST`**). Окружение разбирает `parseServerConfig` ([serverConfig.utils.ts](../../src/server/serverConfig.utils.ts)); переменные — в README, «Переменные окружения».
- Служебные команды: **`db:migrate`**, **`db:backup`**, **`admin:create|admin:grant|admin:revoke`** — по исходникам через `node --import ./scripts/register-ts.mjs` (dev и тесты); **`prod:db:migrate`**, **`prod:db:backup`**, **`prod:admin:create|prod:admin:grant|prod:admin:revoke`** — те же модули из `dist/server` через `node`, для установки без dev-зависимостей.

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
