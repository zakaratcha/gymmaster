import { Then } from '@cucumber/cucumber';

import type { CustomWorld } from '../../../world';
import { ExercisesNoticeBlock } from './Exercises-Notice.block';

Then('экран упражнений показывает сообщение {string}', async function (this: CustomWorld, text: string) {
  await new ExercisesNoticeBlock(this.page).expectText(text);
});

Then('экран упражнений не показывает сообщение', async function (this: CustomWorld) {
  await new ExercisesNoticeBlock(this.page).expectAbsent();
});

Then('сообщение {string} видно в окне', async function (this: CustomWorld, text: string) {
  const notice = new ExercisesNoticeBlock(this.page);
  await notice.expectText(text);
  await notice.expectInViewport();
});
