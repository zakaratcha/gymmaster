import { randomUUID } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';

import { defaultMeasures, type Measure } from '../../services/exercises/exerciseMeasures.models.ts';
import type {
  CustomMeasuresResponse,
  CustomTagsResponse,
  DeleteExerciseResponse,
  ExerciseResponse,
  ExercisesListResponse
} from '../../services/exercises/exercises.models.ts';
import { type ExerciseTags, noExerciseTags } from '../../services/exercises/exerciseTags.models.ts';
import { sortByName } from '../../services/util/collation.utils.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { getDb, getSqlite } from '../db/client.ts';
import { type ExerciseRow, exercises } from '../db/schema.ts';
import {
  deleteCustomMeasure,
  listCustomMeasures,
  readExerciseMeasures,
  replaceExerciseMeasures,
  resolveMeasures
} from '../measures/measures.bridge.ts';
import type { DeleteCustomMeasureResult } from '../measures/measures.mapper.ts';
import { alignStoredSets } from '../setValues/setValues.bridge.ts';
import {
  toPublicExercise,
  type ValidatedCreateExerciseInput,
  type ValidatedUpdateExerciseInput,
  type ValidationResult
} from './exerciseMapper.ts';
import { listCustomTags, readExerciseTags, replaceExerciseTags } from './exerciseTagsStore.ts';
import { findUsedExerciseIds } from './exerciseUsage.ts';

export async function listExercises(auth: AuthContext, includeArchived: boolean): Promise<ExercisesListResponse> {
  const db = getDb();
  const rows = includeArchived
    ? await db.select().from(exercises).where(eq(exercises.trainerId, auth.trainerId))
    : await db
        .select()
        .from(exercises)
        .where(and(eq(exercises.trainerId, auth.trainerId), isNull(exercises.archivedAt)));

  const usedIds = findUsedExerciseIds(auth.trainerId);
  const tagsById = readExerciseTags(auth.trainerId);
  const measuresById = readExerciseMeasures(auth.trainerId);

  return {
    exercises: sortByName(
      rows.map(row =>
        toPublicExercise(
          row,
          usedIds.has(row.id),
          tagsById.get(row.id) ?? noExerciseTags,
          measuresById.get(row.id) ?? defaultMeasures
        )
      )
    )
  };
}

function readTags(auth: AuthContext, id: string): ExerciseTags {
  return readExerciseTags(auth.trainerId, id).get(id) ?? noExerciseTags;
}

/** Упражнение без записанных мер создала прежняя версия сервера после отката: у него меры по умолчанию. */
function readMeasures(auth: AuthContext, id: string): readonly Measure[] {
  return readExerciseMeasures(auth.trainerId, id).get(id) ?? defaultMeasures;
}

export function listTrainerCustomTags(auth: AuthContext): CustomTagsResponse {
  return { customTags: listCustomTags(auth.trainerId) };
}

export function listTrainerCustomMeasures(auth: AuthContext): CustomMeasuresResponse {
  return { customMeasures: listCustomMeasures(auth.trainerId) };
}

export function deleteTrainerCustomMeasure(auth: AuthContext, id: string): DeleteCustomMeasureResult {
  return deleteCustomMeasure(auth.trainerId, id);
}

/**
 * Упражнение, его теги и меры пишутся в одной синхронной транзакции: их части после сбоя не остаётся.
 * Отказ из-за мер происходит до первой записи.
 */
export function createExercise(
  auth: AuthContext,
  input: ValidatedCreateExerciseInput
): ValidationResult<ExerciseResponse> {
  const now = new Date().toISOString();
  const row: ExerciseRow = {
    id: randomUUID(),
    trainerId: auth.trainerId,
    name: input.name,
    notes: input.notes ?? null,
    archivedAt: null,
    createdAt: now,
    updatedAt: now
  };

  // Транзакция начинается с чтения, поэтому блокировку записи берёт сразу: иначе запись другого процесса между чтением
  // и записью не ждала бы, а отвечала ошибкой.
  return getSqlite()
    .transaction((): ValidationResult<ExerciseResponse> => {
      const measures = resolveMeasures(auth.trainerId, input.measures ?? defaultMeasures);
      if (!measures.ok) {
        return measures;
      }

      getDb().insert(exercises).values(row).run();
      replaceExerciseTags(auth.trainerId, row.id, input, now);
      replaceExerciseMeasures(auth.trainerId, row.id, measures.value, now);
      return {
        ok: true,
        value: { exercise: toPublicExercise(row, false, readTags(auth, row.id), readMeasures(auth, row.id)) }
      };
    })
    .immediate();
}

export function getExerciseById(auth: AuthContext, id: string): ExerciseResponse | undefined {
  const row = getDb()
    .select()
    .from(exercises)
    .where(and(eq(exercises.id, id), eq(exercises.trainerId, auth.trainerId)))
    .get();
  if (row === undefined) {
    return undefined;
  }

  return {
    exercise: toPublicExercise(
      row,
      findUsedExerciseIds(auth.trainerId, id).has(id),
      readTags(auth, id),
      readMeasures(auth, id)
    )
  };
}

function areMeasuresSame(first: readonly Measure[], second: readonly Measure[]): boolean {
  return first.length === second.length && first.every(({ id }, index) => id === second[index]?.id);
}

/**
 * Упражнение, его теги и меры меняются в одной синхронной транзакции; новые меры сразу получают и его подходы в планах
 * и идущих тренировках. Чужое или отсутствующее упражнение — `undefined`, даже если меры неверны; отказ из-за мер
 * происходит до первой записи.
 */
export function updateExercise(
  auth: AuthContext,
  id: string,
  input: ValidatedUpdateExerciseInput
): ValidationResult<ExerciseResponse> | undefined {
  const now = new Date().toISOString();
  const patch: {
    name?: string;
    notes?: string | null;
    archivedAt?: string | null;
    updatedAt: string;
  } = { updatedAt: now };

  if (input.name !== undefined) {
    patch.name = input.name;
  }
  if (input.notes !== undefined) {
    patch.notes = input.notes;
  }
  if (input.archived !== undefined) {
    patch.archivedAt = input.archived ? now : null;
  }

  const db = getDb();
  const ownExercise = and(eq(exercises.id, id), eq(exercises.trainerId, auth.trainerId));

  // Блокировка записи — сразу, как в `createExercise`.
  return getSqlite()
    .transaction((): ValidationResult<ExerciseResponse> | undefined => {
      if (db.select({ id: exercises.id }).from(exercises).where(ownExercise).get() === undefined) {
        return undefined;
      }

      const measures = input.measures === undefined ? undefined : resolveMeasures(auth.trainerId, input.measures);
      if (measures?.ok === false) {
        return measures;
      }

      db.update(exercises).set(patch).where(ownExercise).run();
      replaceExerciseTags(auth.trainerId, id, input, now);
      if (measures !== undefined) {
        const previousMeasures = readMeasures(auth, id);
        replaceExerciseMeasures(auth.trainerId, id, measures.value, now);
        const nextMeasures = readMeasures(auth, id);
        if (!areMeasuresSame(previousMeasures, nextMeasures)) {
          alignStoredSets(auth.trainerId, id, nextMeasures);
        }
      }

      const updated = getExerciseById(auth, id);
      return updated === undefined ? undefined : { ok: true, value: updated };
    })
    .immediate();
}

/**
 * Неиспользованное упражнение удаляется насовсем, используемое уходит в архив: `archivedAt` уже архивного не меняется.
 * Проверка и запись — в одной синхронной транзакции, чтобы между ними не встал другой запрос.
 */
export function deleteExercise(auth: AuthContext, id: string): DeleteExerciseResponse | undefined {
  const db = getDb();
  const ownExercise = and(eq(exercises.id, id), eq(exercises.trainerId, auth.trainerId));

  return getSqlite().transaction((): DeleteExerciseResponse | undefined => {
    const row = db.select().from(exercises).where(ownExercise).get();
    if (row === undefined) {
      return undefined;
    }

    if (!findUsedExerciseIds(auth.trainerId, id).has(id)) {
      db.delete(exercises).where(ownExercise).run();
      return { result: 'deleted' };
    }

    if (row.archivedAt !== null) {
      return { result: 'archived', exercise: toPublicExercise(row, true, readTags(auth, id), readMeasures(auth, id)) };
    }

    const now = new Date().toISOString();
    const archived = { archivedAt: now, updatedAt: now };
    db.update(exercises).set(archived).where(ownExercise).run();
    return {
      result: 'archived',
      exercise: toPublicExercise({ ...row, ...archived }, true, readTags(auth, id), readMeasures(auth, id))
    };
  })();
}
