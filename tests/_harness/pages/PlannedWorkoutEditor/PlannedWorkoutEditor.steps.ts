import { type DataTable, Then, When } from '@cucumber/cucumber';

import { ExercisePickerBlock } from '../../blocks/ExercisePicker/ExercisePicker.block';
import { ExercisesBlock } from '../../blocks/Exercises/Exercises.block';
import { PlannedWorkoutEditorBlock } from '../../blocks/PlannedWorkoutEditor/PlannedWorkoutEditor.block';
import { ShellBlock } from '../../blocks/Shell/Shell.block';
import { getTodayLocalDate } from '../../utils/localDate';
import type { CustomWorld } from '../../world';

When('я ввожу дату плана {string}', async function (this: CustomWorld, plannedDate: string) {
  await new PlannedWorkoutEditorBlock(this.page).fillDate(plannedDate);
});

When('я нажимаю «+ Упражнение» в редакторе плана', async function (this: CustomWorld) {
  await new PlannedWorkoutEditorBlock(this.page).openPicker();
});

When('я открываю экран «Упражнения» из редактора плана', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).expectClosed();
  await new ShellBlock(this.page).openExercisesTab();
  await new ExercisesBlock(this.page).waitForListReady();
});

Then('у упражнения {int} в плане один пустой подход', async function (this: CustomWorld, exercisePosition: number) {
  await new PlannedWorkoutEditorBlock(this.page).expectSets(exercisePosition - 1, [['', '']]);
});

// Подходы в виде «10×50, 6×60».
Then(
  'у упражнения {int} в плане подходы {string}',
  async function (this: CustomWorld, exercisePosition: number, setsText: string) {
    const sets = setsText.split(',').map(set => {
      const [reps = '', weightKg = ''] = set.trim().split('×');
      return [reps, weightKg] as const;
    });
    await new PlannedWorkoutEditorBlock(this.page).expectSets(exercisePosition - 1, sets);
  }
);

Then('поле даты плана содержит сегодняшнюю дату', async function (this: CustomWorld) {
  await new PlannedWorkoutEditorBlock(this.page).expectDate(getTodayLocalDate());
});

Then('редактор плана показывает предупреждение «Дата в прошлом»', async function (this: CustomWorld) {
  await new PlannedWorkoutEditorBlock(this.page).expectDateWarning();
});

Then('редактор плана не показывает предупреждение «Дата в прошлом»', async function (this: CustomWorld) {
  await new PlannedWorkoutEditorBlock(this.page).expectNoDateWarning();
});

When(
  'я ввожу в плане в подход {int} упражнения {string} повторы {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, reps: string) {
    await new PlannedWorkoutEditorBlock(this.page).fillReps(exerciseName, setPosition - 1, reps);
  }
);

When('я добавляю в плане подход упражнению {string}', async function (this: CustomWorld, exerciseName: string) {
  await new PlannedWorkoutEditorBlock(this.page).addSet(exerciseName);
});

When(
  'я копирую в плане подход {int} упражнения {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string) {
    await new PlannedWorkoutEditorBlock(this.page).copySet(exerciseName, setPosition - 1);
  }
);

When(
  'я с клавиатуры копирую в плане подход {int} упражнения {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string) {
    await new PlannedWorkoutEditorBlock(this.page).copySetFromKeyboard(exerciseName, setPosition - 1);
  }
);

When('я нажимаю «Сохранить» в редакторе плана', async function (this: CustomWorld) {
  await new PlannedWorkoutEditorBlock(this.page).save();
});

When(
  'я ввожу в плане в подход {int} упражнения {string} в поле {string} значение {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, measureName: string, value: string) {
    await new PlannedWorkoutEditorBlock(this.page).typeMeasureValue(exerciseName, setPosition - 1, measureName, value);
  }
);

Then(
  'в плане поле {string} подхода {int} упражнения {string} запрашивает цифровую клавиатуру',
  async function (this: CustomWorld, measureName: string, setPosition: number, exerciseName: string) {
    await new PlannedWorkoutEditorBlock(this.page).expectNumericKeyboard(exerciseName, setPosition - 1, measureName);
  }
);

Then(
  'в плане над полями упражнения {string} один раз стоят подписи:',
  async function (this: CustomWorld, exerciseName: string, table: DataTable) {
    const labels = table.raw().map(([label = '']) => label);
    await new PlannedWorkoutEditorBlock(this.page).expectColumnLabels(exerciseName, labels);
  }
);

When(
  'я нажимаю в плане клавишу {string} в поле {string} подхода {int} упражнения {string}',
  async function (this: CustomWorld, arrow: string, measureName: string, setPosition: number, exerciseName: string) {
    await new PlannedWorkoutEditorBlock(this.page).pressStepKey(exerciseName, setPosition - 1, measureName, arrow);
  }
);

// Ни на вид, ни для программы чтения с экрана.
Then(
  'в плане поле {string} подхода {int} упражнения {string} не отмечено как ошибочное',
  async function (this: CustomWorld, measureName: string, setPosition: number, exerciseName: string) {
    await new PlannedWorkoutEditorBlock(this.page).expectFieldValid(exerciseName, setPosition - 1, measureName);
  }
);

Then(
  'в плане значения и подписи полей подхода {int} упражнения {string} стоят по центру полей',
  async function (this: CustomWorld, setPosition: number, exerciseName: string) {
    await new PlannedWorkoutEditorBlock(this.page).expectCentered(exerciseName, setPosition - 1);
  }
);

Then(
  'в плане между соседними полями подхода {int} упражнения {string} отступ {int} px, а ширина полей одинакова',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, gap: number) {
    await new PlannedWorkoutEditorBlock(this.page).expectFieldGaps(exerciseName, setPosition - 1, gap);
  }
);

Then(
  'в плане над каждым полем подхода {int} упражнения {string} стоят подписи:',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, table: DataTable) {
    const labels = table.raw().map(([label = '']) => label);
    await new PlannedWorkoutEditorBlock(this.page).expectFieldLabels(exerciseName, setPosition - 1, labels);
  }
);

Then(
  'в плане у подхода {int} упражнения {string} целиком видны подписи:',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, table: DataTable) {
    const labels = table.raw().map(([label = '']) => label);
    await new PlannedWorkoutEditorBlock(this.page).expectWholeFieldLabels(exerciseName, setPosition - 1, labels);
  }
);

// Полное название проверяется в подсказке подписи и в доступном имени поля.
Then(
  'в плане у подхода {int} упражнения {string} подпись {string} обрезана многоточием на второй строке, а полное название доступно',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, label: string) {
    await new PlannedWorkoutEditorBlock(this.page).expectClampedFieldLabel(exerciseName, setPosition - 1, label);
  }
);

Then(
  'в плане поле {string} подхода {int} упражнения {string} содержит {string}',
  async function (this: CustomWorld, measureName: string, setPosition: number, exerciseName: string, text: string) {
    await new PlannedWorkoutEditorBlock(this.page).expectFieldText(exerciseName, setPosition - 1, measureName, text);
  }
);

// «2, 1» — два поля в первом ряду и одно во втором.
Then(
  'в плане поля упражнения {string} стоят рядами {string}, а «Скопировать подход» и «×» целиком видны в первом',
  async function (this: CustomWorld, exerciseName: string, rows: string) {
    const counts = rows.split(',').map(Number);
    await new PlannedWorkoutEditorBlock(this.page).expectSetLayout(exerciseName, counts);
  }
);

Then('редактор плана не прокручивается по горизонтали', async function (this: CustomWorld) {
  await new PlannedWorkoutEditorBlock(this.page).expectNoHorizontalScroll();
});

// Строка на подход: все его поля по порядку.
Then(
  'в плане у упражнения {string} поля подходов:',
  async function (this: CustomWorld, exerciseName: string, table: DataTable) {
    const sets = table.raw().map(([fields = '']) => fields);
    await new PlannedWorkoutEditorBlock(this.page).expectSetFields(exerciseName, sets);
  }
);

Then('редактор плана показывает ошибку {string}', async function (this: CustomWorld, text: string) {
  await new PlannedWorkoutEditorBlock(this.page).expectErrorText(text);
});
