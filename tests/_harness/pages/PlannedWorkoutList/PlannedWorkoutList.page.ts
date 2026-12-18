import { expect } from '@playwright/test';
import type { Locator, Page as PlaywrightPage } from 'playwright';

import { Page } from '../../classes/Page';

export class PlannedWorkoutListPage extends Page {
  readonly title = 'Планы';
  readonly url = '/clients';
  readonly selectors = {
    root: '.PlannedWorkoutList',
    title: '.PlannedWorkoutList-Title',
    upcoming: '.PlannedWorkoutList-Content > .PlannedWorkoutList-List',
    past: '.PlannedWorkoutList-Past',
    pastTitle: '.PlannedWorkoutList-PastTitle',
    empty: '.PlannedWorkoutList-Empty',
    create: '.PlannedWorkoutList-Create',
    deleteDialog: 'dialog.PlannedWorkoutList-DeleteDialog'
  } as const;

  constructor(page: PlaywrightPage) {
    super(page);
  }

  override async open(clientId: string): Promise<void> {
    await super.open(`/${clientId}/plans`);
    await this.waitForReady();
  }

  async waitForReady(): Promise<void> {
    await this.waitForVisible();
    await this.page
      .locator('.PlannedWorkoutList-List, .PlannedWorkoutList-Empty, .PlannedWorkoutList-ErrorBlock')
      .first()
      .waitFor();
  }

  async expectPlan(splitTag: string): Promise<void> {
    await expect(this.findPlanRow('upcoming', splitTag)).toHaveCount(1);
  }

  async expectPastPlan(splitTag: string, date: string): Promise<void> {
    await this.expectPastTitle();
    const row = this.findPlanRow('past', splitTag);
    await expect(row).toHaveCount(1);
    await expect(row.locator('.PlannedWorkoutList-Date')).toHaveText(date);
  }

  async expectPastTags(splitTags: readonly string[]): Promise<void> {
    await this.expectPastTitle();
    await expect(this.findBySelector('past').locator('.PlannedWorkoutList-Details strong')).toHaveText([...splitTags]);
  }

  /** До конца загрузки раздела нет при любых данных, поэтому сначала ждёт предстоящие планы или пустое состояние. */
  async expectNoPast(): Promise<void> {
    await expect(this.findBySelector('upcoming').or(this.findBySelector('empty'))).toBeVisible();
    await expect(this.findBySelector('past')).toHaveCount(0);
  }

  async clickBack(): Promise<void> {
    await this.page.locator('.PlannedWorkoutList-Back').click();
  }

  async expectEmpty(): Promise<void> {
    await expect(this.findBySelector('empty')).toContainText('Нет предстоящих планов');
  }

  async clickCreate(): Promise<void> {
    await this.findBySelector('create').first().click();
  }

  async openPlanByTag(splitTag: string): Promise<void> {
    await this.findPlanRow('upcoming', splitTag).click();
  }

  async openPastPlanByTag(splitTag: string): Promise<void> {
    await this.findPlanRow('past', splitTag).click();
  }

  async deletePlanByTag(splitTag: string): Promise<void> {
    await this.deletePlan('upcoming', splitTag);
  }

  async deletePastPlanByTag(splitTag: string): Promise<void> {
    await this.deletePlan('past', splitTag);
  }

  private findPlanRow(list: 'upcoming' | 'past', splitTag: string): Locator {
    return this.findBySelector(list)
      .locator('.PlannedWorkoutList-Row')
      .filter({ has: this.page.getByText(splitTag, { exact: true }) });
  }

  private async expectPastTitle(): Promise<void> {
    await expect(this.findBySelector('pastTitle')).toHaveText('Прошедшие');
  }

  /** Окно закрывается только после успешного ответа, поэтому следующий шаг может перезагрузить страницу. */
  private async deletePlan(list: 'upcoming' | 'past', splitTag: string): Promise<void> {
    await this.findBySelector(list)
      .getByRole('button', { name: `Удалить план ${splitTag}`, exact: true })
      .click();
    const dialog = this.findBySelector('deleteDialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Удалить', exact: true }).click();
    await expect(dialog).toHaveCount(0);
  }
}
