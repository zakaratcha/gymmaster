# Дизайн

## Текущее состояние

- `src/server/splitTags/splitTagsRoutes.ts` — `express.Router({ mergeParams: true })` с `requireAuth` на весь маршрутизатор, подключён в `src/server/routes.ts` на `/clients/:clientId/split-tags`. 5 маршрутов, все успешные ответы — `res.json` (200):
  - `GET /` — список; `POST /` — добавление, тело — `validateAddSplitTagInput`;
  - `PATCH /?tag=` — переименование: сначала `validateSplitTagQuery(req.query.tag)`, затем тело тем же `validateAddSplitTagInput`;
  - `DELETE /?tag=`, `GET /usage?tag=` — только параметр.
  - Отказ сервиса (`undefined`) → `if` → 404 `{"error":"not_found"}`. Проверка «Некорректный id клиента» на пустой `:clientId` недостижима: Express не сопоставляет пустой сегмент.
- `src/server/splitTags/splitTagsService.ts` — функции на `getDb()` / `getSqlite()`:
  - `hasClient` — `select clients where id and trainerId`; все экспортируемые действия начинают с него и возвращают `undefined` при отказе;
  - `readSplitTags`, `findSplitTagRow`, `selectTaggedRowIds` — запросы с `trainerId`; `selectTaggedRowIds` сравнивает теги в JS через `toSplitTagKey` (`lower()` SQLite не меняет регистр кириллицы);
  - `ensureSplitTag(trainerId, clientId, tag, now): string` — синхронная: `insert … onConflictDoNothing(clientId, tagKey)` с `trainerId` в значениях, затем `select tag where clientId and tagKey` — **без `trainerId`**; нет строки — `throw new Error('Failed to ensure split tag')`;
  - `addSplitTag` — `hasClient`, `getSqlite().transaction(() => ensureSplitTag(…))()`, `readSplitTags`;
  - `renameSplitTag` — `hasClient`, затем одна транзакция: `findSplitTagRow` источника (нет — `return false`), `findSplitTagRow` цели при другом ключе, `update` или `delete` тега пула **по `id` без `trainerId`**, `selectTaggedRowIds`, `update plannedWorkouts` и `update workoutSessions` **по `inArray(id)` без `trainerId`**; после транзакции `false` → `undefined`, иначе `readSplitTags`;
  - `deleteSplitTag` — `hasClient`, `delete where trainerId, clientId, tagKey`, `changes === 0` → `undefined`;
  - `getSplitTagUsage` — `hasClient`, `findSplitTagRow` (нет — `undefined`), `selectTaggedRowIds`, счётчики.
- `src/server/splitTags/splitTagsMapper.ts` — `validateAddSplitTagInput`, `validateSplitTagQuery` (возвращает значение без `trim`), типы `ValidatedAddSplitTagInput`, `ValidatedRenameSplitTagInput` и локальный `ValidationResult<T>`, структурно равный `ValidatorResult<T>` из `src/server/common/validatorSchema.ts`.
- `ensureSplitTag` вызывают внутри своих транзакций `src/server/plans/plansService.ts:293`, `:351` и `src/server/workoutSessions/workoutSessionsService.ts:524`; импорт — `../splitTags/splitTagsService.ts` (`:19`, `:38`). Других внешних ссылок на старые имена нет, кроме `routes.ts` (`git grep`).
- `src/server/splitTags/splitTagsTransaction.test.ts` задаёт `GYMMASTER_DB_PATH` до динамических импортов (`loadDbApi`), берёт `ensureSplitTag` и `renameSplitTag` модулем; отказ проверяет `resolves.toBeUndefined()` (2 случая); откат — триггерами `RAISE(ABORT)`.
- Каркас Nest и образец клиентов (`docs/code/README.md`, «Сервер: каркас NestJS»; `.cursor/rules/server-modules.mdc`):
  - `apiRouter` стоит на `/api` раньше контроллеров Nest;
  - глобальный `AuthGuard` (403 без входа) работает раньше пайпов;
  - глобальный `StandardSchemaValidationPipe` проверяет любой параметр с `schema` в метаданных, кроме `custom` декораторов, и переводит отказ в `ValidationError` (400 `{"error": текст}`);
  - `DatabaseModule` глобальный, `DatabaseService` при создании берёт `getDb()` и `getSqlite()` — то же соединение, что у старых маршрутов.
- `@nestjs/common` 12.7.6 объявляет `Query(property: string, options: ParameterDecoratorOptions)` (`node_modules/@nestjs/common/decorators/http/route-params.decorator.d.ts:271`) — тот же `schema`, что у `@Body`.
- Vitest (`vitest.unit.config.ts`, vite 8) выдаёт метаданные `design:paramtypes` для декорированных классов: проба с `ClientsService` получила тип параметра конструктора. Внедрение через `@nestjs/testing` в модульном тесте работает.
- Прод-сервер (`src/server/index.ts`) вызывает `migrate()` на верхнем уровне модуля после статических импортов, `createApp` — позже; статический импорт цепочки `createApp → routes → plansRoutes → plansService` идёт раньше `migrate()`.

## Ограничения

- Поведение HTTP прежнее (предложение, «Функциональности»), кроме порядка ошибок при одновременно неверных параметре и теле в `PATCH` (предложение, «Влияние»). Контракт закрепляют `tests/api/split-tags/split-tags.feature`, `tests/api/http-contract/*.feature` и сценарии решения 8. Существующие сценарии не меняются.
- Порядок «вход → параметр и тело → поиск клиента» дают guard → пайп → обработчик; отдельный код не нужен.
- Условие по `trainerId` — в каждом запросе к таблице с этой колонкой (решение пользователя).
- Границы транзакций и порядок чтений и записей прежние; транзакции синхронные: `better-sqlite3` не допускает асинхронной функции транзакции.
- Планы и тренировки остаются на Express и вызывают сведение тега к пулу синхронно внутри своих транзакций, с прежней сигнатурой.
- БД не открывается при импорте моста: тест задаёт путь к БД, а прод-старт — миграции раньше первого обращения.
- Валидаторы, тексты и логика сервиса прежние; без абстракций «на вырост» (решение пользователя).

## Решения

### 1. Состав папки `src/server/splitTags/`

- `git mv`, затем правка на месте:
  - `splitTagsRoutes.ts` → `splitTags.controller.ts`;
  - `splitTagsService.ts` → `splitTags.service.ts`;
  - `splitTagsMapper.ts` → `splitTags.mapper.ts`.
- Новые: `splitTags.module.ts` (`SplitTagsModule`: `controllers: [SplitTagsController]`, `providers: [SplitTagsService]`), `splitTags.bridge.ts` (решение 6).
- `splitTagsTransaction.test.ts`, `bruno/` остаются на месте.
- `AppModule` добавляет `SplitTagsModule` в `imports`. Из `routes.ts` удаляются импорт `splitTagsRouter` и строка `apiRouter.use('/clients/:clientId/split-tags', …)`.

Альтернатива: новые файлы и удаление старых — теряется история, отклонено решением прораба.

### 2. Контроллер

```ts
const tagQuery = { schema: validatorSchema(validateSplitTagQuery) };

@Controller('clients/:clientId/split-tags')
export class SplitTagsController {
  constructor(private readonly splitTagsService: SplitTagsService) {}

  @Get()            findAll(@CurrentTrainer() trainer: AuthContext, @Param('clientId') clientId: string): Promise<SplitTagsResponse>
  @Post() @HttpCode(200)
                    add(trainer, clientId, @Body({ schema: validatorSchema(validateAddSplitTagInput) }) input: ValidatedAddSplitTagInput)
  @Patch()          rename(trainer, clientId, @Query('tag', tagQuery) tag: string, @Body({ schema: validatorSchema(validateAddSplitTagInput) }) input: ValidatedRenameSplitTagInput)
  @Delete()         remove(trainer, clientId, @Query('tag', tagQuery) tag: string): Promise<SplitTagsResponse>
  @Get('usage')     findUsage(trainer, clientId, @Query('tag', tagQuery) tag: string): Promise<SplitTagUsageResponse>
}
```

- Без `@Req`, `@Res`, `req.auth`, `if` на отказ и проверки «Некорректный id клиента» (недостижима).
- `@HttpCode(200)` у `add`: у `@Post` Nest по умолчанию отвечает 201, контракт — 200. `@Delete` у Nest и так 200.
- Тело переименования проверяет прежний `validateAddSplitTagInput`, как в старом маршруте.
- Поле конструктора — `splitTagsService`, как `clientsService` в образце `ClientsController` (решение прораба). `SplitTagsService` импортируется значением.
- Порядок параметров в сигнатуре — как в пути: `trainer`, `clientId`, `tag`, тело. Nest проверяет их с конца, поэтому при неверных `tag` и теле в `PATCH` отвечает ошибкой тела (предложение, «Влияние»).

Альтернативы:

- `@Query('tag')` и проверка в обработчике — `if` в контроллере, против правила;
- свой `PipeTransform` для параметра — второй механизм проверки рядом с `validatorSchema`;
- поставить `@Body` раньше `@Query` в сигнатуре ради прежнего порядка ошибок — обход, отклонено решением прораба.

### 3. Сервис

- `@Injectable() export class SplitTagsService { constructor(private readonly database: DatabaseService) {} }`. Запросы — `this.database.db`, транзакции — `this.database.sqlite.transaction(() => { … })()`. `getDb()` и `getSqlite()` в домене не остаются, `DatabaseService` — импорт значением.
- Публичные методы, первый аргумент действий HTTP — `AuthContext`:
  - `findAll(trainer, clientId): Promise<SplitTagsResponse>`;
  - `add(trainer, clientId, input): Promise<SplitTagsResponse>`;
  - `rename(trainer, clientId, tag, input): Promise<SplitTagsResponse>`;
  - `remove(trainer, clientId, tag): Promise<SplitTagsResponse>`;
  - `findUsage(trainer, clientId, tag): Promise<SplitTagUsageResponse>`;
  - `ensure(trainerId, clientId, tag, now): string` — синхронный, прежняя сигнатура `ensureSplitTag`.
- Приватные: `assertClientExists(trainer, clientId): Promise<void>` — бывший `hasClient`, при отказе `throw new NotFoundError()`; `readSplitTags`, `findSplitTagRow`, `selectTaggedRowIds` — прежние помощники методами.
- Отказы — `NotFoundError`:
  - нет клиента — из `assertClientExists`;
  - `rename`: источника нет — `throw new NotFoundError()` внутри функции транзакции. `better-sqlite3` откатывает транзакцию и пробрасывает исключение; до этой точки записей нет. Флаг `renamed` и проверка после транзакции удаляются;
  - `remove`: `changes === 0`; `findUsage`: `findSplitTagRow` пусто.
- Порядок запросов в каждом методе прежний; `add` — `assertClientExists` → транзакция с `this.ensure(…)` → `readSplitTags`; `rename` — `assertClientExists` → транзакция → `readSplitTags`.
- Добавляется условие `eq(<таблица>.trainerId, trainerId)` (решение пользователя):
  - `ensure`: чтение после вставки — `trainerId`, `clientId`, `tagKey`;
  - `rename`: `update` и `delete` тега пула — `and(eq(id, source.id), eq(trainerId, …))`;
  - `rename`: `update plannedWorkouts` и `update workoutSessions` — `and(inArray(id, …), eq(trainerId, …))`.

  На корректных данных строки те же: id найдены запросами с тем же `trainerId`. В `ensure` при строке пула с тем же `(clientId, tagKey)` у другого тренера (невозможно при корректных данных) чтение пусто и остаётся прежний `throw new Error('Failed to ensure split tag')`.

- Комментарии к `selectTaggedRowIds` и `ensure` сохраняются.

Альтернативы:

- оставить `undefined` и бросать 404 в контроллере — `if` на отказ, против правила;
- `rename` возвращает флаг из транзакции, а `NotFoundError` бросается после неё — лишний флаг, решение прораба — бросать из транзакции;
- общий для доменов `ClientAccess`-провайдер — вне объёма (предложение, «Не входит»).

### 4. Маппер

- Локальный `ValidationResult<T>` удаляется, валидаторы возвращают `ValidatorResult<T>` из `../common/validatorSchema.ts`. Логика, тексты и типы `Validated*` без изменений; `validateSplitTagQuery` по-прежнему не обрезает значение.

### 5. Синхронные транзакции

- Функция транзакции синхронная, внутри — только синхронные вызовы Drizzle на `this.database.db` (`.run()`, `.get()`, `.all()`) и синхронные методы сервиса (`this.ensure`, `this.findSplitTagRow`, `this.selectTaggedRowIds`). `await` внутри нет.
- `this.database.db` и `this.database.sqlite` — одно соединение (`DatabaseService`), поэтому запросы Drizzle входят в транзакцию `better-sqlite3`.

Альтернатива: `db.transaction(tx => …)` Drizzle — меняет способ транзакций относительно планов и тренировок и требует передавать `tx` в помощники; прежние границы проще сохранить через `sqlite`.

### 6. Мост `splitTags.bridge.ts`

```ts
/** Временный мост для доменов на старых маршрутах (планы, тренировки). Код на Nest его не импортирует. */
export function ensureSplitTag(trainerId: string, clientId: string, tag: string, now: string): string {
  return new SplitTagsService(new DatabaseService()).ensure(trainerId, clientId, tag, now);
}
```

- Экземпляр создаётся при вызове, а не при импорте: конструктор `DatabaseService` вызывает `getDb()`, а БД должна открываться после того, как тест задал путь и прод-старт выполнил миграции. Соединение одно: `getDb()` и `getSqlite()` кешируют его в модуле `db/client.ts`, поэтому вызов из транзакции плана или тренировки идёт в той же транзакции.
- Логики нет: только создание и вызов. Состояния модуля нет.
- `plansService.ts` и `workoutSessionsService.ts` меняют только путь импорта: `'../splitTags/splitTags.bridge.ts'`. Вызовы не меняются.

Альтернативы:

- экспортируемая функция `ensureSplitTag` на `getDb()` в `splitTags.service.ts` рядом с классом — домен сохраняет глобальный доступ к БД, против правила;
- экземпляр, созданный при импорте моста, — открывает БД раньше, чем тест задаёт путь;
- кеш экземпляра в переменной модуля — состояние без нужды: создание дешёвое, соединение и так общее;
- `NestFactory.createApplicationContext` для планов и тренировок — второй граф модулей ради одного вызова;
- перенос планов и тренировок на Nest — вне объёма (предложение, «Не входит»).

### 7. Тест транзакций

- В `loadDbApi` вместо импорта функций `splitTagsService.ts`:
  - динамический импорт `DatabaseModule` и `SplitTagsService` (после `GYMMASTER_DB_PATH`, как остальные);
  - `Test.createTestingModule({ imports: [DatabaseModule], providers: [SplitTagsService] }).compile()`, `moduleRef.get(SplitTagsService)`;
  - поля `DbApi` `ensureSplitTag` и `renameSplitTag` сохраняют имена и привязаны к `service.ensure` и `service.rename`; тип `SplitTagsService` в `DbApi` — тип экземпляра класса.
- Форма отказа: в двух случаях `resolves.toBeUndefined()` → `rejects.toBeInstanceOf(NotFoundError)`.
- Все случаи, их порядок и проверки строк в БД (`poolTags`, `planTag`, `sessionTag`) не меняются. `createPlan`, `updatePlan`, `createWorkoutSession` идут через мост — так тест проверяет и мост в транзакциях планов и тренировок.

### 8. Сценарии на непокрытые случаи контракта

Проверено: в `tests/api/split-tags/split-tags.feature` проверки тела и параметра идут только на своём клиенте, в `tests/api/http-contract/*.feature` теги есть только в таблицах успешных статусов и 403. Не покрыты запрос без тела на `POST` и `PATCH` и порядок «параметр и тело → поиск клиента».

- Файл `tests/api/http-contract/error-responses.feature`, после сценария «Тело правки проверяется раньше поиска клиента». Существующие сценарии файла не меняются.
- Клиент — несуществующий `00000000-0000-0000-0000-000000000000`: шага для клиента другой учётки нет, а поиск чужого и несуществующего клиента — один запрос с `trainerId`. Значение `tag` — латиницей (`legs`), чтобы путь не требовал кодирования.
- Готовые шаги, новых шагов и harness-блоков нет: `Допустим учётка сценария вошла в dev-сервер`; `созданная учётка отправляет запрос "<метод> <путь>"` (без тела); `… с сырым телом "<тело>"` (`Content-Type: application/json`); `ответ имеет статус`, `тело ответа — JSON`, `тело ответа ровно '…'`.
- Сценарии (7):
  - `Структура сценария: Запрос тегов без тела: <метод> <путь>` — `POST /api/clients/<нет>/split-tags`, `PATCH /api/clients/<нет>/split-tags?tag=legs` → 400 `{"error":"Некорректное тело запроса"}`;
  - `Структура сценария: Тело тегов проверяется раньше поиска клиента: <метод> <путь>` — те же пути с сырым телом `{}` → 400 `{"error":"Поле tag обязательно"}`;
  - `Структура сценария: Параметр tag проверяется раньше поиска клиента: <метод> <путь>` — `DELETE /api/clients/<нет>/split-tags`, `GET /api/clients/<нет>/split-tags/usage` без тела → 400 `{"error":"Параметр tag обязателен"}`;
  - `Сценарий: Параметр tag переименования проверяется раньше поиска клиента` — `PATCH /api/clients/<нет>/split-tags` с сырым телом `'{"tag":"legs"}'` → 400 `{"error":"Параметр tag обязателен"}`.
- Сценарии пишутся и прогоняются до переноса, на маршруте Express, и остаются зелёными после него. Случай «неверны и параметр, и тело» не закрепляется (решение прораба).

### 9. Правило `.cursor/rules/server-modules.mdc`

Дополняется только тем, что есть в коде, с короткими примерами из `splitTags`:

- методы вне стандартного набора называются по действию: `add`, `rename`, `findUsage`, `ensure`;
- параметр запроса проверяется как тело: `@Query('tag', { schema: validatorSchema(validateSplitTagQuery) })`, валидатор — в маппере;
- транзакция — синхронная `this.database.sqlite.transaction(() => { … })()`, внутри — синхронные запросы через `this.database.db`; доменная ошибка внутри откатывает транзакцию;
- мост `<domain>.bridge.ts` для доменов на старых маршрутах: прежняя сигнатура функции, внутри — `new <Domain>Service(new DatabaseService())` при вызове, без логики; код на Nest мост не импортирует.

Образец в первом абзаце остаётся `src/server/clients/`; для перечисленных приёмов — ссылка на `src/server/splitTags/`.

### 10. Документация `docs/code/README.md`

В разделе «Сервер: каркас NestJS»:

- описание `app.module.ts`: модули перенесённых доменов — `ClientsModule`, `SplitTagsModule`;
- «Перенесённые домены»: строка о пуле тегов клиента — `src/server/splitTags/`, и о мосте `splitTags.bridge.ts`, через который планы и тренировки на старых маршрутах сводят тег к пулу.

## Обходы и допущения

- Мост `splitTags.bridge.ts` — временный обход: планы и тренировки ещё на Express и не получают сервис внедрением. Исправление первопричины — их перенос на Nest — вне объёма (предложение, «Не входит»); мост удаляется с переносом последнего потребителя.
- Сервис в мосте создаётся вручную, мимо контейнера Nest: у старых маршрутов нет доступа к контейнеру. Состояния у сервиса нет, соединение общее, поэтому экземпляр равнозначен внедрённому.
- `@CurrentTrainer() trainer: AuthContext` при типе декоратора `AuthContext | undefined` — как у клиентов: вход гарантирует глобальный `AuthGuard`.
- Без входа неизвестный путь под `/api/clients/{id}/split-tags/…` отвечает 404 вместо 403 — допускает `api/error-responses` (предложение, «Влияние»).
- При неверных и `tag`, и теле в `PATCH` — ошибка тела вместо ошибки параметра (предложение, «Влияние»; решение прораба).
- Контроллер почти целиком переписывается, `git log --follow` может не связать его со старым файлом — допустимо, как у клиентов.

## Риски

- Внутри транзакции появляется `await` или асинхронный метод → `better-sqlite3` бросает «Transaction function cannot return a promise» или записи выходят из транзакции. Мера: тест отката в `splitTagsTransaction.test.ts` и проверка мутацией (обёртка транзакции переименования убрана — тест падает).
- Мост открывает БД при импорте → тест пишет в чужую БД, прод открывает БД до миграций. Мера: экземпляр только внутри функции; Vitest задаёт путь до импортов и проверяет пул в своей БД; прод-сборка запускается на временной БД.
- `@HttpCode(200)` забыт → добавление тега отвечает 201. Мера: `tests/api/http-contract/success-status.feature` (POST split-tags — 200).
- `@Query` со `schema` не проверяется пайпом → пустой `tag` доходит до сервиса. Мера: сценарии «Запрос без параметра tag отклоняется» и 3 сценария решения 8.
- `import type` у `SplitTagsService` или `DatabaseService` после `eslint --fix` → сборка `tsc` теряет метаданные. Мера: `eslint --fix` на файлах домена и запуск `dist/server/index.js`.
- Добавленное условие по `trainerId` сужает выборку на корректных данных → меняется результат переименования. Мера: Vitest переименования и сценарии переименования в `split-tags.feature`.

## Миграция и откат

Миграций данных нет. Откат — revert коммитов изменения.

## Стратегия проверки

- API-сценарии:
  - меняется только `tests/api/http-contract/error-responses.feature`: 7 сценариев решения 8, новых шагов и harness-блоков нет. Зелёные до переноса (Express) и после (Nest). Ловят потерю 400 на запрос без тела и перестановку проверок параметра и тела с поиском клиента;
  - остальной контракт закрепляют существующие `tests/api/split-tags/split-tags.feature` (действия, тексты 400, 403, 404, сведение тега к пулу из планов и тренировок — значит, и мост) и `tests/api/http-contract/*.feature` (статусы, `Content-Type`, 403 без входа);
  - полный `npm run test:api`: 709 + 7 = 716 сценариев.
- Vitest: `splitTagsTransaction.test.ts` целиком покрывает `SplitTagsService.rename` и сведение тега к пулу (`ensure` через мост) внутри транзакций планов и тренировок. Логика нетривиальна: откат нескольких таблиц при отказе записи, объединение тегов с сохранением места и написания цели, отбор строк без учёта регистра кириллицы. Проверка мутацией: обёртка транзакции переименования временно убрана — тест «отказ записи тренировок откатывает пул и планы» падает; правка возвращается.
- UI-тесты не нужны: наблюдаемого следствия в UI нет. Работу фронтенда с перенесённым API проверяет только `tests/e2e/clients/split-tags.feature` (38 сценариев) командой одного файла из `.agents/foreman.md`; полный e2e не нужен (решение пользователя).
- `npm run typecheck`, `npm run lint`, `npm test`.
- Прод-сборка: `npm run build`, `node dist/server/index.js` на временной БД и свободном порту — добавление, переименование, использование и удаление тега; создание плана с новым тегом добавляет тег в пул (мост в сборке). Ловит потерю метаданных внедрения в `tsc` и открытие БД мостом до миграций.
- `git grep -nE "splitTagsRouter|splitTagsRoutes|splitTagsService\.ts|splitTagsMapper"` вне `openspec/changes/archive` и папки этого изменения — пусто. Ищутся имена старых файлов и маршрутизатора; поле `splitTagsService` контроллера под шаблон не попадает (решение прораба).
- Отчёт: по строке `файл:строка` на каждый запрос сервиса с условием по `trainerId` (12 запросов, список — задача 4.6).

## Открытые вопросы

—
