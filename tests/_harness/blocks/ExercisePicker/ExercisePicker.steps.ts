import { Given, Then, When } from '@cucumber/cucumber';
import type { Page as PlaywrightPage } from 'playwright';

import { parseTagList } from '../../utils/exerciseTags';
import type { CustomWorld } from '../../world';
import { PlannedWorkoutEditorBlock } from '../PlannedWorkoutEditor/PlannedWorkoutEditor.block';
import { WorkoutSessionBlock } from '../WorkoutSession/WorkoutSession.block';
import { ExercisePickerBlock, type NewExerciseAction } from './ExercisePicker.block';

/** Окно открывает экран, на котором стоит тренер: редактор плана или тренировка. */
async function openPickerIfClosed(page: PlaywrightPage): Promise<void> {
  if (await new ExercisePickerBlock(page).isOpen()) {
    return;
  }

  const planEditor = new PlannedWorkoutEditorBlock(page);
  await ((await planEditor.isOpen()) ? planEditor.openPicker() : new WorkoutSessionBlock(page).openAnyPicker());
}

When('я ввожу в поиск окна выбора {string}', async function (this: CustomWorld, query: string) {
  await new ExercisePickerBlock(this.page).search(query);
});

// Только нажатие: закроется окно или покажет сообщение, проверяют следующие шаги.
When('я выбираю {string} в окне выбора', async function (this: CustomWorld, exerciseName: string) {
  await new ExercisePickerBlock(this.page).clickCatalogExercise(exerciseName);
});

When('я прокручиваю окно выбора до {string}', async function (this: CustomWorld, exerciseName: string) {
  await new ExercisePickerBlock(this.page).scrollToCatalogExercise(exerciseName);
});

Given(
  'я прокручиваю окно выбора до пилюль фильтра, и в нём видно {string}',
  async function (this: CustomWorld, exerciseName: string) {
    await new ExercisePickerBlock(this.page).scrollToFilterChips(exerciseName);
  }
);

When('я нажимаю «Новое упражнение»', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).openNewExercise();
});

When('я нажимаю «Назад» в форме нового упражнения', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).backFromNewExercise();
});

When('я ввожу название нового упражнения {string}', async function (this: CustomWorld, name: string) {
  await new ExercisePickerBlock(this.page).fillName(name);
});

When('я нажимаю Enter в названии нового упражнения', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).pressEnterInName();
});

When('я ввожу заметки нового упражнения {string}', async function (this: CustomWorld, notes: string) {
  await new ExercisePickerBlock(this.page).fillNotes(notes);
});

When('я выбираю для нового упражнения группы мышц {string}', async function (this: CustomWorld, names: string) {
  await new ExercisePickerBlock(this.page).selectTags('Группы мышц', parseTagList(names));
});

When('я выбираю для нового упражнения оборудование {string}', async function (this: CustomWorld, names: string) {
  await new ExercisePickerBlock(this.page).selectTags('Оборудование', parseTagList(names));
});

When(
  'я отмечаю для нового упражнения предложенный свой тег {string}',
  async function (this: CustomWorld, name: string) {
    await new ExercisePickerBlock(this.page).selectTags('Свои теги', [name]);
  }
);

When('я добавляю для нового упражнения свой тег {string}', async function (this: CustomWorld, text: string) {
  const picker = new ExercisePickerBlock(this.page);
  await picker.fillCustomTag(text);
  await picker.clickAddCustomTag();
});

When(
  'я ввожу для нового упражнения свой тег {string}, не нажимая «Добавить»',
  async function (this: CustomWorld, text: string) {
    await new ExercisePickerBlock(this.page).fillCustomTag(text);
  }
);

When(
  /^я нажимаю «(Создать и добавить|Добавить существующее|Вернуть из архива и добавить|Всё равно создать)» в форме нового упражнения$/,
  async function (this: CustomWorld, action: NewExerciseAction) {
    await new ExercisePickerBlock(this.page).clickNewExerciseAction(action);
  }
);

When('я повторно нажимаю «Создать и добавить» в форме нового упражнения', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).retryCreate();
});

When('я создаю из окна выбора упражнение {string}', async function (this: CustomWorld, name: string) {
  await openPickerIfClosed(this.page);
  await new ExercisePickerBlock(this.page).submitNewExercise(name);
});

Given('я создал из окна выбора упражнение {string}', async function (this: CustomWorld, name: string) {
  const picker = new ExercisePickerBlock(this.page);
  await openPickerIfClosed(this.page);
  await picker.submitNewExercise(name);
  await picker.expectClosed();
  const planEditor = new PlannedWorkoutEditorBlock(this.page);
  await ((await planEditor.isOpen())
    ? planEditor.expectLastExercise(name)
    : new WorkoutSessionBlock(this.page).expectCurrentExercise(name));
});

When('я закрываю окно выбора', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).close();
});

Given('создание упражнения завершится ошибкой сервера', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).failCreation();
});

Given('первое создание упражнения завершится ошибкой сервера', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).failCreation(1);
});

Given('ответ на создание упражнения задерживается', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).delayCreation();
});

Given('создание упражнения дойдёт до сервера, но ответ не придёт', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).loseCreationResponse();
});

Given('повторное чтение справочника завершится ошибкой сервера', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).failCatalogReading();
});

Given('возврат упражнения из архива завершится ошибкой сервера', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).failExerciseUpdate();
});

Then('окно выбора открыто', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).expectOpen();
});

Then('поля, «Создать и добавить», «Назад» и «Закрыть» окна выбора недоступны', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).expectLocked();
});

Then('раздел «Из справочника» содержит {string}', async function (this: CustomWorld, exerciseName: string) {
  await new ExercisePickerBlock(this.page).expectCatalogContains(exerciseName);
});

Then('раздел «Из справочника» не содержит {string}', async function (this: CustomWorld, exerciseName: string) {
  await new ExercisePickerBlock(this.page).expectCatalogNotContains(exerciseName);
});

// Точный состав раздела по порядку, названия через запятую.
Then('раздел «Из справочника» содержит ровно {string}', async function (this: CustomWorld, names: string) {
  await new ExercisePickerBlock(this.page).expectCatalog(names.split(',').map(name => name.trim()));
});

Then('раздел «Из справочника» показывает {string}', async function (this: CustomWorld, message: string) {
  await new ExercisePickerBlock(this.page).expectCatalogMessage(message);
});

Then('поле «Поиск упражнения» содержит {string}', async function (this: CustomWorld, value: string) {
  await new ExercisePickerBlock(this.page).expectSearchValue(value);
});

Then('поле «Поиск упражнения» не в фокусе', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).expectSearchNotFocused();
});

Then('поле «Название» в фокусе', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).expectNameFocused();
});

Then('окно выбора показывает действие «Новое упражнение»', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).expectAction('Новое упражнение');
});

Then('поле «Название» содержит {string}', async function (this: CustomWorld, name: string) {
  await new ExercisePickerBlock(this.page).expectName(name);
});

Then('форма нового упражнения показывает {string}', async function (this: CustomWorld, message: string) {
  await new ExercisePickerBlock(this.page).expectMessage(message);
});

Then('форма нового упражнения не показывает {string}', async function (this: CustomWorld, message: string) {
  await new ExercisePickerBlock(this.page).expectNoMessage(message);
});

Then('форма нового упражнения показывает действие {string}', async function (this: CustomWorld, action: string) {
  await new ExercisePickerBlock(this.page).expectAction(action);
});

Then(
  'форма нового упражнения показывает действия {string} и {string}',
  async function (this: CustomWorld, first: string, second: string) {
    const block = new ExercisePickerBlock(this.page);
    await block.expectAction(first);
    await block.expectAction(second);
  }
);

Then('форма нового упражнения не показывает действие {string}', async function (this: CustomWorld, action: string) {
  await new ExercisePickerBlock(this.page).expectNoAction(action);
});

Then('кнопка «Создать и добавить» неактивна', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).expectActionDisabled('Создать и добавить');
});

Given('окно выбора сообщило {string}', async function (this: CustomWorld, text: string) {
  await new ExercisePickerBlock(this.page).expectNotice(text);
});

Then('окно выбора открыто и показывает сообщение {string}', async function (this: CustomWorld, text: string) {
  const picker = new ExercisePickerBlock(this.page);
  await picker.expectOpen();
  await picker.expectNotice(text);
});

Then(
  'сообщение окна выбора {string} целиком видно на экране и ничем не закрыто',
  async function (this: CustomWorld, text: string) {
    await new ExercisePickerBlock(this.page).expectNoticeFullyVisible(text);
  }
);

Then('раздела «В этой тренировке» в окне выбора нет', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).expectNoAddedSection();
});

Then('окно выбора закрыто', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).expectClosed();
});

Then('в форме нового упражнения заметки пусты и не выбрано ни одного тега', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).expectNoNotesAndTags();
});

Then(
  'на экране целиком видны сообщение {string} и действие {string} формы нового упражнения',
  async function (this: CustomWorld, message: string, action: string) {
    await new ExercisePickerBlock(this.page).expectMessageAndActionInViewport(message, action);
  }
);
