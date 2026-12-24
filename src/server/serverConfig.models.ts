/** Настройки прод-сервера из окружения. */
export type ServerConfig = {
  readonly port: number;
  readonly host: string;
  readonly cookieSecure: boolean;
  /** Адреса, подсети и имена доверенных прокси для `trust proxy`; пусто — не доверять никому. */
  readonly trustProxy: readonly string[];
  /** Срок жизни сессии в днях из `SESSION_TTL_DAYS`. */
  readonly sessionTtlDays: number;
};

export type ServerEnv = Readonly<Record<string, string | undefined>>;

export const DEFAULT_SERVER_PORT = 3000;

export const MAX_SERVER_PORT = 65_535;

export const DEFAULT_SERVER_HOST = '127.0.0.1';

/** Имена диапазонов, которые понимает `proxy-addr`. */
export const TRUST_PROXY_NAMES: readonly string[] = ['loopback', 'linklocal', 'uniquelocal'];

export const IPV4_MAX_PREFIX = 32;

export const IPV6_MAX_PREFIX = 128;
