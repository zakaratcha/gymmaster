import { Given, Then, When } from '@cucumber/cucumber';

import { requireScenarioTrainer } from '../../commands/admin/scenarioTrainer';
import { getTestUser, type TestUsername } from '../../commands/auth/testUsers';
import { MainPage } from '../../pages/Main/Main.page';
import type { CustomWorld } from '../../world';
import { AppBlock } from '../App/App.block';
import { LoginFormBlock } from './LoginForm.block';

async function fillLoginForm(this: CustomWorld, email: string, password: string): Promise<void> {
  const block = new LoginFormBlock(this.page);
  await block.login(email, password);
  this.credentials = { email, password };
}

async function loginAndWait(this: CustomWorld, email: string, password: string): Promise<void> {
  const main = new MainPage(this.page);
  await main.open();
  await fillLoginForm.call(this, email, password);
  const app = new AppBlock(this.page);
  await app.waitForLoginOverlayHidden();
}

async function loginAsRole(this: CustomWorld, name: TestUsername): Promise<void> {
  const { email, password } = await getTestUser(name);
  await loginAndWait.call(this, email, password);
}

async function fillLoginFormAsRole(this: CustomWorld, name: TestUsername): Promise<void> {
  const { email, password } = await getTestUser(name);
  await fillLoginForm.call(this, email, password);
}

Given('я авторизован с email {string} и паролем {string}', loginAndWait);

Given('я авторизован как администратор', async function (this: CustomWorld) {
  await loginAsRole.call(this, 'Администратор');
});

Given('я авторизован как тренер', async function (this: CustomWorld) {
  await loginAsRole.call(this, 'Тренер');
});

When('я авторизуюсь в форме входа с email {string} и паролем {string}', fillLoginForm);

When('я авторизуюсь в форме входа как администратор', async function (this: CustomWorld) {
  await fillLoginFormAsRole.call(this, 'Администратор');
});

When('я авторизуюсь в форме входа как тренер', async function (this: CustomWorld) {
  await fillLoginFormAsRole.call(this, 'Тренер');
});

When(
  'я авторизуюсь в форме входа как администратор с паролем {string}',
  async function (this: CustomWorld, password: string) {
    const { email } = await getTestUser('Администратор');
    await fillLoginForm.call(this, email, password);
  }
);

When(
  'я авторизуюсь в форме входа с email созданной учётки и паролем {string}',
  async function (this: CustomWorld, password: string) {
    await fillLoginForm.call(this, requireScenarioTrainer().email, password);
  }
);

Then('отображается форма входа', async function (this: CustomWorld) {
  const loginForm = new LoginFormBlock(this.page);
  await loginForm.expectVisible();
});

Then('на форме входа отображается ошибка {string}', async function (this: CustomWorld, text: string) {
  const loginForm = new LoginFormBlock(this.page);
  await loginForm.expectError(text);
});
