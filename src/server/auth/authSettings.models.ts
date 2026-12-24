import { PROD_RATE_LIMIT_CONFIG, type RateLimitConfig } from './rateLimit.models.ts';

/** Настройки входа, которые задаёт точка входа: прод-сервер, dev-сервер или контекст учёток без HTTP. */
export type AuthSettings = {
  /** Флаг `Secure` cookie сессии. */
  readonly cookieSecure: boolean;
  /** Срок жизни сессии в днях: срок в БД и `Max-Age` cookie. */
  readonly sessionTtlDays: number;
  readonly rateLimits: RateLimitConfig;
  /** Файл-копия журнала; нет — журнал только в лог процесса. */
  readonly journalFilePath?: string;
};

export const DEFAULT_SESSION_TTL_DAYS = 30;

/** Верхняя граница срока сессии: дата окончания остаётся допустимой датой. */
export const MAX_SESSION_TTL_DAYS = 36_500;

export const DEFAULT_AUTH_SETTINGS: AuthSettings = {
  cookieSecure: true,
  sessionTtlDays: DEFAULT_SESSION_TTL_DAYS,
  rateLimits: PROD_RATE_LIMIT_CONFIG
};

/** Токен внедрения `AuthSettings`: `@Inject(AUTH_SETTINGS) private readonly settings: AuthSettings`. */
export const AUTH_SETTINGS = Symbol('AUTH_SETTINGS');
