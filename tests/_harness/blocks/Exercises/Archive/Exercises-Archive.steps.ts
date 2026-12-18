import { type DataTable, Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import type { CustomWorld } from '../../../world';
import { ShellBlock } from '../../Shell/Shell.block';
import { ExercisesDeleteDialogBlock } from '../DeleteDialog/Exercises-DeleteDialog.block';
import { ExercisesBlock } from '../Exercises.block';
import { ExercisesArchiveBlock } from './Exercises-Archive.block';

Given('возврат упражнения из архива завершится ошибкой', async function (this: CustomWorld) {
  await new ExercisesArchiveBlock(this.page).failNextRestore(500);
});

When('я открываю архив упражнений', async function (this: CustomWorld) {
  await new ExercisesBlock(this.page).openArchive();
});

When('я открываю рабочий список упражнений', async function (this: CustomWorld) {
  await new ExercisesBlock(this.page).openActiveList();
});

When('я возвращаю упражнение {string} из архива', async function (this: CustomWorld, name: string) {
  await new ExercisesArchiveBlock(this.page).restore(name);
});

When('я нажимаю «Вернуть» у упражнения {string}, ожидая ошибку', async function (this: CustomWorld, name: string) {
  await new ExercisesArchiveBlock(this.page).restoreExpectingError(name);
});

When('я удаляю из архива упражнение {string}', async function (this: CustomWorld, name: string) {
  await new ExercisesArchiveBlock(this.page).clickDeleteByName(name);
  await new ExercisesDeleteDialogBlock(this.page).confirm();
});

When('я перехожу в раздел клиентов', async function (this: CustomWorld) {
  await new ShellBlock(this.page).openClientsTab();
});

When('я возвращаюсь в раздел упражнений', async function (this: CustomWorld) {
  await new ShellBlock(this.page).openExercisesTab();
  await new ExercisesBlock(this.page).waitForListReady();
});

Then('в архиве упражнений отображается упражнение {string}', async function (this: CustomWorld, name: string) {
  const archive = new ExercisesArchiveBlock(this.page);
  await archive.waitForListReady();
  expect(await archive.getExerciseNames()).toContain(name);
});

Then('в архиве упражнений не отображается упражнение {string}', async function (this: CustomWorld, name: string) {
  const archive = new ExercisesArchiveBlock(this.page);
  await archive.waitForListReady();
  expect(await archive.getExerciseNames()).not.toContain(name);
});

Then('в архиве упражнений отображается подсказка {string}', async function (this: CustomWorld, text: string) {
  await new ExercisesArchiveBlock(this.page).expectEmptyState(text);
});

Then('архив упражнений показывает ошибку {string}', async function (this: CustomWorld, text: string) {
  await new ExercisesArchiveBlock(this.page).expectError(text);
});

Then('архив упражнений идёт в порядке:', async function (this: CustomWorld, table: DataTable) {
  await new ExercisesArchiveBlock(this.page).expectExerciseNames(table.raw().flat());
});

Then('у упражнения {string} в архиве только кнопка «Вернуть»', async function (this: CustomWorld, name: string) {
  await new ExercisesArchiveBlock(this.page).expectItemButtons(name, ['Вернуть']);
});

Then('у упражнения {string} в архиве кнопки «Вернуть» и «Удалить»', async function (this: CustomWorld, name: string) {
  await new ExercisesArchiveBlock(this.page).expectItemButtons(name, ['Вернуть', 'Удалить']);
});
