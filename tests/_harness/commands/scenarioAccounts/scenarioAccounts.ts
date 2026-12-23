import { randomUUID } from 'node:crypto';

import type { TestUser, TestUsername } from '../auth/testUsers';
import { harnessDatabase, harnessTrainersService } from '../trainersContext/trainersContext';
import {
  deleteScenarioAccountsByEmail,
  deleteScenarioAccountsCreatedBefore,
  SCENARIO_EMAIL_DOMAIN
} from './scenarioAccountsDb';

/** Пароль учёток ролей сценария. */
const SCENARIO_ROLE_PASSWORD = 'scenario-secret-1';

/** Учётки с маркером старше этого возраста — остатки прерванных прогонов. */
const LEFTOVER_AGE_MS = 30 * 60 * 1000;

const roleAccountOptions: Record<TestUsername, { readonly kind: string; readonly platformAdmin: boolean }> = {
  Администратор: { kind: 'admin', platformAdmin: true },
  Тренер: { kind: 'trainer', platformAdmin: false }
};

/** Email учёток текущего сценария: `After` удаляет учётки с ними. */
const registeredEmails = new Set<string>();
const roleAccounts = new Map<TestUsername, Promise<TestUser>>();
/** Учётки ролей, уже созданные в сценарии. */
const createdRoleAccounts = new Map<TestUsername, TestUser>();

export function resetScenarioAccounts(): void {
  registeredEmails.clear();
  roleAccounts.clear();
  createdRoleAccounts.clear();
}

/** Email учётки сценария `<вид>-<uuid>@scenario.test`; регистрируется до создания учётки. */
export function createScenarioEmail(kind: string): string {
  const email = `${kind}-${randomUUID()}${SCENARIO_EMAIL_DOMAIN}`;
  registeredEmails.add(email);
  return email;
}

async function createRoleAccount(name: TestUsername): Promise<TestUser> {
  const { kind, platformAdmin } = roleAccountOptions[name];
  const email = createScenarioEmail(kind);
  try {
    const trainersService = await harnessTrainersService();
    await trainersService.create({ email, password: SCENARIO_ROLE_PASSWORD }, { platformAdmin });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Не удалось создать учётку роли «${name}»: ${reason}`, { cause: error });
  }

  const account = { email, password: SCENARIO_ROLE_PASSWORD };
  createdRoleAccounts.set(name, account);
  return account;
}

/** Учётка роли сценария; создаётся при первом обращении к роли и живёт до конца сценария. */
export async function ensureScenarioRoleAccount(name: TestUsername): Promise<TestUser> {
  const known = roleAccounts.get(name);
  if (known !== undefined) {
    return await known;
  }

  const created = createRoleAccount(name);
  roleAccounts.set(name, created);
  try {
    return await created;
  } catch (error) {
    roleAccounts.delete(name);
    throw error;
  }
}

/** Учётка роли, уже созданная в сценарии; для шагов проверки, которые не должны создавать её сами. */
export function requireScenarioRoleAccount(name: TestUsername): TestUser {
  const account = createdRoleAccounts.get(name);
  if (account === undefined) {
    throw new Error(`Учётка роли «${name}» в сценарии не создавалась`);
  }

  return account;
}

async function deleteRegisteredAccounts(bodyFailed: boolean): Promise<void> {
  try {
    deleteScenarioAccountsByEmail(await harnessDatabase(), [...registeredEmails]);
  } catch (error) {
    if (!bodyFailed) {
      throw error;
    }

    console.error('Не удалось удалить учётки сценария', error);
  }
}

/**
 * Выполняет тело `After` и в любом случае удаляет учётки сценария.
 * Ошибка уборки роняет сценарий; ошибка тела, если она была, не теряется.
 */
export async function withScenarioAccountsCleanup(body: () => Promise<void>): Promise<void> {
  let bodyFailed = true;
  try {
    await body();
    bodyFailed = false;
  } finally {
    await deleteRegisteredAccounts(bodyFailed);
  }
}

/** Удаляет остатки прерванных прогонов: учётки с маркером старше 30 минут. */
export async function deleteLeftoverScenarioAccounts(): Promise<void> {
  deleteScenarioAccountsCreatedBefore(await harnessDatabase(), new Date(Date.now() - LEFTOVER_AGE_MS));
}
