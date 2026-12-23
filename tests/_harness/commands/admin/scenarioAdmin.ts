import { execFile } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { adminTrainersClient } from '../../../../src/services/trainers/trainers.client';
import type {
  AdminTrainer,
  AdminTrainersResponse,
  TrainerStatus
} from '../../../../src/services/trainers/trainers.models';
import { loginWithCredentials } from '../auth/apiSession';
import { DEFAULT_ADDRESS_ALIAS, fromScenarioAddress } from '../auth/scenarioAddresses';
import { requestWithEmailSession } from '../requestAs';
import { sourceProcessArgs, sourceProcessEnv } from '../sourceProcess/sourceProcess';
import {
  createScenarioTrainerEmail,
  requireScenarioTrainer,
  requireSecondScenarioTrainer,
  type ScenarioTrainer
} from './scenarioTrainer';
import { createScenarioTrainerAsAdmin, createSecondScenarioTrainerAsAdmin } from './trainers';

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const SCENARIO_ADMIN_PASSWORD = 'secret-123';
const SECOND_TRAINER_PASSWORD = 'secret-123';

let requestedTrainerEmail: string | undefined;

export function resetScenarioAdmin(): void {
  requestedTrainerEmail = undefined;
}

/** Роль platform_admin выдаётся только через CLI; он пишет в ту же dev-БД, что и сервер. */
async function grantPlatformAdmin(email: string): Promise<void> {
  await execFileAsync(process.execPath, sourceProcessArgs('src/server/trainers/adminCli.ts', ['grant', email]), {
    cwd: ROOT,
    env: sourceProcessEnv()
  });
}

/**
 * Администратор сценария — учётка сценария с ролью platform_admin и сессией в API;
 * его действия направлены на вторую учётку сценария.
 */
export async function authorizeScenarioAdmin(): Promise<void> {
  const admin = await createScenarioTrainerAsAdmin(SCENARIO_ADMIN_PASSWORD);
  await createSecondScenarioTrainerAsAdmin(SECOND_TRAINER_PASSWORD);
  await grantPlatformAdmin(admin.email);
  const result = await fromScenarioAddress(DEFAULT_ADDRESS_ALIAS, () =>
    loginWithCredentials(admin.email, SCENARIO_ADMIN_PASSWORD)
  );
  if (!result.ok) {
    throw new Error(`Администратор сценария не вошёл: ${result.error}`);
  }
}

export function requireScenarioAdminEmail(): string {
  return requireScenarioTrainer().email;
}

async function requestAsScenarioAdmin<R>(alias: string, request: () => Promise<R>): Promise<R> {
  const email = requireScenarioAdminEmail();
  return await fromScenarioAddress(alias, () => requestWithEmailSession(email, request));
}

function requireTrainerId(trainer: ScenarioTrainer): string {
  if (trainer.id === undefined) {
    throw new Error(`У учётки ${trainer.email} нет id`);
  }

  return trainer.id;
}

function requireSecondTrainerId(): string {
  return requireTrainerId(requireSecondScenarioTrainer());
}

export async function setSecondTrainerStatusAsScenarioAdmin(
  alias: string,
  status: TrainerStatus
): Promise<AdminTrainer> {
  const id = requireSecondTrainerId();
  const response = await requestAsScenarioAdmin(alias, () => adminTrainersClient.setStatus(id, { status }));
  return response.trainer;
}

/** `times` смен статуса второй учётки сценария подряд; каждая должна пройти. */
export async function toggleSecondTrainerStatusAsScenarioAdmin(times: number): Promise<void> {
  for (let index = 0; index < times; index += 1) {
    await setSecondTrainerStatusAsScenarioAdmin(DEFAULT_ADDRESS_ALIAS, index % 2 === 0 ? 'blocked' : 'active');
  }
}

export async function createTrainerAsScenarioAdmin(password: string): Promise<AdminTrainer> {
  const email = createScenarioTrainerEmail();
  requestedTrainerEmail = email;
  const response = await requestAsScenarioAdmin(DEFAULT_ADDRESS_ALIAS, () =>
    adminTrainersClient.create({ email, password })
  );
  return response.trainer;
}

export function requireRequestedTrainerEmail(): string {
  if (requestedTrainerEmail === undefined) {
    throw new Error('Администратор сценария не создавал учётку');
  }

  return requestedTrainerEmail;
}

export async function listTrainersAsScenarioAdmin(): Promise<AdminTrainersResponse> {
  return await requestAsScenarioAdmin(DEFAULT_ADDRESS_ALIAS, () => adminTrainersClient.list());
}

export async function resetSecondTrainerPasswordAsScenarioAdmin(alias: string, password: string): Promise<void> {
  const id = requireSecondTrainerId();
  await requestAsScenarioAdmin(alias, () => adminTrainersClient.resetPassword(id, { password }));
}
