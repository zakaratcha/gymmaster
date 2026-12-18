import { type DataTable, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import type { CustomWorld } from '../../world';
import { ExerciseFormDialogBlock } from '../ExerciseFormDialog/ExerciseFormDialog.block';
import { ExerciseListBlock } from '../ExerciseList/ExerciseList.block';
import { ExercisesArchiveDialogBlock } from './ArchiveDialog/Exercises-ArchiveDialog.block';
import { ExercisesBlock } from './Exercises.block';

When('я ищу упражнение {string}', async function (this: CustomWorld, query: string) {
  const block = new ExercisesBlock(this.page);
  await block.waitForListReady();
  await block.search(query);
});

When('я открываю форму добавления упражнения', async function (this: CustomWorld) {
  const block = new ExercisesBlock(this.page);
  await block.waitForListReady();
  await block.clickFab();
  const form = new ExerciseFormDialogBlock(this.page);
  await form.expectCreateDialog();
});

When('я создаю упражнение с именем {string} через форму', async function (this: CustomWorld, name: string) {
  const form = new ExerciseFormDialogBlock(this.page);
  await form.fillFields(name);
  await form.submit();
  await form.waitForHidden();
});

When(
  'я создаю упражнение с именем {string} и заметками {string} через форму',
  async function (this: CustomWorld, name: string, notes: string) {
    const form = new ExerciseFormDialogBlock(this.page);
    await form.fillFields(name, notes);
    await form.submit();
    await form.waitForHidden();
  }
);

When('я открываю редактирование упражнения {string}', async function (this: CustomWorld, name: string) {
  const list = new ExerciseListBlock(this.page);
  await list.clickExerciseByName(name);
  const form = new ExerciseFormDialogBlock(this.page);
  await form.expectEditDialog();
});

When(
  'я ввожу в форме редактирования имя {string} и заметки {string}',
  async function (this: CustomWorld, name: string, notes: string) {
    const form = new ExerciseFormDialogBlock(this.page);
    await form.fillFields(name, notes);
  }
);

When('я сохраняю упражнение', async function (this: CustomWorld) {
  const form = new ExerciseFormDialogBlock(this.page);
  await form.submit();
  await form.waitForHidden();
});

When('я архивирую упражнение {string}', async function (this: CustomWorld, name: string) {
  const list = new ExerciseListBlock(this.page);
  await list.clickArchiveByName(name);
  const dialog = new ExercisesArchiveDialogBlock(this.page);
  await dialog.confirm();
});

When('я перезагружаю страницу упражнений', async function (this: CustomWorld) {
  await this.page.reload();
  await new ExercisesBlock(this.page).waitForListReady();
});

Then('отображается экран упражнений', async function (this: CustomWorld) {
  const block = new ExercisesBlock(this.page);
  await block.waitForVisible();
  expect(await block.getTitle()).toBe('Упражнения');
});

Then('на экране упражнений отображается упражнение {string}', async function (this: CustomWorld, name: string) {
  const list = new ExerciseListBlock(this.page);
  await list.waitForListReady();
  expect(await list.getExerciseNames()).toContain(name);
});

Then('на экране упражнений не отображается упражнение {string}', async function (this: CustomWorld, name: string) {
  const list = new ExerciseListBlock(this.page);
  await list.waitForListReady();
  expect(await list.getExerciseNames()).not.toContain(name);
});

Then('на экране упражнений отображается подсказка {string}', async function (this: CustomWorld, text: string) {
  const list = new ExerciseListBlock(this.page);
  await list.waitForListReady();
  expect(await list.getEmptyStateText()).toBe(text);
});

Then(
  'рабочий список содержит {int} упражнение/упражнения {string}',
  async function (this: CustomWorld, count: number, name: string) {
    await new ExercisesBlock(this.page).expectActiveCount(name, count);
  }
);

Then('рабочий список упражнений идёт в порядке:', async function (this: CustomWorld, table: DataTable) {
  await new ExerciseListBlock(this.page).expectExerciseNames(table.raw().flat());
});

Then('строка упражнения {string} видна в окне', async function (this: CustomWorld, name: string) {
  await new ExerciseListBlock(this.page).expectRowInViewport(name);
});

Then('строка упражнения {string} видна в окне сразу', async function (this: CustomWorld, name: string) {
  await new ExerciseListBlock(this.page).expectRowInViewportNow(name);
});

Then('строка упражнения {string} подсвечена', async function (this: CustomWorld, name: string) {
  await new ExerciseListBlock(this.page).expectRowHighlighted(name);
});

Then('строка упражнения {string} не подсвечена', async function (this: CustomWorld, name: string) {
  await new ExerciseListBlock(this.page).expectRowNotHighlighted(name);
});

Then('ни одна строка списка упражнений не подсвечена', async function (this: CustomWorld) {
  await new ExerciseListBlock(this.page).expectNoRowHighlighted();
});

Then(
  'у подсветки строки упражнения {string} нет анимации и перехода',
  async function (this: CustomWorld, name: string) {
    await new ExerciseListBlock(this.page).expectRowHighlightWithoutMotion(name);
  }
);
