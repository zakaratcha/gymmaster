import { Then } from '@cucumber/cucumber';

import type { CustomWorld } from '../../world';
import { PreviousWorkoutComparisonBlock } from './PreviousWorkoutComparison.block';

Then('экран сравнения с прошлой показывает тег {string}', async function (this: CustomWorld, splitTag: string) {
  await new PreviousWorkoutComparisonBlock(this.page).expectTag(splitTag);
});

Then('экран сравнения с прошлой показывает даты текущей и прошлой тренировок', async function (this: CustomWorld) {
  await new PreviousWorkoutComparisonBlock(this.page).expectDates();
});

Then(
  'сводка сравнения с прошлой показывает прошлый объём {string}, текущий {string} и разницу {string}',
  async function (this: CustomWorld, previousVolume: string, currentVolume: string, delta: string) {
    await new PreviousWorkoutComparisonBlock(this.page).expectSummary(previousVolume, currentVolume, delta);
  }
);

Then(
  'строка сравнения с прошлой для {string} показывает прошлую {string}, текущую {string} и разницу {string}',
  async function (this: CustomWorld, exerciseName: string, previousText: string, currentText: string, delta: string) {
    await new PreviousWorkoutComparisonBlock(this.page).expectRow(exerciseName, previousText, currentText, delta);
  }
);

// Строка по номеру — для повторяющихся упражнений.
Then(
  'строка {int} сравнения с прошлой показывает {string}, прошлую {string} и текущую {string}',
  async function (
    this: CustomWorld,
    rowPosition: number,
    exerciseName: string,
    previousText: string,
    currentText: string
  ) {
    await new PreviousWorkoutComparisonBlock(this.page).expectRowAt(
      rowPosition - 1,
      exerciseName,
      previousText,
      currentText
    );
  }
);

Then('в сравнении с прошлой строк: {int}', async function (this: CustomWorld, count: number) {
  await new PreviousWorkoutComparisonBlock(this.page).expectRowCount(count);
});

Then('в сравнении с прошлой нет строки {string}', async function (this: CustomWorld, exerciseName: string) {
  await new PreviousWorkoutComparisonBlock(this.page).expectNoRow(exerciseName);
});

Then(
  'строка сравнения с прошлой для {string} показывает прошлую {string}, текущую {string} и не показывает объём',
  async function (this: CustomWorld, exerciseName: string, previousText: string, currentText: string) {
    await new PreviousWorkoutComparisonBlock(this.page).expectRow(exerciseName, previousText, currentText);
  }
);

Then(
  'прошлая и текущая {string} в сравнении с прошлой видны целиком без горизонтальной прокрутки',
  async function (this: CustomWorld, exerciseName: string) {
    await new PreviousWorkoutComparisonBlock(this.page).expectWholeRow(exerciseName);
  }
);
