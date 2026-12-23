import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';

import { type Measure, type MeasureInput, readyMeasures } from '../../services/exercises/exerciseMeasures.models.ts';
import { findMeasureByName, toMeasureNameKey } from '../../services/exercises/exerciseMeasures.utils.ts';
import { sortByName } from '../../services/util/collation.utils.ts';
import { ConflictError, NotFoundError, ValidationError } from '../common/domainErrors.ts';
import { DatabaseService } from '../db/database.service.ts';
import { customMeasures, exerciseMeasures, exercises } from '../db/schema.ts';
import {
  formatMeasureInUseError,
  formatMeasureRecordedError,
  toCustomMeasure,
  toMeasureColumns,
  toStoredMeasure
} from './measures.mapper.ts';
import { MeasureUsageService } from './measureUsage.service.ts';

@Injectable()
export class MeasuresService {
  constructor(
    private readonly database: DatabaseService,
    private readonly measureUsage: MeasureUsageService
  ) {}

  /** Свои меры тренера по алфавиту. */
  findCustom(trainerId: string): Measure[] {
    const rows = this.database.db.select().from(customMeasures).where(eq(customMeasures.trainerId, trainerId)).all();
    return sortByName(rows.map(row => toCustomMeasure(row)));
  }

  /** Меры упражнений тренера по id упражнения, в заданном тренером порядке. С `exerciseId` — только его меры. */
  findByExercise(trainerId: string, exerciseId?: string): ReadonlyMap<string, readonly Measure[]> {
    const rows = this.database.db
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

  /**
   * Проверки, которым нужна база: неизвестная или чужая мера и занятое название новой — `ValidationError`.
   * Ничего не пишет.
   */
  resolve(trainerId: string, inputs: readonly MeasureInput[]): void {
    const knownMeasures = [...readyMeasures, ...this.findCustom(trainerId)];
    for (const input of inputs) {
      if ('id' in input) {
        if (!knownMeasures.some(({ id }) => id === input.id)) {
          throw new ValidationError(`Неизвестная мера: ${input.id}`);
        }
      } else {
        const namesake = findMeasureByName(knownMeasures, input.name);
        if (namesake !== undefined) {
          throw new ValidationError(`Мера «${namesake.name}» уже есть`);
        }
      }
    }
  }

  /**
   * Заменяет меры упражнения и заводит новые свои меры тренера. Меры уже проверены `resolve`.
   * Синхронный: вызывается внутри транзакции записи упражнения.
   */
  replaceForExercise(trainerId: string, exerciseId: string, measures: readonly MeasureInput[], now: string): void {
    const db = this.database.db;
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
   * удаление — в одной синхронной транзакции. Нет меры — `NotFoundError`, мера записана или стоит в упражнениях —
   * `ConflictError` с текстом отказа.
   */
  removeCustom(trainerId: string, id: string): void {
    const db = this.database.db;
    const ownMeasure = and(eq(customMeasures.id, id), eq(customMeasures.trainerId, trainerId));

    // Блокировка записи — сразу: транзакция начинается с чтения.
    this.database.sqlite
      .transaction((): void => {
        const measure = db.select({ name: customMeasures.name }).from(customMeasures).where(ownMeasure).get();
        if (measure === undefined) {
          throw new NotFoundError();
        }

        const recordedExercises = this.measureUsage.findRecordedExercises(trainerId, id);
        if (recordedExercises.length > 0) {
          throw new ConflictError(
            formatMeasureRecordedError(
              measure.name,
              sortByName(recordedExercises).map(({ name }) => name)
            )
          );
        }

        const usages = db
          .select({ id: exercises.id, name: exercises.name, archivedAt: exercises.archivedAt })
          .from(exerciseMeasures)
          .innerJoin(exercises, eq(exercises.id, exerciseMeasures.exerciseId))
          .where(and(eq(exerciseMeasures.trainerId, trainerId), eq(exerciseMeasures.customMeasureId, id)))
          .all();
        if (usages.length > 0) {
          throw new ConflictError(
            formatMeasureInUseError(
              measure.name,
              sortByName(usages),
              this.measureUsage.hasRecordedValues(trainerId, id)
            )
          );
        }

        this.measureUsage.removeEmptyValues(trainerId, id);
        db.delete(customMeasures).where(ownMeasure).run();
      })
      .immediate();
  }
}
