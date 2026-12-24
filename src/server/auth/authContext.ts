import type { ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

import type { TrainerRole, TrainerStatus } from '../../services/trainers/trainers.models.ts';

export type AuthContext = {
  readonly trainerId: string;
  readonly email: string;
  readonly status: TrainerStatus;
  readonly roles: readonly TrainerRole[];
};

/** Ключ вошедшего тренера в запросе: не экспортируется, значение пишется и читается только функциями ниже. */
const CURRENT_TRAINER = Symbol('currentTrainer');

type AuthRequest = Request & { [CURRENT_TRAINER]?: AuthContext };

function getAuthRequest(context: ExecutionContext): AuthRequest {
  return context.switchToHttp().getRequest<AuthRequest>();
}

/** Записывает вошедшего тренера в запрос. Вызывает только `AuthGuard`. */
export function writeCurrentTrainer(context: ExecutionContext, trainer: AuthContext): void {
  getAuthRequest(context)[CURRENT_TRAINER] = trainer;
}

/**
 * Вошедший тренер, которого записал `AuthGuard`. Нет значения — маршрут не прошёл проверку входа (`@Public()`):
 * ошибка, `ApiExceptionFilter` отвечает 500 и пишет её в лог.
 */
export function readCurrentTrainer(context: ExecutionContext): AuthContext {
  const trainer = getAuthRequest(context)[CURRENT_TRAINER];
  if (trainer === undefined) {
    throw new Error('Нет вошедшего тренера: маршрут не проходит проверку входа AuthGuard');
  }

  return trainer;
}
