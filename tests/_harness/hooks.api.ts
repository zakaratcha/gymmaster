import { After, AfterAll, Before, BeforeAll, setDefaultTimeout, setWorldConstructor } from '@cucumber/cucumber';

import { api } from '../../src/services/api/api.service';
import { resetScenarioAdmin } from './commands/admin/scenarioAdmin';
import { resetScenarioTrainer } from './commands/admin/scenarioTrainer';
import { resetApiSession } from './commands/auth/apiSession';
import { resetGhostAccount } from './commands/auth/ghostAccounts';
import { resetScenarioAddresses } from './commands/auth/scenarioAddresses';
import { stopProductionServer } from './commands/productionServer/productionServer';
import {
  deleteLeftoverScenarioAccounts,
  resetScenarioAccounts,
  withScenarioAccountsCleanup
} from './commands/scenarioAccounts/scenarioAccounts';
import { closeTrainersContext } from './commands/trainersContext/trainersContext';
import { getBaseUrl } from './config/env';
import { ApiWorld } from './world.api';

setWorldConstructor(ApiWorld);
setDefaultTimeout(30 * 1000);

/** Исходные методы `api` до первого сценария: обёртки запросов обязаны вернуть ровно их. */
const originalApiMethods = {
  get: api.get,
  post: api.post,
  put: api.put,
  patch: api.patch,
  delete: api.delete
};

function restoreLeakedApiMethods(): string[] {
  const leaked = Object.entries(originalApiMethods)
    .filter(([name, method]) => Reflect.get(api, name) !== method)
    .map(([name]) => name);
  Object.assign(api, originalApiMethods);
  return leaked;
}

BeforeAll(async function () {
  await deleteLeftoverScenarioAccounts();
});

AfterAll(async function () {
  await closeTrainersContext();
});

Before(function () {
  api.baseUrl = getBaseUrl();
  resetApiSession();
  resetScenarioTrainer();
  resetScenarioAdmin();
  resetScenarioAddresses();
  resetGhostAccount();
  resetScenarioAccounts();
});

After(async function (this: ApiWorld) {
  await withScenarioAccountsCleanup(async () => {
    resetApiSession();

    const server = this.productionServer;
    this.productionServer = undefined;
    if (server !== undefined) {
      await stopProductionServer(server);
    }

    const leaked = restoreLeakedApiMethods();
    if (leaked.length > 0) {
      throw new Error(`Сценарий оставил подменёнными методы api: ${leaked.join(', ')}`);
    }
  });
});
