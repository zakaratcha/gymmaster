import { expect } from '@playwright/test';
import type { Locator, Page as PlaywrightPage } from 'playwright';

import { Block } from '../../classes/Block';
import {
  type ExerciseTagField,
  expectOfferedTags,
  expectSelectedTags,
  findTagField,
  selectTags
} from '../../utils/exerciseTagFields';

/** Фильтр упражнений: на экране «Упражнения» или в открытом окне, на странице он один. */
export class ExerciseFilterBlock extends Block {
  readonly selectors = {
    root: '.ExerciseFilter'
  };

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  async open(): Promise<void> {
    await expect(this.toggle()).toHaveAttribute('aria-expanded', 'false');
    await this.toggle().click();
    await expect(this.field('Группы мышц')).toBeVisible();
  }

  async collapse(): Promise<void> {
    await expect(this.toggle()).toHaveAttribute('aria-expanded', 'true');
    await this.toggle().click();
    await this.expectFieldsHidden();
  }

  async search(query: string): Promise<void> {
    await this.searchInput().fill(query);
  }

  async selectTags(field: ExerciseTagField, names: readonly string[]): Promise<void> {
    await selectTags(this.root(), field, names);
  }

  async reset(): Promise<void> {
    await this.resetButton().click();
  }

  async expectQuery(query: string): Promise<void> {
    await expect(this.searchInput()).toHaveValue(query);
  }

  async expectSearchNotFocused(): Promise<void> {
    await expect(this.searchInput()).toBeVisible();
    await expect(this.searchInput()).not.toBeFocused();
  }

  async expectSelectedTags(field: ExerciseTagField, names: readonly string[]): Promise<void> {
    await expectSelectedTags(this.root(), field, names);
  }

  async expectOfferedTags(field: ExerciseTagField, names: readonly string[]): Promise<void> {
    await expectOfferedTags(this.root(), field, names);
  }

  /** Ни одного тега: ни числа на кнопке, ни «Сбросить», ни отмеченных значений в открытых полях. */
  async expectNoTagsSelected(): Promise<void> {
    await this.expectTagCount(0);
    await this.expectNoReset();
    await expect(this.root().getByRole('checkbox', { checked: true })).toHaveCount(0);
  }

  async expectTagCount(count: number): Promise<void> {
    await expect(this.toggle()).toHaveText(count > 0 ? `Фильтр · ${String(count)}` : 'Фильтр');
  }

  async expectFieldVisible(field: ExerciseTagField): Promise<void> {
    await expect(this.field(field)).toBeVisible();
  }

  async expectNoField(field: ExerciseTagField): Promise<void> {
    await expect(this.root()).toBeVisible();
    await expect(this.field(field)).toHaveCount(0);
  }

  async expectFieldsHidden(): Promise<void> {
    await expect(this.toggle()).toHaveAttribute('aria-expanded', 'false');
    await expect(this.root().getByRole('group')).toHaveCount(0);
  }

  /** Строка ввода в фильтре одна — поиск. */
  async expectNoTagEntry(): Promise<void> {
    await expect(this.field('Свои теги')).toBeVisible();
    await expect(this.root().getByRole('textbox')).toHaveCount(1);
    await expect(this.root().getByRole('button', { name: 'Добавить', exact: true })).toHaveCount(0);
  }

  async expectNoReset(): Promise<void> {
    await expect(this.toggle()).toBeVisible();
    await expect(this.resetButton()).toHaveCount(0);
  }

  async expectSearchAndToggleInViewport(): Promise<void> {
    await expect(this.searchInput()).toBeInViewport({ ratio: 1 });
    await expect(this.toggle()).toBeInViewport({ ratio: 1 });
  }

  async expectAbsent(): Promise<void> {
    await expect(this.root()).toHaveCount(0);
  }

  private root(): Locator {
    return this.findBySelector('root');
  }

  private searchInput(): Locator {
    return this.root().getByRole('textbox', { name: 'Поиск упражнения', exact: true });
  }

  private toggle(): Locator {
    return this.root().getByRole('button', { name: /^Фильтр/ });
  }

  private resetButton(): Locator {
    return this.root().getByRole('button', { name: 'Сбросить', exact: true });
  }

  private field(field: ExerciseTagField): Locator {
    return findTagField(this.root(), field);
  }
}
