import { Given, Then, When } from '@cucumber/cucumber';

import type { CustomWorld } from '../../../world';
import { ExercisesDeleteDialogBlock } from './Exercises-DeleteDialog.block';

Given('удаление упражнения завершится ошибкой сервера', async function (this: CustomWorld) {
  await new ExercisesDeleteDialogBlock(this.page).failDeletion();
});

Given('ответ на удаление упражнения задерживается', async function (this: CustomWorld) {
  await new ExercisesDeleteDialogBlock(this.page).delayDeletion();
});

Given('удаление упражнения завершится ошибкой сервера с задержкой', async function (this: CustomWorld) {
  this.respondToExerciseDeletion = await new ExercisesDeleteDialogBlock(this.page).failDeletionOnDemand();
});

When('я нажимаю {string} в окне удаления упражнения', async function (this: CustomWorld, label: string) {
  await new ExercisesDeleteDialogBlock(this.page).clickButton(label);
});

When('приходит задержанный ответ на удаление упражнения', function (this: CustomWorld) {
  if (this.respondToExerciseDeletion === undefined) {
    throw new Error('Ответ на удаление упражнения в сценарии не задержан');
  }

  this.respondToExerciseDeletion();
});

Then('открыто окно удаления упражнения {string}', async function (this: CustomWorld, title: string) {
  await new ExercisesDeleteDialogBlock(this.page).expectTitle(title);
});

Then('окно удаления упражнения открыто', async function (this: CustomWorld) {
  await new ExercisesDeleteDialogBlock(this.page).expectOpen();
});

Then('окно удаления упражнения закрыто', async function (this: CustomWorld) {
  await new ExercisesDeleteDialogBlock(this.page).waitForHidden();
});

Then('окно удаления упражнения показывает текст {string}', async function (this: CustomWorld, text: string) {
  await new ExercisesDeleteDialogBlock(this.page).expectText(text);
});

Then('окно удаления упражнения предлагает кнопку {string}', async function (this: CustomWorld, label: string) {
  await new ExercisesDeleteDialogBlock(this.page).expectConfirmLabel(label);
});

Then('окно удаления упражнения показывает ошибку {string}', async function (this: CustomWorld, text: string) {
  await new ExercisesDeleteDialogBlock(this.page).expectError(text);
});

Then('«Отмена» в окне удаления упражнения недоступна', async function (this: CustomWorld) {
  await new ExercisesDeleteDialogBlock(this.page).expectCancelDisabled();
});
