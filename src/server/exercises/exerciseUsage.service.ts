import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.ts';
import { plannedExercises, sessionExercises } from '../db/schema.ts';

@Injectable()
export class ExerciseUsageService {
  constructor(private readonly database: DatabaseService) {}

  /**
   * Упражнения тренера, которые есть хотя бы в одном плане или тренировке; с `exerciseId` проверяется только оно.
   * Синхронный: удаление вызывает его внутри своей транзакции.
   */
  findUsedIds(trainerId: string, exerciseId?: string): ReadonlySet<string> {
    const db = this.database.db;
    const planned = db
      .selectDistinct({ exerciseId: plannedExercises.exerciseId })
      .from(plannedExercises)
      .where(
        and(
          eq(plannedExercises.trainerId, trainerId),
          exerciseId === undefined ? undefined : eq(plannedExercises.exerciseId, exerciseId)
        )
      )
      .all();
    const performed = db
      .selectDistinct({ exerciseId: sessionExercises.exerciseId })
      .from(sessionExercises)
      .where(
        and(
          eq(sessionExercises.trainerId, trainerId),
          exerciseId === undefined ? undefined : eq(sessionExercises.exerciseId, exerciseId)
        )
      )
      .all();

    return new Set([...planned, ...performed].map(row => row.exerciseId));
  }
}
