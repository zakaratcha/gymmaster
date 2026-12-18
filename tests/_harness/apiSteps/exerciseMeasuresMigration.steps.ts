import { Given } from '@cucumber/cucumber';

import { createLegacySetsDatabase } from '../commands/productionServer/legacySetsDatabase';
import { prepareProductionServer } from '../commands/productionServer/productionServer';
import type { ApiWorld } from '../world.api';

Given('база создана сервером до появления мер упражнений', async function (this: ApiWorld) {
  this.productionServer ??= await prepareProductionServer();
  this.legacySetsDatabase = await createLegacySetsDatabase(this.productionServer);
});
