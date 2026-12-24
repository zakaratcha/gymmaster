/** Ошибка предметной области: `ApiExceptionFilter` переводит её в HTTP-ответ с телом `{ error }`. */
export abstract class DomainError extends Error {
  abstract readonly status: number;

  /** Текст или код для поля `error` в теле ответа. */
  abstract readonly error: string;
}

/** 404 `{"error":"not_found"}`. */
export class NotFoundError extends DomainError {
  readonly status = 404;
  readonly error = 'not_found';

  constructor() {
    super('not_found');
    this.name = 'NotFoundError';
  }
}

/** 400 `{"error": message}`: текст валидатора для пользователя. */
export class ValidationError extends DomainError {
  readonly status = 400;
  readonly error: string;

  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
    this.error = message;
  }
}

/** 403 `{"error":"forbidden"}`. */
export class ForbiddenError extends DomainError {
  readonly status = 403;
  readonly error = 'forbidden';

  constructor() {
    super('forbidden');
    this.name = 'ForbiddenError';
  }
}

/** 409 `{"error": code}`. */
export class ConflictError extends DomainError {
  readonly status = 409;
  readonly error: string;

  constructor(code: string) {
    super(code);
    this.name = 'ConflictError';
    this.error = code;
  }
}

/** 429 `{"error": message}` с заголовком `Retry-After` в секундах. */
export class RateLimitedError extends DomainError {
  readonly status = 429;
  readonly error: string;
  readonly retryAfterSeconds: number;

  constructor(message: string, retryAfterSeconds: number) {
    super(message);
    this.name = 'RateLimitedError';
    this.error = message;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
