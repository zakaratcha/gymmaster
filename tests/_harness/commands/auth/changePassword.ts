import { ApiError } from '../../../../src/services/api/api.models';
import { readApiErrorMessage } from '../../../../src/services/api/api.utils';
import { authClient } from '../../../../src/services/auth/auth.client';
import type { ChangePasswordRequest } from '../../../../src/services/auth/auth.models';
import type { Trainer } from '../../../../src/services/trainers/trainers.models';
import { toApiError } from '../../utils/apiError';
import { requireScenarioTrainer, requireSecondScenarioTrainer } from '../admin/scenarioTrainer';
import { requestWithEmailSession, requestWithoutAuth } from '../requestAs';
import { withApiCookies } from '../withApiCookies';
import { getEmailCookies, getRememberedEmailCookies, rememberEmailSession, setEmailCookies } from './apiSession';
import { DEFAULT_ADDRESS_ALIAS, fromScenarioAddress } from './scenarioAddresses';

const SESSION_COOKIE = 'gm_session';
const WRONG_CURRENT_PASSWORD_ERROR = 'Неверный текущий пароль';

async function changeScenarioTrainerPasswordWithBody(body: unknown): Promise<void> {
  const { email } = requireScenarioTrainer();
  rememberEmailSession(email);

  const collected = new Map<string, string>();
  await requestWithEmailSession(email, authClient.changePassword, body as ChangePasswordRequest, {
    collectCookies: collected
  });

  if (!collected.has(SESSION_COOKIE)) {
    throw new Error('Ответ на смену пароля не содержит cookie новой сессии');
  }

  setEmailCookies(email, collected);
}

export async function changeScenarioTrainerPassword(currentPassword: string, newPassword: string): Promise<void> {
  await changeScenarioTrainerPasswordWithBody({ currentPassword, newPassword });
}

export async function changeScenarioTrainerPasswordWithJson(json: string): Promise<void> {
  await changeScenarioTrainerPasswordWithBody(JSON.parse(json));
}

export async function changeScenarioTrainerPasswordWithSecondTrainerIds(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const second = requireSecondScenarioTrainer();
  if (second.id === undefined) {
    throw new Error('У второй учётки сценария нет id');
  }

  await changeScenarioTrainerPasswordWithBody({
    currentPassword,
    newPassword,
    id: second.id,
    trainerId: second.id,
    email: second.email
  });
}

export async function changePasswordWithoutSession(currentPassword: string, newPassword: string): Promise<void> {
  await requestWithoutAuth(authClient.changePassword, { currentPassword, newPassword });
}

export async function changePasswordWithoutSessionWithJson(json: string): Promise<void> {
  await requestWithoutAuth(authClient.changePassword, JSON.parse(json) as ChangePasswordRequest);
}

export function rememberScenarioTrainerSession(): void {
  rememberEmailSession(requireScenarioTrainer().email);
}

function requireRememberedCookies(email: string): ReadonlyMap<string, string> {
  const cookies = getRememberedEmailCookies(email);
  if (cookies === undefined) {
    throw new Error(`Нет запомненной сессии для ${email}`);
  }

  return cookies;
}

export async function readScenarioTrainerWithRememberedSession(): Promise<Trainer> {
  const cookies = requireRememberedCookies(requireScenarioTrainer().email);
  const response = await withApiCookies(cookies, () => authClient.getCurrentUser());
  return response.trainer;
}

/** Текущий пользователь в сессии, выданной после запомненной: ответом на смену пароля или новым входом. */
export async function readScenarioTrainerWithResponseSession(): Promise<Trainer> {
  const { email } = requireScenarioTrainer();
  const cookies = getEmailCookies(email);
  if (cookies === undefined || cookies === requireRememberedCookies(email)) {
    throw new Error(`Нет сессии новее запомненной для ${email}`);
  }

  const response = await withApiCookies(cookies, () => authClient.getCurrentUser());
  return response.trainer;
}

async function readPasswordChangeError(change: () => Promise<void>): Promise<ApiError | undefined> {
  try {
    await change();
    return undefined;
  } catch (error) {
    if (error instanceof ApiError) {
      return error;
    }
    throw error;
  }
}

/** Смена пароля созданного тренера с адреса сценария по умолчанию; отказ — `ApiError`. */
export async function changeScenarioTrainerPasswordFromScenarioAddress(
  currentPassword: string,
  newPassword: string
): Promise<ApiError | undefined> {
  return await readPasswordChangeError(() =>
    fromScenarioAddress(DEFAULT_ADDRESS_ALIAS, () => changeScenarioTrainerPassword(currentPassword, newPassword))
  );
}

/** `times` смен пароля подряд; каждая должна получить отказ «Неверный текущий пароль», а не ограничение. */
export async function failScenarioTrainerPasswordChanges(
  times: number,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  for (let attempt = 1; attempt <= times; attempt += 1) {
    const error = await changeScenarioTrainerPasswordFromScenarioAddress(currentPassword, newPassword);
    if (error?.status !== 400 || readApiErrorMessage(error.body) !== WRONG_CURRENT_PASSWORD_ERROR) {
      throw new Error(`Смена пароля ${String(attempt)} из ${String(times)} не отклонена как неверный текущий пароль`);
    }
  }
}

/**
 * `times` одновременных смен пароля созданного тренера в его сессии. Весь `Promise.all` — под одной
 * обёрткой кук и одной обёрткой адреса, без обёрток на каждый запрос.
 */
export async function changeScenarioTrainerPasswordConcurrently(
  times: number,
  currentPassword: string,
  newPassword: string
): Promise<(ApiError | undefined)[]> {
  const { email } = requireScenarioTrainer();
  const cookies = getEmailCookies(email);
  if (cookies === undefined) {
    throw new Error(`Нет сохранённой сессии для ${email}`);
  }

  return await withApiCookies(cookies, () =>
    fromScenarioAddress(DEFAULT_ADDRESS_ALIAS, () =>
      Promise.all(
        Array.from({ length: times }, async (): Promise<ApiError | undefined> => {
          try {
            await authClient.changePassword({ currentPassword, newPassword });
            return undefined;
          } catch (error) {
            return toApiError(error);
          }
        })
      )
    )
  );
}
