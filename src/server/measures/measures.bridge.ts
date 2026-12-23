import type { Measure, MeasureInput } from '../../services/exercises/exerciseMeasures.models.ts';
import { DatabaseService } from '../db/database.service.ts';
import { MeasuresService } from './measures.service.ts';
import { MeasureUsageService } from './measureUsage.service.ts';

/**
 * Временный мост для доменов на старых маршрутах (планы, тренировки) и миграций: меры упражнений сервисом мер на том же
 * соединении с БД, внутри транзакции вызывающего. Код на Nest его не импортирует.
 * Сервис создаётся при вызове, а не при импорте: БД открывается после того, как задан путь к ней и выполнены миграции.
 */
function createMeasuresService(): MeasuresService {
  const database = new DatabaseService();
  return new MeasuresService(database, new MeasureUsageService(database));
}

export function readExerciseMeasures(trainerId: string, exerciseId?: string): ReadonlyMap<string, readonly Measure[]> {
  return createMeasuresService().findByExercise(trainerId, exerciseId);
}

export function replaceExerciseMeasures(
  trainerId: string,
  exerciseId: string,
  measures: readonly MeasureInput[],
  now: string
): void {
  createMeasuresService().replaceForExercise(trainerId, exerciseId, measures, now);
}
