import type { ApiError } from '../../../../src/services/api/api.models';
import { authClient } from '../../../../src/services/auth/auth.client';
import type { AuthResult } from '../../../../src/services/auth/auth.models';
import { toApiError } from '../../utils/apiError';
import { requireScenarioTrainer } from '../admin/scenarioTrainer';
import { withApiHeaders } from '../withApiHeaders';
import { loginWithCredentials } from './apiSession';
import { createGhostEmail } from './ghostAccounts';
import { fromScenarioAddress, scenarioAddress } from './scenarioAddresses';

const LOGIN_FAILED_ERROR = 'Неверный логин или пароль';

export async function loginFromAddress(alias: string, email: string, password: string): Promise<AuthResult> {
  return await fromScenarioAddress(alias, () => loginWithCredentials(email, password));
}

/**
 * Вход от адреса `alias` через доверенный прокси, который пропустил подменённый клиентом адрес `spoofedAlias`:
 * `X-Forwarded-For: <spoofed>, <alias>`.
 */
export async function loginScenarioTrainerWithSpoofedAddress(
  alias: string,
  spoofedAlias: string,
  password: string
): Promise<AuthResult> {
  const forwardedFor = `${scenarioAddress(spoofedAlias)}, ${scenarioAddress(alias)}`;
  return await withApiHeaders({ 'X-Forwarded-For': forwardedFor }, () =>
    loginWithCredentials(requireScenarioTrainer().email, password)
  );
}

export async function loginWithJsonFromAddress(alias: string, json: string): Promise<AuthResult> {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- намеренно невалидные тела login в API-тестах
  return await fromScenarioAddress(alias, () => authClient.login(JSON.parse(json)));
}

export async function loginScenarioTrainerFromAddress(alias: string, password: string): Promise<AuthResult> {
  return await loginFromAddress(alias, requireScenarioTrainer().email, password);
}

/** `times` неудачных входов подряд; каждый должен получить обычный отказ, а не ограничение. */
export async function failLoginsFromAddress(
  alias: string,
  times: number,
  password: string,
  nextEmail: () => string
): Promise<void> {
  for (let attempt = 1; attempt <= times; attempt += 1) {
    const result = await loginFromAddress(alias, nextEmail(), password);
    if (result.ok || result.error !== LOGIN_FAILED_ERROR) {
      throw new Error(
        `Вход ${String(attempt)} из ${String(times)} не отклонён как неверный: ${JSON.stringify(result)}`
      );
    }
  }
}

export async function failScenarioTrainerLogins(alias: string, times: number, password: string): Promise<void> {
  const { email } = requireScenarioTrainer();
  await failLoginsFromAddress(alias, times, password, () => email);
}

export async function failGhostLogins(alias: string, times: number, password: string): Promise<void> {
  await failLoginsFromAddress(alias, times, password, createGhostEmail);
}

/**
 * `times` одновременных входов в учётку сценария. Весь `Promise.all` — под одной обёрткой адреса:
 * обёртки на каждый запрос восстанавливали бы методы `api` в порядке завершения и оставили бы подмену.
 */
export async function loginScenarioTrainerConcurrently(
  alias: string,
  times: number,
  password: string
): Promise<(AuthResult | ApiError)[]> {
  const { email } = requireScenarioTrainer();
  return await fromScenarioAddress(alias, () =>
    Promise.all(
      Array.from({ length: times }, async (): Promise<AuthResult | ApiError> => {
        try {
          return await authClient.login({ email, password });
        } catch (error) {
          return toApiError(error);
        }
      })
    )
  );
}
