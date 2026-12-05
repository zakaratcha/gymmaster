import type { LoginRequest } from '../../../../src/services/auth/auth.models';
import { ensureScenarioRoleAccount, requireScenarioRoleAccount } from '../scenarioAccounts/scenarioAccounts';

export type TestUsername = 'Администратор' | 'Тренер';

export type TestUser = LoginRequest;

/** Учётка роли сценария: «Администратор» — с ролью platform_admin, «Тренер» — без неё. */
export async function getTestUser(name: TestUsername): Promise<TestUser> {
  return await ensureScenarioRoleAccount(name);
}

/** Учётка роли, уже созданная в сценарии: шаги проверки не создают её сами. */
export function requireTestUser(name: TestUsername): TestUser {
  return requireScenarioRoleAccount(name);
}
