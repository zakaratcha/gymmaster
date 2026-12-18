import { expect } from '@playwright/test';
import type { Locator, Page as PlaywrightPage } from 'playwright';

import { Block } from '../../classes/Block';
import {
  type ExerciseTagField,
  expectOfferedTags,
  expectSelectedTags,
  findTagField,
  selectTags,
  unselectTag
} from '../../utils/exerciseTagFields';

const CUSTOM_TAGS_URL = '**/api/exercises/custom-tags';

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

  async expectNotes(notes: string): Promise<void> {
    await expect(this.findBySelector('notesInput')).toHaveValue(notes);
  }

  async submit(): Promise<void> {
    await this.findBySelector('submitButton').click();
  }

  async cancel(): Promise<void> {
    await this.findBySelector('cancelButton').click();
  }

  async selectTags(field: ExerciseTagField, names: readonly string[]): Promise<void> {
    await selectTags(this.findBySelector('root'), field, names);
  }

  async unselectTag(field: ExerciseTagField, name: string): Promise<void> {
    await unselectTag(this.findBySelector('root'), field, name);
  }

  async fillCustomTag(text: string): Promise<void> {
    await this.customTagInput().fill(text);
  }

  async pressEnterInCustomTag(): Promise<void> {
    await this.customTagInput().press('Enter');
  }

  async clickAddCustomTag(): Promise<void> {
    await this.customTagField().getByRole('button', { name: 'Добавить', exact: true }).click();
  }

  /** Выбраны ровно эти теги поля в этом порядке, остальные сняты. */
  async expectSelectedTags(field: ExerciseTagField, names: readonly string[]): Promise<void> {
    await expectSelectedTags(this.findBySelector('root'), field, names);
  }

  /** Поле показывает ровно эти теги в этом порядке, выбранные и нет. */
  async expectOfferedTags(field: ExerciseTagField, names: readonly string[]): Promise<void> {
    await expectOfferedTags(this.findBySelector('root'), field, names);
  }

  /** Запрос списка своих тегов отвечает 500 до конца сценария. */
  async failCustomTagsRequest(): Promise<void> {
    await this.page.route(CUSTOM_TAGS_URL, async route => {
      await route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"internal"}' });
    });
  }

  private customTagField(): Locator {
    return findTagField(this.findBySelector('root'), 'Свои теги');
  }

  private customTagInput(): Locator {
    return this.customTagField().getByLabel('Новый тег', { exact: true });
  }
}
