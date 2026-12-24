import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

/** Адрес клиента по настройке `trust proxy` Express. */
export function readClientAddress(req: Request): string {
  return req.ip ?? 'unknown';
}

/** Адрес клиента запроса: `readClientAddress`. */
export const ClientAddress = createParamDecorator((_data: unknown, context: ExecutionContext): string =>
  readClientAddress(context.switchToHttp().getRequest<Request>())
);
