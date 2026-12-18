import { randomUUID } from 'node:crypto';
import { and, asc, eq } from 'drizzle-orm';

import { type Measure, type MeasureInput, readyMeasures } from '../../services/exercises/exerciseMeasures.models.ts';
import { isReadyMeasureId } from '../../services/exercises/exerciseMeasures.typeguards.ts';
import { findMeasureByName, toMeasureNameKey } from '../../services/exercises/exerciseMeasures.utils.ts';
import { sortByName } from '../../services/util/collation.utils.ts';
import { getDb, getSqlite } from '../db/client.ts';
import { type CustomMeasureRow, customMeasures, exerciseMeasures, exercises } from '../db/schema.ts';
import { deleteEmptyValues, findRecordedExercises, hasRecordedValues } from '../setValues/measureUsage.ts';
import type { ValidationResult } from './exerciseMapper.ts';

type MeasureUsage = {
  readonly id: string;
  readonly name: string;
  readonly archivedAt: string | null;
};

export type DeleteCustomMeasureResult =
  | { readonly result: 'deleted' }
  | { readonly result: 'not_found' }
  /** Названия упражнений, в подходах которых мера записана в завершённых тренировках, по алфавиту. */
  | { readonly result: 'recorded'; readonly name: string; readonly exerciseNames: readonly string[] }
  | {
      readonly result: 'used';
      readonly name: string;
      /** Упражнения, рабочие и архивные, в которых стоит мера, по алфавиту. */
      readonly exercises: readonly MeasureUsage[];
      /** Значения меры записаны в планах или идущих тренировках. */
      readonly recorded: boolean;
    };

function toCustomMeasure({ id, name, unit, kind }: CustomMeasureRow): Measure {
  return { id, name, ...(unit === null ? {} : { unit }), kind };
}

/** Мера строки, в которой записан либо код готовой меры, либо своя мера. */
export function toStoredMeasure(
  readyMeasure: string | null,
  customMeasure: CustomMeasureRow | null
): Measure | undefined {
  return customMeasure === null ? readyMeasures.find(({ id }) => id === readyMeasure) : toCustomMeasure(customMeasure);
}

/** Колонки меры в строке по её `id`. */
export function toMeasureColumns(id: string): { readonly readyMeasure: string } | { readonly customMeasureId: string } {
  return isReadyMeasureId(id) ? { readyMeasure: id } : { customMeasureId: id };
}

/** Свои меры тренера по алфавиту. */
export function listCustomMeasures(trainerId: string): Measure[] {
  const rows = getDb().select().from(customMeasures).where(eq(customMeasures.trainerId, trainerId)).all();
  return sortByName(rows.map(row => toCustomMeasure(row)));
}

/** Меры упражнений тренера по id упражнения, в заданном тренером порядке. С `exerciseId` — только его меры. */
export function readExerciseMeasures(trainerId: string, exerciseId?: string): ReadonlyMap<string, readonly Measure[]> {
  const rows = getDb()
    .select({
      exerciseId: exerciseMeasures.exerciseId,
      readyMeasure: exerciseMeasures.readyMeasure,
      customMeasure: customMeasures
    })
    .from(exerciseMeasures)
    .leftJoin(customMeasures, eq(customMeasures.id, exerciseMeasures.customMeasureId))
    .where(
      and(
        eq(exerciseMeasures.trainerId, trainerId),
        exerciseId === undefined ? undefined : eq(exerciseMeasures.exerciseId, exerciseId)
      )
    )
    .orderBy(asc(exerciseMeasures.exerciseId), asc(exerciseMeasures.position))
    .all();

  const measuresByExercise = new Map<string, Measure[]>();
  for (const row of rows) {
    const measure = toStoredMeasure(row.readyMeasure, row.customMeasure);
    if (measure !== undefined) {
      const measures = measuresByExercise.get(row.exerciseId) ?? [];
      measures.push(measure);
      measuresByExercise.set(row.exerciseId, measures);
    }
  }

  return measuresByExercise;
}

/** Проверки, которым нужна база: неизвестная или чужая мера и занятое название новой. Ничего не пишет. */
export function resolveMeasures(
  trainerId: string,
  inputs: readonly MeasureInput[]
): ValidationResult<readonly MeasureInput[]> {
  const knownMeasures = [...readyMeasures, ...listCustomMeasures(trainerId)];
  for (const input of inputs) {
    if ('id' in input) {
      if (!knownMeasures.some(({ id }) => id === input.id)) {
        return { ok: false, error: `Неизвестная мера: ${input.id}` };
      }
    } else {
      const namesake = findMeasureByName(knownMeasures, input.name);
      if (namesake !== undefined) {
        return { ok: false, error: `Мера «${namesake.name}» уже есть` };
      }
    }
  }

  return { ok: true, value: inputs };
}

/**
 * Заменяет меры упражнения и заводит новые свои меры тренера. Меры уже проверены `resolveMeasures`.
 * Синхронная: вызывается внутри транзакции записи упражнения.
 */
export function replaceExerciseMeasures(
  trainerId: string,
  exerciseId: string,
  measures: readonly MeasureInput[],
  now: string
): void {
  const db = getDb();
  const measureIds = measures.map(measure => {
    if ('id' in measure) {
      return measure.id;
    }

    const id = randomUUID();
    db.insert(customMeasures)
      .values({
        id,
        trainerId,
        name: measure.name,
        nameKey: toMeasureNameKey(measure.name),
        unit: measure.unit ?? null,
        kind: measure.kind,
        createdAt: now
      })
      .run();
    return id;
  });

  db.delete(exerciseMeasures)
    .where(and(eq(exerciseMeasures.trainerId, trainerId), eq(exerciseMeasures.exerciseId, exerciseId)))
    .run();
  for (const [position, id] of measureIds.entries()) {
    db.insert(exerciseMeasures)
      .values({
        id: randomUUID(),
        trainerId,
        exerciseId,
        position,
        ...toMeasureColumns(id),
        createdAt: now
      })
      .run();
  }
}

/**
 * Удаляет свою меру, если она не стоит ни в одном упражнении и не записана в завершённых тренировках. Проверка и
 * удаление — в одной синхронной транзакции.
 */
export function deleteCustomMeasure(trainerId: string, id: string): DeleteCustomMeasureResult {
  const db = getDb();
  const ownMeasure = and(eq(customMeasures.id, id), eq(customMeasures.trainerId, trainerId));

  // Блокировка записи — сразу: транзакция начинается с чтения.
  return getSqlite()
    .transaction((): DeleteCustomMeasureResult => {
      const measure = db.select({ name: customMeasures.name }).from(customMeasures).where(ownMeasure).get();
      if (measure === undefined) {
        return { result: 'not_found' };
      }

      const recordedExercises = findRecordedExercises(id);
      if (recordedExercises.length > 0) {
        return {
          result: 'recorded',
          name: measure.name,
          exerciseNames: sortByName(recordedExercises).map(({ name }) => name)
        };
      }

      const usages = db
        .select({ id: exercises.id, name: exercises.name, archivedAt: exercises.archivedAt })
        .from(exerciseMeasures)
        .innerJoin(exercises, eq(exercises.id, exerciseMeasures.exerciseId))
        .where(eq(exerciseMeasures.customMeasureId, id))
        .all();
      if (usages.length > 0) {
        return { result: 'used', name: measure.name, exercises: sortByName(usages), recorded: hasRecordedValues(id) };
      }

      deleteEmptyValues(id);
      db.delete(customMeasures).where(ownMeasure).run();
      return { result: 'deleted' };
    })
    .immediate();
}
