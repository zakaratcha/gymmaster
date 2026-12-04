import { Given } from '@cucumber/cucumber';

import { createPlanInBrowserSession } from '../../commands/plans/browserPlans';
import type { CustomWorld } from '../../world';

Given(
  'у клиента {string} есть план {string} с подходами {string} и отдыхом {int} с',
  async function (this: CustomWorld, clientName: string, splitTag: string, planText: string, restSeconds: number) {
    await createPlanInBrowserSession(this.page, clientName, splitTag, planText, restSeconds);
  }
);

Given(
  'у клиента {string} есть план {string} с подходами {string} без отдыха',
  async function (this: CustomWorld, clientName: string, splitTag: string, planText: string) {
    await createPlanInBrowserSession(this.page, clientName, splitTag, planText, null);
  }
);
