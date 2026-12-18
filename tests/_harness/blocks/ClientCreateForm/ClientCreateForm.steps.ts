import { Given, Then, When } from '@cucumber/cucumber';

import type { CustomWorld } from '../../world';
import { ClientCreateFormBlock } from './ClientCreateForm.block';

Given('ответ на создание клиента задерживается', async function (this: CustomWorld) {
  await new ClientCreateFormBlock(this.page).delayCreation();
});

When('я ввожу в форме клиента имя {string}', async function (this: CustomWorld, name: string) {
  await new ClientCreateFormBlock(this.page).fillFields({ name });
});

When('я нажимаю «Создать» в форме клиента', async function (this: CustomWorld) {
  await new ClientCreateFormBlock(this.page).submit();
});

Then('форма клиента открыта', async function (this: CustomWorld) {
  await new ClientCreateFormBlock(this.page).expectOpen();
});

Then('форма клиента закрыта', async function (this: CustomWorld) {
  await new ClientCreateFormBlock(this.page).waitForHidden();
});
