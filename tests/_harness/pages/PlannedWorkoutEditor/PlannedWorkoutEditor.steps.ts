import { Then, When } from '@cucumber/cucumber';

import { PlannedWorkoutEditorBlock } from '../../blocks/PlannedWorkoutEditor/PlannedWorkoutEditor.block';
import { getTodayLocalDate } from '../../utils/localDate';
import type { CustomWorld } from '../../world';

When('я ввожу дату плана {string}', async function (this: CustomWorld, plannedDate: string) {
  await new PlannedWorkoutEditorBlock(this.page).fillDate(plannedDate);
});

Then('поле даты плана содержит сегодняшнюю дату', async function (this: CustomWorld) {
  await new PlannedWorkoutEditorBlock(this.page).expectDate(getTodayLocalDate());
});

Then('редактор плана показывает предупреждение «Дата в прошлом»', async function (this: CustomWorld) {
  await new PlannedWorkoutEditorBlock(this.page).expectDateWarning();
});

Then('редактор плана не показывает предупреждение «Дата в прошлом»', async function (this: CustomWorld) {
  await new PlannedWorkoutEditorBlock(this.page).expectNoDateWarning();
});
