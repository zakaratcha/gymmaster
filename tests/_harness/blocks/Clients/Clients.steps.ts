import { type DataTable, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import type { CustomWorld } from '../../world';
import { ClientCreateFormBlock } from '../ClientCreateForm/ClientCreateForm.block';
import { ClientsBlock } from './Clients.block';

When('я ищу клиента {string}', async function (this: CustomWorld, query: string) {
  const block = new ClientsBlock(this.page);
  await block.waitForListReady();
  await block.search(query);
});

When('я открываю карточку клиента {string} из списка', async function (this: CustomWorld, name: string) {
  const block = new ClientsBlock(this.page);
  await block.clickClientByName(name);
});

When('я открываю карточку клиента {string} из недавних', async function (this: CustomWorld, name: string) {
  const block = new ClientsBlock(this.page);
  await block.clickRecentChipByName(name);
});

When('я открываю форму добавления клиента', async function (this: CustomWorld) {
  const block = new ClientsBlock(this.page);
  await block.waitForListReady();
  await block.clickFab();
  const form = new ClientCreateFormBlock(this.page);
  await form.waitForVisible();
});

When('я создаю клиента с именем {string} через форму', async function (this: CustomWorld, name: string) {
  const form = new ClientCreateFormBlock(this.page);
  await form.fillAndSubmit({ name });
  await form.waitForHidden();
});

Then('отображается экран клиентов', async function (this: CustomWorld) {
  const block = new ClientsBlock(this.page);
  await block.waitForVisible();
  expect(await block.getTitle()).toBe('Клиенты');
});

Then('на экране клиентов отображается клиент {string}', async function (this: CustomWorld, name: string) {
  const block = new ClientsBlock(this.page);
  await block.waitForListReady();
  expect(await block.getClientNames()).toContain(name);
});

Then('на экране клиентов не отображается клиент {string}', async function (this: CustomWorld, name: string) {
  const block = new ClientsBlock(this.page);
  await block.waitForListReady();
  expect(await block.getClientNames()).not.toContain(name);
});

Then('на экране клиентов отображается подсказка {string}', async function (this: CustomWorld, text: string) {
  const block = new ClientsBlock(this.page);
  await block.waitForListReady();
  expect(await block.getEmptyStateText()).toBe(text);
});

Then('основной список клиентов идёт в порядке:', async function (this: CustomWorld, table: DataTable) {
  await new ClientsBlock(this.page).expectClientNames(table.raw().flat());
});

Then('строка клиента {string} видна в окне', async function (this: CustomWorld, name: string) {
  await new ClientsBlock(this.page).expectRowInViewport(name);
});

Then('строка клиента {string} видна в окне сразу', async function (this: CustomWorld, name: string) {
  await new ClientsBlock(this.page).expectRowInViewportNow(name);
});

Then('строка клиента {string} подсвечена', async function (this: CustomWorld, name: string) {
  await new ClientsBlock(this.page).expectRowHighlighted(name);
});

Then('строка клиента {string} не подсвечена', async function (this: CustomWorld, name: string) {
  await new ClientsBlock(this.page).expectRowNotHighlighted(name);
});

Then('ни одна строка основного списка клиентов не подсвечена', async function (this: CustomWorld) {
  await new ClientsBlock(this.page).expectNoRowHighlighted();
});

Then('у подсветки строки клиента {string} нет анимации и перехода', async function (this: CustomWorld, name: string) {
  await new ClientsBlock(this.page).expectRowHighlightWithoutMotion(name);
});
