import { type DataTable, Given, Then, When } from '@cucumber/cucumber';

import { parseTagList } from '../../utils/exerciseTags';
import type { CustomWorld } from '../../world';
import { ExerciseFormDialogBlock } from './ExerciseFormDialog.block';

Given('запрос списка своих тегов завершается ошибкой', async function (this: CustomWorld) {
  await new ExerciseFormDialogBlock(this.page).failCustomTagsRequest();
});

When('я ввожу в форме упражнения название {string}', async function (this: CustomWorld, name: string) {
  await new ExerciseFormDialogBlock(this.page).fillFields(name);
});

Then('поле названия в форме упражнения содержит {string}', async function (this: CustomWorld, name: string) {
  await new ExerciseFormDialogBlock(this.page).expectName(name);
});

Then('поле заметок в форме упражнения содержит {string}', async function (this: CustomWorld, notes: string) {
  await new ExerciseFormDialogBlock(this.page).expectNotes(notes);
});

// Только нажатие: закроется форма или покажет ошибку, проверяют следующие шаги.
When('я нажимаю «Создать»/«Сохранить» в форме упражнения', async function (this: CustomWorld) {
  await new ExerciseFormDialogBlock(this.page).submit();
});

When('я прокручиваю форму упражнения до конца', async function (this: CustomWorld) {
  await new ExerciseFormDialogBlock(this.page).scrollToEnd();
});

Given('ошибка формы упражнения {string} за краем экрана', async function (this: CustomWorld, text: string) {
  await new ExerciseFormDialogBlock(this.page).expectErrorOutOfViewport(text);
});

Given('форма упражнения показала ошибку {string}', async function (this: CustomWorld, text: string) {
  await new ExerciseFormDialogBlock(this.page).expectError(text);
});

Given('первая правка упражнения дойдёт до сервера, но ответ не придёт', async function (this: CustomWorld) {
  await new ExerciseFormDialogBlock(this.page).loseFirstUpdateResponse();
});

Then('в форме упражнения на экране видно {string}', async function (this: CustomWorld, text: string) {
  await new ExerciseFormDialogBlock(this.page).expectErrorFullyVisible(text);
});

Then('поля, отправка и «Отмена» в форме упражнения недоступны', async function (this: CustomWorld) {
  await new ExerciseFormDialogBlock(this.page).expectActionsDisabled();
});

Then('форма упражнения закрыта', async function (this: CustomWorld) {
  await new ExerciseFormDialogBlock(this.page).waitForHidden();
});

When('я закрываю форму упражнения без сохранения', async function (this: CustomWorld) {
  const form = new ExerciseFormDialogBlock(this.page);
  await form.cancel();
  await form.waitForHidden();
});

When('я выбираю в форме упражнения группы мышц {string}', async function (this: CustomWorld, names: string) {
  await new ExerciseFormDialogBlock(this.page).selectTags('Группы мышц', parseTagList(names));
});

When('я снимаю в форме упражнения группу мышц {string}', async function (this: CustomWorld, name: string) {
  await new ExerciseFormDialogBlock(this.page).unselectTag('Группы мышц', name);
});

When('я выбираю в форме упражнения оборудование {string}', async function (this: CustomWorld, names: string) {
  await new ExerciseFormDialogBlock(this.page).selectTags('Оборудование', parseTagList(names));
});

When('я отмечаю в форме упражнения свой тег {string}', async function (this: CustomWorld, name: string) {
  await new ExerciseFormDialogBlock(this.page).selectTags('Свои теги', [name]);
});

When('я снимаю в форме упражнения свой тег {string}', async function (this: CustomWorld, name: string) {
  await new ExerciseFormDialogBlock(this.page).unselectTag('Свои теги', name);
});

When('я ввожу в форме упражнения новый свой тег {string}', async function (this: CustomWorld, text: string) {
  await new ExerciseFormDialogBlock(this.page).fillCustomTag(text);
});

When('я нажимаю «Добавить» у своего тега', async function (this: CustomWorld) {
  await new ExerciseFormDialogBlock(this.page).clickAddCustomTag();
});

When('я нажимаю Enter в строке своего тега', async function (this: CustomWorld) {
  await new ExerciseFormDialogBlock(this.page).pressEnterInCustomTag();
});

Then('форма редактирования упражнения открыта', async function (this: CustomWorld) {
  await new ExerciseFormDialogBlock(this.page).expectEditDialog();
});

Then('в форме упражнения выбраны ровно группы мышц {string}', async function (this: CustomWorld, names: string) {
  await new ExerciseFormDialogBlock(this.page).expectSelectedTags('Группы мышц', parseTagList(names));
});

Then('в форме упражнения выбрано ровно оборудование {string}', async function (this: CustomWorld, names: string) {
  await new ExerciseFormDialogBlock(this.page).expectSelectedTags('Оборудование', parseTagList(names));
});

Then('в форме упражнения отмечены ровно свои теги {string}', async function (this: CustomWorld, names: string) {
  await new ExerciseFormDialogBlock(this.page).expectSelectedTags('Свои теги', parseTagList(names));
});

Then('форма упражнения предлагает ровно свои теги {string}', async function (this: CustomWorld, names: string) {
  await new ExerciseFormDialogBlock(this.page).expectOfferedTags('Свои теги', parseTagList(names));
});

Then('в форме упражнения нет своих тегов', async function (this: CustomWorld) {
  await new ExerciseFormDialogBlock(this.page).expectOfferedTags('Свои теги', []);
});

Then('в форме упражнения не выбрано ни одного тега', async function (this: CustomWorld) {
  const form = new ExerciseFormDialogBlock(this.page);
  await form.expectSelectedTags('Группы мышц', []);
  await form.expectSelectedTags('Оборудование', []);
  await form.expectSelectedTags('Свои теги', []);
});

Then('поле «Группы мышц» показывает группы в порядке:', async function (this: CustomWorld, table: DataTable) {
  await new ExerciseFormDialogBlock(this.page).expectOfferedTags('Группы мышц', table.raw().flat());
});
