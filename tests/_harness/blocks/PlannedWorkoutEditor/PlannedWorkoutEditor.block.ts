import { expect } from '@playwright/test';
import type { Locator, Page as PlaywrightPage, Request } from 'playwright';

import { Block } from '../../classes/Block';
import {
  expectButtonsBesideFirstRow,
  expectClampedLabel,
  expectFieldGaps,
  expectFieldRows,
  expectFieldValid,
  expectLabelPlaces,
  expectLabelsAboveFields,
  expectLabelsCentered,
  expectNoHorizontalScrollAround,
  expectValuesCentered,
  expectWholeLabels
} from '../../utils/setLayout';
import { findSetField, pressSetButtonFromKeyboard, pressStepKey, readSetFields } from '../../utils/setValues';
import { ExercisePickerBlock } from '../ExercisePicker/ExercisePicker.block';

// Создание — POST `/api/clients/<id>/plans`, правка — PATCH `/api/clients/<id>/plans/<planId>`.
const PLANS_PATH = /^\/api\/clients\/[^/]+\/plans(?:\/.*)?$/;

function isPlanWrite(request: Request): boolean {
  return request.method() !== 'GET' && PLANS_PATH.test(new URL(request.url()).pathname);
}

export class PlannedWorkoutEditorBlock extends Block {
  readonly selectors = {
    root: '.PlannedWorkoutEditor',
    form: '.PlannedWorkoutEditor-Form',
    date: '.PlannedWorkoutEditor-Form #planned-date',
    dateWarning: '.PlannedWorkoutEditor-DateWarning',
    tag: '.PlannedWorkoutEditor-Form #split-tag',
    save: '.PlannedWorkoutEditor-Save',
    error: '.PlannedWorkoutEditor-FormError',
    exerciseCard: '.PlannedWorkoutEditor-ExerciseCard',
    setRow: '.PlannedWorkoutEditor-SetRow',
    setHead: '.PlannedWorkoutEditor-SetHead',
    fieldLabel: '.SetValueField-Label'
  } as const;

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  async waitForReady(): Promise<void> {
    await this.waitForVisible();
    await this.findBySelector('form').waitFor({ state: 'visible' });
  }

  async fillPlanFields(plannedDate: string, splitTag: string): Promise<void> {
    await this.findBySelector('date').fill(plannedDate);
    await this.findBySelector('tag').fill(splitTag);
  }

  async fillDate(plannedDate: string): Promise<void> {
    await this.findBySelector('date').fill(plannedDate);
  }

  async expectDate(plannedDate: string): Promise<void> {
    await expect(this.findBySelector('date')).toHaveValue(plannedDate);
  }

  async expectDateWarning(): Promise<void> {
    await expect(this.findBySelector('dateWarning')).toHaveText('Дата в прошлом');
  }

  async expectNoDateWarning(): Promise<void> {
    await expect(this.findBySelector('form')).toBeVisible();
    await expect(this.findBySelector('dateWarning')).toHaveCount(0);
  }

  async expectPlanFields(plannedDate: string, splitTag: string): Promise<void> {
    await expect(this.findBySelector('date')).toHaveValue(plannedDate);
    await expect(this.findBySelector('tag')).toHaveValue(splitTag);
  }

  async isOpen(): Promise<boolean> {
    return (await this.findBySelector('root').count()) > 0;
  }

  async openPicker(): Promise<void> {
    await this.findBySelector('form').getByRole('button', { name: '+ Упражнение', exact: true }).click();
    await new ExercisePickerBlock(this.page).expectOpen();
  }

  async addExercise(name: string): Promise<void> {
    const picker = new ExercisePickerBlock(this.page);
    await this.openPicker();
    await picker.clickCatalogExercise(name);
    await picker.expectClosed();
    await this.expectLastExercise(name);
  }

  async expectLastExercise(name: string): Promise<void> {
    const titles = this.findBySelector('exerciseCard').locator('strong');
    await expect(titles.last()).toHaveText(`${String(await titles.count())}. ${name}`);
  }

  /** Подходы упражнения: ровно эти пары «повторы, вес» из полей. */
  async expectSets(
    exercisePosition: number,
    sets: readonly (readonly [reps: string, weightKg: string])[]
  ): Promise<void> {
    const rows = this.findBySelector('exerciseCard').nth(exercisePosition).locator(this.getSelector('setRow'));
    await expect(rows).toHaveCount(sets.length);
    for (const [index, [reps, weightKg]] of sets.entries()) {
      await expect(findSetField(rows.nth(index), 'Повторы')).toHaveValue(reps);
      await expect(findSetField(rows.nth(index), 'Вес')).toHaveValue(weightKg);
    }
  }

  async fillSet(exercisePosition: number, setPosition: number, reps: string, weightKg: string): Promise<void> {
    const card = this.findBySelector('exerciseCard').nth(exercisePosition);
    const row = card.locator(this.getSelector('setRow')).nth(setPosition);
    await findSetField(row, 'Повторы').fill(reps);
    await findSetField(row, 'Вес').fill(weightKg);
  }

  private exerciseCard(exerciseName: string): Locator {
    return this.findBySelector('exerciseCard').filter({
      has: this.page.getByText(new RegExp(String.raw`^\d+\. ${exerciseName}$`))
    });
  }

  private setRows(exerciseName: string): Locator {
    return this.exerciseCard(exerciseName).locator(this.getSelector('setRow'));
  }

  private setField(exerciseName: string, setPosition: number, measureName: string): Locator {
    return findSetField(this.setRows(exerciseName).nth(setPosition), measureName);
  }

  async fillReps(exerciseName: string, setPosition: number, reps: string): Promise<void> {
    await findSetField(this.setRows(exerciseName).nth(setPosition), 'Повторы').fill(reps);
  }

  /** Набирает значение по символу: фокус остаётся в поле. */
  async typeMeasureValue(exerciseName: string, setPosition: number, measureName: string, value: string): Promise<void> {
    const input = this.setField(exerciseName, setPosition, measureName);
    await input.clear();
    await input.pressSequentially(value);
  }

  async expectNumericKeyboard(exerciseName: string, setPosition: number, measureName: string): Promise<void> {
    await expect(this.setField(exerciseName, setPosition, measureName)).toHaveAttribute('inputmode', 'numeric');
  }

  /** Подписи стоят один раз над колонками: они над полями первого подхода. */
  async expectColumnLabels(exerciseName: string, labels: readonly string[]): Promise<void> {
    const card = this.exerciseCard(exerciseName);
    await expect(card.locator(this.getSelector('setHead'))).toHaveCount(1);
    await expect(card.locator(this.getSelector('fieldLabel'))).toHaveCount(0);
    await expectLabelsAboveFields(
      card.locator(`${this.getSelector('setHead')} > *`),
      this.setRows(exerciseName).first().locator('input'),
      labels
    );
  }

  async expectFieldLabels(exerciseName: string, setPosition: number, labels: readonly string[]): Promise<void> {
    const row = this.setRows(exerciseName).nth(setPosition);
    await expectLabelPlaces(row.locator(this.getSelector('fieldLabel')), row.locator('input'), labels);
  }

  async expectWholeFieldLabels(exerciseName: string, setPosition: number, labels: readonly string[]): Promise<void> {
    const row = this.setRows(exerciseName).nth(setPosition);
    await expectWholeLabels(row.locator(this.getSelector('fieldLabel')), labels);
  }

  async expectClampedFieldLabel(exerciseName: string, setPosition: number, label: string): Promise<void> {
    const row = this.setRows(exerciseName).nth(setPosition);
    await expectClampedLabel(row.locator(this.getSelector('fieldLabel')), row.locator('input'), label);
  }

  /** Значения подхода и их подписи — над колонками или над полями — стоят по центру полей. */
  async expectCentered(exerciseName: string, setPosition: number): Promise<void> {
    const row = this.setRows(exerciseName).nth(setPosition);
    const heads = this.exerciseCard(exerciseName).locator(`${this.getSelector('setHead')} > *`);
    await expectValuesCentered(row.locator('input'));
    await expectLabelsCentered(heads.or(row.locator(this.getSelector('fieldLabel'))), row.locator('input'));
  }

  async expectFieldGaps(exerciseName: string, setPosition: number, gap: number): Promise<void> {
    await expectFieldGaps(this.setRows(exerciseName).nth(setPosition), gap);
  }

  async expectFieldText(exerciseName: string, setPosition: number, measureName: string, text: string): Promise<void> {
    await expect(this.setField(exerciseName, setPosition, measureName)).toHaveValue(text);
  }

  async expectFieldValid(exerciseName: string, setPosition: number, measureName: string): Promise<void> {
    await expectFieldValid(this.setField(exerciseName, setPosition, measureName));
  }

  /** Клавиша «↑» или «↓» в поле меры. */
  async pressStepKey(exerciseName: string, setPosition: number, measureName: string, arrow: string): Promise<void> {
    await pressStepKey(this.setField(exerciseName, setPosition, measureName), arrow);
  }

  /** Поля каждого подхода упражнения стоят такими рядами, а копирование и «×» целиком видны в первом. */
  async expectSetLayout(exerciseName: string, counts: readonly number[]): Promise<void> {
    const rows = this.setRows(exerciseName);
    await expect(rows).not.toHaveCount(0);
    for (const row of await rows.all()) {
      await expectFieldRows(row, counts);
      await expectButtonsBesideFirstRow(row, [/^Скопировать подход /, /^Удалить подход /]);
    }
  }

  async expectNoHorizontalScroll(): Promise<void> {
    await expectNoHorizontalScrollAround(this.findBySelector('root'));
  }

  async addSet(exerciseName: string): Promise<void> {
    await this.exerciseCard(exerciseName)
      .getByRole('button', { name: /^Добавить подход в упражнение \d+$/ })
      .click();
  }

  /** Строка подхода и её кнопка копирования: в доступном имени номер упражнения из заголовка карточки. */
  private async findCopySet(
    exerciseName: string,
    setPosition: number
  ): Promise<{ readonly row: Locator; readonly button: Locator }> {
    const title = await this.exerciseCard(exerciseName).locator('strong').textContent();
    const row = this.setRows(exerciseName).nth(setPosition);
    const name = `Скопировать подход ${setPosition + 1} у упражнения ${Number.parseInt(title ?? '', 10)}`;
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

  /** Поля каждого подхода целиком: «Вес —, Повторы 15». */
  async expectSetFields(exerciseName: string, sets: readonly string[]): Promise<void> {
    const rows = this.setRows(exerciseName);
    await expect(rows).toHaveCount(sets.length);
    for (const [index, fields] of sets.entries()) {
      expect(await readSetFields(rows.nth(index))).toBe(fields);
    }
  }

  async save(): Promise<void> {
    await this.findBySelector('save').click();
  }

  async moveExerciseDown(exerciseName: string): Promise<void> {
    await this.page.getByRole('button', { name: `Переместить упражнение ${exerciseName} вниз`, exact: true }).click();
  }

  /** Нажимает «Сохранить», ждёт ошибку формы и проверяет, что запрос записи плана не ушёл. */
  async saveWithoutRequest(): Promise<void> {
    let sent = 0;
    const listener = (request: Request): void => {
      if (isPlanWrite(request)) {
        sent += 1;
      }
    };

    this.page.on('request', listener);
    try {
      await this.findBySelector('save').click();
      await expect(this.findBySelector('error')).toBeVisible();
    } finally {
      this.page.off('request', listener);
    }
    expect(sent).toBe(0);
  }

  async saveAndWaitForResponse(): Promise<void> {
    const responsePromise = this.page.waitForResponse(
      response =>
        response.url().includes('/api/clients/') &&
        response.url().includes('/plans') &&
        ['POST', 'PATCH'].includes(response.request().method())
    );
    await this.findBySelector('save').click();
    const response = await responsePromise;
    expect(response.ok()).toBe(true);
  }

  async expectExerciseCount(count: number): Promise<void> {
    await expect(this.findBySelector('exerciseCard')).toHaveCount(count);
  }

  async expectExerciseNames(names: readonly string[]): Promise<void> {
    await expect(this.findBySelector('exerciseCard').locator('strong')).toHaveText(
      names.map((name, index) => `${String(index + 1)}. ${name}`)
    );
  }

  async expectErrorText(text: string): Promise<void> {
    await expect(this.findBySelector('error')).toHaveText(text);
  }

  async expectError(): Promise<void> {
    await expect(this.findBySelector('error')).toBeVisible();
  }
}
