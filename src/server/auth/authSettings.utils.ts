import type { AuthSettings } from './authSettings.models.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Срок жизни сессии в миллисекундах: срок в БД и `Max-Age` cookie считаются здесь. */
export function sessionTtlMs(settings: AuthSettings): number {
  return settings.sessionTtlDays * DAY_MS;
}
