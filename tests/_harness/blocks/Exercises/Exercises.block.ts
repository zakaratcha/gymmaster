import { expect } from '@playwright/test';
import type { Page as PlaywrightPage } from 'playwright';

import { Block } from '../../classes/Block';
import { ExerciseFilterBlock } from '../ExerciseFilter/ExerciseFilter.block';

export class ExercisesBlock extends Block {
  readonly selectors = {
    root: '.Exercises',
    title: '.Exercises-Title',
    fab: '.Exercises-Fab',
    error: '.Exercises-Error',
    viewSwitch: '.Exercises-ViewSwitch'
  };

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  async clickFab(): Promise<void> {
    await this.findBySelector('fab').click();
  }

  async search(query: string): Promise<void> {
    await new ExerciseFilterBlock(this.page).search(query);
  }

  async openArchive(): Promise<void> {
    await this.switchView('Архив');
    await this.findBySelector('root').locator('.Exercises-Archive').waitFor({ state: 'visible' });
  }

  async openActiveList(): Promise<void> {
    await this.switchView('Справочник');
    await this.findBySelector('root').locator('.ExerciseList').waitFor({ state: 'visible' });
  }

  async getTitle(): Promise<string> {
    const title = await this.findBySelector('title').textContent();
    return title ?? '';
  }

  async waitForListReady(): Promise<void> {
    await this.waitForVisible();
    const content = this.findBySelector('root').locator('.Exercises-Content');
    const loading = content.locator('.Exercises-Loading');
    if (await loading.isVisible()) {
      await loading.waitFor({ state: 'hidden' });
    }
    await content.locator('.ExerciseList, .Exercises-Archive').waitFor({ state: 'visible' });
  }

  /** Сколько упражнений с этим названием в рабочем списке. */
  async expectActiveCount(name: string, count: number): Promise<void> {
    await this.waitForListReady();
    await expect(
      this.findBySelector('root').locator('.ExerciseList-RowName').getByText(name, { exact: true })
    ).toHaveCount(count);
  }

  async expectRoot(): Promise<void> {
    await expect(this.findBySelector('root')).toBeVisible();
  }

  private async switchView(name: string): Promise<void> {
    await this.waitForListReady();
    await this.findBySelector('viewSwitch').getByRole('button', { name, exact: true }).click();
  }
}
