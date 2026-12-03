import { Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import { ApiError } from '../../../src/services/api/api.models';
import type { TrainerStatus } from '../../../src/services/trainers/trainers.models';
import {
  authorizeScenarioAdmin,
  createTrainerAsScenarioAdmin,
  listTrainersAsScenarioAdmin,
  requireRequestedTrainerEmail,
  resetSecondTrainerPasswordAsScenarioAdmin,
  setSecondTrainerStatusAsScenarioAdmin,
  toggleSecondTrainerStatusAsScenarioAdmin
} from '../commands/admin/scenarioAdmin';
import { listTrainersAsAdmin } from '../commands/admin/trainers';
import { DEFAULT_ADDRESS_ALIAS } from '../commands/auth/scenarioAddresses';
import type { ApiWorld } from '../world.api';

const TRAINER_STATUSES: Readonly<Record<string, TrainerStatus>> = {
  активен: 'active',
  заблокирован: 'blocked'
};

function setApiError(this: ApiWorld, error: unknown): void {
  if (!(error instanceof ApiError)) {
    throw error;
  }

  this.lastError = error;
}

Given('администратор сценария авторизован в API', async function () {
  await authorizeScenarioAdmin();
});

Given('администратор сценария {int} раз меняет статус второй учётки сценария', async function (times: number) {
  await toggleSecondTrainerStatusAsScenarioAdmin(times);
});

Given(
  'действия администратора сценария ограничены после {int} смен статуса второй учётки сценария',
  async function (times: number) {
    await toggleSecondTrainerStatusAsScenarioAdmin(times);

    try {
      await setSecondTrainerStatusAsScenarioAdmin(DEFAULT_ADDRESS_ALIAS, 'active');
    } catch (error) {
      if (error instanceof ApiError && error.status === 429) {
        return;
      }
      throw error;
    }

    throw new Error('Действия администратора сценария не ограничены');
  }
);

When('администратор сценария создаёт учётку с паролем {string}', async function (this: ApiWorld, password: string) {
  try {
    this.adminTrainer = await createTrainerAsScenarioAdmin(password);
    this.lastError = undefined;
  } catch (error) {
    this.adminTrainer = undefined;
    setApiError.call(this, error);
  }
});

When('администратор сценария запрашивает список учёток тренеров', async function (this: ApiWorld) {
  try {
    const response = await listTrainersAsScenarioAdmin();
    this.adminTrainers = response.trainers;
    this.lastError = undefined;
  } catch (error) {
    this.adminTrainers = undefined;
    setApiError.call(this, error);
  }
});

When(
  'администратор сценария с адреса {word} сбрасывает пароль второй учётки сценария на {string}',
  async function (this: ApiWorld, alias: string, password: string) {
    try {
      await resetSecondTrainerPasswordAsScenarioAdmin(alias, password);
      this.lastError = undefined;
    } catch (error) {
      setApiError.call(this, error);
    }
  }
);

Then('список учёток тренеров через API возвращён', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.adminTrainers).toBeDefined();
});

Then('учётка, запрошенная администратором сценария, не создана', async function () {
  const email = requireRequestedTrainerEmail();
  const response = await listTrainersAsAdmin();
  expect(response.trainers.some(trainer => trainer.email === email)).toBe(false);
});

Then('ответ содержит созданную учётку со статусом {string}', function (this: ApiWorld, status: string) {
  expect(this.lastError).toBeUndefined();
  expect(this.adminTrainer?.email).toBe(requireRequestedTrainerEmail());
  expect(this.adminTrainer?.status).toBe(TRAINER_STATUSES[status]);
});
