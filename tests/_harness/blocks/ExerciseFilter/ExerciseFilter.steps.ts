import { Then, When } from '@cucumber/cucumber';

import { parseTagList } from '../../utils/exerciseTags';
import type { CustomWorld } from '../../world';
import { ExerciseFilterBlock } from './ExerciseFilter.block';

When('я открываю фильтр упражнений', async function (this: CustomWorld) {
  await new ExerciseFilterBlock(this.page).open();
});

When('я сворачиваю фильтр упражнений', async function (this: CustomWorld) {
  await new ExerciseFilterBlock(this.page).collapse();
});

When('я ввожу в поиск фильтра {string}', async function (this: CustomWorld, query: string) {
  await new ExerciseFilterBlock(this.page).search(query);
});

When('я выбираю в фильтре группы мышц {string}', async function (this: CustomWorld, names: string) {
  await new ExerciseFilterBlock(this.page).selectTags('Группы мышц', parseTagList(names));
});

When('я выбираю в фильтре оборудование {string}', async function (this: CustomWorld, names: string) {
  await new ExerciseFilterBlock(this.page).selectTags('Оборудование', parseTagList(names));
});

When('я выбираю в фильтре свои теги {string}', async function (this: CustomWorld, names: string) {
  await new ExerciseFilterBlock(this.page).selectTags('Свои теги', parseTagList(names));
});

When('я сбрасываю фильтр упражнений', async function (this: CustomWorld) {
  await new ExerciseFilterBlock(this.page).reset();
});

Then('в фильтре выбраны ровно группы мышц {string}', async function (this: CustomWorld, names: string) {
  await new ExerciseFilterBlock(this.page).expectSelectedTags('Группы мышц', parseTagList(names));
});

Then('в фильтре выбрано ровно оборудование {string}', async function (this: CustomWorld, names: string) {
  await new ExerciseFilterBlock(this.page).expectSelectedTags('Оборудование', parseTagList(names));
});

Then('в фильтре не выбрано ни одного тега', async function (this: CustomWorld) {
  await new ExerciseFilterBlock(this.page).expectNoTagsSelected();
});

Then('фильтр предлагает ровно свои теги {string}', async function (this: CustomWorld, names: string) {
  await new ExerciseFilterBlock(this.page).expectOfferedTags('Свои теги', parseTagList(names));
});

Then('фильтр показывает поля «Группы мышц» и «Оборудование»', async function (this: CustomWorld) {
  const filter = new ExerciseFilterBlock(this.page);
  await filter.expectFieldVisible('Группы мышц');
  await filter.expectFieldVisible('Оборудование');
});

Then('в фильтре нет поля «Свои теги»', async function (this: CustomWorld) {
  await new ExerciseFilterBlock(this.page).expectNoField('Свои теги');
});

Then('в фильтре нет строки ввода нового тега', async function (this: CustomWorld) {
  await new ExerciseFilterBlock(this.page).expectNoTagEntry();
});

Then('поля тегов в фильтре скрыты', async function (this: CustomWorld) {
  await new ExerciseFilterBlock(this.page).expectFieldsHidden();
});

Then('кнопка «Фильтр» показывает число {int}', async function (this: CustomWorld, count: number) {
  await new ExerciseFilterBlock(this.page).expectTagCount(count);
});

Then('действия «Сбросить» в фильтре нет', async function (this: CustomWorld) {
  await new ExerciseFilterBlock(this.page).expectNoReset();
});

Then('поиск фильтра содержит {string}', async function (this: CustomWorld, query: string) {
  await new ExerciseFilterBlock(this.page).expectQuery(query);
});

Then('поиск и кнопка «Фильтр» целиком видны в окне', async function (this: CustomWorld) {
  await new ExerciseFilterBlock(this.page).expectSearchAndToggleInViewport();
});

Then('поиск фильтра не в фокусе', async function (this: CustomWorld) {
  await new ExerciseFilterBlock(this.page).expectSearchNotFocused();
});

Then('фильтра упражнений нет', async function (this: CustomWorld) {
  await new ExerciseFilterBlock(this.page).expectAbsent();
});
