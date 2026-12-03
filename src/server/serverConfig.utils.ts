import { isIP } from 'node:net';

import {
  DEFAULT_SERVER_HOST,
  DEFAULT_SERVER_PORT,
  IPV4_MAX_PREFIX,
  IPV6_MAX_PREFIX,
  MAX_SERVER_PORT,
  type ServerConfig,
  type ServerEnv,
  TRUST_PROXY_NAMES
} from './serverConfig.models.ts';

function invalidVariable(name: string, value: string): Error {
  return new Error(`Некорректная переменная окружения ${name}: ${JSON.stringify(value)}`);
}

function parsePort(value: string | undefined): number {
  if (value === undefined) {
    return DEFAULT_SERVER_PORT;
  }

  const port = /^\d+$/.test(value) ? Number(value) : Number.NaN;
  if (!Number.isInteger(port) || port < 1 || port > MAX_SERVER_PORT) {
    throw invalidVariable('PORT', value);
  }

  return port;
}

function parseHost(value: string | undefined): string {
  return value === undefined || value === '' ? DEFAULT_SERVER_HOST : value;
}

function parseCookieSecure(value: string | undefined): boolean {
  if (value === undefined || ['', 'true'].includes(value)) {
    return true;
  }

  if (value === 'false') {
    return false;
  }

  throw invalidVariable('GYMMASTER_COOKIE_SECURE', value);
}

function isSubnet(value: string): boolean {
  const [address = '', prefix, ...rest] = value.split('/');
  if (prefix === undefined || rest.length > 0 || !/^\d+$/.test(prefix)) {
    return false;
  }

  const version = isIP(address);
  const bits = Number(prefix);
  if (version === 4) {
    return bits >= 1 && bits <= IPV4_MAX_PREFIX;
  }

  return version === 6 && bits >= 1 && bits <= IPV6_MAX_PREFIX;
}

function isTrustProxyItem(item: string): boolean {
  return TRUST_PROXY_NAMES.includes(item) || isIP(item) !== 0 || isSubnet(item);
}

function parseTrustProxy(value: string | undefined): readonly string[] {
  if (value === undefined || value.trim() === '') {
    return [];
  }

  const items = value.split(',').map(item => item.trim());
  for (const item of items) {
    if (!isTrustProxyItem(item)) {
      throw new Error(`Некорректная переменная окружения GYMMASTER_TRUST_PROXY: элемент ${JSON.stringify(item)}`);
    }
  }

  return items;
}

/** Конфигурация прод-сервера из окружения; на некорректное значение бросает ошибку с именем переменной. */
export function parseServerConfig(env: ServerEnv): ServerConfig {
  return {
    port: parsePort(env.PORT),
    host: parseHost(env.GYMMASTER_HOST),
    cookieSecure: parseCookieSecure(env.GYMMASTER_COOKIE_SECURE),
    trustProxy: parseTrustProxy(env.GYMMASTER_TRUST_PROXY)
  };
}
