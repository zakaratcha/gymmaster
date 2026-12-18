import { Then, When } from '@cucumber/cucumber';

import type { CustomWorld } from '../../world';
import { DialogBlock } from './Dialog.block';

When('я нажимаю крестик «Закрыть» в шапке окна/формы', async function (this: CustomWorld) {
  await new DialogBlock(this.page).clickClose();
});

When('я дважды нажимаю Escape, пока окно/форма ждёт ответа', async function (this: CustomWorld) {
  await new DialogBlock(this.page).pressEscapeTwiceWhileLocked();
});

Then('крестик «Закрыть» в шапке окна/формы недоступен', async function (this: CustomWorld) {
  await new DialogBlock(this.page).expectCloseDisabled();
});

Then('крестик «Закрыть» занимает не меньше 44×44 px', async function (this: CustomWorld) {
  await new DialogBlock(this.page).expectCloseTapTarget();
});

Then('кнопка «Закрыть» в шапке окна истории занимает не меньше 44×44 px', async function (this: CustomWorld) {
  await new DialogBlock(this.page).expectHistoryCloseTapTarget();
});

Then('строки текста заголовка не пересекаются с крестиком', async function (this: CustomWorld) {
  await new DialogBlock(this.page).expectTitleLinesClearOfClose();
});

Then('окно показывает заголовок {string}', async function (this: CustomWorld, text: string) {
  await new DialogBlock(this.page).expectTitle(text);
});
