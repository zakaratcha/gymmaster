import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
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
import { NotFoundError } from '../common/domainErrors.ts';
import { DatabaseService } from '../db/database.service.ts';
import { type ExerciseRow, exercises } from '../db/schema.ts';
import { MeasuresService } from '../measures/measures.service.ts';
import { SetValuesService } from '../setValues/setValues.service.ts';
import {
  areMeasuresSame,
  toPublicExercise,
  type ValidatedCreateExerciseInput,
  type ValidatedUpdateExerciseInput
} from './exercises.mapper.ts';
import { ExerciseTagsService } from './exerciseTags.service.ts';
import { ExerciseUsageService } from './exerciseUsage.service.ts';

@Injectable()
export class ExercisesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly exerciseTags: ExerciseTagsService,
    private readonly exerciseUsage: ExerciseUsageService,
    private readonly measuresService: MeasuresService,
    private readonly setValuesService: SetValuesService
  ) {}

  async findAll(trainer: AuthContext, includeArchived: boolean): Promise<ExercisesListResponse> {
    const db = this.database.db;
    const rows = includeArchived
      ? await db.select().from(exercises).where(eq(exercises.trainerId, trainer.trainerId))
      : await db
          .select()
          .from(exercises)
          .where(and(eq(exercises.trainerId, trainer.trainerId), isNull(exercises.archivedAt)));

    const usedIds = this.exerciseUsage.findUsedIds(trainer.trainerId);
    const tagsById = this.exerciseTags.findByExercise(trainer.trainerId);
    const measuresById = this.measuresService.findByExercise(trainer.trainerId);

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

  private readTags(trainerId: string, id: string): ExerciseTags {
    return this.exerciseTags.findByExercise(trainerId, id).get(id) ?? noExerciseTags;
  }

  /** Упражнение без записанных мер создала прежняя версия сервера после отката: у него меры по умолчанию. */
  private readMeasures(trainerId: string, id: string): readonly Measure[] {
    return this.measuresService.findByExercise(trainerId, id).get(id) ?? defaultMeasures;
  }

  findCustomTags(trainer: AuthContext): CustomTagsResponse {
    return { customTags: this.exerciseTags.findCustom(trainer.trainerId) };
  }

  findCustomMeasures(trainer: AuthContext): CustomMeasuresResponse {
    return { customMeasures: this.measuresService.findCustom(trainer.trainerId) };
  }

  removeCustomMeasure(trainer: AuthContext, id: string): void {
    this.measuresService.removeCustom(trainer.trainerId, id);
  }

  /**
   * Упражнение, его теги и меры пишутся в одной синхронной транзакции: их части после сбоя не остаётся.
   * Отказ из-за мер происходит до первой записи.
   */
  create(trainer: AuthContext, input: ValidatedCreateExerciseInput): ExerciseResponse {
    const now = new Date().toISOString();
    const row: ExerciseRow = {
      id: randomUUID(),
      trainerId: trainer.trainerId,
      name: input.name,
      notes: input.notes ?? null,
      archivedAt: null,
      createdAt: now,
      updatedAt: now
    };
    const measures = input.measures ?? defaultMeasures;

    // Транзакция начинается с чтения, поэтому блокировку записи берёт сразу: иначе запись другого процесса между чтением
    // и записью не ждала бы, а отвечала ошибкой.
    return this.database.sqlite
      .transaction((): ExerciseResponse => {
        this.measuresService.resolve(trainer.trainerId, measures);

        this.database.db.insert(exercises).values(row).run();
        this.exerciseTags.replaceForExercise(trainer.trainerId, row.id, input, now);
        this.measuresService.replaceForExercise(trainer.trainerId, row.id, measures, now);
        return {
          exercise: toPublicExercise(
            row,
            false,
            this.readTags(trainer.trainerId, row.id),
            this.readMeasures(trainer.trainerId, row.id)
          )
        };
      })
      .immediate();
  }

  findOne(trainer: AuthContext, id: string): ExerciseResponse {
    const row = this.database.db
      .select()
      .from(exercises)
      .where(and(eq(exercises.id, id), eq(exercises.trainerId, trainer.trainerId)))
      .get();
    if (row === undefined) {
      throw new NotFoundError();
    }

    return {
      exercise: toPublicExercise(
        row,
        this.exerciseUsage.findUsedIds(trainer.trainerId, id).has(id),
        this.readTags(trainer.trainerId, id),
        this.readMeasures(trainer.trainerId, id)
      )
    };
  }

  /**
   * Упражнение, его теги и меры меняются в одной синхронной транзакции; новые меры сразу получают и его подходы в планах
   * и идущих тренировках. Чужое или отсутствующее упражнение — `NotFoundError`, даже если меры неверны; отказ из-за мер
   * происходит до первой записи.
   */
  update(trainer: AuthContext, id: string, input: ValidatedUpdateExerciseInput): ExerciseResponse {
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

    const db = this.database.db;
    const ownExercise = and(eq(exercises.id, id), eq(exercises.trainerId, trainer.trainerId));

    // Блокировка записи — сразу, как в `create`.
    return this.database.sqlite
      .transaction((): ExerciseResponse => {
        if (db.select({ id: exercises.id }).from(exercises).where(ownExercise).get() === undefined) {
          throw new NotFoundError();
        }

        if (input.measures !== undefined) {
          this.measuresService.resolve(trainer.trainerId, input.measures);
        }

        db.update(exercises).set(patch).where(ownExercise).run();
        this.exerciseTags.replaceForExercise(trainer.trainerId, id, input, now);
        if (input.measures !== undefined) {
          const previousMeasures = this.readMeasures(trainer.trainerId, id);
          this.measuresService.replaceForExercise(trainer.trainerId, id, input.measures, now);
          const nextMeasures = this.readMeasures(trainer.trainerId, id);
          if (!areMeasuresSame(previousMeasures, nextMeasures)) {
            this.setValuesService.alignForExercise(trainer.trainerId, id, nextMeasures);
          }
        }

        return this.findOne(trainer, id);
      })
      .immediate();
  }

  /**
   * Неиспользованное упражнение удаляется насовсем, используемое уходит в архив: `archivedAt` уже архивного не меняется.
   * Проверка и запись — в одной синхронной транзакции, чтобы между ними не встал другой запрос.
   */
  remove(trainer: AuthContext, id: string): DeleteExerciseResponse {
    const db = this.database.db;
    const ownExercise = and(eq(exercises.id, id), eq(exercises.trainerId, trainer.trainerId));

    return this.database.sqlite.transaction((): DeleteExerciseResponse => {
      const row = db.select().from(exercises).where(ownExercise).get();
      if (row === undefined) {
        throw new NotFoundError();
      }

      if (!this.exerciseUsage.findUsedIds(trainer.trainerId, id).has(id)) {
        db.delete(exercises).where(ownExercise).run();
        return { result: 'deleted' };
      }

      if (row.archivedAt !== null) {
        return {
          result: 'archived',
          exercise: toPublicExercise(
            row,
            true,
            this.readTags(trainer.trainerId, id),
            this.readMeasures(trainer.trainerId, id)
          )
        };
      }

      const now = new Date().toISOString();
      const archived = { archivedAt: now, updatedAt: now };
      db.update(exercises).set(archived).where(ownExercise).run();
      return {
        result: 'archived',
        exercise: toPublicExercise(
          { ...row, ...archived },
          true,
          this.readTags(trainer.trainerId, id),
          this.readMeasures(trainer.trainerId, id)
        )
      };
    })();
  }
}
