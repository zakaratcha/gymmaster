import type { Measure } from '../../services/exercises/exerciseMeasures.models.ts';
import type { SetValue } from '../../services/setValues/setValues.models.ts';
import { DatabaseService } from '../db/database.service.ts';
import { MeasuresService } from '../measures/measures.service.ts';
import { MeasureUsageService } from '../measures/measureUsage.service.ts';
import type { ExerciseMeasures, RawSetValue, SessionSetValues } from './setValues.mapper.ts';
import { SetValuesService } from './setValues.service.ts';

/**
 * Временный мост для доменов на старых маршрутах (упражнения, история, планы, тренировки): значения подходов сервисом
 * значений на том же соединении с БД, внутри транзакции вызывающего. Код на Nest его не импортирует.
 * Сервис создаётся при вызове, а не при импорте: БД открывается после того, как задан путь к ней и выполнены миграции.
 */
function createSetValuesService(): SetValuesService {
  const database = new DatabaseService();
  return new SetValuesService(database, new MeasuresService(database, new MeasureUsageService(database)));
}

export function resolveSetValues(
  trainerId: string,
  exercise: ExerciseMeasures,
  inputs: readonly RawSetValue[]
): SetValue[] {
  return createSetValuesService().resolve(trainerId, exercise, inputs);
}

export function assertDoneSetFilled(
  trainerId: string,
  exerciseId: string,
  values: readonly SetValue[],
  storedDoneValues: readonly SetValue[] | undefined
): void {
  createSetValuesService().assertDoneFilled(trainerId, exerciseId, values, storedDoneValues);
}

export function readPlannedSetValues(
  trainerId: string,
  plannedExerciseIds: readonly string[]
): ReadonlyMap<string, readonly SetValue[]> {
  return createSetValuesService().findForPlannedExercises(trainerId, plannedExerciseIds);
}

export function readSessionSetValues(
  trainerId: string,
  sessionExerciseIds: readonly string[]
): ReadonlyMap<string, SessionSetValues> {
  return createSetValuesService().findForSessionExercises(trainerId, sessionExerciseIds);
}

export function insertPlannedSetValues(trainerId: string, plannedSetId: string, values: readonly SetValue[]): void {
  createSetValuesService().addToPlannedSet(trainerId, plannedSetId, values);
}

export function insertSessionSetValues(trainerId: string, sessionSetId: string, values: SessionSetValues): void {
  createSetValuesService().addToSessionSet(trainerId, sessionSetId, values);
}

export function alignStoredSets(trainerId: string, exerciseId: string, measures: readonly Measure[]): void {
  createSetValuesService().alignForExercise(trainerId, exerciseId, measures);
}
