import { expect } from '@playwright/test';
import type { Locator, Page as PlaywrightPage } from 'playwright';

import { Block } from '../../../classes/Block';

export class ExercisesArchiveBlock extends Block {
  readonly selectors = {
    root: '.Exercises-Archive',
    emptyState: '.Exercises-ArchiveEmpty',
    item: '.Exercises-ArchiveItem',
    exerciseName: '.Exercises-ArchiveName',
    error: '.Exercises-ArchiveError'
  };

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  async waitForListReady(): Promise<void> {
    await this.waitForVisible();
    await this.page.locator('.Exercises-ArchiveEmpty, .Exercises-ArchiveName').first().waitFor({ state: 'visible' });
  }

  async getExerciseNames(): Promise<string[]> {
    const texts = await this.findAllBySelector('exerciseName').allTextContents();
    return texts.map(text => text.trim());
  }

  /** Упражнения архива идут ровно в этом порядке. */
  async expectExerciseNames(names: readonly string[]): Promise<void> {
    await this.waitForListReady();
    await expect(this.findAllBySelector('exerciseName')).toHaveText([...names]);
  }

  async expectEmptyState(text: string): Promise<void> {
    await expect(this.findBySelector('emptyState')).toHaveText(text);
  }

  async expectError(text: string): Promise<void> {
    await expect(this.findBySelector('error')).toHaveText(text);
  }

  async restore(name: string): Promise<void> {
    await this.restoreButton(name).click();
    await expect(this.findBySelector('exerciseName').getByText(name, { exact: true })).toHaveCount(0);
  }

  async restoreExpectingError(name: string): Promise<void> {
    await this.restoreButton(name).click();
    await expect(this.findBySelector('error')).toBeVisible();
  }

  async failNextRestore(status: number): Promise<void> {
    await this.page.route(/\/api\/exercises\/[^/]+$/, async route => {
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

  async clickDeleteByName(name: string): Promise<void> {
    await this.waitForListReady();
    await this.deleteButton(name).click();
  }

  /** Кнопки строки упражнения ровно с этими подписями. */
  async expectItemButtons(name: string, labels: readonly string[]): Promise<void> {
    await this.waitForListReady();
    const item = this.findAllBySelector('item').filter({
      has: this.page.locator(this.selectors.exerciseName).getByText(name, { exact: true })
    });
    await expect(item).toHaveCount(1);
    await expect(item.getByRole('button')).toHaveText([...labels]);
    for (const label of labels) {
      await expect(item.getByRole('button', { name: `${label} ${name}`, exact: true })).toBeVisible();
    }
  }

  private deleteButton(name: string): Locator {
    return this.findBySelector('root').getByRole('button', { name: `Удалить ${name}`, exact: true });
  }

  private restoreButton(name: string): Locator {
    return this.page.getByRole('button', { name: `Вернуть ${name}`, exact: true });
  }
}
