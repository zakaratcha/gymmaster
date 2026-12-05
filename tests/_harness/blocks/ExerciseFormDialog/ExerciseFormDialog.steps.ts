import { Then } from '@cucumber/cucumber';

import type { CustomWorld } from '../../world';
import { ExerciseFormDialogBlock } from './ExerciseFormDialog.block';

Then('поле названия в форме упражнения содержит {string}', async function (this: CustomWorld, name: string) {
  await new ExerciseFormDialogBlock(this.page).expectName(name);
});
