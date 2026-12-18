# Задачи

## 1. Крестик в общем окне

- [x] 1.1 Элемент `src/blocks/Dialog/Close/Dialog-Close.tsx` и `Dialog-Close.scss` по design:
  - `Button color='ghost'`, `aria-label='Закрыть'`, текст «×», квадрат `var(--tap-target)`;
  - `position: absolute` в правом верхнем углу с отступом `--space-sm`.

  `Dialog` получает пропсы крестика объединением типов из design: `closable: true` требует `closeDisabled: boolean`. `Dialog` рендерит крестик после `children`, нажатие вызывает `onCancel`. Модификатор `Dialog_closable` задаёт `--dialog-title-inset-end`, а `Dialog-Title.scss` берёт его в `padding-inline-end` через `max(var(--space-xl), …)`. Требования `shell/dialog`: «Крестик закрывает окно без изменений», «Крестик недоступен, пока недоступно закрытие», «Крестик удобно нажать, и он не закрывает заголовок». Проверка: `npm run lint` зелёный. Временный `<Dialog closable onCancel={…}>` без `closeDisabled` даёт ошибку typecheck. Поведение проверяет 1.3.

- [x] 1.2 Истории `WithClose` (длинный заголовок, крестик доступен) и `WithCloseDisabled` в `src/blocks/Dialog/Dialog.stories.tsx`. Проверка: `npm run typecheck:storybook` и `npm run build-storybook` без ошибок, в `storybook-static/index.json` есть обе истории.
- [x] 1.3 Harness и первое окно:
  - `tests/_harness/blocks/Dialog/Dialog.block.ts` и `Dialog.steps.ts` с шагами из «Стратегии проверки» design: нажатие крестика, недоступность, размер (`.Dialog-Close` и «Закрыть» в `.ExerciseHistory-Header`), заголовок окна. Пересечение — по прямоугольникам строк `Range` по содержимому `.Dialog-Title`, не по боксу `h2`;
  - `ExerciseFormDialog` передаёт `closable` и `closeDisabled={submitting}`;
  - шаги `форма упражнения закрыта` и ввод названия в форме нового упражнения без отправки, если такого нет;
  - новый `tests/e2e/shell/dialog.feature` со сценарием «Крестик закрывает форму нового упражнения» на учётке сценария.

  Требование «Крестик закрывает окно без изменений». Проверка: `npm run lint` зелёный, `npm run test:e2e` с `dialog.feature` и `tests/e2e/exercises/*.feature` зелёный. Если у `ExerciseFormDialog` убрать `closable` и `closeDisabled`, новый сценарий красный.

- [x] 1.4 В истории `WithClose` (`src/blocks/Dialog/Dialog.stories.tsx`) заголовок заменить на «Переименовать тег «верх тела и плечевой пояс»», как в сценарии спеки «Длинный заголовок на ширине телефона». Задача техническая. Проверка: `npm run typecheck:storybook` и `npm run build-storybook` без ошибок, `grep -n "верх тела и плечевой пояс" src/blocks/Dialog/Dialog.stories.tsx` находит заголовок.

## 2. Окна карточки клиента и управления тегами

- [x] 2.1 Включить крестик в `ClientHub-StartDialog`, `ClientHub-ConflictDialog`, `ClientHub-DeleteDialog`, `ClientHub-EmptyStartDialog`, `ClientHub-ExerciseHistoryDialog` (`closeDisabled={false}`), `ClientHub-SplitTagDialog` и `SplitTagManager`. `closeDisabled` брать по таблице design. Требования «Крестик закрывает окно без изменений», «На внутреннем шаге крестик закрывает окно целиком», «Крестик недоступен, пока недоступно закрытие». Проверка: `npm run lint` зелёный. Поведение проверяют 2.2 и 2.3.
- [x] 2.2 Harness: `ClientHubBlock.conflictButton` и `expectConflictButtons` исключают `.Dialog-Close`. Шаг `окно показывает только кнопку «Закрыть»` заменить на `из кнопок действий окно показывает только «Закрыть»` в шагах и в `tests/e2e/clients/workout-start-conflict.feature`. Требование `workout/start-conflict` «Текущая тренировка завершена или отменена в другом месте». Проверка: `npm run test:e2e` с `workout-start-conflict.feature`, `client-hub.feature`, `split-tags.feature` и `exercise-history.feature` зелёный.
- [x] 2.3 Сценарии в `tests/e2e/shell/dialog.feature` и недостающие шаги из design: окно выбора истории закрыто, тег в блоке «Сплит», тренировка в процессе с тегом.
  - «Крестик закрывает окно истории упражнения на карточке клиента»;
  - «Крестик в форме переименования тега закрывает окно управления тегами»;
  - «Крестик в подтверждении отмены текущей тренировки закрывает окно»;
  - «Длинный заголовок на ширине телефона».

  Требования «Крестик закрывает окно без изменений», «На внутреннем шаге крестик закрывает окно целиком», «Крестик удобно нажать, и он не закрывает заголовок». Проверка: `npm run test:e2e` с `dialog.feature` зелёный. Сценарий длинного заголовка красный, если временно убрать `--dialog-title-inset-end` из `Dialog_closable`. Если он остаётся зелёным, подобрать тег по design.

## 3. Окна тренировки

- [x] 3.1 Включить крестик в `WorkoutSession-CancelDialog`, `WorkoutSession-CompleteDialog` и `WorkoutSession-ExercisePicker`, `closeDisabled` по таблице design. Кнопка шапки `ExerciseHistory-Header` — квадрат `var(--tap-target)` вместо 40 px, текст и поведение не меняются. `WorkoutSessionBlock.pickerButton` исключает `.Dialog-Close`. Требования «Крестик закрывает окно без изменений», «Крестик недоступен, пока недоступно закрытие», «Крестик удобно нажать, и он не закрывает заголовок». Проверка: `npm run lint` зелёный. `npm run test:e2e` с `workout-exercise-picker.feature`, `workout-cancellation.feature`, `workout-completion-summary.feature` и `exercise-history.feature` зелёный.
- [x] 3.2 Сценарии в `tests/e2e/shell/dialog.feature`:
  - «Крестик закрывает окно выбора упражнения в тренировке»;
  - «Крестик недоступен во время создания упражнения из окна выбора»;
  - «Крестик окна истории во вкладке тренировки».

  Требования «Крестик закрывает окно без изменений», «Крестик недоступен, пока недоступно закрытие», «Крестик удобно нажать, и он не закрывает заголовок». Проверка: `npm run test:e2e` с `dialog.feature` зелёный. Сценарий окна истории красный, если у `ExerciseHistory-Header` вернуть 40 px.

## 4. Окна администратора, упражнений и планов

- [x] 4.1 Включить крестик в `AdminTrainers-PasswordDialog`, `AdminTrainers-StatusDialog`, `Exercises-ArchiveDialog` и в окне удаления плана в `PlannedWorkoutList`, `closeDisabled` по таблице design. `AdminTrainersPasswordDialog.block.ts` ищет «Закрыть» без `.Dialog-Close`. Требования «Крестик закрывает окно без изменений» и «Крестик недоступен, пока недоступно закрытие». Проверка: `npm run lint` зелёный. `npm run test:e2e` с `admin.feature`, `exercise-archive.feature` и `planned-workouts.feature` зелёный. `grep -rln "closable" src/blocks` находит файл каждого окна со значением «да» в таблице design.

## 5. Форма клиента

- [x] 5.1 Перевести `ClientCreateForm` на `Dialog` по design:
  - корень `Dialog` с `ariaLabel` равным заголовку, `className={cnClientCreateForm()}`, `closable`, `closeDisabled={submitting}`;
  - `onCancel` ничего не делает при `submitting`;
  - заголовок через `DialogTitle`, без `aria-labelledby` и `ClientCreateForm-Title`;
  - из `ClientCreateForm.scss` убрать то, что даёт `Dialog`, ширину 24rem оставить, верхний отступ карточки уменьшить.

  Требования «Крестик закрывает окно без изменений» и «Крестик недоступен, пока недоступно закрытие». Проверка: `npm run lint` зелёный. `npm run test:e2e` с `clients.feature`, `client-list.feature` и `client-hub.feature` зелёный.

- [x] 5.2 Шаги `форма клиента закрыта`, ввод имени в форме нового клиента без отправки (если такого нет) и `ответ на создание клиента задерживается` (`page.route` на `POST /api/clients` без ответа до конца сценария). Сценарии в `tests/e2e/shell/dialog.feature`: «Крестик закрывает форму нового клиента» и «Крестик недоступен во время сохранения клиента». Требования «Крестик закрывает окно без изменений» и «Крестик недоступен, пока недоступно закрытие». Проверка: `npm run test:e2e` с `dialog.feature` зелёный. С `closeDisabled={false}` вместо `{submitting}` сценарий недоступности красный.

## 6. Итоговая проверка

- [x] 6.1 Скриншоты на ширине 390 px: форма нового упражнения, форма нового клиента, окно выбора упражнения в тренировке, во всех трёх виден крестик. Снимать одноразовым скриптом Playwright из scratchpad при запущенном `npm run dev`, на учётке сценария, и убрать её за собой (`npm run test:cleanup`). Скрипт в репозиторий не коммитится. Файлы — `openspec/changes/dialog-close-button/report/exercise-form.png`, `client-form.png`, `exercise-picker.png`. Проверка: все три файла есть, на каждом крестик в правом верхнем углу и он не перекрывает заголовок.
- [x] 6.2 Полный прогон: `npm run lint`, `npm test`, `npm run test:api`, `npm run test:e2e` целиком (~11 минут). Проверка: все четыре команды зелёные.
