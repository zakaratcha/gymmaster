import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { and, asc, count, countDistinct, desc, eq, inArray, lt, ne, type SQL, sql } from 'drizzle-orm';

import { defaultMeasures, type ReadyMeasureId } from '../../services/exercises/exerciseMeasures.models.ts';
import type { PlannedWorkout } from '../../services/plans/plans.models.ts';
import { toSplitTagKey } from '../../services/splitTags/splitTags.utils.ts';
import type {
  ActiveWorkoutSessionsResponse,
  CompletedWorkoutSessionsResponse,
  UnmarkedSetsChoice,
  WorkoutSession,
  WorkoutSessionActiveResponse,
  WorkoutSessionLatestCompletedResponse,
  WorkoutSessionPreviousResponse,
  WorkoutSessionResponse
} from '../../services/workoutSessions/workoutSessions.models.ts';
import { isUnmarkedExercise } from '../../services/workoutSessions/workoutSets.utils.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { ConflictError, NotFoundError, ValidationError } from '../common/domainErrors.ts';
import { DatabaseService } from '../db/database.service.ts';
import type { SessionSetRow, WorkoutSessionRow } from '../db/schema.ts';
import { clients, exercises, sessionExercises, sessionSets, sessionSetValues, workoutSessions } from '../db/schema.ts';
import { MeasuresService } from '../measures/measures.service.ts';
import { PlansService } from '../plans/plans.service.ts';
import { SetValuesService } from '../setValues/setValues.service.ts';
import { SplitTagsService } from '../splitTags/splitTags.service.ts';
import {
  isActiveSessionUniqueError,
  type ResolvedSet,
  type SessionExercisePlace,
  type StoredSet,
  toPublicWorkoutSession,
  type UnmarkedExercises,
  type ValidatedCreateWorkoutSessionInput,
  type ValidatedUpdateWorkoutSessionInput
} from './workoutSessions.mapper.ts';

const INVALID_SET = 'Некорректный подход';
const UNPLANNED_SET_STATUS = 'Отметить или пропустить можно только запланированный подход';

@Injectable()
export class WorkoutSessionsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly splitTagsService: SplitTagsService,
    private readonly measuresService: MeasuresService,
    private readonly setValuesService: SetValuesService,
    private readonly plansService: PlansService
  ) {}

  async findAllActive(trainer: AuthContext): Promise<ActiveWorkoutSessionsResponse> {
    const rows = await this.database.db
      .select({
        id: workoutSessions.id,
        clientId: workoutSessions.clientId,
        clientName: clients.name,
        splitTag: workoutSessions.splitTag,
        startedAt: workoutSessions.startedAt
      })
      .from(workoutSessions)
      .innerJoin(clients, and(eq(clients.id, workoutSessions.clientId), eq(clients.trainerId, trainer.trainerId)))
      .where(and(eq(workoutSessions.trainerId, trainer.trainerId), eq(workoutSessions.status, 'in_progress')))
      .orderBy(asc(workoutSessions.startedAt), asc(workoutSessions.createdAt), asc(workoutSessions.id));

    return {
      workoutSessions: rows.map(row => ({
        id: row.id,
        clientId: row.clientId,
        clientName: row.clientName,
        splitTag: row.splitTag,
        startedAt: row.startedAt
      }))
    };
  }

  async findActive(trainer: AuthContext, clientId: string): Promise<WorkoutSessionActiveResponse> {
    if (!(await this.hasClient(trainer, clientId))) {
      throw new NotFoundError();
    }

    const row = await this.findRowByStatus(trainer, clientId, 'in_progress');
    return { workoutSession: row === undefined ? null : this.load(trainer, row) };
  }

  async findLatestCompleted(trainer: AuthContext, clientId: string): Promise<WorkoutSessionLatestCompletedResponse> {
    if (!(await this.hasClient(trainer, clientId))) {
      throw new NotFoundError();
    }

    const row = await this.findRowByStatus(trainer, clientId, 'completed');
    return { workoutSession: row === undefined ? null : this.load(trainer, row) };
  }

  async findCompleted(
    trainer: AuthContext,
    clientId: string,
    splitTag: string | undefined
  ): Promise<CompletedWorkoutSessionsResponse> {
    if (!(await this.hasClient(trainer, clientId))) {
      throw new NotFoundError();
    }

    const { trainerId } = trainer;
    const rows = await this.database.db
      .select({
        id: workoutSessions.id,
        splitTag: workoutSessions.splitTag,
        completedAt: workoutSessions.completedAt,
        exerciseCount: countDistinct(sessionExercises.id),
        setCount: count(sessionSets.id),
        volumeKg: sql<number>`coalesce(sum(${this.setValueOf(trainerId, 'reps')} * ${this.setValueOf(trainerId, 'weight')}), 0)`
      })
      .from(workoutSessions)
      .leftJoin(
        sessionExercises,
        and(eq(sessionExercises.workoutSessionId, workoutSessions.id), eq(sessionExercises.trainerId, trainerId))
      )
      .leftJoin(
        sessionSets,
        and(eq(sessionSets.sessionExerciseId, sessionExercises.id), eq(sessionSets.trainerId, trainerId))
      )
      .where(
        and(
          eq(workoutSessions.trainerId, trainerId),
          eq(workoutSessions.clientId, clientId),
          eq(workoutSessions.status, 'completed')
        )
      )
      .groupBy(workoutSessions.id)
      .orderBy(
        desc(workoutSessions.completedAt),
        desc(workoutSessions.startedAt),
        desc(workoutSessions.createdAt),
        desc(workoutSessions.id)
      );

    const splitTagKey = splitTag === undefined ? '' : toSplitTagKey(splitTag);

    return {
      workoutSessions: rows.flatMap(row => {
        if (row.completedAt === null || (splitTagKey.length > 0 && toSplitTagKey(row.splitTag) !== splitTagKey)) {
          return [];
        }

        return [
          {
            id: row.id,
            splitTag: row.splitTag,
            completedAt: row.completedAt,
            exerciseCount: row.exerciseCount,
            setCount: row.setCount,
            volumeKg: row.volumeKg
          }
        ];
      })
    };
  }

  async findOne(trainer: AuthContext, clientId: string, sessionId: string): Promise<WorkoutSessionResponse> {
    const row = await this.findRow(trainer, clientId, sessionId);
    if (row === undefined) {
      throw new NotFoundError();
    }

    return { workoutSession: this.load(trainer, row) };
  }

  async findPrevious(
    trainer: AuthContext,
    clientId: string,
    sessionId: string
  ): Promise<WorkoutSessionPreviousResponse> {
    const current = await this.findRow(trainer, clientId, sessionId);
    if (current === undefined) {
      throw new NotFoundError();
    }

    if (current.status !== 'completed' || current.completedAt === null) {
      return { workoutSession: null };
    }

    const previous = await this.findPreviousRow(trainer, current, current.completedAt);
    return { workoutSession: previous === undefined ? null : this.load(trainer, previous) };
  }

  async create(
    trainer: AuthContext,
    clientId: string,
    input: ValidatedCreateWorkoutSessionInput
  ): Promise<WorkoutSessionResponse> {
    if (!(await this.hasClient(trainer, clientId))) {
      throw new NotFoundError();
    }

    const plan = this.findSourcePlan(trainer, clientId, input);
    if (input.plannedWorkoutId !== undefined && plan === undefined) {
      throw new NotFoundError();
    }

    if (plan === undefined && input.splitTag === undefined) {
      throw new ValidationError('Укажите план тренировки или тег типа дня');
    }

    const activeRow = await this.findRowByStatus(trainer, clientId, 'in_progress');
    if (activeRow !== undefined) {
      throw new ConflictError('workout_session_already_in_progress');
    }

    const id = randomUUID();
    let created: boolean;
    try {
      // План читается заново внутри транзакции: меры его упражнений не должны смениться до записи подходов.
      created = this.database.sqlite.transaction(() => this.insert(trainer, clientId, id, input)).immediate();
    } catch (error) {
      if (isActiveSessionUniqueError(error)) {
        throw new ConflictError('workout_session_already_in_progress');
      }

      throw error;
    }

    // План удалён, пока запрос ждал блокировку.
    if (!created) {
      throw new NotFoundError();
    }

    const row = await this.findRow(trainer, clientId, id);
    if (row === undefined) {
      throw new Error('Failed to create workout session');
    }

    return { workoutSession: this.load(trainer, row) };
  }

  async update(
    trainer: AuthContext,
    clientId: string,
    sessionId: string,
    input: ValidatedUpdateWorkoutSessionInput
  ): Promise<WorkoutSessionResponse> {
    const existingRow = await this.findRow(trainer, clientId, sessionId);
    if (existingRow === undefined) {
      throw new NotFoundError();
    }

    if (existingRow.status === 'completed') {
      throw new ConflictError('workout_session_completed');
    }

    await this.assertExercisesAvailable(trainer, sessionId, input.exercises);
    const db = this.database.db;
    const now = new Date().toISOString();

    // Блокировка записи — сразу: транзакция начинается с чтения тренировки, её подходов и мер упражнений.
    this.database.sqlite
      .transaction(() => {
        const currentRow = db
          .select()
          .from(workoutSessions)
          .where(
            and(
              eq(workoutSessions.id, sessionId),
              eq(workoutSessions.clientId, clientId),
              eq(workoutSessions.trainerId, trainer.trainerId)
            )
          )
          .get();
        if (currentRow === undefined) {
          throw new Error('Failed to update workout session');
        }

        if (currentRow.status === 'completed') {
          throw new ConflictError('workout_session_completed');
        }

        const resolvedSets = this.resolveSets(trainer, input, this.findStoredSets(trainer, sessionId));

        db.delete(sessionExercises)
          .where(
            and(eq(sessionExercises.trainerId, trainer.trainerId), eq(sessionExercises.workoutSessionId, sessionId))
          )
          .run();

        for (const [position, { exerciseId }] of input.exercises.entries()) {
          this.addExercise(
            trainer,
            { workoutSessionId: sessionId, exerciseId, position, now },
            resolvedSets[position] ?? []
          );
        }

        db.update(workoutSessions)
          .set({ updatedAt: now })
          .where(
            and(
              eq(workoutSessions.id, sessionId),
              eq(workoutSessions.clientId, clientId),
              eq(workoutSessions.trainerId, trainer.trainerId)
            )
          )
          .run();
      })
      .immediate();

    const updatedRow = await this.findRow(trainer, clientId, sessionId);
    if (updatedRow === undefined) {
      throw new NotFoundError();
    }

    return { workoutSession: this.load(trainer, updatedRow) };
  }

  async complete(
    trainer: AuthContext,
    clientId: string,
    sessionId: string,
    unmarkedSets: UnmarkedSetsChoice
  ): Promise<WorkoutSessionResponse> {
    const existingRow = await this.findRow(trainer, clientId, sessionId);
    if (existingRow === undefined) {
      throw new NotFoundError();
    }

    if (existingRow.status === 'in_progress') {
      const db = this.database.db;
      const now = new Date().toISOString();
      this.database.sqlite.transaction(() => {
        const result = db
          .update(workoutSessions)
          .set({ status: 'completed', completedAt: now, updatedAt: now })
          .where(
            and(
              eq(workoutSessions.id, sessionId),
              eq(workoutSessions.clientId, clientId),
              eq(workoutSessions.trainerId, trainer.trainerId),
              eq(workoutSessions.status, 'in_progress')
            )
          )
          .run();
        // Факт завершённой тренировки — только выполненные подходы. Повторное завершение ничего не удаляет.
        if (result.changes === 0) {
          return;
        }

        const unmarkedExercises =
          unmarkedSets === 'delete' ? this.findUnmarkedExercises(trainer, sessionId) : undefined;
        const sessionExerciseIds = db
          .select({ id: sessionExercises.id })
          .from(sessionExercises)
          .where(
            and(eq(sessionExercises.trainerId, trainer.trainerId), eq(sessionExercises.workoutSessionId, sessionId))
          );
        db.delete(sessionSets)
          .where(
            and(
              eq(sessionSets.trainerId, trainer.trainerId),
              inArray(sessionSets.sessionExerciseId, sessionExerciseIds),
              ne(sessionSets.status, 'done')
            )
          )
          .run();
        if (unmarkedExercises !== undefined) {
          this.removeUnmarkedExercises(trainer, unmarkedExercises);
        }
      })();
    }

    const completedRow = await this.findRow(trainer, clientId, sessionId);
    if (completedRow === undefined) {
      throw new NotFoundError();
    }

    return { workoutSession: this.load(trainer, completedRow) };
  }

  async cancel(trainer: AuthContext, clientId: string, sessionId: string): Promise<void> {
    // Условие на статус в самом DELETE: тренировка, завершённая параллельным запросом, не удалится.
    const result = this.database.db
      .delete(workoutSessions)
      .where(
        and(
          eq(workoutSessions.id, sessionId),
          eq(workoutSessions.clientId, clientId),
          eq(workoutSessions.trainerId, trainer.trainerId),
          eq(workoutSessions.status, 'in_progress')
        )
      )
      .run();
    if (result.changes > 0) {
      return;
    }

    if ((await this.findRow(trainer, clientId, sessionId)) === undefined) {
      throw new NotFoundError();
    }

    throw new ConflictError('workout_session_completed');
  }

  private async hasClient(trainer: AuthContext, clientId: string): Promise<boolean> {
    const rows = await this.database.db
      .select({ id: clients.id })
      .from(clients)
      .where(and(eq(clients.id, clientId), eq(clients.trainerId, trainer.trainerId)))
      .limit(1);

    return rows.length > 0;
  }

  private async findRow(
    trainer: AuthContext,
    clientId: string,
    sessionId: string
  ): Promise<WorkoutSessionRow | undefined> {
    const rows = await this.database.db
      .select()
      .from(workoutSessions)
      .where(
        and(
          eq(workoutSessions.id, sessionId),
          eq(workoutSessions.clientId, clientId),
          eq(workoutSessions.trainerId, trainer.trainerId)
        )
      )
      .limit(1);

    return rows[0];
  }

  private async findRowByStatus(
    trainer: AuthContext,
    clientId: string,
    status: 'in_progress' | 'completed'
  ): Promise<WorkoutSessionRow | undefined> {
    const rows = await this.database.db
      .select()
      .from(workoutSessions)
      .where(
        and(
          eq(workoutSessions.clientId, clientId),
          eq(workoutSessions.trainerId, trainer.trainerId),
          eq(workoutSessions.status, status)
        )
      )
      .orderBy(
        status === 'completed' ? desc(workoutSessions.completedAt) : desc(workoutSessions.startedAt),
        desc(workoutSessions.startedAt),
        desc(workoutSessions.createdAt),
        desc(workoutSessions.id)
      )
      .limit(1);

    return rows[0];
  }

  private async findPreviousRow(
    trainer: AuthContext,
    current: WorkoutSessionRow,
    completedAt: string
  ): Promise<WorkoutSessionRow | undefined> {
    // completedAt пишется через toISOString(): лексикографический порядок совпадает с хронологическим.
    const rows = await this.database.db
      .select()
      .from(workoutSessions)
      .where(
        and(
          eq(workoutSessions.trainerId, trainer.trainerId),
          eq(workoutSessions.clientId, current.clientId),
          eq(workoutSessions.status, 'completed'),
          eq(workoutSessions.splitTag, current.splitTag),
          lt(workoutSessions.completedAt, completedAt),
          ne(workoutSessions.id, current.id)
        )
      )
      .orderBy(
        desc(workoutSessions.completedAt),
        desc(workoutSessions.startedAt),
        desc(workoutSessions.createdAt),
        desc(workoutSessions.id)
      )
      .limit(1);

    return rows[0];
  }

  /** Синхронная: между чтением подходов, их значений и мер упражнений не встаёт другой запрос. */
  private load(trainer: AuthContext, row: WorkoutSessionRow): WorkoutSession {
    const db = this.database.db;
    const sessionExerciseRows = db
      .select()
      .from(sessionExercises)
      .where(and(eq(sessionExercises.trainerId, trainer.trainerId), eq(sessionExercises.workoutSessionId, row.id)))
      .orderBy(asc(sessionExercises.position))
      .all();

    const sessionExerciseIds = sessionExerciseRows.map(sessionExerciseRow => sessionExerciseRow.id);
    const sessionSetRows =
      sessionExerciseIds.length === 0
        ? []
        : db
            .select()
            .from(sessionSets)
            .where(
              and(
                eq(sessionSets.trainerId, trainer.trainerId),
                inArray(sessionSets.sessionExerciseId, sessionExerciseIds)
              )
            )
            .orderBy(asc(sessionSets.position))
            .all();

    const exerciseIds = [...new Set(sessionExerciseRows.map(sessionExerciseRow => sessionExerciseRow.exerciseId))];
    const exerciseRows =
      exerciseIds.length === 0
        ? []
        : db
            .select()
            .from(exercises)
            .where(and(eq(exercises.trainerId, trainer.trainerId), inArray(exercises.id, exerciseIds)))
            .all();

    const plan =
      row.plannedWorkoutId === null
        ? null
        : (this.plansService.findOptional(trainer, row.clientId, row.plannedWorkoutId)?.plan ?? null);

    return toPublicWorkoutSession(
      row,
      {
        sessionExerciseRows,
        sessionSetRows,
        valuesBySet: this.setValuesService.findForSessionExercises(trainer.trainerId, sessionExerciseIds)
      },
      new Map(exerciseRows.map(exerciseRow => [exerciseRow.id, exerciseRow.name])),
      this.measuresService.findByExercise(trainer.trainerId),
      plan
    );
  }

  private async assertExercisesAvailable(
    trainer: AuthContext,
    sessionId: string,
    inputs: readonly ValidatedUpdateWorkoutSessionInput['exercises'][number][]
  ): Promise<void> {
    const existingRows = await this.database.db
      .select({ exerciseId: sessionExercises.exerciseId })
      .from(sessionExercises)
      .where(and(eq(sessionExercises.trainerId, trainer.trainerId), eq(sessionExercises.workoutSessionId, sessionId)));
    const existingExerciseIds = new Set(existingRows.map(row => row.exerciseId));
    const exerciseIds = [...new Set(inputs.map(input => input.exerciseId))];
    if (exerciseIds.length === 0) {
      return;
    }

    const rows = await this.database.db
      .select()
      .from(exercises)
      .where(and(eq(exercises.trainerId, trainer.trainerId), inArray(exercises.id, exerciseIds)));
    const exerciseById = new Map(rows.map(row => [row.id, row]));

    for (const input of inputs) {
      const exercise = exerciseById.get(input.exerciseId);
      if (exercise === undefined || (exercise.archivedAt !== null && !existingExerciseIds.has(input.exerciseId))) {
        throw new ValidationError('Упражнение недоступно');
      }
    }
  }

  /** Значение готовой меры подхода подзапросом: соединение с таблицей значений умножило бы число подходов на число мер. */
  private setValueOf(trainerId: string, measureId: ReadyMeasureId): SQL {
    return sql`(select ${sessionSetValues.value} from ${sessionSetValues} where ${sessionSetValues.sessionSetId} = ${sessionSets.id} and ${sessionSetValues.trainerId} = ${trainerId} and ${sessionSetValues.readyMeasure} = ${measureId})`;
  }

  /** Упражнение тренировки с подходами, их значениями и целями. Вызывается внутри транзакции записи тренировки. */
  private addExercise(
    { trainerId }: AuthContext,
    { workoutSessionId, exerciseId, position, now }: SessionExercisePlace,
    sets: readonly ResolvedSet[]
  ): void {
    const db = this.database.db;
    const sessionExerciseId = randomUUID();
    db.insert(sessionExercises)
      .values({
        id: sessionExerciseId,
        trainerId,
        workoutSessionId,
        exerciseId,
        position,
        createdAt: now,
        updatedAt: now
      })
      .run();

    for (const [setPosition, { id, status, planned, values, targetValues }] of sets.entries()) {
      db.insert(sessionSets)
        .values({
          id,
          trainerId,
          sessionExerciseId,
          position: setPosition,
          status,
          planned,
          createdAt: now,
          updatedAt: now
        })
        .run();
      this.setValuesService.addToSessionSet(trainerId, id, { values, targetValues });
    }
  }

  private findSourcePlan(
    trainer: AuthContext,
    clientId: string,
    { plannedWorkoutId }: ValidatedCreateWorkoutSessionInput
  ): PlannedWorkout | undefined {
    return plannedWorkoutId === undefined
      ? undefined
      : this.plansService.findOptional(trainer, clientId, plannedWorkoutId)?.plan;
  }

  /** Тренировка с подходами плана: неотмеченные, значения и цель — как в плане. Без плана или тега — `false`. */
  private insert(
    trainer: AuthContext,
    clientId: string,
    id: string,
    input: ValidatedCreateWorkoutSessionInput
  ): boolean {
    const { trainerId } = trainer;
    const plan = this.findSourcePlan(trainer, clientId, input);
    const inputSplitTag = plan?.splitTag ?? input.splitTag;
    if (inputSplitTag === undefined) {
      return false;
    }

    const db = this.database.db;
    const now = new Date().toISOString();
    const splitTag = this.splitTagsService.ensure(trainerId, clientId, inputSplitTag, now);
    db.insert(workoutSessions)
      .values({
        id,
        trainerId,
        clientId,
        plannedWorkoutId: plan?.id ?? null,
        splitTag,
        status: 'in_progress',
        startedAt: now,
        completedAt: null,
        createdAt: now,
        updatedAt: now
      })
      .run();

    for (const [exercisePosition, exercise] of (plan?.exercises ?? []).entries()) {
      this.addExercise(
        trainer,
        { workoutSessionId: id, exerciseId: exercise.exerciseId, position: exercisePosition, now },
        exercise.sets.map(({ values }) => ({
          id: randomUUID(),
          status: 'pending',
          planned: 1,
          values,
          targetValues: values
        }))
      );
    }

    return true;
  }

  private findStoredSets(trainer: AuthContext, sessionId: string): ReadonlyMap<string, StoredSet> {
    const rows = this.database.db
      .select({
        id: sessionSets.id,
        sessionExerciseId: sessionExercises.id,
        exerciseId: sessionExercises.exerciseId,
        status: sessionSets.status,
        planned: sessionSets.planned
      })
      .from(sessionSets)
      .innerJoin(
        sessionExercises,
        and(eq(sessionExercises.id, sessionSets.sessionExerciseId), eq(sessionExercises.trainerId, trainer.trainerId))
      )
      .where(and(eq(sessionSets.trainerId, trainer.trainerId), eq(sessionExercises.workoutSessionId, sessionId)))
      .all();
    const valuesBySet = this.setValuesService.findForSessionExercises(trainer.trainerId, [
      ...new Set(rows.map(({ sessionExerciseId }) => sessionExerciseId))
    ]);

    return new Map(
      rows.map(({ id, exerciseId, status, planned }) => {
        const { values, targetValues } = valuesBySet.get(id) ?? { values: [], targetValues: [] };
        return [id, { exerciseId, status, planned, values, targetValues }];
      })
    );
  }

  /**
   * Подходы для записи: значения — по мерам упражнения, цель — из сохранённого подхода с тем же `id`. Отклоняет `id` чужой,
   * повторный или другого упражнения, значения не по мерам и незаполненный выполненный подход.
   */
  private resolveSets(
    trainer: AuthContext,
    input: ValidatedUpdateWorkoutSessionInput,
    storedSets: ReadonlyMap<string, StoredSet>
  ): ResolvedSet[][] {
    const { trainerId } = trainer;
    const usedIds = new Set<string>();
    const measuresByExercise = this.measuresService.findByExercise(trainerId);

    return input.exercises.map(({ exerciseId, sets }) => {
      const measures = measuresByExercise.get(exerciseId) ?? defaultMeasures;
      return sets.map(set => {
        const stored = set.id === undefined ? undefined : storedSets.get(set.id);
        if (set.id !== undefined) {
          if (stored === undefined || usedIds.has(set.id) || stored.exerciseId !== exerciseId) {
            throw new ValidationError(INVALID_SET);
          }

          usedIds.add(set.id);
        }

        const status = set.status ?? 'done';
        const planned = stored?.planned ?? 0;
        if (status !== 'done' && planned === 0) {
          throw new ValidationError(UNPLANNED_SET_STATUS);
        }

        const values = this.setValuesService.resolve(trainerId, { exerciseId, measures }, set.values);
        if (status === 'done') {
          this.setValuesService.assertDoneFilled(
            trainerId,
            exerciseId,
            values,
            stored?.status === 'done' ? stored.values : undefined
          );
        }

        return { id: set.id ?? randomUUID(), status, planned, values, targetValues: stored?.targetValues ?? [] };
      });
    });
  }

  /** Неотмеченные упражнения тренировки. Читать до удаления подходов: после него их не отличить от пропущенных. */
  private findUnmarkedExercises(trainer: AuthContext, sessionId: string): UnmarkedExercises {
    const rows = this.database.db
      .select({ id: sessionExercises.id, exerciseId: sessionExercises.exerciseId, status: sessionSets.status })
      .from(sessionExercises)
      .leftJoin(
        sessionSets,
        and(eq(sessionSets.sessionExerciseId, sessionExercises.id), eq(sessionSets.trainerId, trainer.trainerId))
      )
      .where(and(eq(sessionExercises.trainerId, trainer.trainerId), eq(sessionExercises.workoutSessionId, sessionId)))
      .orderBy(asc(sessionExercises.position))
      .all();

    const occurrences = new Map<
      string,
      { readonly exerciseId: string; readonly sets: Pick<SessionSetRow, 'status'>[] }
    >();
    for (const { id, exerciseId, status } of rows) {
      const occurrence = occurrences.get(id) ?? { exerciseId, sets: [] };
      if (status !== null) {
        occurrence.sets.push({ status });
      }

      occurrences.set(id, occurrence);
    }

    const removedIds: string[] = [];
    const removedBeforeById = new Map<string, number>();
    const removedCounts = new Map<string, number>();
    for (const [id, { exerciseId, sets }] of occurrences) {
      const removedCount = removedCounts.get(exerciseId) ?? 0;
      if (isUnmarkedExercise(sets)) {
        removedIds.push(id);
        removedCounts.set(exerciseId, removedCount + 1);
      } else if (removedCount > 0) {
        removedBeforeById.set(id, removedCount);
      }
    }

    return { removedIds, removedBeforeById };
  }

  private removeUnmarkedExercises(trainer: AuthContext, { removedIds, removedBeforeById }: UnmarkedExercises): void {
    const db = this.database.db;
    if (removedIds.length > 0) {
      db.delete(sessionExercises)
        .where(and(eq(sessionExercises.trainerId, trainer.trainerId), inArray(sessionExercises.id, [...removedIds])))
        .run();
    }

    for (const [id, removedBefore] of removedBeforeById) {
      db.update(sessionExercises)
        .set({ removedBefore })
        .where(and(eq(sessionExercises.trainerId, trainer.trainerId), eq(sessionExercises.id, id)))
        .run();
    }
  }
}
