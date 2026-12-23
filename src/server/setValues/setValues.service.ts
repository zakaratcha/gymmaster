import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';

import { type Measure, readyMeasures } from '../../services/exercises/exerciseMeasures.models.ts';
import type { SetValue } from '../../services/setValues/setValues.models.ts';
import {
  alignSetValues,
  describeMeasureValue,
  findUnfilledMeasures,
  isMeasureValueValid
} from '../../services/setValues/setValues.utils.ts';
import { ValidationError } from '../common/domainErrors.ts';
import { DatabaseService } from '../db/database.service.ts';
import {
  customMeasures,
  exercises,
  plannedExercises,
  plannedSets,
  plannedSetValues,
  sessionExercises,
  sessionSets,
  sessionSetValues,
  workoutSessions
} from '../db/schema.ts';
import { toMeasureColumns, toStoredMeasure } from '../measures/measures.mapper.ts';
import { MeasuresService } from '../measures/measures.service.ts';
import { type ExerciseMeasures, findRepeated, type RawSetValue, type SessionSetValues } from './setValues.mapper.ts';

@Injectable()
export class SetValuesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly measuresService: MeasuresService
  ) {}

  /**
   * Значения подхода из запроса по всем мерам упражнения. Вызывается внутри транзакции записи: меры упражнения не должны
   * смениться до неё.
   */
  resolve(trainerId: string, exercise: ExerciseMeasures, inputs: readonly RawSetValue[]): SetValue[] {
    this.assertMeasuresKnown(trainerId, exercise, inputs);

    const measureById = new Map(exercise.measures.map(measure => [measure.id, measure]));
    const repeatedMeasure = measureById.get(findRepeated(inputs)?.measureId ?? '');
    if (repeatedMeasure !== undefined) {
      throw new ValidationError(`Мера «${repeatedMeasure.name}» указана в подходе дважды`);
    }

    const values: SetValue[] = [];
    for (const { measureId, value } of inputs) {
      const measure = measureById.get(measureId);
      if (measure === undefined || value === null) {
        continue;
      }
      if (typeof value !== 'number' || !isMeasureValueValid(measure, value)) {
        throw new ValidationError(`Значение меры «${measure.name}» должно быть ${describeMeasureValue(measure)}`);
      }

      values.push({ measure, value });
    }

    return alignSetValues(exercise.measures, values);
  }

  /** Выполненный подход заполнен. `storedDoneValues` — его значения, если он уже сохранён выполненным. */
  assertDoneFilled(
    trainerId: string,
    exerciseId: string,
    values: readonly SetValue[],
    storedDoneValues: readonly SetValue[] | undefined
  ): void {
    const unfilled = findUnfilledMeasures(values, storedDoneValues);
    if (unfilled.length > 0) {
      const names = unfilled.map(({ name }) => name).join(', ');
      throw new ValidationError(
        `Заполните в выполненном подходе упражнения «${this.readExerciseName(trainerId, exerciseId)}»: ${names}`
      );
    }
  }

  /** Значения подходов упражнений плана по `id` подхода. */
  findForPlannedExercises(
    trainerId: string,
    plannedExerciseIds: readonly string[]
  ): ReadonlyMap<string, readonly SetValue[]> {
    const valuesBySet = new Map<string, SetValue[]>();
    if (plannedExerciseIds.length === 0) {
      return valuesBySet;
    }

    const rows = this.database.db
      .select({
        setId: plannedSetValues.plannedSetId,
        readyMeasure: plannedSetValues.readyMeasure,
        customMeasure: customMeasures,
        value: plannedSetValues.value
      })
      .from(plannedSetValues)
      .innerJoin(plannedSets, eq(plannedSets.id, plannedSetValues.plannedSetId))
      .leftJoin(customMeasures, eq(customMeasures.id, plannedSetValues.customMeasureId))
      .where(
        and(eq(plannedSetValues.trainerId, trainerId), inArray(plannedSets.plannedExerciseId, [...plannedExerciseIds]))
      )
      .orderBy(asc(plannedSetValues.position))
      .all();

    for (const { setId, readyMeasure, customMeasure, value } of rows) {
      const measure = toStoredMeasure(readyMeasure, customMeasure);
      if (measure !== undefined) {
        const values = valuesBySet.get(setId) ?? [];
        values.push({ measure, value });
        valuesBySet.set(setId, values);
      }
    }

    return valuesBySet;
  }

  /** Значения подходов упражнений тренировки и их целей по `id` подхода. */
  findForSessionExercises(
    trainerId: string,
    sessionExerciseIds: readonly string[]
  ): ReadonlyMap<string, SessionSetValues> {
    const valuesBySet = new Map<string, { readonly values: SetValue[]; readonly targetValues: SetValue[] }>();
    if (sessionExerciseIds.length === 0) {
      return valuesBySet;
    }

    const rows = this.database.db
      .select({
        setId: sessionSetValues.sessionSetId,
        readyMeasure: sessionSetValues.readyMeasure,
        customMeasure: customMeasures,
        value: sessionSetValues.value,
        targetValue: sessionSetValues.targetValue
      })
      .from(sessionSetValues)
      .innerJoin(sessionSets, eq(sessionSets.id, sessionSetValues.sessionSetId))
      .leftJoin(customMeasures, eq(customMeasures.id, sessionSetValues.customMeasureId))
      .where(
        and(eq(sessionSetValues.trainerId, trainerId), inArray(sessionSets.sessionExerciseId, [...sessionExerciseIds]))
      )
      .orderBy(asc(sessionSetValues.position))
      .all();

    for (const { setId, readyMeasure, customMeasure, value, targetValue } of rows) {
      const measure = toStoredMeasure(readyMeasure, customMeasure);
      if (measure !== undefined) {
        const stored = valuesBySet.get(setId) ?? { values: [], targetValues: [] };
        stored.values.push({ measure, value });
        stored.targetValues.push({ measure, value: targetValue });
        valuesBySet.set(setId, stored);
      }
    }

    return valuesBySet;
  }

  addToPlannedSet(trainerId: string, plannedSetId: string, values: readonly SetValue[]): void {
    for (const [position, { measure, value }] of values.entries()) {
      this.database.db
        .insert(plannedSetValues)
        .values({ id: randomUUID(), trainerId, plannedSetId, position, ...toMeasureColumns(measure.id), value })
        .run();
    }
  }

  /** Значения подхода и его цели; `targetValues` — с теми же мерами, что `values`, у подхода без цели — пустой список. */
  addToSessionSet(trainerId: string, sessionSetId: string, { values, targetValues }: SessionSetValues): void {
    const targetById = new Map(targetValues.map(({ measure, value }) => [measure.id, value]));
    for (const [position, { measure, value }] of values.entries()) {
      this.database.db
        .insert(sessionSetValues)
        .values({
          id: randomUUID(),
          trainerId,
          sessionSetId,
          position,
          ...toMeasureColumns(measure.id),
          value,
          targetValue: targetById.get(measure.id) ?? null
        })
        .run();
    }
  }

  /**
   * Приводит подходы упражнения в планах и идущих тренировках и их цели к новым мерам: значения убранных мер пропадают,
   * добавленные меры пусты. Завершённые тренировки не меняются. Вызывается в транзакции, которая меняет меры.
   */
  alignForExercise(trainerId: string, exerciseId: string, measures: readonly Measure[]): void {
    this.alignPlannedSets(trainerId, exerciseId, measures);
    this.alignActiveSessionSets(trainerId, exerciseId, measures);
  }

  private readExerciseName(trainerId: string, exerciseId: string): string {
    const row = this.database.db
      .select({ name: exercises.name })
      .from(exercises)
      .where(and(eq(exercises.id, exerciseId), eq(exercises.trainerId, trainerId)))
      .get();
    if (row === undefined) {
      throw new Error('Failed to load exercise');
    }

    return row.name;
  }

  private assertMeasuresKnown(
    trainerId: string,
    { exerciseId, measures }: ExerciseMeasures,
    inputs: readonly RawSetValue[]
  ): void {
    const foreignIds = inputs
      .map(({ measureId }) => measureId)
      .filter(id => !measures.some(measure => measure.id === id));
    if (foreignIds.length === 0) {
      return;
    }

    const knownMeasures = new Map(
      [...readyMeasures, ...this.measuresService.findCustom(trainerId)].map(item => [item.id, item])
    );
    const unknownId = foreignIds.find(id => !knownMeasures.has(id));
    if (unknownId !== undefined) {
      throw new ValidationError(`Неизвестная мера: ${unknownId}`);
    }

    const measureName = knownMeasures.get(foreignIds[0] ?? '')?.name ?? '';
    throw new ValidationError(
      `У упражнения «${this.readExerciseName(trainerId, exerciseId)}» нет меры «${measureName}»`
    );
  }

  private alignPlannedSets(trainerId: string, exerciseId: string, measures: readonly Measure[]): void {
    const db = this.database.db;
    const rows = db
      .select({ id: plannedExercises.id })
      .from(plannedExercises)
      .where(and(eq(plannedExercises.trainerId, trainerId), eq(plannedExercises.exerciseId, exerciseId)))
      .all();

    for (const { id } of rows) {
      for (const [setId, values] of this.findForPlannedExercises(trainerId, [id])) {
        db.delete(plannedSetValues)
          .where(and(eq(plannedSetValues.plannedSetId, setId), eq(plannedSetValues.trainerId, trainerId)))
          .run();
        this.addToPlannedSet(trainerId, setId, alignSetValues(measures, values));
      }
    }
  }

  private alignActiveSessionSets(trainerId: string, exerciseId: string, measures: readonly Measure[]): void {
    const db = this.database.db;
    const rows = db
      .select({ id: sessionExercises.id })
      .from(sessionExercises)
      .innerJoin(workoutSessions, eq(workoutSessions.id, sessionExercises.workoutSessionId))
      .where(
        and(
          eq(sessionExercises.trainerId, trainerId),
          eq(sessionExercises.exerciseId, exerciseId),
          eq(workoutSessions.status, 'in_progress')
        )
      )
      .all();

    for (const { id } of rows) {
      for (const [setId, { values, targetValues }] of this.findForSessionExercises(trainerId, [id])) {
        db.delete(sessionSetValues)
          .where(and(eq(sessionSetValues.sessionSetId, setId), eq(sessionSetValues.trainerId, trainerId)))
          .run();
        this.addToSessionSet(trainerId, setId, {
          values: alignSetValues(measures, values),
          targetValues: alignSetValues(measures, targetValues)
        });
      }
    }
  }
}
