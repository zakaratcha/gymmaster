import { expect } from '@playwright/test';
import type { Page as PlaywrightPage } from 'playwright';

import { Block } from '../../classes/Block';
import { AlphabeticalListBlock } from '../AlphabeticalList/AlphabeticalList.block';

export class ExerciseListBlock extends Block {
  readonly selectors = {
    root: '.ExerciseList',
    emptyState: '.ExerciseList-Empty',
    exerciseRow: '.ExerciseList-RowName',
    exerciseRowButton: '.ExerciseList-Row'
  };

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  async getExerciseNames(): Promise<string[]> {
    const rows = this.findAllBySelector('exerciseRow');
    const texts = await rows.allTextContents();
    return texts.map(text => text.trim());
  }

  async getEmptyStateText(): Promise<string | null> {
    const empty = this.findBySelector('emptyState');
    if (!(await empty.isVisible())) {
      return null;
    }

    const text = await empty.textContent();
    return text?.trim() ?? null;
  }

  async clickExerciseByName(name: string): Promise<void> {
    await this.waitForListReady();
    await this.findBySelector('root')
      .locator(this.selectors.exerciseRowButton)
      .filter({ has: this.page.getByText(name, { exact: true }) })
      .click();
  }

  async clickDeleteByName(name: string): Promise<void> {
    await this.waitForListReady();
    await this.page.getByRole('button', { name: `Удалить ${name}`, exact: true }).click();
  }

  async expectNoArchiveButtons(): Promise<void> {
    await this.waitForListReady();
    await expect(this.findBySelector('root').getByRole('button', { name: /архивировать/i })).toHaveCount(0);
  }

  /** Строки рабочего списка идут ровно в этом порядке. */
  async expectExerciseNames(names: readonly string[]): Promise<void> {
    await this.waitForListReady();
    await expect(this.findAllBySelector('exerciseRow')).toHaveText([...names]);
  }

  async scrollToRow(name: string): Promise<void> {
    await this.waitForListReady();
    await this.list().item(name).scrollIntoViewIfNeeded();
  }

  async expectRowOutOfViewport(name: string): Promise<void> {
    await this.waitForListReady();
    await expect(this.list().item(name)).not.toBeInViewport();
  }

  async expectRowInViewport(name: string): Promise<void> {
    await this.list().expectInViewport(name);
  }

  async expectRowInViewportNow(name: string): Promise<void> {
    await this.list().expectInViewportNow(name);
  }

  async expectRowHighlighted(name: string): Promise<void> {
    await this.list().expectHighlighted(name);
  }

  async expectRowNotHighlighted(name: string): Promise<void> {
    await this.list().expectNotHighlighted(name);
  }

  async expectNoRowHighlighted(): Promise<void> {
    await this.waitForListReady();
    await this.list().expectNoneHighlighted();
  }

  async expectRowHighlightWithoutMotion(name: string): Promise<void> {
    await this.list().expectHighlightWithoutMotion(name);
  }

  async waitForListReady(): Promise<void> {
    await this.waitForVisible();
    await this.findBySelector('root')
      .locator('.ExerciseList-Empty, .ExerciseList-RowName')
      .first()
      .waitFor({ state: 'visible' });
  }

  private list(): AlphabeticalListBlock {
    return new AlphabeticalListBlock(this.page, this.findBySelector('root'), this.selectors.exerciseRow);
  }
}
