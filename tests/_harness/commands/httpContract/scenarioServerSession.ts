import { getBaseUrl } from '../../config/env';
import { requireScenarioTrainer } from '../admin/scenarioTrainer';
import { createScenarioTrainerAsAdmin } from '../admin/trainers';
import { defaultScenarioAddressHeaders } from '../auth/scenarioAddresses';
import {
  createProductionScenarioTrainer,
  expectProductionServerListening,
  type ProductionServer,
  productionServerUrl,
  startProductionServer
} from '../productionServer/productionServer';
import { rawLogin } from '../productionServer/rawAuth';

/** Сервер, куда вошла учётка сценария, и её cookie сессии строкой `имя=значение`. */
export type ScenarioServerSession = {
  readonly baseUrl: string;
  readonly cookie: string;
};

const PASSWORD = 'secret-123';

async function loginScenarioTrainer(baseUrl: string, headers?: Record<string, string>): Promise<ScenarioServerSession> {
  const { email, password } = requireScenarioTrainer();
  const { status, sessionSetCookie } = await rawLogin(baseUrl, { email, password }, headers);
  if (status !== 200 || sessionSetCookie === undefined) {
    throw new Error(`Учётка сценария не вошла в ${baseUrl}: статус ${String(status)}`);
  }

  return { baseUrl, cookie: sessionSetCookie.split(';', 1)[0] ?? '' };
}

/** Учётку сценария создаёт роль «Администратор», вход — сырым запросом от адреса сценария. */
export async function loginScenarioTrainerToDevServer(): Promise<ScenarioServerSession> {
  await createScenarioTrainerAsAdmin(PASSWORD);
  return await loginScenarioTrainer(getBaseUrl(), defaultScenarioAddressHeaders());
}

/** Учётка сценария в БД прод-сервера, запуск без настройки окружения, вход сырым запросом. */
export async function loginScenarioTrainerToProductionServer(server: ProductionServer): Promise<ScenarioServerSession> {
  await createProductionScenarioTrainer(server, PASSWORD);
  expectProductionServerListening(server, await startProductionServer(server));
  return await loginScenarioTrainer(productionServerUrl(server));
}
