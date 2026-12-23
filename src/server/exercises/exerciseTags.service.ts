import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';

import type { ExerciseTags } from '../../services/exercises/exerciseTags.models.ts';
import {
  cleanCustomTags,
  resolveCustomTag,
  sortCustomTags,
  sortEquipment,
  sortMuscleGroups,
  toCustomTagKey
} from '../../services/exercises/exerciseTags.utils.ts';
import { DatabaseService } from '../db/database.service.ts';
import { type ExerciseTagKind, type ExerciseTagRow, exerciseTags } from '../db/schema.ts';
import { toExerciseTags } from './exercises.mapper.ts';

@Injectable()
export class ExerciseTagsService {
  constructor(private readonly database: DatabaseService) {}

  /** Теги упражнений тренера по id упражнения; упражнения без тегов в ответе нет. С `exerciseId` — только его теги. */
  findByExercise(trainerId: string, exerciseId?: string): ReadonlyMap<string, ExerciseTags> {
    const rows = this.database.db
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
  findCustom(trainerId: string): string[] {
    const rows = this.database.db
      .select({ tag: exerciseTags.tag })
      .from(exerciseTags)
      .where(and(eq(exerciseTags.trainerId, trainerId), eq(exerciseTags.kind, 'custom')))
      .all();

    return sortCustomTags(cleanCustomTags(rows.map(row => row.tag)));
  }

  /**
   * Заменяет целиком только переданные виды тегов; своим тегам оставляет написание, которое уже есть у тренера.
   * Синхронный: вызывается внутри транзакции записи упражнения.
   */
  replaceForExercise(trainerId: string, exerciseId: string, tags: Partial<ExerciseTags>, now: string): void {
    const tagsByKind = new Map<ExerciseTagKind, readonly string[]>();
    if (tags.muscleGroups !== undefined) {
      tagsByKind.set('muscle_group', sortMuscleGroups(tags.muscleGroups));
    }
    if (tags.equipment !== undefined) {
      tagsByKind.set('equipment', sortEquipment(tags.equipment));
    }
    if (tags.customTags !== undefined) {
      // Прежнее написание читается до удаления строк: тег мог стоять только у этого упражнения.
      const knownTags = this.findCustom(trainerId);
      tagsByKind.set(
        'custom',
        cleanCustomTags(tags.customTags).map(tag => resolveCustomTag(knownTags, tag) ?? tag)
      );
    }
    if (tagsByKind.size === 0) {
      return;
    }

    const db = this.database.db;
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
}
