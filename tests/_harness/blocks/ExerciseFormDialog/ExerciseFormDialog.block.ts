import { expect } from '@playwright/test';
import type { Locator, Page as PlaywrightPage } from 'playwright';

import { Block } from '../../classes/Block';

const CUSTOM_TAGS_URL = '**/api/exercises/custom-tags';

/** Подпись поля тегов в форме. */
export type ExerciseTagField = 'Группы мышц' | 'Оборудование' | 'Свои теги';

export class ExerciseFormDialogBlock extends Block {
  readonly selectors = {
    root: 'dialog.ExerciseFormDialog',
    nameInput: '.ExerciseFormDialog [name="name"]',
    notesInput: '.ExerciseFormDialog [name="notes"]',
    submitButton: '.ExerciseFormDialog-Submit',
    cancelButton: '.ExerciseFormDialog-Cancel',
    error: '.ExerciseFormDialog-Error'
  };

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  async expectCreateDialog(): Promise<void> {
    await this.waitForVisible();
    await expect(this.findBySelector('root')).toHaveJSProperty('open', true);
    await expect(this.findBySelector('root')).toHaveAccessibleName('Новое упражнение');
  }

  async expectEditDialog(): Promise<void> {
    await this.waitForVisible();
    await expect(this.findBySelector('root')).toHaveJSProperty('open', true);
    await expect(this.findBySelector('root')).toHaveAccessibleName('Редактирование упражнения');
  }

  async fillFields(name: string, notes?: string): Promise<void> {
    await this.findBySelector('nameInput').fill(name);
    await this.findBySelector('notesInput').fill(notes ?? '');
  }

  /** Точное значение поля: текст строки списка браузер и `toHaveText` показали бы без лишних пробелов. */
  async expectName(name: string): Promise<void> {
    await expect(this.findBySelector('nameInput')).toHaveValue(name);
  }

  async submit(): Promise<void> {
    await this.findBySelector('submitButton').click();
  }

  async cancel(): Promise<void> {
    await this.findBySelector('cancelButton').click();
  }

  async selectTags(field: ExerciseTagField, names: readonly string[]): Promise<void> {
    for (const name of names) {
      const chip = this.tagChip(field, name);
      await expect(chip).not.toBeChecked();
      await chip.click();
    }
  }

  async unselectTag(field: ExerciseTagField, name: string): Promise<void> {
    const chip = this.tagChip(field, name);
    await expect(chip).toBeChecked();
    await chip.click();
  }

  async fillCustomTag(text: string): Promise<void> {
    await this.customTagInput().fill(text);
  }

  async pressEnterInCustomTag(): Promise<void> {
    await this.customTagInput().press('Enter');
  }

  async clickAddCustomTag(): Promise<void> {
    await this.tagField('Свои теги').getByRole('button', { name: 'Добавить', exact: true }).click();
  }

  /** Выбраны ровно эти теги поля в этом порядке, остальные сняты. */
  async expectSelectedTags(field: ExerciseTagField, names: readonly string[]): Promise<void> {
    await this.expectChipNames(this.tagField(field).getByRole('checkbox', { checked: true }), names);
  }

  /** Поле показывает ровно эти теги в этом порядке, выбранные и нет. */
  async expectOfferedTags(field: ExerciseTagField, names: readonly string[]): Promise<void> {
    await this.expectChipNames(this.tagField(field).getByRole('checkbox'), names);
  }

  /** Запрос списка своих тегов отвечает 500 до конца сценария. */
  async failCustomTagsRequest(): Promise<void> {
    await this.page.route(CUSTOM_TAGS_URL, async route => {
      await route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"internal"}' });
    });
  }

  private async expectChipNames(chips: Locator, names: readonly string[]): Promise<void> {
    await expect
      .poll(
        async () =>
          await chips.evaluateAll(inputs => inputs.map(input => input.closest('label')?.textContent?.trim() ?? ''))
      )
      .toEqual([...names]);
  }

  private tagField(field: ExerciseTagField): Locator {
    return this.findBySelector('root').getByRole('group', { name: field, exact: true });
  }

  private tagChip(field: ExerciseTagField, name: string): Locator {
    return this.tagField(field).getByRole('checkbox', { name, exact: true });
  }

  private customTagInput(): Locator {
    return this.tagField('Свои теги').getByLabel('Новый тег', { exact: true });
  }
}
