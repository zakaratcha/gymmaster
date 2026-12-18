import { expect } from '@playwright/test';
import type { Locator, Page as PlaywrightPage, Route } from 'playwright';

import { Block } from '../../classes/Block';
import { type ExerciseTagField, expectSelectedTags, findTagField, selectTags } from '../../utils/exerciseTagFields';
import { expectFullyVisible } from '../../utils/expectFullyVisible';
import { MeasureField, openFormAndWaitForMeasures } from '../../utils/measureField';

const EXERCISES_PATH = /\/api\/exercises(?:\?[^/]*)?$/;
const EXERCISE_PATH = /\/api\/exercises\/[^/?]+$/;

export type NewExerciseAction =
  | 'Создать и добавить'
  | 'Добавить существующее'
  | 'Вернуть из архива и добавить'
  | 'Всё равно создать';

type PickerSection = 'В этой тренировке' | 'Из справочника';

async function fulfillServerError(route: Route): Promise<void> {
  await route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ error: 'Временная ошибка сервера' })
  });
}

/** Окно выбора упражнения: открывают его тренировка и редактор плана, на странице оно одно. */
export class ExercisePickerBlock extends Block {
  readonly selectors = {
    root: 'dialog.ExercisePicker',
    empty: '.ExercisePicker-Empty',
    newExercise: '.ExercisePicker-NewExercise',
    notice: '.ExercisePicker-Notice'
  };

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  get measureField(): MeasureField {
    return new MeasureField(this.newExerciseForm);
  }

  async isOpen(): Promise<boolean> {
    return (await this.root.count()) > 0;
  }

  async expectOpen(): Promise<void> {
    await expect(this.root).toBeVisible();
    await expect(this.root).toHaveJSProperty('open', true);
  }

  async expectClosed(): Promise<void> {
    await expect(this.root).toHaveCount(0);
  }

  async close(): Promise<void> {
    await this.button('Закрыть').click();
    await this.expectClosed();
  }

  async clickAddedExercise(position: number, exerciseName: string): Promise<void> {
    await this.addedOption(position, exerciseName).click();
  }

  async expectAddedExercise(position: number, exerciseName: string): Promise<void> {
    await expect(this.addedOption(position, exerciseName)).toBeVisible();
  }

  async expectNoAddedSection(): Promise<void> {
    await expect(this.section('Из справочника')).toBeVisible();
    await expect(this.section('В этой тренировке')).toHaveCount(0);
  }

  async clickCatalogExercise(exerciseName: string): Promise<void> {
    await this.catalogOption(exerciseName).click();
  }

  async expectCatalogContains(exerciseName: string): Promise<void> {
    await expect(this.catalogOption(exerciseName)).toBeVisible();
  }

  async expectCatalogNotContains(exerciseName: string): Promise<void> {
    await expect(this.section('Из справочника')).toBeVisible();
    await expect(this.catalogOption(exerciseName)).toHaveCount(0);
  }

  /** Раздел «Из справочника» состоит ровно из этих упражнений в этом порядке. */
  async expectCatalog(exerciseNames: readonly string[]): Promise<void> {
    await expect(this.section('Из справочника').getByRole('button')).toHaveText([...exerciseNames]);
  }

  async expectCatalogMessage(message: string): Promise<void> {
    await expect(this.section('Из справочника').locator(this.getSelector('empty'))).toHaveText(message);
  }

  async expectNotice(text: string): Promise<void> {
    await expect(this.notice).toHaveText(text);
  }

  async expectNoticeFullyVisible(text: string): Promise<void> {
    await this.expectNotice(text);
    await expectFullyVisible(this.notice);
  }

  /** Список длиннее экрана, и упражнение видно только после прокрутки окна. */
  async scrollToCatalogExercise(exerciseName: string): Promise<void> {
    const option = this.catalogOption(exerciseName);
    await expect(option).toBeVisible();
    await expect(option).not.toBeInViewport();
    await option.evaluate(element => {
      element.scrollIntoView({ block: 'center' });
    });
    await expect(option).toBeInViewport({ ratio: 1 });
    expect(await this.root.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  }

  /**
   * Прокручивает окно так, что у его верхнего края стоят пилюли фильтра, а упражнение уже видно: иначе Playwright
   * прокрутил бы окно сам и увёл пилюли.
   */
  async scrollToFilterChips(exerciseName: string): Promise<void> {
    await this.root.evaluate(root => {
      const chips = [...root.querySelectorAll('.ExerciseFilter .CheckboxChip')];
      const lastChip = chips.at(-1);
      if (lastChip === undefined) {
        throw new Error('В окне выбора нет пилюль фильтра');
      }

      const shift = lastChip.getBoundingClientRect().top - root.getBoundingClientRect().top;
      root.scrollTop += shift - 4;
    });
    await expect(this.catalogOption(exerciseName)).toBeInViewport({ ratio: 1 });
    const gap = await this.root.evaluate(root => {
      const tops = Array.from(
        root.querySelectorAll('.ExerciseFilter .CheckboxChip'),
        chip => chip.getBoundingClientRect().top - root.getBoundingClientRect().top
      );
      return Math.min(...tops.filter(top => top >= 0));
    });
    expect(gap, 'расстояние от верхнего края окна до пилюль').toBeLessThanOrEqual(10);
  }

  async search(query: string): Promise<void> {
    await this.searchInput.fill(query);
  }

  async expectSearchValue(value: string): Promise<void> {
    await expect(this.searchInput).toHaveValue(value);
  }

  // Сначала открытое окно: до showModal() проверка «не в фокусе» прошла бы впустую.
  async expectSearchNotFocused(): Promise<void> {
    await this.expectOpen();
    await expect(this.searchInput).toBeVisible();
    await expect(this.searchInput).not.toBeFocused();
  }

  async expectAction(name: string): Promise<void> {
    await expect(this.button(name)).toBeVisible();
  }

  async openNewExercise(): Promise<void> {
    await openFormAndWaitForMeasures(this.page, async () => {
      await this.button('Новое упражнение').click();
    });
    await expect(this.newExerciseForm).toBeVisible();
  }

  async backFromNewExercise(): Promise<void> {
    await this.button('Назад').click();
    await expect(this.searchInput).toBeVisible();
  }

  async fillName(name: string): Promise<void> {
    await this.nameInput.fill(name);
  }

  async pressEnterInName(): Promise<void> {
    await this.nameInput.press('Enter');
  }

  async fillNotes(notes: string): Promise<void> {
    await this.notesInput.fill(notes);
  }

  async selectTags(field: ExerciseTagField, names: readonly string[]): Promise<void> {
    await selectTags(this.newExerciseForm, field, names);
  }

  async fillCustomTag(text: string): Promise<void> {
    await this.customTagField.getByLabel('Новый тег', { exact: true }).fill(text);
  }

  async clickAddCustomTag(): Promise<void> {
    await this.customTagField.getByRole('button', { name: 'Добавить', exact: true }).click();
  }

  async expectName(name: string): Promise<void> {
    await expect(this.nameInput).toHaveValue(name);
  }

  async expectNameFocused(): Promise<void> {
    await expect(this.nameInput).toBeFocused();
  }

  async expectNoNotesAndTags(): Promise<void> {
    await expect(this.notesInput).toHaveValue('');
    await expectSelectedTags(this.newExerciseForm, 'Группы мышц', []);
    await expectSelectedTags(this.newExerciseForm, 'Оборудование', []);
    await expectSelectedTags(this.newExerciseForm, 'Свои теги', []);
  }

  async clickNewExerciseAction(action: NewExerciseAction): Promise<void> {
    await this.button(action).click();
  }

  /** Повторная попытка возможна только после ответа на первую: ждём её ошибку. */
  async retryCreate(): Promise<void> {
    await this.expectMessage('Не удалось создать упражнение');
    await this.clickNewExerciseAction('Создать и добавить');
  }

  /** Отправляет форму в открытом окне; исход проверяют следующие шаги. */
  async submitNewExercise(exerciseName: string): Promise<void> {
    await this.openNewExercise();
    await this.fillName(exerciseName);
    await this.clickNewExerciseAction('Создать и добавить');
  }

  async expectMessage(message: string): Promise<void> {
    await expect(this.message(message)).toBeVisible();
  }

  async expectNoMessage(message: string): Promise<void> {
    await expect(this.newExerciseForm).toBeVisible();
    await expect(this.message(message)).toHaveCount(0);
  }

  async expectMessageAndActionInViewport(message: string, action: string): Promise<void> {
    await expect(this.message(message)).toBeInViewport({ ratio: 1 });
    await expect(this.button(action)).toBeInViewport({ ratio: 1 });
  }

  async expectNoAction(action: string): Promise<void> {
    await expect(this.newExerciseForm).toBeVisible();
    await expect(this.button(action)).toHaveCount(0);
  }

  async expectActionDisabled(action: NewExerciseAction): Promise<void> {
    await expect(this.button(action)).toBeDisabled();
  }

  async expectLocked(): Promise<void> {
    await expect(this.nameInput).toBeDisabled();
    await this.expectActionDisabled('Создать и добавить');
    await expect(this.button('Назад')).toBeDisabled();
    await expect(this.button('Закрыть')).toBeDisabled();
  }

  async failCreation(times?: number): Promise<void> {
    let failed = 0;
    await this.page.route(EXERCISES_PATH, async route => {
      if (route.request().method() !== 'POST' || failed === times) {
        await route.fallback();
        return;
      }

      failed += 1;
      await fulfillServerError(route);
    });
  }

  /** Запрос создания остаётся без ответа до конца сценария. */
  async delayCreation(): Promise<void> {
    await this.page.route(EXERCISES_PATH, async route => {
      if (route.request().method() !== 'POST') {
        await route.fallback();
      }
    });
  }

  /** Сервер выполняет создание, а страница получает обрыв связи вместо ответа. */
  async loseCreationResponse(): Promise<void> {
    await this.page.route(EXERCISES_PATH, async route => {
      if (route.request().method() !== 'POST') {
        await route.fallback();
        return;
      }

      const response = await route.fetch();
      expect(response.status()).toBe(201);
      await route.abort('internetdisconnected');
    });
  }

  /** Ставится на открытом экране: первое чтение справочника уже прошло. */
  async failCatalogReading(): Promise<void> {
    await this.page.route(EXERCISES_PATH, async route => {
      if (route.request().method() !== 'GET') {
        await route.fallback();
        return;
      }

      await fulfillServerError(route);
    });
  }

  async failExerciseUpdate(): Promise<void> {
    await this.page.route(EXERCISE_PATH, async route => {
      if (route.request().method() !== 'PATCH') {
        await route.fallback();
        return;
      }

      await fulfillServerError(route);
    });
  }

  private get root(): Locator {
    return this.findBySelector('root');
  }

  private get notice(): Locator {
    return this.root.locator(this.getSelector('notice'));
  }

  private get searchInput(): Locator {
    return this.root.getByRole('textbox', { name: 'Поиск упражнения', exact: true });
  }

  private get newExerciseForm(): Locator {
    return this.root.locator(this.getSelector('newExercise'));
  }

  private get nameInput(): Locator {
    return this.newExerciseForm.getByRole('textbox', { name: 'Название', exact: true });
  }

  private get notesInput(): Locator {
    return this.newExerciseForm.getByRole('textbox', { name: 'Заметки', exact: true });
  }

  private get customTagField(): Locator {
    return findTagField(this.newExerciseForm, 'Свои теги');
  }

  private message(text: string): Locator {
    return this.newExerciseForm.getByText(text, { exact: true });
  }

  private section(name: PickerSection): Locator {
    return this.root.getByRole('region', { name, exact: true });
  }

  private addedOption(position: number, exerciseName: string): Locator {
    return this.section('В этой тренировке').getByRole('button', {
      name: `${String(position + 1)}. ${exerciseName}`,
      exact: true
    });
  }

  private catalogOption(exerciseName: string): Locator {
    return this.section('Из справочника').getByRole('button', { name: exerciseName, exact: true });
  }

  /** Кнопки окна выбора, без крестика «Закрыть» в шапке. */
  private button(name: string): Locator {
    return this.root.getByRole('button', { name, exact: true }).and(this.page.locator(':not(.Dialog-Close)'));
  }
}
