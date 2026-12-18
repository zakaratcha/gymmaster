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

When('я нажимаю «Сохранить» в редакторе плана', async function (this: CustomWorld) {
  await new PlannedWorkoutEditorBlock(this.page).save();
});

// Строка на подход: все его поля по порядку, «нет» — подход без полей.
Then(
  'в плане у упражнения {string} поля подходов:',
  async function (this: CustomWorld, exerciseName: string, table: DataTable) {
    const sets = table.raw().map(([fields = '']) => (fields === 'нет' ? '' : fields));
    await new PlannedWorkoutEditorBlock(this.page).expectSetFields(exerciseName, sets);
  }
);

Then(
  'в плане упражнение {string} показывает {string}',
  async function (this: CustomWorld, exerciseName: string, text: string) {
    await new PlannedWorkoutEditorBlock(this.page).expectUnsupportedMeasures(exerciseName, text);
  }
);

Then('редактор плана показывает ошибку {string}', async function (this: CustomWorld, text: string) {
  await new PlannedWorkoutEditorBlock(this.page).expectErrorText(text);
});
