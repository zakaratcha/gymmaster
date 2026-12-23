import { expect } from '@playwright/test';
import type { Locator, Page as PlaywrightPage, Route } from 'playwright';

import type { SetValue, SetValueInput } from '../../../../src/services/setValues/setValues.models';
import { Block } from '../../classes/Block';
import { expectFullyVisible } from '../../utils/expectFullyVisible';
import {
  expectButtonsBesideFirstRow,
  expectButtonUnderNumber,
  expectClampedLabel,
  expectFieldGaps,
  expectFieldRows,
  expectFieldValid,
  expectLabelPlaces,
  expectLabelsAboveFields,
  expectLabelsCentered,
  expectNumberBesideFirstLine,
  expectValuesCentered,
  expectWholeLabels,
  expectWholeTexts
} from '../../utils/setLayout';
import { findSetField, pressSetButtonFromKeyboard, pressStepKey, readSetFields } from '../../utils/setValues';
import { ExercisePickerBlock } from '../ExercisePicker/ExercisePicker.block';

const COMPLETE_PATH = /\/api\/clients\/[^/]+\/workout-sessions\/[^/]+\/complete$/;
const SESSION_PATH = /\/api\/clients\/[^/]+\/workout-sessions\/[^/]+$/;
const PHRASE_PREFIX = 'Это как ';
const DAY_ITEM_PREFIX = /^\d+\.\s*/;
const COPY_SET = /^Скопировать подход /;
const REMOVE_SET = /^Удалить подход /;
/** Доступное имя кнопки дополнено названием упражнения. */
const GO_TO_EXERCISE = /^Перейти к упражнению /;

/** Текущая карточка лежит прямо в обёртке смены, уезжающая — глубже, в своём элементе. */
const CURRENT_EXERCISE = '.WorkoutSession-ExerciseSwitch > .WorkoutSession-CurrentExercise';

/** Подпись упражнения в списке дня: «2. Жим». */
function dayNamePattern(exerciseName: string): RegExp {
  const escaped = exerciseName.replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`);
  return new RegExp(String.raw`^\d+\. ${escaped}$`);
}

export type SetMarkAction = 'Отметить выполненным' | 'Пропустить подход' | 'Снять отметку';

export type SaveStatusAction = 'Повторить' | 'Перезагрузить тренировку' | 'Закрыть вкладку' | 'Войти снова';

export type CompleteDialogAction =
  | 'Отмена'
  | 'Завершить и сохранить'
  | 'Удалить неотмеченные и завершить'
  | 'Оставить и завершить';

/** Действия, которые завершают тренировку, ничего не убирая: в окне завершения всегда ровно одно из них. */
const COMPLETE_KEEPING_EXERCISES = /^(?:Завершить и сохранить|Оставить и завершить)$/;

/** Карточка при смене упражнения: номер нужен, когда названия карточек совпадают. */
export type SwitchCard = { readonly name: string; readonly position?: string };

/** left — прежняя карточка уезжает влево, новая приходит справа; right — наоборот. */
export type SwitchDirection = 'left' | 'right';

/** Перехват сохранений факта страницы: шаги создают блок заново, состояние живёт между шагами. */
type SaveRouteControl = {
  held?: Route;
  holding: boolean;
  aborted: number;
  abortHandler?(route: Route): Promise<void>;
};

const saveRouteControls = new WeakMap<PlaywrightPage, SaveRouteControl>();

function getSaveRouteControl(page: PlaywrightPage): SaveRouteControl {
  const control = saveRouteControls.get(page) ?? { holding: false, aborted: 0 };
  saveRouteControls.set(page, control);
  return control;
}

function workoutSessionPath(page: PlaywrightPage): { readonly origin: string; readonly sessionPath: string } {
  const url = new URL(page.url());
  const match = /^\/workouts\/(?<clientId>[^/]+)\/(?<sessionId>[^/]+)$/.exec(url.pathname);
  const clientId = match?.groups?.clientId;
  const sessionId = match?.groups?.sessionId;
  if (clientId === undefined || sessionId === undefined) {
    throw new Error('Страница не является экраном тренировки');
  }

  return { origin: url.origin, sessionPath: `/api/clients/${clientId}/workout-sessions/${sessionId}` };
}

type SavePayload = {
  readonly exercises: readonly { readonly sets: readonly { readonly values: readonly SetValueInput[] }[] }[];
};

/** Тела сохранений факта, отправленных страницей с начала наблюдения. */
const saveRequestLogs = new WeakMap<PlaywrightPage, SavePayload[]>();

type SessionSetBody = {
  readonly id: string;
  readonly values: readonly SetValue[];
  readonly status: string;
};

type SessionBody = {
  readonly workoutSession: {
    readonly exercises: readonly {
      readonly exerciseId: string;
      readonly exerciseName: string;
      readonly sets: readonly SessionSetBody[];
    }[];
  };
};

export class WorkoutSessionBlock extends Block {
  readonly selectors = {
    root: '.WorkoutSession',
    form: '.WorkoutSession-Form',
    errorBlock: '.WorkoutSession-ErrorBlock',
    error: '.WorkoutSession-Error',
    status: '.WorkoutSession-Status',
    saveStatus: '.WorkoutSession-SaveStatus',
    exerciseCard: '.WorkoutSession-ExerciseCard',
    exerciseTitle: '.WorkoutSession-ExerciseCard .WorkoutSession-ExerciseHeader strong',
    exerciseSwitch: '.WorkoutSession-ExerciseSwitch',
    leavingExercise: '.WorkoutSession-LeavingExercise',
    // Карточка упражнения: во время анимации смены их две, текущая и уезжающая.
    card: '.WorkoutSession-CurrentExercise',
    currentExercise: CURRENT_EXERCISE,
    currentName: `${CURRENT_EXERCISE} h2`,
    position: `${CURRENT_EXERCISE} .WorkoutSession-Position`,
    planContext: `${CURRENT_EXERCISE} .WorkoutSession-PlanContext`,
    exerciseNav: '.WorkoutSession-ExerciseNav',
    lastHint: '.WorkoutSession-LastHint',
    dayList: '.WorkoutSession-DayList',
    dayItem: '.WorkoutSession-DayItem',
    dayName: '.WorkoutSession-DayName',
    dayToggle: '.WorkoutSession-DayToggle',
    dayProgress: '.WorkoutSession-DayProgress',
    dayDetails: '.WorkoutSession-DayDetails',
    daySet: '.WorkoutSession-DaySet',
    menu: '.WorkoutSession-Menu',
    headerInfo: '.WorkoutSession-HeaderInfo',
    empty: '.WorkoutSession-Empty',
    scrollContainer: '.AppLayout-Content',
    setRow: '.WorkoutSession-SetRow',
    setHead: '.WorkoutSession-SetHead',
    fieldLabel: '.SetValueField-Label',
    setTarget: '.WorkoutSession-SetTarget',
    setState: '.WorkoutSession-SetState',
    notice: '.WorkoutSession-Notice',
    setValue: '.WorkoutSession-SetValue',
    setLabel: '.WorkoutSession-SetLabel',
    completedSet: '.WorkoutSession-CompletedSet',
    complete: '.WorkoutSession-Complete',
    completeDialog: '.WorkoutSession-CompleteDialog',
    cancel: '.WorkoutSession-Cancel',
    cancelDialog: '.WorkoutSession-CancelDialog',
    previous: '.WorkoutSession-Previous',
    client: '.WorkoutSession-Client',
    split: '.WorkoutSession-Split',
    setMark: '.WorkoutSession-SetMark',
    actions: '.WorkoutSession-Actions',
    startedAt: '.WorkoutSession-StartedAt'
  } as const;

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  get form(): Locator {
    return this.findBySelector('form');
  }

  get formError(): Locator {
    return this.form.locator(this.getSelector('error'));
  }

  get completeDialog(): Locator {
    return this.findBySelector('completeDialog');
  }

  async waitForReady(): Promise<void> {
    await this.waitForVisible();
    await this.page
      .locator('.WorkoutSession-Form, .WorkoutSession-ErrorBlock, .WorkoutComparison')
      .first()
      .waitFor({ state: 'visible' });
  }

  async expectSplitTag(splitTag: string): Promise<void> {
    await expect(this.findBySelector('split')).toHaveText(splitTag);
  }

  private get currentExercise(): Locator {
    return this.findBySelector('currentExercise');
  }

  private get leavingExercise(): Locator {
    return this.findBySelector('leavingExercise');
  }

  /** Обе карточки смены стоят на середине пути. Работает при остановленных анимациях. */
  async moveSwitchToMiddle(): Promise<void> {
    await expect(this.leavingExercise).toHaveCount(1);
    for (const card of [this.leavingExercise, this.currentExercise]) {
      const moved = await card.evaluate(element => {
        const animations = element.getAnimations();
        for (const animation of animations) {
          animation.currentTime = Number(animation.effect?.getTiming().duration) / 2;
        }
        return animations.length;
      });
      expect(moved).toBe(1);
    }
  }

  async expectSwitchFinished(): Promise<void> {
    await expect(this.leavingExercise).toHaveCount(0);
  }

  async expectSwitchDuration(milliseconds: number): Promise<void> {
    for (const card of [this.leavingExercise, this.currentExercise]) {
      const durations = await card.evaluate(element =>
        element.getAnimations().map(animation => animation.effect?.getTiming().duration)
      );
      expect(durations).toEqual([milliseconds]);
    }
  }

  /** Сдвиг карточки от места, на котором она стоит без анимации. */
  private async switchOffset(card: Locator): Promise<number> {
    const rest = await this.findBySelector('exerciseSwitch').evaluate(element => {
      const padding = element.ownerDocument.defaultView?.getComputedStyle(element).paddingLeft ?? '';
      return element.getBoundingClientRect().left + Number.parseFloat(padding);
    });
    const left = await card.evaluate(element => element.getBoundingClientRect().left);
    return left - rest;
  }

  async expectSwitch(leaving: SwitchCard, current: SwitchCard, direction: SwitchDirection): Promise<void> {
    await expect(this.leavingExercise.locator('h2')).toHaveText(leaving.name);
    if (leaving.position !== undefined) {
      await expect(this.leavingExercise.locator('.WorkoutSession-Position')).toHaveText(leaving.position);
    }
    await this.expectCurrentExercise(current.name, current.position);

    const leavingOffset = await this.switchOffset(this.leavingExercise);
    const currentOffset = await this.switchOffset(this.currentExercise);
    if (direction === 'left') {
      expect(leavingOffset).toBeLessThan(0);
      expect(currentOffset).toBeGreaterThan(0);
    } else {
      expect(leavingOffset).toBeGreaterThan(0);
      expect(currentOffset).toBeLessThan(0);
    }
  }

  async expectLeavingSetState(setPosition: number, state: string): Promise<void> {
    const row = this.leavingExercise.locator(this.getSelector('setRow')).nth(setPosition);
    await expect(row.locator(this.getSelector('setState'))).toHaveText(state);
  }

  /** Нажатие мышью по координатам: обычный `click()` ждёт доступности и недоступный элемент не нажимает. */
  async pressLeavingSetDone(): Promise<void> {
    const button = this.leavingExercise
      .getByRole('button', { name: 'Отметить выполненным', exact: true, includeHidden: true })
      .first();
    await expect(button).toBeInViewport({ ratio: 1 });
    const box = await button.boundingBox();
    if (box === null) {
      throw new Error('Кнопки «Отметить выполненным» нет на уезжающей карточке');
    }

    await this.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  }

  async expectOnlyCard(exerciseName: string): Promise<void> {
    await this.expectCurrentExercise(exerciseName);
    await expect(this.findBySelector('card')).toHaveCount(1);
  }

  /** При остановленных анимациях начавшаяся смена осталась бы в разметке. */
  async expectNoSwitch(): Promise<void> {
    await expect(this.form).toBeVisible();
    await expect(this.leavingExercise).toHaveCount(0);
    const animated = await this.findBySelector('card').evaluateAll(cards =>
      cards.some(card => card.getAnimations().length > 0)
    );
    expect(animated).toBe(false);
  }

  private get picker(): ExercisePickerBlock {
    return new ExercisePickerBlock(this.page);
  }

  private async inProgress(): Promise<boolean> {
    await this.waitForReady();
    return (await this.findBySelector('form').count()) > 0;
  }

  private async dayItemNames(): Promise<string[]> {
    const contents = await this.findBySelector('dayName').allTextContents();
    return contents.map(title => title.replace(DAY_ITEM_PREFIX, '').trim());
  }

  private async dayItemPosition(exerciseName: string): Promise<number> {
    const names = await this.dayItemNames();
    const position = names.indexOf(exerciseName);
    if (position === -1) {
      throw new Error(`Нет упражнения "${exerciseName}" в списке упражнений дня`);
    }

    return position;
  }

  private async dayItemName(exercisePosition: number): Promise<string> {
    const names = await this.dayItemNames();
    const exerciseName = names[exercisePosition];
    if (exerciseName === undefined) {
      throw new Error(`Нет упражнения в позиции ${exercisePosition + 1}`);
    }

    return exerciseName;
  }

  private async expandDayList(): Promise<void> {
    const dayList = this.findBySelector('dayList');
    await expect(dayList).toBeVisible();
    if (!(await dayList.evaluate(element => element instanceof HTMLDetailsElement && element.open))) {
      await dayList.locator('summary').click();
    }
    await expect(this.findBySelector('dayItem').first()).toBeVisible();
  }

  // Подходы видны только у текущего упражнения: сначала делаем нужное текущим и проверяем, что это оно.
  async focusExercise(exercisePosition: number): Promise<void> {
    await expect(this.currentExercise).toBeVisible();
    const names = await this.dayItemNames();
    const exerciseName = await this.dayItemName(exercisePosition);
    const expectedPosition = `${exercisePosition + 1} из ${names.length}`;
    if ((await this.findBySelector('position').textContent()) !== expectedPosition) {
      await this.goToDayItem(exercisePosition);
    }

    await this.expectCurrentExercise(exerciseName, expectedPosition);
  }

  async fillSet(exercisePosition: number, setPosition: number, reps: string, weightKg: string): Promise<void> {
    await this.focusExercise(exercisePosition);
    await this.setInput(setPosition, 'Повторы').fill(reps);
    await this.setInput(setPosition, 'Вес').fill(weightKg);
  }

  async addSet(exercisePosition: number): Promise<void> {
    await this.focusExercise(exercisePosition);
    await this.currentExercise
      .getByRole('button', { name: `Добавить подход в упражнение ${exercisePosition + 1}`, exact: true })
      .click();
  }

  async removeSet(exercisePosition: number, setPosition: number): Promise<void> {
    await this.focusExercise(exercisePosition);
    await this.currentExercise
      .getByRole('button', {
        name: `Удалить подход ${setPosition + 1} у упражнения ${exercisePosition + 1}`,
        exact: true
      })
      .click();
  }

  /** Строка подхода и её кнопка копирования; упражнение становится текущим. */
  private async findCopySet(
    exerciseName: string,
    setPosition: number
  ): Promise<{ readonly row: Locator; readonly button: Locator }> {
    const exerciseNumber = (await this.dayItemPosition(exerciseName)) + 1;
    const row = await this.focusSetRow(exerciseName, setPosition);
    const name = `Скопировать подход ${setPosition + 1} у упражнения ${exerciseNumber}`;
    return { row, button: row.getByRole('button', { name, exact: true }) };
  }

  async copySet(exerciseName: string, setPosition: number): Promise<void> {
    const { button } = await this.findCopySet(exerciseName, setPosition);
    await button.click();
  }

  async copySetFromKeyboard(exerciseName: string, setPosition: number): Promise<void> {
    const { row, button } = await this.findCopySet(exerciseName, setPosition);
    await pressSetButtonFromKeyboard(row, button);
  }

  async addExercise(exerciseName: string): Promise<void> {
    await expect(this.form).toBeVisible();
    const before = await this.findBySelector('dayItem').count();
    await this.openAnyPicker();
    await this.pickCatalogExercise(exerciseName);
    await expect(this.findBySelector('dayItem')).toHaveCount(before + 1);
  }

  async removeExercise(exercisePosition: number): Promise<void> {
    const before = await this.findBySelector('dayItem').count();
    const exerciseName = await this.dayItemName(exercisePosition);
    await this.expandDayList();
    await this.findBySelector('dayItem')
      .nth(exercisePosition)
      .getByRole('button', { name: `Удалить упражнение ${exerciseName}`, exact: true })
      .click();
    await expect(this.findBySelector('dayItem')).toHaveCount(before - 1);
  }

  async moveExercise(exercisePosition: number, direction: 'up' | 'down'): Promise<void> {
    const exerciseName = await this.dayItemName(exercisePosition);
    const directionLabel = direction === 'up' ? 'вверх' : 'вниз';
    await this.expandDayList();
    await this.findBySelector('dayItem')
      .nth(exercisePosition)
      .getByRole('button', { name: `Переместить упражнение ${exerciseName} ${directionLabel}`, exact: true })
      .click();
  }

  /** Раскрывает строку, если она свёрнута, и нажимает в ней «Перейти к упражнению». Строка остаётся раскрытой. */
  private async goToDayItem(exercisePosition: number): Promise<void> {
    await this.expandDayList();
    const item = this.findBySelector('dayItem').nth(exercisePosition);
    const toggle = item.locator(this.getSelector('dayToggle'));
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
      await toggle.click();
    }
    await item.getByRole('button', { name: GO_TO_EXERCISE }).click();
  }

  async goToFromDayList(exerciseName: string): Promise<void> {
    await this.goToDayItem(await this.dayItemPosition(exerciseName));
    await this.expectCurrentExercise(exerciseName);
  }

  /** Строка списка по названию: номер позиции в нём меняется вместе с порядком. */
  private dayItemByName(exerciseName: string): Locator {
    const name = this.page.locator(this.getSelector('dayName')).getByText(dayNamePattern(exerciseName));
    return this.findBySelector('dayItem').filter({ has: name });
  }

  private dayDetails(exerciseName: string): Locator {
    return this.dayItemByName(exerciseName).locator(this.getSelector('dayDetails'));
  }

  /** Одно нажатие: раскрытую строку оно сворачивает. */
  async clickDayItem(exerciseName: string): Promise<void> {
    await this.dayItemByName(exerciseName).locator(this.getSelector('dayToggle')).click();
  }

  async clickGoTo(exerciseName: string): Promise<void> {
    await this.dayDetails(exerciseName).getByRole('button', { name: GO_TO_EXERCISE }).click();
  }

  async collapseDayList(): Promise<void> {
    await this.expectDayListOpen(true);
    await this.findBySelector('dayList').locator('summary').click();
    await this.expectDayListOpen(false);
  }

  async expectDayListOpen(open: boolean): Promise<void> {
    await expect(this.findBySelector('dayList')).toHaveJSProperty('open', open);
    await expect(this.findBySelector('dayItem').first()).toBeVisible({ visible: open });
  }

  async expectDayList(title: string, items: readonly string[]): Promise<void> {
    await this.expectDayListOpen(true);
    await expect(this.findBySelector('dayList').locator('summary')).toHaveText(title);
    await expect(this.findBySelector('dayName')).toHaveText([...items]);
  }

  async expectCurrentInDayList(exerciseName: string): Promise<void> {
    const current = this.findBySelector('dayList').locator(`${this.getSelector('dayToggle')}[aria-current="true"]`);
    await expect(current.locator(this.getSelector('dayName'))).toHaveText(dayNamePattern(exerciseName));
  }

  async expectDayProgress(exerciseName: string, text: string): Promise<void> {
    await expect(this.dayItemByName(exerciseName).locator(this.getSelector('dayProgress'))).toHaveText(text);
  }

  async expectDaySetsVisible(exerciseName: string): Promise<void> {
    await expect(this.dayDetails(exerciseName).locator(this.getSelector('daySet')).first()).toBeVisible();
  }

  async expectDaySetsHidden(exerciseName: string): Promise<void> {
    const item = this.dayItemByName(exerciseName);
    await expect(item).toBeVisible();
    await expect(item.locator(this.getSelector('daySet'))).toHaveCount(0);
  }

  /** Подходы раскрытой строки целиком: номер, текст, состояние. */
  async expectDaySets(exerciseName: string, sets: readonly (readonly string[])[]): Promise<void> {
    const rows = this.dayDetails(exerciseName).locator(this.getSelector('daySet'));
    await expect(rows).toHaveCount(sets.length);
    for (const [position, cells] of sets.entries()) {
      await expect(rows.nth(position)).toBeVisible();
      await expect(rows.nth(position).locator('> span')).toHaveText([...cells]);
    }
  }

  async expectDayDetailsText(exerciseName: string, text: string): Promise<void> {
    await expect(this.dayDetails(exerciseName).getByText(text, { exact: true })).toBeVisible();
  }

  async expectDayDetailsReadonly(exerciseName: string): Promise<void> {
    const details = this.dayDetails(exerciseName);
    await expect(details).toBeVisible();
    await expect(details.locator('input, select, textarea')).toHaveCount(0);
    await expect(details.locator('button').filter({ hasNotText: 'Перейти к упражнению' })).toHaveCount(0);
  }

  async expectNoGoTo(exerciseName: string): Promise<void> {
    const details = this.dayDetails(exerciseName);
    await expect(details).toBeVisible();
    await expect(details.getByRole('button', { name: GO_TO_EXERCISE })).toHaveCount(0);
  }

  async expectCurrentNameInViewport(exerciseName: string): Promise<void> {
    await this.expectCurrentExercise(exerciseName);
    await expect(this.findBySelector('currentName')).toBeInViewport({ ratio: 1 });
  }

  async moveInDayList(exerciseName: string, direction: 'up' | 'down'): Promise<void> {
    await this.moveExercise(await this.dayItemPosition(exerciseName), direction);
  }

  async removeInDayList(exerciseName: string): Promise<void> {
    await this.removeExercise(await this.dayItemPosition(exerciseName));
  }

  async exerciseNames(): Promise<string[]> {
    if (await this.inProgress()) {
      return await this.dayItemNames();
    }

    const contents = await this.findBySelector('exerciseTitle').allTextContents();
    return contents.map(title => title.replace(DAY_ITEM_PREFIX, '').trim());
  }

  async expectExerciseOrder(names: readonly string[]): Promise<void> {
    const items = (await this.inProgress()) ? this.findBySelector('dayItem') : this.findBySelector('exerciseCard');
    await expect(items).toHaveCount(names.length);
    await expect.poll(() => this.exerciseNames()).toEqual([...names]);
  }

  async expectCurrentExercise(exerciseName: string, position?: string): Promise<void> {
    await expect(this.findBySelector('currentName')).toHaveText(exerciseName);
    if (position !== undefined) {
      await expect(this.findBySelector('position')).toHaveText(position);
    }
  }

  async expectOnlyCurrentSets(exerciseName: string): Promise<void> {
    await this.expectCurrentExercise(exerciseName);
    const rowsInMain = this.currentExercise.locator(this.getSelector('setRow'));
    await expect(rowsInMain.first()).toBeVisible();
    await expect(this.findBySelector('setRow')).toHaveCount(await rowsInMain.count());

    const positionText = (await this.findBySelector('position').textContent()) ?? '';
    const exerciseNumber = /^(?<number>\d+) из \d+$/.exec(positionText)?.groups?.number;
    if (exerciseNumber === undefined) {
      throw new Error(`Некорректный номер текущего упражнения "${positionText}"`);
    }

    const removeLabels = await this.currentExercise
      .getByRole('button', { name: /^Удалить подход \d+ у упражнения \d+$/ })
      .evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label') ?? ''));
    expect(removeLabels.length).toBeGreaterThan(0);
    for (const label of removeLabels) {
      expect(label).toMatch(new RegExp(`у упражнения ${exerciseNumber}$`));
    }
  }

  async expectPlanLabel(label: string): Promise<void> {
    await expect(this.findBySelector('planContext').locator('strong')).toHaveText(label);
  }

  async expectPlanText(text: string): Promise<void> {
    await expect(this.findBySelector('planContext').locator('span')).toHaveText(text);
  }

  async expectNoPlanText(): Promise<void> {
    await expect(this.findBySelector('planContext')).toBeVisible();
    await expect(this.findBySelector('planContext').locator('span')).toHaveCount(0);
  }

  private get nextButton(): Locator {
    return this.page.getByRole('button', { name: 'Следующее упражнение', exact: true });
  }

  async clickNext(): Promise<void> {
    const before = await this.findBySelector('position').textContent();
    await this.nextButton.click();
    await expect(this.findBySelector('position')).not.toHaveText(before ?? '');
  }

  async expectNextDisabled(): Promise<void> {
    await expect(this.nextButton).toBeDisabled();
  }

  async expectLastHint(): Promise<void> {
    await expect(this.findBySelector('lastHint')).toHaveText('Это последнее упражнение');
  }

  async expectNoNextButton(): Promise<void> {
    await expect(this.form).toBeVisible();
    await expect(this.nextButton).toHaveCount(0);
  }

  async openPicker(): Promise<void> {
    await this.findBySelector('exerciseNav').getByRole('button', { name: 'Другое упражнение ▼', exact: true }).click();
    await this.picker.expectOpen();
  }

  async openFirstExercisePicker(): Promise<void> {
    await this.form
      .locator(this.getSelector('empty'))
      .getByRole('button', { name: 'Добавить упражнение', exact: true })
      .click();
    await this.picker.expectOpen();
  }

  /** Открывает окно выбора действием, которое есть на вкладке: у пустой тренировки оно своё. */
  async openAnyPicker(): Promise<void> {
    await expect(this.form).toBeVisible();
    await ((await this.form.locator(this.getSelector('empty')).count()) > 0
      ? this.openFirstExercisePicker()
      : this.openPicker());
  }

  async pickSessionExercise(exerciseName: string): Promise<void> {
    await this.picker.clickAddedExercise(await this.dayItemPosition(exerciseName), exerciseName);
    await this.picker.expectClosed();
    await this.expectCurrentExercise(exerciseName);
  }

  async pickCatalogExercise(exerciseName: string): Promise<void> {
    await this.picker.clickCatalogExercise(exerciseName);
    await this.picker.expectClosed();
    await this.expectCurrentExercise(exerciseName);
  }

  async expectSessionSectionContains(exerciseName: string): Promise<void> {
    await this.picker.expectAddedExercise(await this.dayItemPosition(exerciseName), exerciseName);
  }

  async expectSingleEmptySet(): Promise<void> {
    const rows = this.currentExercise.locator(this.getSelector('setRow'));
    await expect(rows).toHaveCount(1);
    expect(await readSetFields(rows)).toBe('Вес —, Повторы —');
  }

  async expectEmptyWorkout(): Promise<void> {
    const empty = this.form.locator(this.getSelector('empty'));
    await expect(empty).toContainText('В тренировке пока нет упражнений');
    await expect(empty.getByRole('button', { name: 'Добавить упражнение', exact: true })).toBeVisible();
    await expect(this.currentExercise).toHaveCount(0);
  }

  async expectNoDayList(): Promise<void> {
    await expect(this.findBySelector('dayList')).toHaveCount(0);
  }

  async expectHeader(clientName: string, splitTag: string): Promise<void> {
    const header = this.findBySelector('headerInfo');
    await expect(header.locator(this.getSelector('client'))).toHaveText(clientName);
    await expect(header.locator(this.getSelector('split'))).toHaveText(splitTag);
  }

  private get menuButton(): Locator {
    return this.findBySelector('menu').getByRole('button', { name: 'Действия тренировки', exact: true });
  }

  async expectHeaderMenu(): Promise<void> {
    await expect(this.page.locator('.WorkoutSession-Header').locator(this.getSelector('menu'))).toBeVisible();
    await expect(this.menuButton).toHaveText('···');
    await expect(this.menuButton).toHaveAttribute('aria-haspopup', 'menu');
  }

  async addSetsToCurrent(count: number): Promise<void> {
    const rows = this.currentExercise.locator(this.getSelector('setRow'));
    const before = await rows.count();
    const addButton = this.currentExercise.getByRole('button', { name: /^Добавить подход в упражнение \d+$/ });
    for (let added = 1; added <= count; added += 1) {
      await addButton.click();
      await expect(rows).toHaveCount(before + added);
    }
  }

  async scrollToDayListEnd(): Promise<void> {
    const lastItem = this.findBySelector('dayItem').last();
    await expect(lastItem).toBeVisible();
    await lastItem.evaluate(element => {
      element.scrollIntoView({ block: 'end' });
    });
  }

  private async scrollMetrics(): Promise<{
    scrollHeight: number;
    clientHeight: number;
    scrollWidth: number;
    clientWidth: number;
  }> {
    return await this.findBySelector('scrollContainer').evaluate(element => ({
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth
    }));
  }

  async expectTallerThanScreen(): Promise<void> {
    const metrics = await this.scrollMetrics();
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
  }

  async expectNoHorizontalScroll(): Promise<void> {
    const metrics = await this.scrollMetrics();
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
  }

  async expectCompleteInViewport(): Promise<void> {
    await expect(this.findBySelector('complete')).toBeInViewport();
  }

  async failNextSave(status: number): Promise<void> {
    await this.page.route(/\/api\/clients\/[^/]+\/workout-sessions\/[^/]+$/, async route => {
      if (route.request().method() !== 'PATCH') {
        await route.continue();
        return;
      }

      await route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Временная ошибка сервера' })
      });
    });
  }

  async expectSetInputs(exercisePosition: number, setPosition: number, reps: string, weightKg: string): Promise<void> {
    await this.focusExercise(exercisePosition);
    await expect(this.setInput(setPosition, 'Повторы')).toHaveValue(reps);
    await expect(this.setInput(setPosition, 'Вес')).toHaveValue(weightKg);
  }

  async completeAndWaitForResult(): Promise<void> {
    const patchResponse = this.page.waitForResponse(response => {
      const url = new URL(response.url());
      return (
        response.request().method() === 'PATCH' && /\/api\/clients\/[^/]+\/workout-sessions\/[^/]+$/.test(url.pathname)
      );
    });
    const completeResponse = this.page.waitForResponse(response => {
      const url = new URL(response.url());
      return response.request().method() === 'POST' && COMPLETE_PATH.test(url.pathname);
    });

    await this.openCompleteDialog();
    const [savedResponse, completedResponse] = await Promise.all([
      patchResponse,
      completeResponse,
      this.completeKeepingExercisesButton.click()
    ]);
    expect(savedResponse.status()).toBe(200);
    expect(completedResponse.status()).toBe(200);
    await expect(this.page).not.toHaveURL(/\/workouts\/[^/]+\/[^/]+$/);
  }

  private completeDialogButton(name: CompleteDialogAction): Locator {
    return this.findBySelector('completeDialog').getByRole('button', { name, exact: true });
  }

  private get completeKeepingExercisesButton(): Locator {
    return this.findBySelector('completeDialog').getByRole('button', { name: COMPLETE_KEEPING_EXERCISES });
  }

  /** Кнопки действий окна завершения, без крестика в шапке. */
  private get completeDialogActions(): Locator {
    return this.findBySelector('completeDialog').locator('.Dialog-Actions').getByRole('button');
  }

  private summaryValue(label: string): Locator {
    return this.findBySelector('completeDialog')
      .locator('.WorkoutSession-MetaRow')
      .filter({ has: this.page.getByText(label, { exact: true }) })
      .locator('span')
      .nth(1);
  }

  private summaryPhrase(): Locator {
    return this.findBySelector('completeDialog').locator('p', { hasText: PHRASE_PREFIX });
  }

  async openCompleteDialog(): Promise<void> {
    await this.findBySelector('complete').click();
  }

  async cancelCompleteDialog(): Promise<void> {
    await this.completeDialogButton('Отмена').click();
    await this.expectCompleteDialogClosed();
  }

  async clickCompleteDialogAction(name: CompleteDialogAction): Promise<void> {
    await this.completeDialogButton(name).click();
  }

  async confirmCompleteDialog(): Promise<void> {
    const dialog = this.findBySelector('completeDialog');
    await this.completeKeepingExercisesButton.click();
    await expect
      .poll(async () => (await dialog.count()) === 0 || (await dialog.locator(this.getSelector('error')).count()) > 0)
      .toBe(true);
  }

  async expectCompleteDialogOpen(): Promise<void> {
    await expect(this.findBySelector('completeDialog')).toBeVisible();
  }

  async expectCompleteDialogClosed(): Promise<void> {
    await expect(this.findBySelector('completeDialog')).toHaveCount(0);
  }

  async expectCompleteDialogError(message: string): Promise<void> {
    const dialog = this.findBySelector('completeDialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(this.getSelector('error'))).toHaveText(message);
  }

  async expectCompleteDialogButtonsDisabled(): Promise<void> {
    const buttons = this.findBySelector('completeDialog').getByRole('button');
    await expect(this.completeDialogButton('Отмена')).toBeDisabled();
    for (const button of await buttons.all()) {
      await expect(button).toBeDisabled();
    }
  }

  async expectCompleteDialogActions(names: readonly string[]): Promise<void> {
    await expect(this.completeDialogActions).toHaveText([...names]);
  }

  async expectCompleteDialogActionsFullyVisible(): Promise<void> {
    await expect(this.completeDialogButton('Отмена')).toBeVisible();
    for (const button of await this.completeDialogActions.all()) {
      await expect(button).toBeInViewport({ ratio: 1 });
    }
  }

  async expectCompleteDialogNoHorizontalScroll(): Promise<void> {
    const metrics = await this.findBySelector('completeDialog').evaluate(element => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
  }

  async expectSummaryDuration(): Promise<void> {
    await expect(this.summaryValue('Длительность')).toHaveText(/^\d{2}:\d{2}$|^\d+ ч \d{2} мин$/);
  }

  async expectSummaryPlanCompletion(value: string): Promise<void> {
    await expect(this.summaryValue('Выполнение плана')).toHaveText(value);
  }

  async expectSummaryVolume(value: string): Promise<void> {
    await expect(this.summaryValue('Объём')).toHaveText(value);
  }

  async expectSummaryPhrase(): Promise<void> {
    await expect(this.summaryPhrase()).toHaveText(new RegExp(String.raw`^${PHRASE_PREFIX}\S`));
  }

  async expectSummaryPhraseStartsWith(prefix: string): Promise<void> {
    const escapedPrefix = prefix.replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`);
    await expect(this.summaryPhrase()).toHaveText(new RegExp(String.raw`^${escapedPrefix}\S`));
  }

  async expectNoSummaryPhrase(): Promise<void> {
    await expect(this.findBySelector('completeDialog')).toBeVisible();
    await expect(this.summaryValue('Объём')).toBeVisible();
    await expect(this.summaryPhrase()).toHaveCount(0);
  }

  async expectSummaryPhraseNumber(): Promise<void> {
    await expect(this.summaryPhrase()).toHaveText(new RegExp(String.raw`^${PHRASE_PREFIX}\d+(,\d)? \S`));
  }

  async failNextComplete(status: number): Promise<void> {
    let failed = false;
    await this.page.route(COMPLETE_PATH, async route => {
      if (route.request().method() !== 'POST' || failed) {
        await route.continue();
        return;
      }

      failed = true;
      await route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Временная ошибка сервера' })
      });
    });
  }

  async delayNextComplete(): Promise<void> {
    const held: Route[] = [];
    await this.page.route(COMPLETE_PATH, async route => {
      if (route.request().method() !== 'POST' || held.length > 0) {
        await route.continue();
        return;
      }

      held.push(route);
    });
  }

  private cancelDialogButton(name: 'Вернуться к тренировке' | 'Отменить тренировку'): Locator {
    return this.findBySelector('cancelDialog').getByRole('button', { name, exact: true });
  }

  async openCancelDialog(): Promise<void> {
    await this.menuButton.click();
    await expect(this.menuButton).toHaveAttribute('aria-expanded', 'true');
    await this.findBySelector('menu').getByRole('menuitem', { name: 'Отменить тренировку', exact: true }).click();
  }

  async returnFromCancelDialog(): Promise<void> {
    await this.cancelDialogButton('Вернуться к тренировке').click();
    await this.expectCancelDialogClosed();
  }

  async clickConfirmCancelDialog(): Promise<void> {
    await this.cancelDialogButton('Отменить тренировку').click();
  }

  async confirmCancelDialog(): Promise<void> {
    const response = this.page.waitForResponse(
      result => result.request().method() === 'DELETE' && SESSION_PATH.test(new URL(result.url()).pathname)
    );

    await Promise.all([response, this.clickConfirmCancelDialog()]);
    await expect(this.page).not.toHaveURL(/\/workouts\/[^/]+\/[^/]+$/);
  }

  async expectCancelDialogOpen(): Promise<void> {
    await expect(this.findBySelector('cancelDialog')).toBeVisible();
  }

  async expectCancelDialogClosed(): Promise<void> {
    await expect(this.findBySelector('cancelDialog')).toHaveCount(0);
  }

  async expectCancelDialogError(message: string): Promise<void> {
    await this.expectCancelDialogOpen();
    await expect(this.findBySelector('cancelDialog').locator(this.getSelector('error'))).toHaveText(message);
  }

  async expectCancelDialogButtonsDisabled(): Promise<void> {
    await expect(this.cancelDialogButton('Вернуться к тренировке')).toBeDisabled();
    await expect(this.cancelDialogButton('Отменить тренировку')).toBeDisabled();
  }

  async expectNoCancelButton(): Promise<void> {
    await this.waitForReady();
    await expect(this.findBySelector('menu')).toHaveCount(0);
    await expect(this.findBySelector('cancel')).toHaveCount(0);
  }

  async failNextCancel(status: number): Promise<void> {
    let failed = false;
    await this.page.route(SESSION_PATH, async route => {
      if (route.request().method() !== 'DELETE' || failed) {
        await route.continue();
        return;
      }

      failed = true;
      await route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Временная ошибка сервера' })
      });
    });
  }

  async delayNextCancel(): Promise<void> {
    const held: Route[] = [];
    await this.page.route(SESSION_PATH, async route => {
      if (route.request().method() !== 'DELETE' || held.length > 0) {
        await route.continue();
        return;
      }

      held.push(route);
    });
  }

  async expectNoFormError(): Promise<void> {
    await expect(this.findBySelector('form')).toBeVisible();
    await expect(this.findBySelector('form').locator(this.getSelector('error'))).toHaveCount(0);
  }

  // Запрос идёт с cookie браузера: отдельный вход через API отозвал бы его сессию.
  async cancelCurrentViaApi(): Promise<void> {
    const url = new URL(this.page.url());
    const match = /^\/workouts\/(?<clientId>[^/]+)\/(?<sessionId>[^/]+)$/.exec(url.pathname);
    const clientId = match?.groups?.clientId;
    const sessionId = match?.groups?.sessionId;
    if (clientId === undefined || sessionId === undefined) {
      throw new Error('Страница не является экраном тренировки');
    }

    const response = await this.page.request.delete(
      `${url.origin}/api/clients/${clientId}/workout-sessions/${sessionId}`
    );
    expect(response.status()).toBe(204);
  }

  async expectInProgress(): Promise<void> {
    await this.waitForReady();
    await expect(this.findBySelector('form')).toBeVisible();
    await expect(
      this.form.locator(`${this.getSelector('currentExercise')}, ${this.getSelector('empty')}`).first()
    ).toBeVisible();
    await expect(this.findBySelector('complete')).toHaveText('Завершить тренировку');
    await expect(this.findBySelector('status').filter({ hasText: 'Завершена' })).toHaveCount(0);
  }

  async expectFormErrorText(message: string): Promise<void> {
    await expect(this.findBySelector('form').locator(this.getSelector('error'))).toHaveText(message);
  }

  async reload(): Promise<void> {
    await this.page.reload();
    await this.waitForReady();
  }

  /** Перезагрузка на остановленных часах: таймеры с нулевой задержкой срабатывают, время не сдвигается. */
  async reloadWithPausedClock(): Promise<void> {
    await this.page.reload({ waitUntil: 'commit' });
    await this.page.clock.runFor(0);
    await this.waitForReady();
  }

  async expectCompleted(): Promise<void> {
    await this.waitForReady();
    await expect(this.findBySelector('status')).toHaveText('Завершена');
  }

  async expectPreviousTransition(splitTag: string): Promise<void> {
    const previous = this.findBySelector('previous');
    await expect(previous).toBeVisible();
    await expect(previous).toContainText(`С прошлой „${splitTag}“`);
    await expect(previous).toContainText(/\(\d{2}\.\d{2}\.\d{4}\)/);
    await expect(previous.getByRole('link', { name: 'Подробнее', exact: true })).toBeVisible();
  }

  async openCurrentExerciseHistory(exerciseName: string): Promise<void> {
    await this.expectCurrentExercise(exerciseName);
    await this.currentExercise.getByRole('button', { name: `История упражнения ${exerciseName}`, exact: true }).click();
  }

  async openExerciseCardHistory(exerciseName: string): Promise<void> {
    const card = this.findBySelector('exerciseCard').filter({ hasText: exerciseName });
    await card.getByRole('button', { name: `История упражнения ${exerciseName}`, exact: true }).click();
  }

  async expectHistoryOverlay(): Promise<void> {
    await expect(this.page.getByRole('dialog', { name: 'История упражнения' })).toBeVisible();
    await expect(this.findBySelector('form')).toBeVisible();
    await expect(this.page).toHaveURL(/\/workouts\/[^/]+\/[^/]+$/);
  }

  async expectNoPreviousTransition(): Promise<void> {
    await expect(this.findBySelector('previous')).toHaveCount(0);
  }

  async openPrevious(splitTag: string): Promise<void> {
    await this.expectPreviousTransition(splitTag);
    await this.findBySelector('previous').getByRole('link', { name: 'Подробнее', exact: true }).click();
    await expect(this.page).toHaveURL(/\/workouts\/[^/]+\/[^/]+\/previous$/);
  }

  /** Делает упражнение с этим названием текущим и возвращает строку его подхода. */
  private async focusSetRow(exerciseName: string, setPosition: number): Promise<Locator> {
    await this.focusExercise(await this.dayItemPosition(exerciseName));
    const row = this.currentExercise.locator(this.getSelector('setRow')).nth(setPosition);
    await expect(row).toBeVisible();
    return row;
  }

  async markSet(exerciseName: string, setPosition: number, action: SetMarkAction): Promise<void> {
    const row = await this.focusSetRow(exerciseName, setPosition);
    await row.getByRole('button', { name: action, exact: true }).click();
  }

  /** Для повторяющихся упражнений: упражнение задаётся номером, а не названием. */
  async markSetAt(exercisePosition: number, setPosition: number, action: SetMarkAction): Promise<void> {
    await this.focusExercise(exercisePosition);
    await this.currentSetRow(setPosition).getByRole('button', { name: action, exact: true }).click();
  }

  async skipCurrentExercise(): Promise<void> {
    await this.currentExercise.getByRole('button', { name: 'Пропустить упражнение', exact: true }).click();
  }

  async expectNoSkipExercise(): Promise<void> {
    await expect(this.currentExercise).toBeVisible();
    await expect(this.currentExercise.getByRole('button', { name: 'Пропустить упражнение' })).toHaveCount(0);
  }

  async expectSetTarget(exerciseName: string, setPosition: number, target: string): Promise<void> {
    const row = await this.focusSetRow(exerciseName, setPosition);
    await expect(row.locator(this.getSelector('setTarget'))).toHaveText(target);
  }

  async expectSetState(exerciseName: string, setPosition: number, state: string): Promise<void> {
    const row = await this.focusSetRow(exerciseName, setPosition);
    await expect(row.locator(this.getSelector('setState'))).toHaveText(state);
  }

  async expectSetWithoutPlan(exerciseName: string, setPosition: number): Promise<void> {
    const row = await this.focusSetRow(exerciseName, setPosition);
    await expect(row.locator(this.getSelector('setTarget'))).toHaveCount(0);
    await expect(row.locator(this.getSelector('setState'))).toHaveCount(0);
  }

  async expectSetAction(exerciseName: string, setPosition: number, action: SetMarkAction): Promise<void> {
    const row = await this.focusSetRow(exerciseName, setPosition);
    await expect(row.getByRole('button', { name: action, exact: true })).toBeVisible();
  }

  async expectNoSetAction(exerciseName: string, setPosition: number, action: SetMarkAction): Promise<void> {
    const row = await this.focusSetRow(exerciseName, setPosition);
    await expect(row.getByRole('button', { name: action, exact: true })).toHaveCount(0);
  }

  private currentSetRow(setPosition: number): Locator {
    return this.currentExercise.locator(this.getSelector('setRow')).nth(setPosition);
  }

  /** Без прокрутки и раскрытия списка дня: заголовок и все подходы текущего упражнения над нижней панелью. */
  async expectSetsOnScreen(exerciseName: string, count: number): Promise<void> {
    await this.expectCurrentExercise(exerciseName);
    const rows = this.currentExercise.locator(this.getSelector('setRow'));
    await expect(rows).toHaveCount(count);

    const scrolled = await this.findBySelector('scrollContainer').evaluate(
      element => element.scrollTop + (element.ownerDocument.defaultView?.scrollY ?? 0)
    );
    expect(scrolled).toBe(0);

    const title = await this.findBySelector('currentName').boundingBox();
    expect(title?.y).toBeGreaterThanOrEqual(0);

    const actions = await this.findBySelector('actions').boundingBox();
    for (const row of await rows.all()) {
      const box = await row.boundingBox();
      expect((box?.y ?? Number.NaN) + (box?.height ?? Number.NaN)).toBeLessThanOrEqual(actions?.y ?? Number.NaN);
      const marks = row.locator(this.getSelector('setMark'));
      await expect(marks.first()).toBeVisible();
      for (const mark of await marks.all()) {
        await expect(mark).toBeInViewport({ ratio: 1 });
      }
    }
  }

  async expectCurrentSetAction(setPosition: number, action: SetMarkAction): Promise<void> {
    await expect(this.currentSetRow(setPosition).getByRole('button', { name: action, exact: true })).toBeVisible();
  }

  async expectSetActionTapSize(exerciseName: string, setPosition: number, action: SetMarkAction): Promise<void> {
    const row = await this.focusSetRow(exerciseName, setPosition);
    const box = await row.getByRole('button', { name: action, exact: true }).boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }

  /** Обрезанное значение прокручивается внутри поля: его ширина содержимого больше видимой. */
  async expectSetValueFits(exerciseName: string, setPosition: number, measureName: string): Promise<void> {
    await this.expectCurrentExercise(exerciseName);
    const input = this.setInput(setPosition, measureName);
    await expect(input).not.toHaveValue('');
    const widths = await input.evaluate(element => ({ scroll: element.scrollWidth, client: element.clientWidth }));
    expect(widths.scroll).toBeLessThanOrEqual(widths.client);
  }

  async expectSaveStatusFullyVisible(): Promise<void> {
    await expect(this.findBySelector('saveStatus')).toBeInViewport({ ratio: 1 });
  }

  // Просвечивание автоматика видит только по вычисленным стилям панели.
  async expectActionsOpaque(): Promise<void> {
    const actions = this.findBySelector('actions');
    await expect(actions).toBeVisible();
    const style = await actions.evaluate(element => {
      const computed = element.ownerDocument.defaultView?.getComputedStyle(element);
      return { image: computed?.backgroundImage, color: computed?.backgroundColor, opacity: computed?.opacity };
    });
    expect(style.image).toBe('none');
    // Непрозрачный цвет браузер отдаёт без альфа-канала.
    expect(style.color).toMatch(/^rgb\(/);
    expect(style.opacity).toBe('1');
  }

  async expectStartedAtOnOneLine(): Promise<void> {
    const startedAt = this.findBySelector('startedAt');
    await expect(startedAt).toBeVisible();
    expect(await startedAt.textContent()).toMatch(/^с\u00A0\d{2}:\d{2}$/);
    // Прямоугольников может быть несколько и в одной строке: строку задаёт общий верхний край.
    const tops = await startedAt.evaluate(element => [...element.getClientRects()].map(rect => rect.top));
    expect(tops.length).toBeGreaterThan(0);
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(1);
  }

  async expectNotice(text: string): Promise<void> {
    await expect(this.form.getByRole('status').filter({ hasText: text })).toHaveText(text);
  }

  async expectNoticeFullyVisible(text: string): Promise<void> {
    await this.expectNotice(text);
    await expectFullyVisible(this.findBySelector('notice'));
  }

  /** Верх текущей карточки, над которой стоит сообщение вкладки, уходит за край экрана. */
  async scrollToOtherExercise(): Promise<void> {
    const button = this.findBySelector('exerciseNav').getByRole('button', { name: 'Другое упражнение ▼', exact: true });
    await button.evaluate(element => {
      element.scrollIntoView({ block: 'center' });
    });
    await expect(button).toBeInViewport({ ratio: 1 });
    await expect(this.findBySelector('currentName')).not.toBeInViewport();
  }

  // Без ожидания: сообщение само скрывается через 4 с, и повторяющаяся проверка дождалась бы его скрытия.
  async expectNoNotice(text: string): Promise<void> {
    await expect(this.form).toBeVisible();
    expect(await this.form.getByRole('status').filter({ hasText: text }).count()).toBe(0);
  }

  async expectNoOverlay(): Promise<void> {
    await expect(this.page.getByRole('dialog')).toHaveCount(0);
  }

  async expectCompleteDialogText(text: string): Promise<void> {
    const dialog = this.findBySelector('completeDialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(text, { exact: true })).toBeVisible();
  }

  async expectNoCompleteDialogText(text: string): Promise<void> {
    const dialog = this.findBySelector('completeDialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(text)).toHaveCount(0);
  }

  // Запрос идёт с cookie браузера: отдельный вход через API отозвал бы его сессию.
  // Остальные подходы сохраняются с прежними `id`, поэтому удалён ровно этот подход.
  async removeSetElsewhere(exerciseName: string, setPosition: number): Promise<void> {
    const url = new URL(this.page.url());
    const match = /^\/workouts\/(?<clientId>[^/]+)\/(?<sessionId>[^/]+)$/.exec(url.pathname);
    const clientId = match?.groups?.clientId;
    const sessionId = match?.groups?.sessionId;
    if (clientId === undefined || sessionId === undefined) {
      throw new Error('Страница не является экраном тренировки');
    }

    const sessionUrl = `${url.origin}/api/clients/${clientId}/workout-sessions/${sessionId}`;
    const read = await this.page.request.get(sessionUrl);
    expect(read.status()).toBe(200);
    const { workoutSession } = (await read.json()) as SessionBody;
    const exercise = workoutSession.exercises.find(item => item.exerciseName === exerciseName);
    if (exercise?.sets[setPosition] === undefined) {
      throw new Error(`Нет подхода ${setPosition + 1} упражнения "${exerciseName}"`);
    }

    const response = await this.page.request.patch(sessionUrl, {
      data: {
        exercises: workoutSession.exercises.map(item => ({
          exerciseId: item.exerciseId,
          sets: item.sets
            .filter((_, position) => item !== exercise || position !== setPosition)
            .map(({ id, values, status }) => ({
              id,
              values: values.map(({ measure, value }) => ({ measureId: measure.id, value })),
              status
            }))
        }))
      }
    });
    expect(response.status()).toBe(200);
  }
  private get saveStatusText(): Locator {
    return this.findBySelector('saveStatus').getByRole('status');
  }

  private saveStatusAction(action: SaveStatusAction): Locator {
    return this.findBySelector('saveStatus').getByRole('button', { name: action, exact: true });
  }

  async expectSaveStatus(text: string, timeout?: number): Promise<void> {
    await expect(this.saveStatusText).toHaveText(text, timeout === undefined ? undefined : { timeout });
  }

  async expectSaveStatusAction(action: SaveStatusAction): Promise<void> {
    await expect(this.saveStatusAction(action)).toBeVisible();
  }

  async clickSaveStatusAction(action: SaveStatusAction): Promise<void> {
    await this.saveStatusAction(action).click();
  }

  async expectSaveStatusInViewport(): Promise<void> {
    await expect(this.findBySelector('saveStatus')).toBeInViewport();
  }

  async expectNoSaveButton(): Promise<void> {
    await expect(this.form).toBeVisible();
    await expect(this.findBySelector('saveStatus')).toBeVisible();
    await expect(this.page.getByRole('button', { name: 'Сохранить факт' })).toHaveCount(0);
  }

  /** Удерживает только первый следующий PATCH факта до явного выпуска, остальные пропускает. */
  async holdNextSave(): Promise<void> {
    const control = getSaveRouteControl(this.page);
    control.holding = true;
    await this.page.route(SESSION_PATH, async route => {
      if (route.request().method() !== 'PATCH' || !control.holding) {
        await route.fallback();
        return;
      }

      control.holding = false;
      control.held = route;
    });
  }

  async releaseHeldSave(): Promise<void> {
    const control = getSaveRouteControl(this.page);
    await expect.poll(() => control.held !== undefined, { message: 'PATCH факта не удержан' }).toBe(true);
    const held = control.held;
    control.held = undefined;
    await held?.continue();
  }

  /** Каждый PATCH факта обрывается, как при потере связи. */
  async abortSaves(): Promise<void> {
    const control = getSaveRouteControl(this.page);
    control.aborted = 0;
    const handler = async (route: Route): Promise<void> => {
      if (route.request().method() !== 'PATCH') {
        await route.fallback();
        return;
      }

      control.aborted += 1;
      await route.abort('internetdisconnected');
    };
    control.abortHandler = handler;
    await this.page.route(SESSION_PATH, handler);
  }

  async waitForAbortedSaves(count: number): Promise<void> {
    const control = getSaveRouteControl(this.page);
    await expect
      .poll(() => control.aborted, { message: `Ожидались прерванные сохранения: ${count}`, timeout: 10_000 })
      .toBeGreaterThanOrEqual(count);
  }

  async restoreSaves(): Promise<void> {
    const control = getSaveRouteControl(this.page);
    if (control.abortHandler !== undefined) {
      await this.page.unroute(SESSION_PATH, control.abortHandler);
      control.abortHandler = undefined;
    }
  }

  private setInput(setPosition: number, measureName: string): Locator {
    return findSetField(this.currentSetRow(setPosition), measureName);
  }

  /** Ввод с клавиатуры: фокус остаётся в поле. */
  async typeSetValue(exerciseName: string, setPosition: number, measureName: string, value: string): Promise<void> {
    await this.focusSetRow(exerciseName, setPosition);
    await this.setInput(setPosition, measureName).fill(value);
  }

  async leaveSetField(setPosition: number, measureName: string): Promise<void> {
    await this.setInput(setPosition, measureName).blur();
  }

  async expectSetValue(exerciseName: string, setPosition: number, measureName: string, value: string): Promise<void> {
    await this.focusSetRow(exerciseName, setPosition);
    await expect(this.setInput(setPosition, measureName)).toHaveValue(value);
  }

  /** Поля подхода целиком: «Вес —, Повторы 15». */
  async expectSetFields(exerciseName: string, setPosition: number, fields: string): Promise<void> {
    const row = await this.focusSetRow(exerciseName, setPosition);
    await expect.poll(async () => await readSetFields(row)).toBe(fields);
  }

  /** Поля всех подходов упражнения по порядку, строка на подход. */
  async expectAllSetFields(exerciseName: string, sets: readonly string[]): Promise<void> {
    await this.focusExercise(await this.dayItemPosition(exerciseName));
    const rows = this.currentExercise.locator(this.getSelector('setRow'));
    await expect
      .poll(async () => {
        const items = await rows.all();
        return await Promise.all(items.map(row => readSetFields(row)));
      })
      .toEqual([...sets]);
  }

  async expectSetFieldValid(setPosition: number, measureName: string): Promise<void> {
    await expect(this.setInput(setPosition, measureName)).toBeVisible();
    await expect(this.setInput(setPosition, measureName)).not.toHaveAttribute('aria-invalid');
  }

  /** Набирает значение по символу: фокус остаётся в поле. */
  async typeMeasureValue(exerciseName: string, setPosition: number, measureName: string, value: string): Promise<void> {
    await this.focusSetRow(exerciseName, setPosition);
    const input = this.setInput(setPosition, measureName);
    await input.clear();
    await input.pressSequentially(value);
  }

  async expectFieldText(setPosition: number, measureName: string, text: string): Promise<void> {
    await expect(this.setInput(setPosition, measureName)).toHaveValue(text);
  }

  async expectNumericKeyboard(setPosition: number, measureName: string): Promise<void> {
    await expect(this.setInput(setPosition, measureName)).toHaveAttribute('inputmode', 'numeric');
  }

  /** Подписи стоят один раз над колонками: они над полями первого подхода. */
  async expectColumnLabels(labels: readonly string[]): Promise<void> {
    await expect(this.currentExercise.locator(this.getSelector('setHead'))).toHaveCount(1);
    await expect(this.currentExercise.locator(this.getSelector('fieldLabel'))).toHaveCount(0);
    await expectLabelsAboveFields(
      this.currentExercise.locator(`${this.getSelector('setHead')} > *`),
      this.currentSetRow(0).locator('input'),
      labels
    );
  }

  async expectFieldLabels(setPosition: number, labels: readonly string[]): Promise<void> {
    const row = this.currentSetRow(setPosition);
    await expectLabelPlaces(row.locator(this.getSelector('fieldLabel')), row.locator('input'), labels);
  }

  async expectWholeFieldLabels(setPosition: number, labels: readonly string[]): Promise<void> {
    await expectWholeLabels(this.currentSetRow(setPosition).locator(this.getSelector('fieldLabel')), labels);
  }

  async expectClampedFieldLabel(setPosition: number, label: string): Promise<void> {
    const row = this.currentSetRow(setPosition);
    await expectClampedLabel(row.locator(this.getSelector('fieldLabel')), row.locator('input'), label);
  }

  /** Значения подхода и их подписи — над колонками или над полями — стоят по центру полей. */
  async expectCentered(setPosition: number): Promise<void> {
    const row = this.currentSetRow(setPosition);
    const heads = this.currentExercise.locator(`${this.getSelector('setHead')} > *`);
    await expectValuesCentered(row.locator('input'));
    await expectLabelsCentered(heads.or(row.locator(this.getSelector('fieldLabel'))), row.locator('input'));
  }

  async expectFieldGaps(setPosition: number, gap: number): Promise<void> {
    await expectFieldGaps(this.currentSetRow(setPosition), gap);
  }

  async expectFieldNotInvalid(setPosition: number, measureName: string): Promise<void> {
    await expectFieldValid(this.setInput(setPosition, measureName));
  }

  /** Клавиша «↑» или «↓» в поле меры. */
  async pressStepKey(setPosition: number, measureName: string, arrow: string): Promise<void> {
    await pressStepKey(this.setInput(setPosition, measureName), arrow);
  }

  async expectSetFieldRows(setPosition: number, counts: readonly number[]): Promise<void> {
    await expectFieldRows(this.currentSetRow(setPosition), counts);
  }

  async expectSetButtonsBesideFirstRow(setPosition: number, actions: readonly SetMarkAction[]): Promise<void> {
    await expectButtonsBesideFirstRow(this.currentSetRow(setPosition), [...actions, REMOVE_SET], COPY_SET);
  }

  async expectCopyUnderNumber(setPosition: number): Promise<void> {
    const row = this.currentSetRow(setPosition);
    await expectButtonUnderNumber(
      row,
      COPY_SET,
      row.locator(this.getSelector('setLabel')),
      row.locator(this.getSelector('setTarget'))
    );
  }

  /** У подхода вне плана других кнопок нет. */
  async expectCopyBesideRemove(setPosition: number): Promise<void> {
    await expectButtonsBesideFirstRow(this.currentSetRow(setPosition), [COPY_SET, REMOVE_SET]);
  }

  private completedSets(exerciseName: string): Locator {
    return this.findBySelector('exerciseCard')
      .filter({ hasText: exerciseName })
      .locator(this.getSelector('completedSet'));
  }

  /** Подход завершённой тренировки без плана: номер и текст целиком. */
  async expectCompletedSet(exerciseName: string, setPosition: number, text: string): Promise<void> {
    const set = this.completedSets(exerciseName).nth(setPosition);
    await expect(set.locator('> span')).toHaveText([`${setPosition + 1}`, text]);
  }

  async expectWholePlanText(): Promise<void> {
    await expectWholeTexts(this.findBySelector('planContext').locator('span'), 1);
  }

  async expectWholeTargets(count: number): Promise<void> {
    await expectWholeTexts(this.currentExercise.locator(this.getSelector('setTarget')), count);
  }

  /** Тексты подходов видны целиком, номера — на уровне первой строки. */
  private async expectWholeNumberedSets(sets: Locator, count: number): Promise<void> {
    await expectWholeTexts(sets.locator(this.getSelector('setValue')), count);
    for (const set of await sets.all()) {
      await expectNumberBesideFirstLine(
        set.locator(this.getSelector('setLabel')),
        set.locator(this.getSelector('setValue'))
      );
    }
  }

  async expectWholeDaySets(exerciseName: string, count: number): Promise<void> {
    await this.expectWholeNumberedSets(this.dayDetails(exerciseName).locator(this.getSelector('daySet')), count);
  }

  async expectWholeCompletedSets(exerciseName: string, count: number): Promise<void> {
    await this.expectWholeNumberedSets(this.completedSets(exerciseName), count);
  }

  async expectSetCount(exerciseName: string, count: number): Promise<void> {
    // После «Перезагрузить тренировку» форма появляется не сразу.
    await expect.poll(async () => await this.dayItemNames()).toContain(exerciseName);
    await this.focusExercise(await this.dayItemPosition(exerciseName));
    await expect(this.currentExercise.locator(this.getSelector('setRow'))).toHaveCount(count);
  }

  async expectSetFieldInvalid(setPosition: number, measureName: string): Promise<void> {
    await expect(this.setInput(setPosition, measureName)).toHaveAttribute('aria-invalid', 'true');
  }

  async expectSetFieldsValid(setPosition: number): Promise<void> {
    await expect(this.currentExercise.locator(this.getSelector('setRow')).nth(setPosition)).toBeVisible();
    await expect(this.setInput(setPosition, 'Повторы')).not.toHaveAttribute('aria-invalid');
    await expect(this.setInput(setPosition, 'Вес')).not.toHaveAttribute('aria-invalid');
  }

  async expectSetFieldFocused(setPosition: number, measureName: string): Promise<void> {
    await expect(this.setInput(setPosition, measureName)).toBeFocused();
  }

  /** Значение на сервере появляется не сразу: страница перезагружается, пока поле не покажет его. */
  async expectSetValueAfterReloads(
    exerciseName: string,
    setPosition: number,
    measureName: string,
    value: string,
    timeout: number
  ): Promise<void> {
    await expect
      .poll(
        async () => {
          await this.reload();
          await this.focusSetRow(exerciseName, setPosition);
          return await this.setInput(setPosition, measureName).inputValue();
        },
        { timeout, intervals: [250] }
      )
      .toBe(value);
  }

  /** Начинает наблюдение за сохранениями факта; повторный вызов его не сбрасывает. */
  watchSaves(): void {
    if (saveRequestLogs.has(this.page)) {
      return;
    }

    const log: SavePayload[] = [];
    saveRequestLogs.set(this.page, log);
    this.page.on('request', request => {
      if (request.method() === 'PATCH' && SESSION_PATH.test(new URL(request.url()).pathname)) {
        log.push(request.postDataJSON() as SavePayload);
      }
    });
  }

  private saveLog(): readonly SavePayload[] {
    const log = saveRequestLogs.get(this.page);
    if (log === undefined) {
      throw new Error('Наблюдение за сохранениями факта не начато');
    }

    return log;
  }

  async expectNoSaveRequests(milliseconds: number): Promise<void> {
    const log = this.saveLog();
    await this.page.waitForTimeout(milliseconds);
    expect(log).toEqual([]);
  }

  /** Ждёт сохранение с этими повторами, затем убеждается, что второго такого не последовало. */
  async expectSingleSaveWithReps(setPosition: number, reps: number): Promise<void> {
    const log = this.saveLog();
    const count = (): number =>
      log.filter(payload => {
        const values = payload.exercises[0]?.sets[setPosition]?.values;
        return values?.find(({ measureId }) => measureId === 'reps')?.value === reps;
      }).length;
    await expect.poll(count).toBeGreaterThan(0);
    await this.page.waitForTimeout(2000);
    expect(count()).toBe(1);
  }

  async focusAndLeaveSetField(setPosition: number, measureName: string): Promise<void> {
    await this.setInput(setPosition, measureName).focus();
    await this.setInput(setPosition, measureName).blur();
  }

  async pressEnterInSetField(setPosition: number, measureName: string): Promise<void> {
    await this.setInput(setPosition, measureName).press('Enter');
  }

  // Браузер без окна не скрывает страницу, не закрывая её: подменяется состояние и отправляется событие.
  // Свойство задано значением: функцию-геттер компилятор TypeScript в обвязке мог бы обернуть в хелпер, которого нет на странице.
  async hidePage(): Promise<void> {
    await this.page.locator(':root').evaluate(root => {
      const page = root.ownerDocument;
      Object.defineProperty(page, 'visibilityState', { configurable: true, value: 'hidden' });
      page.dispatchEvent(new Event('visibilitychange'));
    });
  }

  // Запрос идёт с cookie браузера: отдельный вход через API отозвал бы его сессию.
  async completeCurrentViaApi(): Promise<void> {
    const { origin, sessionPath } = workoutSessionPath(this.page);
    const response = await this.page.request.post(`${origin}${sessionPath}/complete`);
    expect(response.status()).toBe(200);
  }
}
