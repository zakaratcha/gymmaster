import { randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';

import type { ExerciseTags } from '../../services/exercises/exerciseTags.models.ts';
import { isEquipment, isMuscleGroup } from '../../services/exercises/exerciseTags.typeguards.ts';
import {
  cleanCustomTags,
  resolveCustomTag,
  sortCustomTags,
  sortEquipment,
  sortMuscleGroups,
  toCustomTagKey
} from '../../services/exercises/exerciseTags.utils.ts';
import { getDb } from '../db/client.ts';
import { type ExerciseTagKind, type ExerciseTagRow, exerciseTags } from '../db/schema.ts';

function toExerciseTags(rows: readonly ExerciseTagRow[]): ExerciseTags {
  const readTags = (kind: ExerciseTagKind): string[] => rows.filter(row => row.kind === kind).map(row => row.tag);

  return {
    muscleGroups: sortMuscleGroups(readTags('muscle_group').filter(tag => isMuscleGroup(tag))),
    equipment: sortEquipment(readTags('equipment').filter(tag => isEquipment(tag))),
    customTags: sortCustomTags(readTags('custom'))
  };
}

/** Теги упражнений тренера по id упражнения; упражнения без тегов в ответе нет. С `exerciseId` — только его теги. */
export function readExerciseTags(trainerId: string, exerciseId?: string): ReadonlyMap<string, ExerciseTags> {
  const rows = getDb()
    .select()
    .from(exerciseTags)
    .where(
      and(
        eq(exerciseTags.trainerId, trainerId),
        exerciseId === undefined ? undefined : eq(exerciseTags.exerciseId, exerciseId)
      )
    )
    .all();

  const rowsByExercise = new Map<string, ExerciseTagRow[]>();
  for (const row of rows) {
    const exerciseRows = rowsByExercise.get(row.exerciseId) ?? [];
    exerciseRows.push(row);
    rowsByExercise.set(row.exerciseId, exerciseRows);
  }

  return new Map([...rowsByExercise].map(([id, exerciseRows]) => [id, toExerciseTags(exerciseRows)]));
}

/** Свои теги тренера, которые стоят хотя бы у одного его упражнения, рабочего или архивного. */
export function listCustomTags(trainerId: string): string[] {
  const rows = getDb()
    .select({ tag: exerciseTags.tag })
    .from(exerciseTags)
    .where(and(eq(exerciseTags.trainerId, trainerId), eq(exerciseTags.kind, 'custom')))
    .all();

  return sortCustomTags(cleanCustomTags(rows.map(row => row.tag)));
}

/**
 * Заменяет целиком только переданные виды тегов; своим тегам оставляет написание, которое уже есть у тренера.
 * Синхронная: вызывается внутри транзакции записи упражнения.
 */
export function replaceExerciseTags(
  trainerId: string,
  exerciseId: string,
  tags: Partial<ExerciseTags>,
  now: string
): void {
  const tagsByKind = new Map<ExerciseTagKind, readonly string[]>();
  if (tags.muscleGroups !== undefined) {
    tagsByKind.set('muscle_group', sortMuscleGroups(tags.muscleGroups));
  }
  if (tags.equipment !== undefined) {
    tagsByKind.set('equipment', sortEquipment(tags.equipment));
  }
  if (tags.customTags !== undefined) {
    // Прежнее написание читается до удаления строк: тег мог стоять только у этого упражнения.
    const knownTags = listCustomTags(trainerId);
    tagsByKind.set(
      'custom',
      cleanCustomTags(tags.customTags).map(tag => resolveCustomTag(knownTags, tag) ?? tag)
    );
  }
  if (tagsByKind.size === 0) {
    return;
  }

  const db = getDb();
  db.delete(exerciseTags)
    .where(
      and(
        eq(exerciseTags.trainerId, trainerId),
        eq(exerciseTags.exerciseId, exerciseId),
        inArray(exerciseTags.kind, [...tagsByKind.keys()])
      )
    )
    .run();

  const rows = [...tagsByKind].flatMap(([kind, values]) =>
    values.map(tag => ({
      id: randomUUID(),
      trainerId,
      exerciseId,
      kind,
      tag,
      tagKey: kind === 'custom' ? toCustomTagKey(tag) : tag,
      createdAt: now
    }))
  );
  if (rows.length > 0) {
    db.insert(exerciseTags).values(rows).run();
  }
}
