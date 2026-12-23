import { After, AfterAll, Before, BeforeAll, setDefaultTimeout, setWorldConstructor } from '@cucumber/cucumber';
import { chromium } from 'playwright';

import { api } from '../../src/services/api/api.service';
import { resetScenarioAdmin } from './commands/admin/scenarioAdmin';
import { resetScenarioTrainer } from './commands/admin/scenarioTrainer';
import { resetApiSession } from './commands/auth/apiSession';
import { resetGhostAccount } from './commands/auth/ghostAccounts';
import { resetScenarioAddresses } from './commands/auth/scenarioAddresses';
import {
  deleteLeftoverScenarioAccounts,
  resetScenarioAccounts,
  withScenarioAccountsCleanup
} from './commands/scenarioAccounts/scenarioAccounts';
import { closeTrainersContext } from './commands/trainersContext/trainersContext';
import { getBaseUrl, getHeadless } from './config/env';
import { CustomWorld } from './world';

setWorldConstructor(CustomWorld);
setDefaultTimeout(30 * 1000);

BeforeAll(async function () {
  await deleteLeftoverScenarioAccounts();
});

AfterAll(async function () {
  await closeTrainersContext();
});

Before(async function (this: CustomWorld) {
  api.baseUrl = getBaseUrl();
  resetApiSession();
  resetScenarioTrainer();
  resetScenarioAdmin();
  resetScenarioAddresses();
  resetGhostAccount();
  resetScenarioAccounts();
  this.browser = await chromium.launch({ headless: getHeadless() });
  // Анимаций по умолчанию нет: включает их шаг «в браузере выключено уменьшение движения».
  this.context = await this.browser.newContext({ reducedMotion: 'reduce' });
  this.page = await this.context.newPage();
});

After(async function (this: CustomWorld) {
  await withScenarioAccountsCleanup(async () => {
    await this.context?.close();
    await this.browser?.close();
  });
});
