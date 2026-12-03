import { ApiError } from '../../../src/services/api/api.models';

export function readApiErrorMessage(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null) {
    return undefined;
  }

  if (!Object.hasOwn(body, 'error')) {
    return undefined;
  }

  const error: unknown = Reflect.get(body, 'error');

  return typeof error === 'string' ? error : undefined;
}

/** Отказ API как значение; прочие ошибки пробрасываются. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  throw error;
}
