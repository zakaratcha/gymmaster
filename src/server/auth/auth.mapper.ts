import { createHash } from 'node:crypto';

import type { TrainerRow } from '../db/schema.ts';
import { trainerRoles } from '../trainers/trainers.mapper.ts';
import type { AuthContext } from './authContext.ts';

export type LoginFields = {
  readonly email: string;
  readonly password: string;
};

export function toAuthContext(row: TrainerRow): AuthContext {
  return {
    trainerId: row.id,
    email: row.email,
    status: row.status,
    roles: trainerRoles(row)
  };
}

/** Ключ лимита входа в учётку: хэш нормализованного email. */
export function toAccountLimitKey(email: string): string {
  return createHash('sha256').update(email).digest('hex');
}

/**
 * Поля тела входа. Без тела, с битым JSON или с телом не-объектом — как пустой объект: некорректный ввод, а не 500.
 * `email` или `password` не строка — `undefined`.
 */
export function toLoginFields(body: unknown): LoginFields | undefined {
  const fields: { email?: unknown; password?: unknown } = typeof body === 'object' && body !== null ? body : {};
  if (typeof fields.email !== 'string' || typeof fields.password !== 'string') {
    return undefined;
  }

  return { email: fields.email, password: fields.password };
}
