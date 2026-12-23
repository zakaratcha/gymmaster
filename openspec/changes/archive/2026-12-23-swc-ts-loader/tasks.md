# Задачи

Все команды проекта — под Node 24: `export PATH=$HOME/.nvm/versions/node/v24.23.0/bin:$PATH`. Долгие прогоны — в фоне и по одному: у них общая dev-БД. Временные файлы и замеры — в scratchpad, в репозиторий не попадают. Dev-БД `data/gymmaster.db` не удалять и не пересоздавать.

Команды одного feature-файла (их же задача 3.3 вписывает в `.agents/foreman.md`):

- API: `NODE_OPTIONS='--import ./scripts/register-ts.mjs' npx cucumber-js --force-exit --import tests/_harness/world.api.ts --import tests/_harness/hooks.api.ts --import 'tests/_harness/apiSteps/**/*.steps.ts' <путь>`
- e2e: `NODE_OPTIONS='--import ./scripts/register-ts.mjs' npx cucumber-js --force-exit --import tests/_harness/world.ts --import tests/_harness/hooks.ts --import 'tests/_harness/commonSteps/**/*.steps.ts' --import 'tests/_harness/apiSteps/**/*.steps.ts' --import 'tests/_harness/pages/**/*.steps.ts' --import 'tests/_harness/blocks/**/*.steps.ts' <путь>`

## 1. Замеры до перехода (техническая)

- [x] 1.1 Запустить `npm run dev` на старом загрузчике в фоне. Порт 5173 к этому времени освободит прораб. Время от запуска до первого ответа 200 на `curl http://127.0.0.1:5173/` замерить трижды, сервер каждый раз перезапускать; после третьего замера оставить работать для 1.2. Проверка: в заметках реализатора три числа и медиана.
- [x] 1.2 Полный `npm run test:api` на старом загрузчике. Проверка: прогон зелёный, длительность из итоговой строки Cucumber записана.
- [x] 1.3 На временной БД (`GYMMASTER_DB_PATH` во временном каталоге) выполнить `db:migrate`, `db:backup`, `db:counts`, `admin:create` (пароль из stdin), `admin:grant`, `admin:revoke`, `test:cleanup -- --dry-run`. Для каждой команды, где это возможно, — и случай ошибки: неизвестный email у `grant`/`revoke`, повторный `create`, `db:counts` без файла БД. Проверка: записаны код выхода и вывод каждого запуска.
- [x] 1.4 `npm run build`, копия `dist/server` в scratchpad. Остановить dev-сервер из 1.1. Проверка: копия есть, порт 5173 свободен.

## 2. Загрузчик (техническая)

- [x] 2.1 `npm uninstall tsx`, затем `npm install --save-exact -D @swc-node/register@1.12.1 @swc/core@1.16.32`. `@swc/helpers` не ставить: в `.npmrc` стоит `legacy-peer-deps=true`, а без `importHelpers` в конфиге загрузчика он не нужен. Проверка:
  - в `package.json` точные версии без диапазонов, `tsx` в прямых зависимостях нет, других новых прямых зависимостей нет (`git diff package.json`);
  - `npm ls tsx` показывает только ветки `drizzle-kit` и необязательный peer `vite`.
- [x] 2.2 `tsconfig.loader.json` и `scripts/register-ts.mjs` по решениям 1 и 2 дизайна. Проверка — пробы в отдельном каталоге scratchpad с `package.json` `{"type": "module"}`: без него `@swc-node/register` считает `.ts` вне пакета модулем `commonjs`. Запуск — `node --import <абс. путь>/scripts/register-ts.mjs <файл>` с cwd вне репозитория:
  - класс с декоратором и параметром-классом в конструкторе даёт `design:paramtypes` с этим классом. `Reflect.metadata` подменить в файле: `reflect-metadata` не ставится;
  - `new Error().stack` указывает на строку `.ts` исходника;
  - `toString()` функции с `?.` и `??` содержит их без замены.
    Пробы удалить.
- [x] 2.3 Тест `tests/_harness/config/tsLoaderConfig.test.ts` и `customConditions: ["node"]` в `tests/tsconfig.json` по решению 8. Проверка:
  - `npm test` зелёный, новый тест в списке;
  - если временно заменить `include` в `tsconfig.loader.json` пустым списком, тест падает. Если временно убрать `emitDecoratorMetadata`, тоже падает. Обе правки откатить;
  - `npm run typecheck:e2e` и `npm run lint:es` зелёные.
- [x] 2.4 `experimentalDecorators` и `emitDecoratorMetadata` в `tsconfig.server.json`, `src/server/tsconfig.json`, `tests/tsconfig.json` (решение 3). Проверка: `npm run typecheck` зелёный; `npm run build` и `diff -r` с копией из 1.4 без различий, `find dist/server -name '*.map'` пуст (`.map` в `dist/client` выдаёт Vite по `build.sourcemap`, так было и до перехода).
- [x] 2.5 Документация загрузчика (решение 7): `README.md` — абзац о запуске по исходникам и строка в «Прод-установке» о том, что собранный сервер не использует загрузчик; `docs/code/README.md` — строка о `scripts/register-ts.mjs` и `tsconfig.loader.json`: зачем они и что флаги декораторов, `target` и source maps загрузчика задаются там и проверяются тестом из 2.3. Проверка: `git grep -n -w tsx README.md` и `git grep -n 'register-ts' docs/code/README.md` — в `README.md` нет `tsx`, в `docs/code/README.md` есть строка о загрузчике.

## 3. Команды npm (техническая)

- [x] 3.1 `dev` — `node --watch --import ./scripts/register-ts.mjs src/server/dev.ts` (решение 5); в `createViteServer` в `src/server/dev.ts` — `configLoader: 'native'` с коротким комментарием: без неё `node --watch` перезапускает сервер по кругу из-за временного файла конфига Vite; других правок в `src/` нет. В `docs/code/README.md` («Запуск и порты») и в ловушке `.agents/foreman.md` `tsx watch` заменить на `node --watch`. Проверка — запуск под Node 24 в фоне на `data/gymmaster.db`:
  - время до первого 200 замерено трижды, как в 1.1;
  - правка модуля сервера глубже `dev.ts` (например, файла в `src/server/` или `src/services/`, который импортирует сервер) даёт в выводе перезапуск, `EADDRINUSE` нет, `curl` снова отвечает 200;
  - 30 с без правок — перезапусков нет, в выводе нет `node_modules/.vite-temp`;
  - правка `vite.config.ts` (например, комментарий) даёт перезапуск, `curl` снова отвечает 200;
  - `git diff src/` — только опция и комментарий в `src/server/dev.ts`;
  - HMR: страница открыта headless Playwright-скриптом из scratchpad. `playwright` импортируется по абсолютному пути из `node_modules` проекта или через `createRequire` от `package.json` проекта. После правки клиентского файла, который сервер не импортирует (`src/blocks/**`), в консоли страницы появляется `[vite] hot updated`, процесс сервера не перезапускается.
    Временные правки откатить (`git status` без них). Сервер оставить работать.
- [x] 3.2 `db:migrate`, `db:backup`, `db:counts`, `admin:create|grant|revoke`, `test:cleanup` — `node --import ./scripts/register-ts.mjs <entry> [аргументы]`, имена и аргументы прежние; строка о служебных командах в `docs/code/README.md` («Запуск и порты») — без `tsx`. Проверка:
  - прогон из 1.3 на новой временной БД: коды выхода и вывод совпадают с записанными, кроме временных путей и отметок времени в именах бэкапов;
  - `admin:create` через `script` (терминал) читает пароль дважды без отображения и создаёт учётку.
- [x] 3.3 `test:api` и `test:e2e` — `NODE_OPTIONS='--import ./scripts/register-ts.mjs' cucumber-js …`, остальное без изменений. В `.agents/foreman.md` — обе команды одного feature-файла из шапки этого файла, дословно: e2e вместо прежней, API рядом. В разделе E2E `docs/code/README.md` — новый `NODE_OPTIONS`. Проверка при работающем dev-сервере из 3.1, команды копируются из `.agents/foreman.md`:
  - API-командой зелёный `tests/api/deploy/production-server.feature`, после прогона нет процессов прод-сервера сценария (`pgrep -f 'src/server/index.ts'` пуст) и каталогов `gymmaster-prod-server-*` во временном каталоге ОС;
  - e2e-командой зелёный `tests/e2e/shell/navigation.feature`.

## 4. Обвязка (техническая)

- [x] 4.1 Модуль `tests/_harness/commands/sourceProcess/sourceProcess.ts` по решению 4: аргументы `node` с абсолютным file URL `scripts/register-ts.mjs` и окружение без `NODE_OPTIONS`.
  - Через него запускать `createProductionAccount` и `startProductionServer` в `productionServer.ts` и `grantPlatformAdmin` в `scenarioAdmin.ts` (`process.execPath` вместо `npx tsx`).
  - Комментарии о `tsx` в `productionServer.ts` переписать.
  - Строку `_harness/commands/productionServer/` в таблице обвязки `docs/code/README.md` обновить и добавить строку `_harness/commands/sourceProcess/`.

  Проверка:
  - `npm run typecheck:e2e` и `npm run lint:es` зелёные;
  - API-командой из `.agents/foreman.md` зелёные `tests/api/deploy/production-server.feature`, `tests/api/auth/login-journal.feature`, `tests/api/admin/admin-trainers.feature`, `tests/api/admin/admin-rate-limit.feature`;
  - после прогона нет процессов прод-сервера сценария и каталогов `gymmaster-prod-server-*`.

- [x] 4.2 Комментарий `hidePage` в `tests/_harness/blocks/WorkoutSession/WorkoutSession.block.ts` — без `tsx`, по решению 6; код не меняется. Проверка: `git diff` этого файла затрагивает только комментарий.

## 5. Итоговая проверка (техническая)

- [x] 5.1 `npm run typecheck`, `npm run lint`, `npm test`. Проверка: все зелёные.
- [x] 5.2 Загрузчика `tsx` нигде не осталось. Проверка: `git grep -n -E '(^|[^.a-zA-Z/])tsx([^a-zA-Z]|$)' -- ':!openspec/changes/archive' ':!package-lock.json'` находит только расширение `.tsx`, globs и кодовые блоки `tsx` в правилах; `npm ls tsx` — как в 2.1.
- [x] 5.3 Полный `npm run test:api` в фоне при работающем dev-сервере из 3.1. Проверка: зелёный (около 690 сценариев); длительность не больше чем на 10 % выше замера из 1.2, иначе остановиться и сообщить с числами.
- [x] 5.4 После 5.3 — полный `npm run test:e2e` в фоне. Проверка: зелёный.
- [x] 5.5 `npm run build`, затем `node dist/server/index.js` с `GYMMASTER_DB_PATH` во временном каталоге и свободным `PORT`. Проверка: строка о прослушивании в выводе, `curl` на адрес отвечает; процесс остановлен, временный каталог удалён.
- [x] 5.6 В отчёте реализатора — старт dev-сервера (медианы 1.1 и 3.1) и длительность `test:api` (1.2 и 5.3) до и после. Проверка: числа в отчёте; старт dev вырос не больше чем на 1 с, иначе остановиться и сообщить.
