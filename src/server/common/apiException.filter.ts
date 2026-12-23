import { STATUS_CODES } from 'node:http';
import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException } from '@nestjs/common';
import type { Response } from 'express';

import { DomainError, RateLimitedError } from './domainErrors.ts';

const INTERNAL_ERROR_BODY = { message: 'internal_error' } as const;

/** Код ошибки из текста HTTP-статуса: `Payload Too Large` → `payload_too_large`. */
function toErrorCode(status: number): string {
  return (STATUS_CODES[status] ?? 'error').toLowerCase().replaceAll(/[^a-z0-9]+/g, '_');
}

/**
 * Переводит любую ошибку под `/api` в JSON-ответ: доменные ошибки — их статус и `{ error }`,
 * `HttpException` ниже 500 — статус и код из текста статуса, остальное — 500 без подробностей.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();

    if (res.headersSent) {
      console.error(exception);
      res.end();
      return;
    }

    if (exception instanceof DomainError) {
      if (exception instanceof RateLimitedError) {
        res.set('Retry-After', String(exception.retryAfterSeconds));
      }
      res.status(exception.status).json({ error: exception.error });
      return;
    }

    if (exception instanceof HttpException && exception.getStatus() < 500) {
      const status = exception.getStatus();
      res.status(status).json({ error: toErrorCode(status) });
      return;
    }

    console.error(exception);
    res.status(500).json(INTERNAL_ERROR_BODY);
  }
}
