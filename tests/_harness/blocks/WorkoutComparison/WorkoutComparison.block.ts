import { expect } from '@playwright/test';
import type { Locator, Page as PlaywrightPage } from 'playwright';

import { Block } from '../../classes/Block';
import { expectWholeTexts } from '../../utils/setLayout';

export class WorkoutComparisonBlock extends Block {
  readonly selectors = {
    root: '.WorkoutComparison',
    title: '.WorkoutComparison-Title',
    summary: '.WorkoutComparison-Summary',
    summaryLine: '.WorkoutComparison-Summary .WorkoutComparison-Line',
    row: '.WorkoutComparison-Row',
    status: '.WorkoutComparison-Status',
    lineLabel: '.WorkoutComparison-LineLabel',
    lineValue: '.WorkoutComparison-LineValue',
    empty: '.WorkoutComparison-Empty'
  } as const;

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  async waitForReady(): Promise<void> {
    await this.waitForVisible();
    await this.page
      .locator('.WorkoutComparison-Summary, .WorkoutComparison-Empty')
      .first()
      .waitFor({ state: 'visible' });
  }

  private rowByName(exerciseName: string): Locator {
    return this.findBySelector('row').filter({ hasText: exerciseName });
  }

  async expectRow(exerciseName: string, planText: string, factText: string): Promise<void> {
    const row = this.rowByName(exerciseName);
    await expect(row).toHaveCount(1);

    await expect(row.locator(this.getSelector('lineLabel')).nth(0)).toHaveText('план');
    await expect(row.locator(this.getSelector('lineLabel')).nth(1)).toHaveText('факт');
    await expect(row.locator(this.getSelector('lineValue')).nth(0)).toHaveText(planText);
    await expect(row.locator(this.getSelector('lineValue')).nth(1)).toHaveText(factText);
  }

  async expectVolume(exerciseName: string, volume: string): Promise<void> {
    const row = this.rowByName(exerciseName);
    await expect(row.locator(this.getSelector('lineLabel'))).toHaveText(['план', 'факт', 'объём']);
    await expect(row.locator(this.getSelector('lineValue')).nth(2)).toHaveText(volume);
  }

  async expectNoVolume(exerciseName: string): Promise<void> {
    await expect(this.rowByName(exerciseName).locator(this.getSelector('lineLabel'))).toHaveText(['план', 'факт']);
  }

  /** План и факт — первые два значения строки; у упражнения с объёмом есть и третье. */
  async expectWholeRow(exerciseName: string): Promise<void> {
    await expectWholeTexts(this.rowByName(exerciseName).locator(this.getSelector('lineValue')), 3);
  }

  async expectRowAt(rowPosition: number, exerciseName: string, planText: string, factText: string): Promise<void> {
    const row = this.findBySelector('row').nth(rowPosition);
    await expect(row).toContainText(exerciseName);

    const values = row.locator(this.getSelector('lineValue'));
    await expect(values.nth(0)).toHaveText(planText);
    await expect(values.nth(1)).toHaveText(factText);
  }

  async expectStatusAt(rowPosition: number, status: string): Promise<void> {
    await expect(this.findBySelector('row').nth(rowPosition).locator(this.getSelector('status'))).toHaveText(status);
  }

  async expectStatus(exerciseName: string, status: string): Promise<void> {
    await expect(this.rowByName(exerciseName).locator('.WorkoutComparison-Status')).toHaveText(status);
  }

  async expectSummary(planText: string, factText: string): Promise<void> {
    const lines = this.findBySelector('summaryLine');
    await expect(lines.nth(0)).toContainText('план');
    await expect(lines.nth(0)).toContainText(planText);
    await expect(lines.nth(1)).toContainText('факт');
    await expect(lines.nth(1)).toContainText(factText);
  }

  async openExerciseHistory(exerciseName: string): Promise<void> {
    await this.rowByName(exerciseName)
      .getByRole('link', { name: `История упражнения ${exerciseName}`, exact: true })
      .click();
  }

  async expectNoPlan(): Promise<void> {
    await expect(this.findBySelector('empty')).toBeVisible();
  }
}
