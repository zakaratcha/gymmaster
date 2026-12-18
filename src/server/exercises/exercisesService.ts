import { randomUUID } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';

import type {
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
  toPublicExercise,
  type ValidatedCreateExerciseInput,
  type ValidatedUpdateExerciseInput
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

  return {
    exercises: sortByName(
      rows.map(row => toPublicExercise(row, usedIds.has(row.id), tagsById.get(row.id) ?? noExerciseTags))
    )
  };
}

function readTags(auth: AuthContext, id: string): ExerciseTags {
  return readExerciseTags(auth.trainerId, id).get(id) ?? noExerciseTags;
}

export function listTrainerCustomTags(auth: AuthContext): CustomTagsResponse {
  return { customTags: listCustomTags(auth.trainerId) };
}

/** Упражнение и его теги пишутся в одной синхронной транзакции: части тегов после сбоя не остаётся. */
export function createExercise(auth: AuthContext, input: ValidatedCreateExerciseInput): ExerciseResponse {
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

  return getSqlite().transaction((): ExerciseResponse => {
    getDb().insert(exercises).values(row).run();
    replaceExerciseTags(auth.trainerId, row.id, input, now);
    return { exercise: toPublicExercise(row, false, readTags(auth, row.id)) };
  })();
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
    exercise: toPublicExercise(row, findUsedExerciseIds(auth.trainerId, id).has(id), readTags(auth, id))
  };
}

/** Упражнение и его теги меняются в одной синхронной транзакции. */
export function updateExercise(
  auth: AuthContext,
  id: string,
  input: ValidatedUpdateExerciseInput
): ExerciseResponse | undefined {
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

  return getSqlite().transaction((): ExerciseResponse | undefined => {
    const updated = getDb()
      .update(exercises)
      .set(patch)
      .where(and(eq(exercises.id, id), eq(exercises.trainerId, auth.trainerId)))
      .run();
    if (updated.changes === 0) {
      return undefined;
    }

    replaceExerciseTags(auth.trainerId, id, input, now);
    return getExerciseById(auth, id);
  })();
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
      return { result: 'archived', exercise: toPublicExercise(row, true, readTags(auth, id)) };
    }

    const now = new Date().toISOString();
    const archived = { archivedAt: now, updatedAt: now };
    db.update(exercises).set(archived).where(ownExercise).run();
    return { result: 'archived', exercise: toPublicExercise({ ...row, ...archived }, true, readTags(auth, id)) };
  })();
}
