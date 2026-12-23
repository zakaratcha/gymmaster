import type { Measure, MeasureInput } from '../../services/exercises/exerciseMeasures.models.ts';
import type { ValidatorResult } from '../common/validatorSchema.ts';
import { DatabaseService } from '../db/database.service.ts';
import type { DeleteCustomMeasureResult } from './measures.mapper.ts';
import { MeasuresService } from './measures.service.ts';
import { MeasureUsageService } from './measureUsage.service.ts';

/**
 * Временный мост для доменов на старых маршрутах (упражнения, планы, тренировки), стартового набора и миграций: меры
 * упражнений сервисом мер на том же соединении с БД, внутри транзакции вызывающего. Код на Nest его не импортирует.
 * Сервис создаётся при вызове, а не при импорте: БД открывается после того, как задан путь к ней и выполнены миграции.
 */
function createMeasuresService(): MeasuresService {
  const database = new DatabaseService();
  return new MeasuresService(database, new MeasureUsageService(database));
}

export function listCustomMeasures(trainerId: string): Measure[] {
  return createMeasuresService().findCustom(trainerId);
}

export function readExerciseMeasures(trainerId: string, exerciseId?: string): ReadonlyMap<string, readonly Measure[]> {
  return createMeasuresService().findByExercise(trainerId, exerciseId);
}

export function resolveMeasures(
  trainerId: string,
  inputs: readonly MeasureInput[]
): ValidatorResult<readonly MeasureInput[]> {
  return createMeasuresService().resolve(trainerId, inputs);
}

export function replaceExerciseMeasures(
  trainerId: string,
  exerciseId: string,
  measures: readonly MeasureInput[],
  now: string
): void {
  createMeasuresService().replaceForExercise(trainerId, exerciseId, measures, now);
}

export function deleteCustomMeasure(trainerId: string, id: string): DeleteCustomMeasureResult {
  return createMeasuresService().removeCustom(trainerId, id);
}
