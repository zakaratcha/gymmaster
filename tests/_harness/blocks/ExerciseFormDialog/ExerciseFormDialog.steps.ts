import { Then, When } from '@cucumber/cucumber';

import type { CustomWorld } from '../../world';
import { ExerciseFormDialogBlock } from './ExerciseFormDialog.block';

When('я ввожу в форме упражнения название {string}', async function (this: CustomWorld, name: string) {
  await new ExerciseFormDialogBlock(this.page).fillFields(name);
});

Then('поле названия в форме упражнения содержит {string}', async function (this: CustomWorld, name: string) {
  await new ExerciseFormDialogBlock(this.page).expectName(name);
});

Then('форма упражнения закрыта', async function (this: CustomWorld) {
  await new ExerciseFormDialogBlock(this.page).waitForHidden();
});
