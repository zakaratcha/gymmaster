import type { NextFunction, Request, Response } from 'express';

function isJsonParseError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && Reflect.get(error, 'type') === 'entity.parse.failed';
}

/**
 * Слой ошибок Express: неразобранное JSON-тело доходит до маршрута как `null`,
 * и маршрут отвечает своей проверкой тела. Остальные ошибки идут дальше.
 */
export function invalidJsonBody(error: unknown, req: Request, _res: Response, next: NextFunction): void {
  if (!isJsonParseError(error)) {
    next(error);
    return;
  }

  req.body = null;
  next();
}
