# Сервер на NestJS: точка отсчёта

Каким сервер вышел из переноса с Express на NestJS 12 — для сравнения после рефакторинга. Точки сравнения — git-теги `server-express-baseline` (последний коммит сервера на Express) и `server-nest-baseline` (коммит с этим документом; код сервера тот же, что в `4366901`). Повторить цифры — командами из раздела 5.

Между точками не менялись:

- клиентский код (всё в `src` вне `src/server`): `git diff --stat server-express-baseline server-nest-baseline -- src ':!src/server'` пуст;
- схема БД и миграции: `git diff --stat server-express-baseline server-nest-baseline -- src/server/db/schema.ts src/server/db/migrations` пуст.

## 1. Схема модулей и зависимостей

Стрелка — `imports` модуля. Глобальные модули (`global: true` в `forRoot`) подключают только два корня: `AppModule` ([app.module.ts](../../src/server/app.module.ts)) и `TrainersContextModule` — контекст без HTTP для команд `admin:*` и обвязки ([trainers.context.ts](../../src/server/trainers/trainers.context.ts)).

```mermaid
flowchart TD
  subgraph globals["Глобальные"]
    DatabaseModule
    AuthSettingsModule
  end
  AppModule --> globals
  TrainersContextModule --> globals
  AppModule --> AuthModule & ClientsModule & SplitTagsModule & MeasuresModule & SetValuesModule
  AppModule --> ExercisesModule & ExerciseHistoryModule & PlansModule & WorkoutSessionsModule & TrainersModule
  TrainersContextModule --> TrainersModule
  TrainersModule --> ExercisesModule & AuthModule
  ExercisesModule --> MeasuresModule & SetValuesModule
  SetValuesModule --> MeasuresModule
  ExerciseHistoryModule --> SetValuesModule
  PlansModule --> SplitTagsModule & MeasuresModule & SetValuesModule
  WorkoutSessionsModule --> SplitTagsModule & MeasuresModule & SetValuesModule & PlansModule
```

## 2. Размеры доменов

`server-nest-baseline`, серверный код без тестов. Домен — папка верхнего уровня в `src/server`.

| Папка                    | Файлы | Строки | Маршруты |
| ------------------------ | ----: | -----: | -------: |
| `auth`                   |    23 |   1145 |        4 |
| `clients`                |     4 |    304 |        5 |
| `exerciseHistory`        |     4 |    155 |        1 |
| `exercises`              |    10 |    956 |        8 |
| `measures`               |     4 |    318 |        0 |
| `plans`                  |     4 |    705 |        5 |
| `setValues`              |     3 |    350 |        0 |
| `splitTags`              |     4 |    325 |        5 |
| `trainers`               |    10 |    830 |        4 |
| `workoutSessions`        |     5 |   1272 |       10 |
| `common`                 |     4 |    168 |        0 |
| `db`                     |     7 |    711 |        0 |
| корень `src/server/*.ts` |     6 |    444 |        0 |
| **Итого**                |    88 |   7683 |       42 |

Unit-тесты сервера: 18 файлов, 3999 строк — `auth` 6 / 1491, `trainers` 5 / 830, корень 2 / 547, `db` 3 / 446, `splitTags` 1 / 370, `workoutSessions` 1 / 315.

## 3. Сравнение с Express

По доменам точки не сравниваются: в `server-express-baseline` нет `measures` (меры в `exercises`), есть `middleware`.

| Величина                                               | `server-express-baseline` | `server-nest-baseline` |
| ------------------------------------------------------ | ------------------------: | ---------------------: |
| Серверный код: файлы / строки                          |                 63 / 7391 |              88 / 7683 |
| Unit-тесты сервера: файлы / строки                     |                 13 / 2747 |              18 / 3999 |
| Сценарии API `tests/api/**/*.feature`: строки          |                      3844 |                   4656 |
| Обвязка `tests/_harness/**/*.ts` (общая с e2e): строки |                     21326 |                  22621 |
| Серверные зависимости                                  |                         5 |                     10 |
| Прод-пакеты (вместе с клиентскими библиотеками)        |                       128 |                    157 |
| Старт прод-сервера до первого ответа, медиана          |                    608 мс |                 849 мс |
| `npm test`: время, медиана                             |                    6,29 с |                19,11 с |
| `npm test`: тестов (из них в `src/server`)             |                1085 (211) |             1146 (271) |
| `npm test`: на тест                                    |                    5,8 мс |                16,7 мс |
| `npm run test:api`: время / сценариев                  |             421,3 с / 580 |          606,6 с / 775 |
| `npm run test:api`: на сценарий                        |                    0,73 с |                 0,78 с |

- Серверные зависимости: `bcrypt`, `better-sqlite3`, `cookie-parser`, `drizzle-orm`, `express`; в `server-nest-baseline` к ним добавлены `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express` и их обязательные peer-зависимости `reflect-metadata`, `rxjs`. `dependencies`: добавлено 5 пакетов, `express` 5.2.1 → 5.3.0, удалённых нет.
- Тестов и сценариев стало больше, поэтому общее время напрямую не сравнивается: сравнимая величина — время на тест и на сценарий.
- `npm test`: `src/server/trainers/adminCli.test.ts` появился при переносе и запускает команду отдельным процессом — его 10 тестов идут по 1,6–2,9 с (отдельный запуск с `--reporter=verbose`, вне замера).

## 4. Неудобные места

Пути — от `src/server`, кроме начинающихся с `src/`.

Сквозное:

- `plans/plans.service.ts`, `workoutSessions/workoutSessions.service.ts` — одинаковые `hasClient`; та же проверка доступности упражнений в `assertExercisesAvailable`, но с разными контрактами: в планах уже добавленные упражнения передаёт вызывающий, в тренировках функция сама читает упражнения тренировки. Ту же выборку клиента делают `assertClientExists` в `splitTags/splitTags.service.ts` и запрос в `exerciseHistory/exerciseHistory.service.ts`. Правка проверки — в трёх-четырёх местах.
- `common/domainErrors.ts` — у `ValidationError` в `error` текст для пользователя, а не код; клиент выводит его как есть (`readRejectionMessage` в `src/services/api/api.utils.ts`) и различает отказы по статусу. Правка формулировки меняет ответ API.
- `db/devTrainers.ts`, `exercises/exerciseSeedMeasures.ts`, `exercises/exerciseSeedTags.ts` — создают `ExerciseSeedService`, `ExerciseTagsService`, `MeasuresService`, `MeasureUsageService` через `new`. Новая зависимость конструктора требует ручной правки этих файлов.
- `clients/clients.service.ts`, `workoutSessions/workoutSessions.service.ts` и другие сервисы — `new Date()` и `randomUUID()` внутри методов (например, `ClientsService.update`, `WorkoutSessionsService.create`). Время и id не передаются зависимостью: в тестах их задают только подменой глобальных часов (`vi.setSystemTime`) или модуля.
- `<домен>/<домен>.mapper.ts` — `readRecordField` скопирован в пять мапперов: `clients`, `exercises`, `plans`, `trainers`, `workoutSessions`. Массив вместо объекта отклоняют `plans`, `splitTags`, `workoutSessions`; в `clients` и `exercises` массив при создании получает «Поле name обязательно», а `PATCH` клиента с массивом — «Нет полей для обновления», а не «Некорректное тело запроса».

Тренировки — `workoutSessions/workoutSessions.service.ts`:

- 802 строки, 5 параметров конструктора: `DatabaseService`, `SplitTagsService`, `MeasuresService`, `SetValuesService`, `PlansService`.
- `findCompleted` выбирает все завершённые тренировки клиента и фильтрует по тегу в JS, а не в SQL: объём выборки растёт с историей клиента при любом фильтре.
- `load` и `resolveSets` читают меры всех упражнений тренера (`MeasuresService.findByExercise(trainerId)`); так же сборка ответа в `plans/plans.service.ts`. Цена растёт с размером справочника, а не тренировки.
- Проверка «Укажите план тренировки или тег типа дня» в `create` недостижима: тот же отказ раньше даёт `validateCreateWorkoutSessionInput`. Правило создания записано в двух местах, работает одно.
- Текст `INVALID_SET` объявлен и в сервисе, и в `workoutSessions/workoutSessions.mapper.ts`: правка в одном месте расходится с другим.

Клиенты — `clients/clients.service.ts`, `clients/clients.mapper.ts`:

- `create` после вставки перечитывает строку; `update` делает три запроса: `findOne`, обновление, `findOne`. Лишние запросы на каждый `POST` и `PATCH`.
- Вес очищается через `null`, заметки — нет: `null` в `notes` даёт 400, очистить можно только пустой строкой. Два поля одного ресурса очищаются по разным правилам.

Теги типа дня — `splitTags/`:

- Открытые методы `SplitTagsService` принимают `AuthContext`, `ensure` и внутренние — `trainerId`. Вызывающий из другого домена должен знать, что передавать.
- Переименование проверяет валидатор добавления (`validateAddSplitTagInput` в `splitTags/splitTags.controller.ts`); тег обрезается и валидатором, и `ensure`. Разные правила для двух действий не развести без нового валидатора.

Значения подходов — `setValues/setValues.service.ts`:

- `alignForExercise` при смене мер удаляет и вставляет заново значения каждого подхода упражнения в планах и идущих тренировках и читает их отдельным запросом на каждое упражнение плана и тренировки: число запросов растёт с числом таких упражнений.
- `readExerciseName` бросает обычную `Error` (ответ 500) внутри проверок, которые отвечают 400.

Упражнения — `exercises/exercises.service.ts`:

- `update` при смене мер читает меры три раза: до замены, после неё и в `findOne`, который заново читает и упражнение, теги, использование. Лишние запросы внутри транзакции записи.

Планы — `plans/plans.service.ts`:

- `update` до транзакции читает план дважды (`findRow`, затем `findOptional`) и собирает ответ плана целиком ради `id` его упражнений, читая меры всех упражнений тренера.

Учётки — `trainers/`:

- `trainers/trainers.service.ts`: `isEmailTaken` и `create` ждут уже нормализованный email, `setPlatformAdmin` нормализует сам. Вызывающий должен помнить, кому что передавать.
- `trainers/trainers.service.ts`: `updateStatus` и `resetPassword` ищут учётку вне транзакции, которая её меняет: ответ `updateStatus` собирается из строки, прочитанной до записи.
- `trainers/trainers.context.ts`: контекст `admin:*` через `TrainersModule` поднимает весь `AuthModule` с контроллером и guard'ом и потому получает настройки входа по умолчанию. Контекст без HTTP зависит от модуля входа.

Вход — `auth/auth.service.ts`:

- `verifyLogin` удаляет истёкшие сессии дважды за один вход: до проверки пароля и перед выдачей сессии. Лишний запрос на каждый успешный вход.

## 5. Как получены цифры

Определения:

- серверный код — `src/server/**/*.ts` без `*.test.ts`; SQL-миграции (между точками одинаковы) и коллекции Bruno не считаются;
- строки — физические, с пустыми и комментариями (`wc -l`), по git, без рабочего дерева;
- маршруты — декораторы `@Get/@Post/@Put/@Patch/@Delete` в `*.controller.ts`;
- серверные зависимости — пакеты из `dependencies`, которые импортирует серверный код, и их обязательные peer-зависимости из `package-lock.json`; `vite` импортирует `dev.ts`, но он в `devDependencies`;
- прод-пакеты — ключи `packages` в `package-lock.json` с `node_modules/` без `"dev": true`: то, что остаётся после `npm prune --omit=dev`. В проекте одна `package.json`, клиентские библиотеки входят в число.

Подсчёты (`R` — тег точки):

```sh
R=server-nest-baseline
lines() { while read -r f; do echo "$f $(git show "$R:$f" | wc -l)"; done; }
# файлы и строки серверного кода по папкам; unit-тесты — grep '\.test\.ts$' вместо grep -v
git ls-tree -r --name-only $R -- src/server | grep '\.ts$' | grep -v '\.test\.ts$' | lines |
  awk '{split($1,p,"/"); g=p[4]?p[3]:"корень"; n[g]++; l[g]+=$2; N++; L+=$2}
       END{for(g in n) print g, n[g], l[g]; print "итого", N, L}' | sort
git grep -cE '@(Get|Post|Put|Patch|Delete)\(' $R -- 'src/server/*.controller.ts'
git ls-tree -r --name-only $R -- tests/api | grep '\.feature$' | lines | awk '{s+=$2} END{print s}'
git ls-tree -r --name-only $R -- tests/_harness | grep '\.ts$' | lines | awk '{s+=$2} END{print s}'
# пакеты из импортов серверного кода → серверные зависимости и прод-пакеты
pkgs=$(git grep -hoE "(from|import) '[^.'][^']*'|import\('[^.'][^']*'\)" $R -- 'src/server/*.ts' ':!src/server/*.test.ts' |
  grep -oE "'[^']+'" | tr -d "'" | grep -v '^node:' | sed -E 's#^(@[^/]+/[^/]+|[^@/][^/]*).*#\1#' | sort -u)
git show $R:package-lock.json | node -e '
  const l = JSON.parse(require("fs").readFileSync(0)).packages, d = l[""].dependencies;
  const own = process.argv.slice(1).filter(n => n in d);
  const peers = own.flatMap(n => { const e = l["node_modules/" + n];
    return Object.keys(e.peerDependencies ?? {}).filter(p => !e.peerDependenciesMeta?.[p]?.optional && p in d) });
  const all = [...new Set([...own, ...peers])];
  console.log(all.length, all.join(" "));
  console.log("прод-пакеты:", Object.keys(l).filter(k => k.startsWith("node_modules/") && !l[k].dev).length)' $pkgs
# разница dependencies
deps() { git show $1:package.json | node -e 'const d = JSON.parse(require("fs").readFileSync(0)).dependencies; for (const k in d) console.log(k, d[k])'; }
diff <(deps server-express-baseline) <(deps server-nest-baseline)
```

Замеры — для каждой точки по очереди, в своём `git worktree` во временном каталоге `$HOME` (ext4, как репозиторий):

```sh
TMP=$(mktemp -d -p "$HOME"); git worktree add --detach "$TMP/tree" $R; cd "$TMP/tree"
HUSKY=0 npm ci && npm run build
# старт: от запуска до первого ответа (403), опрос раз в 10 мс; прогрев, затем 5 прогонов на той же БД
t0=$(date +%s.%N); NODE_ENV=production PORT=$P GYMMASTER_DB_PATH="$TMP/prod-db/gymmaster.db" node dist/server/index.js &
until curl -s -o /dev/null "http://127.0.0.1:$P/api/current-user"; do sleep 0.01; done; t1=$(date +%s.%N)
# npm test: 5 прогонов по стенным часам; число тестов — из сводки Vitest
npm test
npx vitest run --config vitest.unit.config.ts src/server   # тесты сервера, вне замера
# test:api: один прогон на dev-сервере точки с пустой БД
PORT=$P GYMMASTER_DB_PATH="$TMP/db/gymmaster.db" npm run dev &
GYMMASTER_DB_PATH="$TMP/db/gymmaster.db" E2E_BASE_URL="http://127.0.0.1:$P" npm run test:api
```

Условия: AMD Ryzen 7 4800H (8 ядер, 16 потоков), 30 ГиБ, Ubuntu 26.10 (ядро 7.3.0-23), Node v24.23.0, npm 11.21.3; 24 декабря 2026. Старт и `npm test` — 5 прогонов, в таблице медиана; `test:api` — один прогон; все прогоны зелёные. Средняя нагрузка (`uptime`, 1 мин) перед сериями: старт 1,03 и 1,40, `npm test` 1,11 и 1,45, `test:api` 2,93 и 2,45 (Express и Nest).

Допущения:

- Рядом простаивал dev-сервер основного дерева (порты 5173 и HMR 24678); dev-сервер точки работал без HMR — порт 24678 занят.
- Прод-серверы, которые поднимают сами сценарии API, кладут БД в `os.tmpdir()` (tmpfs) — в обеих точках одинаково.
- Скрипты запуска точек различаются: в `server-express-baseline` `dev` и `test:api` идут через `tsx`, а `build` не удаляет прежнюю сборку; в `server-nest-baseline` — через `scripts/register-ts.mjs`.
