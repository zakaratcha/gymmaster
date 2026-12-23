import { randomBytes } from 'node:crypto';

import { withApiHeaders } from '../withApiHeaders';

/** Псевдоним адреса для шагов, где адрес не назван. */
export const DEFAULT_ADDRESS_ALIAS = 'по умолчанию';

const addresses = new Map<string, string>();
const usedNetworks = new Set<string>();

export function resetScenarioAddresses(): void {
  addresses.clear();
  usedNetworks.clear();
}

/** Случайная сеть /64 из документационного диапазона 2001:db8::/32, не занятая в сценарии. */
function newNetwork(): string {
  for (;;) {
    const bytes = randomBytes(4);
    const network = `2001:db8:${bytes.readUInt16BE(0).toString(16)}:${bytes.readUInt16BE(2).toString(16)}`;
    if (!usedNetworks.has(network)) {
      usedNetworks.add(network);
      return network;
    }
  }
}

/** Адреса-псевдонимы — хосты `::1`, `::2`, … одной новой сети /64. */
export function assignSameNetwork(aliases: readonly string[]): void {
  const network = newNetwork();
  for (const [index, alias] of aliases.entries()) {
    if (addresses.has(alias)) {
      throw new Error(`Адрес ${alias} уже назначен в сценарии`);
    }
    addresses.set(alias, `${network}::${(index + 1).toString(16)}`);
  }
}

/** Адрес сценария по псевдониму; новый псевдоним получает свою сеть /64. */
export function scenarioAddress(alias: string): string {
  const known = addresses.get(alias);
  if (known !== undefined) {
    return known;
  }

  const address = `${newNetwork()}::1`;
  addresses.set(alias, address);
  return address;
}

/** Заголовки сырого запроса к dev-серверу от адреса сценария по умолчанию: лимит входа не делится с другими сценариями. */
export function defaultScenarioAddressHeaders(): Record<string, string> {
  return { 'X-Forwarded-For': scenarioAddress(DEFAULT_ADDRESS_ALIAS) };
}

/** Выполняет запросы `api` от адреса сценария: dev-сервер доверяет `X-Forwarded-For` от loopback. */
export async function fromScenarioAddress<R>(alias: string, fn: () => Promise<R>): Promise<R> {
  return await withApiHeaders({ 'X-Forwarded-For': scenarioAddress(alias) }, fn);
}
