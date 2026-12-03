import { Given, When } from '@cucumber/cucumber';

import { ClientsBlock } from '../blocks/Clients/Clients.block';
import type { CustomWorld } from '../world';

When('я перезагружаю страницу', async function (this: CustomWorld) {
  await this.page.reload();
  await new ClientsBlock(this.page).waitForVisible();
});

Given('ширина экрана {int} px', async function (this: CustomWorld, width: number) {
  const height = this.page.viewportSize()?.height;
  if (height === undefined) {
    throw new Error('У страницы не задан размер окна');
  }

  await this.page.setViewportSize({ width, height });
});

Given('размер экрана {int}×{int} px', async function (this: CustomWorld, width: number, height: number) {
  await this.page.setViewportSize({ width, height });
});
