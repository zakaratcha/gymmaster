import { type DataTable, defineParameterType, Given, Then, When } from '@cucumber/cucumber';
import type { Page } from 'playwright';

import {
  delayMeasureDeletion,
  failCustomMeasuresRequest,
  failMeasureDeletion,
  type MeasureField
} from '../../utils/measureField';
import type { CustomWorld } from '../../world';
import { ExerciseFormDialogBlock } from '../ExerciseFormDialog/ExerciseFormDialog.block';
import { ExercisePickerBlock } from '../ExercisePicker/ExercisePicker.block';

type FindMeasureField = (page: Page) => MeasureField;

// Форма с полем «Меры подхода»: в справочнике или в окне выбора.
defineParameterType({
  name: 'форма с мерами',
  regexp: /форме упражнения|форме нового упражнения/,
  transformer:
    (form: string): FindMeasureField =>
    page =>
      (form === 'форме упражнения' ? new ExerciseFormDialogBlock(page) : new ExercisePickerBlock(page)).measureField
});

Given('запрос списка своих мер завершается ошибкой', async function (this: CustomWorld) {
  await failCustomMeasuresRequest(this.page);
});

Given('ответ на удаление своей меры задерживается', async function (this: CustomWorld) {
  await delayMeasureDeletion(this.page);
});

Given('удаление своей меры завершится ошибкой сервера', async function (this: CustomWorld) {
  await failMeasureDeletion(this.page);
});

When('я раскрываю настройку мер в {форма с мерами}', async function (this: CustomWorld, find: FindMeasureField) {
  await find(this.page).openSettings();
});

When('я сворачиваю настройку мер в {форма с мерами}', async function (this: CustomWorld, find: FindMeasureField) {
  await find(this.page).closeSettings();
});

When(
  'я добавляю в {форма с мерами} предложенную меру {string}',
  async function (this: CustomWorld, find: FindMeasureField, label: string) {
    await find(this.page).add(label);
  }
);

When(
  'я поднимаю в {форма с мерами} меру {string}',
  async function (this: CustomWorld, find: FindMeasureField, name: string) {
    await find(this.page).moveUp(name);
  }
);

When(
  'я убираю в {форма с мерами} меру {string}',
  async function (this: CustomWorld, find: FindMeasureField, name: string) {
    await find(this.page).remove(name);
  }
);

When(
  'я добавляю в {форма с мерами} свою меру {string}',
  async function (this: CustomWorld, find: FindMeasureField, name: string) {
    await find(this.page).addCustomMeasure(name);
  }
);

When(
  'я добавляю в {форма с мерами} свою меру {string} с единицей {string}',
  async function (this: CustomWorld, find: FindMeasureField, name: string, unit: string) {
    await find(this.page).addCustomMeasure(name, { unit });
  }
);

When(
  'я добавляю в {форма с мерами} свою меру {string} с видом {string}',
  async function (this: CustomWorld, find: FindMeasureField, name: string, kind: string) {
    await find(this.page).addCustomMeasure(name, { kind });
  }
);

When(
  'я добавляю в {форма с мерами} свою меру {string} с единицей {string} и видом {string}',
  async function (this: CustomWorld, find: FindMeasureField, name: string, unit: string, kind: string) {
    await find(this.page).addCustomMeasure(name, { unit, kind });
  }
);

When('я нажимаю в {форма с мерами} «Своя мера»', async function (this: CustomWorld, find: FindMeasureField) {
  await find(this.page).toggleEntry();
});

When(
  'я ввожу в {форма с мерами} название своей меры {string}',
  async function (this: CustomWorld, find: FindMeasureField, name: string) {
    await find(this.page).fillEntryName(name);
  }
);

When(
  'я ввожу в {форма с мерами} единицу своей меры {string}',
  async function (this: CustomWorld, find: FindMeasureField, unit: string) {
    await find(this.page).fillEntryUnit(unit);
  }
);

When(
  'я выбираю в {форма с мерами} вид своей меры {string}',
  async function (this: CustomWorld, find: FindMeasureField, kind: string) {
    await find(this.page).selectEntryKind(kind);
  }
);

When(
  'я нажимаю в {форма с мерами} «Добавить» у своей меры',
  async function (this: CustomWorld, find: FindMeasureField) {
    await find(this.page).clickAddEntry();
  }
);

When(
  'я нажимаю в {форма с мерами} Enter в названии своей меры',
  async function (this: CustomWorld, find: FindMeasureField) {
    await find(this.page).pressEnterInEntryName();
  }
);

When(
  'я нажимаю в {форма с мерами} Enter на виде своей меры {string}',
  async function (this: CustomWorld, find: FindMeasureField, kind: string) {
    await find(this.page).pressEnterInEntryKind(kind);
  }
);

When(
  'я нажимаю в {форма с мерами} «Удалить» у своей меры {string}',
  async function (this: CustomWorld, find: FindMeasureField, name: string) {
    await find(this.page).askDeletion(name);
  }
);

When(
  'я подтверждаю в {форма с мерами} удаление своей меры',
  async function (this: CustomWorld, find: FindMeasureField) {
    await find(this.page).confirmDeletion();
  }
);

When('я отменяю в {форма с мерами} удаление своей меры', async function (this: CustomWorld, find: FindMeasureField) {
  await find(this.page).cancelDeletion();
});

Then(
  'поле «Меры подхода» в {форма с мерами} показывает {string}',
  async function (this: CustomWorld, find: FindMeasureField, text: string) {
    await find(this.page).expectSummary(text);
  }
);

Then('настройка мер в {форма с мерами} свёрнута', async function (this: CustomWorld, find: FindMeasureField) {
  await find(this.page).expectSettingsClosed();
});

Then('настройка мер в {форма с мерами} раскрыта', async function (this: CustomWorld, find: FindMeasureField) {
  await find(this.page).expectSettingsOpen();
});

// Точный список по порядку, у своей меры — вместе с видом.
Then(
  'в {форма с мерами} выбраны ровно меры:',
  async function (this: CustomWorld, find: FindMeasureField, table: DataTable) {
    await find(this.page).expectSelected(table.raw().flat());
  }
);

Then(
  'в {форма с мерами} предложены ровно меры:',
  async function (this: CustomWorld, find: FindMeasureField, table: DataTable) {
    await find(this.page).expectOffered(table.raw().flat());
  }
);

Then(
  'поле «Меры подхода» в {форма с мерами} сообщает {string}',
  async function (this: CustomWorld, find: FindMeasureField, text: string) {
    await find(this.page).expectMessage(text);
  }
);

Then(
  'поле «Меры подхода» в {форма с мерами} не сообщает {string}',
  async function (this: CustomWorld, find: FindMeasureField, text: string) {
    await find(this.page).expectNoMessage(text);
  }
);

Then(
  'в {форма с мерами} «Убрать» у меры {string} недоступно',
  async function (this: CustomWorld, find: FindMeasureField, name: string) {
    await find(this.page).expectRemoveDisabled(name);
  }
);

Then(
  'в {форма с мерами} «Выше» у меры {string} недоступно',
  async function (this: CustomWorld, find: FindMeasureField, name: string) {
    await find(this.page).expectMoveUpDisabled(name);
  }
);

Then(
  'в {форма с мерами} предложенная мера {string} недоступна',
  async function (this: CustomWorld, find: FindMeasureField, label: string) {
    await find(this.page).expectOfferedDisabled(label);
  }
);

Then('в {форма с мерами} «Своя мера» недоступна', async function (this: CustomWorld, find: FindMeasureField) {
  await find(this.page).expectEntryToggleDisabled();
});

Then('в {форма с мерами} у своей меры нет поля «Единица»', async function (this: CustomWorld, find: FindMeasureField) {
  await find(this.page).expectNoEntryUnit();
});

Then(
  'в {форма с мерами} выбран вид своей меры {string}',
  async function (this: CustomWorld, find: FindMeasureField, kind: string) {
    await find(this.page).expectEntryKind(kind);
  }
);

Then(
  'в {форма с мерами} поле «Название меры» содержит {string}',
  async function (this: CustomWorld, find: FindMeasureField, name: string) {
    await find(this.page).expectEntryName(name);
  }
);

Then(
  'в {форма с мерами} поле «Название меры» в фокусе и видно на экране',
  async function (this: CustomWorld, find: FindMeasureField) {
    await find(this.page).expectEntryNameFocused();
  }
);

Then('в {форма с мерами} нет полей своей меры', async function (this: CustomWorld, find: FindMeasureField) {
  await find(this.page).expectEntryClosed();
});
