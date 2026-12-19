import { expect } from '@playwright/test';
import type { Locator, Page as PlaywrightPage } from 'playwright';

import { Block } from '../../classes/Block';
import { expectWholeTexts } from '../../utils/setLayout';

export class PreviousWorkoutComparisonBlock extends Block {
  readonly selectors = {
    root: '.PreviousWorkoutComparison',
    header: '.PreviousWorkoutComparison-Header',
    dates: '.PreviousWorkoutComparison-Dates',
    summary: '.PreviousWorkoutComparison-Summary',
    row: '.PreviousWorkoutComparison-Row',
    lineLabel: '.PreviousWorkoutComparison-LineLabel',
    lineValue: '.PreviousWorkoutComparison-LineValue',
    empty: '.PreviousWorkoutComparison-Empty'
  } as const;

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  async waitForReady(): Promise<void> {
    await this.waitForVisible();
    await this.page
      .locator('.PreviousWorkoutComparison-Summary, .PreviousWorkoutComparison-Empty, .PreviousWorkoutComparison-Error')
      .first()
      .waitFor({ state: 'visible' });
  }

  private rowByName(exerciseName: string): Locator {
    return this.findBySelector('row').filter({ hasText: exerciseName });
  }

  async expectTag(splitTag: string): Promise<void> {
    const header = this.findBySelector('header');
    await expect(header).toContainText(`Сравнение: ${splitTag}`);
    await expect(header.getByRole('link', { name: 'Вернуться к тренировке', exact: true })).toBeVisible();
  }

  async expectDates(): Promise<void> {
    const dates = this.findBySelector('dates');
    await expect(dates).toContainText(/Текущая: \d{2}\.\d{2}\.\d{4}/);
    await expect(dates).toContainText(/Прошлая: \d{2}\.\d{2}\.\d{4}/);
  }

  async expectSummary(previousVolume: string, currentVolume: string, delta: string): Promise<void> {
    const summary = this.findBySelector('summary');
    await expect(summary).toContainText('прошлая');
    await expect(summary).toContainText(previousVolume);
    await expect(summary).toContainText('текущая');
    await expect(summary).toContainText(currentVolume);
    await expect(summary).toContainText('Δ объём');
    await expect(summary).toContainText(delta);
  }

  /** Без `delta` у строки нет и самой подписи «Δ объём». */
  async expectRow(exerciseName: string, previousText: string, currentText: string, delta?: string): Promise<void> {
    const row = this.rowByName(exerciseName);
    await expect(row).toHaveCount(1);
    await expect(row.locator(this.getSelector('lineLabel'))).toHaveText([
      'прошлая',
      'текущая',
      ...(delta === undefined ? [] : ['Δ объём'])
    ]);
    await expect(row.locator(this.getSelector('lineValue'))).toHaveText([
      previousText,
      currentText,
      ...(delta === undefined ? [] : [delta])
    ]);
  }

  /** Прошлая, текущая и разница объёма. */
  async expectWholeRow(exerciseName: string): Promise<void> {
    await expectWholeTexts(this.rowByName(exerciseName).locator(this.getSelector('lineValue')), 3);
  }

  async expectRowAt(
    rowPosition: number,
    exerciseName: string,
    previousText: string,
    currentText: string
  ): Promise<void> {
    const row = this.findBySelector('row').nth(rowPosition);
    await expect(row).toContainText(exerciseName);

    const values = row.locator(this.getSelector('lineValue'));
    await expect(values.nth(0)).toHaveText(previousText);
    await expect(values.nth(1)).toHaveText(currentText);
  }

  async expectRowCount(count: number): Promise<void> {
    await expect(this.findBySelector('row')).toHaveCount(count);
  }

  async expectNoRow(exerciseName: string): Promise<void> {
    await this.waitForReady();
    await expect(this.rowByName(exerciseName)).toHaveCount(0);
  }
}
