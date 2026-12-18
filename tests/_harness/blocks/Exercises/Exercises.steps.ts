import { type DataTable, Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import {
  addArchivedExerciseToPlanInOtherTab,
  addExerciseToPlanInOtherTab,
  createCustomMeasureInOtherTab,
  deleteOnlyPlanInOtherTab,
  setExerciseMeasuresInOtherTab
} from '../../commands/exercises/otherTabExercises';
import { openFormAndWaitForMeasures } from '../../utils/measureField';
import type { CustomWorld } from '../../world';
import { ExerciseFormDialogBlock } from '../ExerciseFormDialog/ExerciseFormDialog.block';
import { ExerciseListBlock } from '../ExerciseList/ExerciseList.block';
import { ExercisesDeleteDialogBlock } from './DeleteDialog/Exercises-DeleteDialog.block';
import { ExercisesBlock } from './Exercises.block';

When('я ищу упражнение {string}', async function (this: CustomWorld, query: string) {
  const block = new ExercisesBlock(this.page);
  await block.waitForListReady();
  await block.search(query);
});

When('я открываю форму добавления упражнения', async function (this: CustomWorld) {
  const block = new ExercisesBlock(this.page);
  await block.waitForListReady();
  await openFormAndWaitForMeasures(this.page, async () => {
    await block.clickFab();
  });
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
  await openFormAndWaitForMeasures(this.page, async () => {
    await list.clickExerciseByName(name);
  });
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

Given(
  'строка упражнения {string} не помещается в окно без прокрутки',
  async function (this: CustomWorld, name: string) {
    await new ExerciseListBlock(this.page).expectRowOutOfViewport(name);
  }
);

When('я прокручиваю список до упражнения {string}', async function (this: CustomWorld, name: string) {
  await new ExerciseListBlock(this.page).scrollToRow(name);
});

When('я нажимаю «Удалить» у упражнения {string}', async function (this: CustomWorld, name: string) {
  await new ExerciseListBlock(this.page).clickDeleteByName(name);
  await new ExercisesDeleteDialogBlock(this.page).expectOpen();
});

When('я удаляю упражнение {string}', async function (this: CustomWorld, name: string) {
  await new ExerciseListBlock(this.page).clickDeleteByName(name);
  await new ExercisesDeleteDialogBlock(this.page).confirm();
});

When(
  'я в другой вкладке добавляю упражнение {string} в план клиента {string}',
  async function (this: CustomWorld, exerciseName: string, clientName: string) {
    await addExerciseToPlanInOtherTab(this.page, exerciseName, clientName);
  }
);

When(
  'я в другой вкладке возвращаю упражнение {string} из архива, добавляю его в план клиента {string} и снова архивирую',
  async function (this: CustomWorld, exerciseName: string, clientName: string) {
    await addArchivedExerciseToPlanInOtherTab(this.page, exerciseName, clientName);
  }
);

When(
  /^я в другой вкладке завожу свою меру "([^"]*)" вида «(Целое|Дробное|Время, мм:сс)»$/,
  async function (this: CustomWorld, name: string, kind: string) {
    await createCustomMeasureInOtherTab(this.page, name, kind);
  }
);

When(
  'я в другой вкладке ставлю упражнению {string} меры {string}',
  async function (this: CustomWorld, exerciseName: string, names: string) {
    await setExerciseMeasuresInOtherTab(this.page, exerciseName, names);
  }
);

When('я в другой вкладке удаляю план клиента {string}', async function (this: CustomWorld, clientName: string) {
  await deleteOnlyPlanInOtherTab(this.page, clientName);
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

Then('в рабочем списке нет кнопок «Архивировать»', async function (this: CustomWorld) {
  await new ExerciseListBlock(this.page).expectNoArchiveButtons();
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
