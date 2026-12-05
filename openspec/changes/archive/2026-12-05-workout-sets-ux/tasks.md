# Задачи

## 1. Автосохранение: без повторной отправки отклонённого факта

- [x] 1.1 В `src/stores/workoutFact.store.ts`:
  - запоминать JSON тела, отклонённого с причиной `rejected` или `completed` (в `runSave` при `applyFailure`), сбрасывать его в `applySaved`;
  - в `send()` после отсечения подтверждённого тела не отправлять запрос, если `error.reason` — `rejected` или `completed` и JSON текущего `autosave.payload` равен отклонённому;
  - в `sendOnHide()` своей проверки нет; `saveNow()` не менять.

  Требования «Без повторной отправки отклонённого факта» и «Отправка при скрытии и закрытии страницы» (`workout/fact-autosave`). Проверка: Vitest 1.2; существующий сценарий «Закрытие страницы сразу после ввода» зелёный.

- [x] 1.2 Vitest `src/stores/workoutFact.store.test.ts` — запрет в `send()` по всем путям входа:
  - после 400 и после 409 тем же телом — нет запроса через `flush`, таймер ввода, `resume` и `sendOnHide`, в том числе при повторе;
  - изменение после отказа — один запрос; через `sendOnHide` — с `keepalive`;
  - после сбоя связи — запрос и автоповтор как раньше;
  - успешное сохранение после отказа снимает запрет;
  - существующие случаи сохраняются.

  Проверка: `npm test` зелёный.

- [x] 1.3 e2e `tests/e2e/clients/workout-fact-autosave.feature`, сценарии:
  - «Уход из поля после отказа не отправляет факт»;
  - «Скрытие страницы после отказа сервера»;
  - «Скрытие страницы после отказа о завершённой тренировке»;
  - «Изменение после отказа отправляется при скрытии».

  Harness `WorkoutSession`:
  - шаги фокуса и ухода из поля повторов без изменения и Enter в поле веса без изменения;
  - «страница скрывается» и вариант «дважды»: подмена `document.visibilityState` на `hidden` и событие `visibilitychange`;
  - «я ввожу … повторы N, и страница сразу скрывается»: ввод без ухода из поля, затем скрытие;
  - счётчик запросов сохранения факта: `page.on('request')` по пути и методу сохранения сессии, начинается с действия «Когда»;
  - проверки «в течение 2 секунд сохранение факта не отправляется на сервер» и «сохранение факта с повторами N у подхода M отправляется на сервер один раз» (по телу запроса).

  Проверка: `npm run test:e2e -- tests/e2e/clients/workout-fact-autosave.feature` зелёный; без правки 1.1 первые два сценария падают.

## 2. Компактная строка подхода

- [x] 2.1 `Input`: проп `compact` → модификатор `Input_compact`. В `Input.scss` у `.Input-Control` горизонтальный отступ `--space-sm`, `appearance: textfield`, скрытые `::-webkit-inner-spin-button` и `::-webkit-outer-spin-button`. `WorkoutSession-SetInput` передаёт `compact` и модификатор `_field_reps` / `_field_weightKg` с колонкой 2 / 3 в своём `.scss`; у поля `aria-label` «Повторы, подход N» / «Вес, кг, подход N». Требование «Подходы текущего упражнения на экране телефона» (`workout/current-exercise`), сценарий «Вес целиком в поле на узком экране». Проверка: e2e 2.5; `npm run lint` (stylelint).
- [x] 2.2 `WorkoutSession-SetMark`: кнопка-значок с `aria-label` — полным названием действия:
  - `CheckIcon` / `primary` — «Отметить выполненным»;
  - `TrackNextIcon` / `ghost` — «Пропустить подход»;
  - `ResetIcon` / `ghost` — «Снять отметку».

  Свой `WorkoutSession-SetMark.scss`: 44 × 44 (`--tap-target`, в том числе `min-height`), `padding: 0`, модификатор `_action_done` → колонка 4, `_action_skip` и `_action_unmark` → колонка 5. Требование «Размер действий отметки во вкладке» (`workout/set-status`). Проверка: e2e 2.5.

- [x] 2.3 Двухстрочная редактируемая строка по design:
  - `SetList` задаёт `--set-row-columns: 1.5rem minmax(0, 1fr) minmax(0, 1fr) var(--tap-target) var(--tap-target) 32px`;
  - модификатор `SetRow_editable` — сетка по переменной, промежутки `--space-xs`;
  - порядок разметки `SetRow`: `SetLabel`, поле повторов, поле веса, `SetMark` (только у подхода с целью; рендерятся прямо в `SetRow`, вне `SetPlan`), `RemoveSet`, `SetPlan` (`SetTarget` и `SetState`). Фокус с клавиатуры идёт: поля → отметка → «×»;
  - `SetLabel` 1.5rem, `RemoveSet` — колонка 6;
  - `SetPlan` — `display: contents`, внутри только цель и состояние;
  - `SetTarget` — строка 2, колонки 2–3, `--font-size-xs`, `line-height: 1.4`, `nowrap`;
  - `SetState` — строка 2, колонки 4–6, `justify-self: start`, `line-height: 1.4`, отступ `0 --space-sm`;
  - `SetUnit` в редактируемой строке не рендерится; если он больше нигде не используется — удалить элемент;
  - новый элемент `WorkoutSession-SetHead` («Повторы», «Вес, кг», `--font-size-xs`) — первый ребёнок `SetList` у текущего упражнения;
  - строка только для чтения (`ExerciseCard`) без изменений.

  Требования «Цель и состояние подхода во вкладке» (`workout/set-status`), «Подходы текущего упражнения на экране телефона» (`workout/current-exercise`). Проверка: существующие `workout-set-status.feature`, `workout-current-exercise.feature` (в том числе «Узкий экран»), `workout-session-exercises.feature`, `workout-completion-summary.feature` зелёные без ослабления; высота — e2e 2.5.

- [x] 2.4 Компактный блок отдыха, только `WorkoutSession-Rest.scss`:
  - сетка `auto 1fr auto`, области `"label label status"` / `"clock actions actions"`;
  - `padding: --space-sm`, промежуток колонок `--space-sm`;
  - статус — `justify-self: end`, действия — `justify-content: flex-end` с переносом.

  Требование «Подходы текущего упражнения на экране телефона» (`workout/current-exercise`). Проверка: `tests/e2e/clients/workout-rest.feature` зелёный без изменений сценариев; высота в фазе отдыха — e2e 2.5.

- [x] 2.5 e2e:
  - новый `tests/e2e/clients/workout-sets-compact.feature`: в предыстории — план «ноги» «Присед 8×80.5, 10×82.5, 10×82.5, 10×82.5, 10×82.5; Жим 10×50»; сценарии «Пять подходов на экране телефона», «Пять подходов на экране телефона во время отдыха», «Вес целиком в поле на узком экране»;
  - в `tests/e2e/clients/workout-set-status.feature` — «Размер действий отметки на телефоне», «Размер снятия отметки на телефоне».

  Harness `WorkoutSession`:
  - «заголовок … и подходы 1–N … видны на экране и не закрыты нижней панелью»: `scrollY === 0`, верх заголовка ≥ 0, низ каждой строки ≤ верха `WorkoutSession-Actions`, кнопки отметки строк видимы; без прокрутки и раскрытия списка дня — `focusSetRow` не использовать;
  - «у подходов M–N видно действие …»;
  - размер кнопки отметки ≥ 44 × 44 по `boundingBox`;
  - «значение веса подхода N … видно в поле целиком»: `scrollWidth ≤ clientWidth`.

  Проверка: `npm run test:e2e -- tests/e2e/clients/workout-sets-compact.feature tests/e2e/clients/workout-set-status.feature` зелёный.

## 3. Нижняя панель и шапка

- [x] 3.1 `WorkoutSession-Actions.scss`: фон `--color-bg` без градиента, верхняя граница `--color-border`, отступы `--space-md --space-lg`. Требование «Непрозрачная нижняя панель» (`workout/current-exercise`). Проверка: e2e 3.3; существующий «Узкий экран» зелёный.
- [x] 3.2 `WorkoutSession-HeaderInfo`: `с <время>`; `WorkoutSession-StartedAt.scss`: `white-space: nowrap`. Разметку внутри `StartedAt` под проверку не подгонять: убрать из `HeaderInfo` обоснование «одним текстовым узлом», неразрывный пробел и `nowrap` остаются. Требование «Шапка вкладки тренировки» (`workout/current-exercise`). Проверка: e2e 3.3.
- [x] 3.3 e2e в `tests/e2e/clients/workout-sets-compact.feature`: сценарии «Длинное состояние сохранения над прокрученными подходами» и «Время старта без разрыва на телефоне». Harness `WorkoutSession`:
  - рамка `SaveStatus` внутри окна;
  - панель: `background-image: none`, альфа `background-color` = 1;
  - `expectStartedAtOnOneLine`: у всех прямоугольников `getClientRects()` `StartedAt` один `top` (допуск 1 px), текст `^с \d{2}:\d{2}$`.

  Проверка: `npm run test:e2e -- tests/e2e/clients/workout-sets-compact.feature` зелёный; без 3.1 и 3.2 эти сценарии падают.

## 4. Метка фазы на табе

- [x] 4.1 `ActiveWorkoutTabs-Phase`: `StopwatchIcon` (`aria-hidden`) и текст «Отдых» / «Пора» без `●`/`○`. `ActiveWorkoutTabs-Phase.scss`: плашка `--radius-pill`, фон `--color-surface`, текст `--color-text`, рамка 1px `--color-border-strong` (фон совпадает с полосой табов, без рамки плашка на неактивном табе не видна); `_phase_due` — рамка и тень 1px `--color-accent`; читается на активном табе без стилей таба. Требования «Вид метки фазы на табе», «Метка фазы отдыха на табе тренировки» (`workout/rest-timer`). Проверка: e2e 4.2.
- [x] 4.2 e2e `tests/e2e/clients/workout-rest.feature`: сценарий «Метка фазы отличается от признака идущей тренировки». Harness `ActiveWorkoutTabs`:
  - `expectPhase` — точный текст `^<фаза>$`;
  - точка: `::before` таба с `content`, отличным от `none`, и ненулевой шириной;
  - плашка (`expectPhaseBadge`): `svg` в метке, нет `●`/`○`, фон непрозрачен; граница видима — `border-top-width` > 0, `border-top-color` непрозрачен и отличается от `background-color` полосы табов `ActiveWorkoutTabs`.

  Проверка: `npm run test:e2e -- tests/e2e/clients/workout-rest.feature tests/e2e/clients/active-workout-tabs.feature` зелёный.

## 5. Итоговая проверка

- [x] 5.0 Harness `tests/_harness/blocks/AdminTrainers/AdminTrainersPasswordDialog.block.ts`, по ответу на вопрос о задаче 5.1:
  - `submit`: нажатие «Сбросить пароль» вместе с `waitForResponse` на `PUT` пароля тренера (`trainers.client.ts`, `getTrainerPasswordUrl`) с явным `timeout: 5000`, ответ успешный; образец — `ClientHubBlock.submitMutation`;
  - `expectRevealed`: `locator.waitFor({ state: 'visible', timeout: 5000 })` на текст пароля в диалоге, затем прежняя `expect(...).toBeVisible()`;
  - таймауты сверх 5 с не задавать, без явного `timeout` не оставлять (по умолчанию 30 с), пауз не добавлять; `admin.feature`, UI раздела, dev-БД и версию Playwright не менять.

  Проверка: на штатном dev-сервере 5173 с текущей dev-БД `admin.feature` прицельно зелёный 3 раза подряд; без правки «Временный пароль показывается один раз» падает.

- [x] 5.1 При запущенном `npm run dev` выполнить `npm run lint` (typecheck, eslint, stylelint), `npm test`, полные `npm run test:api` и `npm run test:e2e` одной командой. Все проходят; сценарии не меняют `first-admin@local` и `second-trainer@local`.
