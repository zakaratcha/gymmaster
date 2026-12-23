import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, lt, notExists } from 'drizzle-orm';

import { defaultMeasures } from '../../services/exercises/exerciseMeasures.models.ts';
import type {
  PlannedWorkout,
  PlanResponse,
  PlansListPeriod,
  PlansListResponse
} from '../../services/plans/plans.models.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { NotFoundError, ValidationError } from '../common/domainErrors.ts';
import { DatabaseService } from '../db/database.service.ts';
import type { PlannedWorkoutRow } from '../db/schema.ts';
import { clients, exercises, plannedExercises, plannedSets, plannedWorkouts, workoutSessions } from '../db/schema.ts';
import { MeasuresService } from '../measures/measures.service.ts';
import { SetValuesService } from '../setValues/setValues.service.ts';
import { SplitTagsService } from '../splitTags/splitTags.service.ts';
import {
  formatLocalDate,
  toPublicPlan,
  type ValidatedCreatePlanInput,
  type ValidatedPlannedExerciseInput,
  type ValidatedUpdatePlanInput
} from './plans.mapper.ts';

@Injectable()
export class PlansService {
  constructor(
    private readonly database: DatabaseService,
    private readonly splitTagsService: SplitTagsService,
    private readonly measuresService: MeasuresService,
    private readonly setValuesService: SetValuesService
  ) {}

  async findAll(trainer: AuthContext, clientId: string, period: PlansListPeriod): Promise<PlansListResponse> {
    if (!(await this.hasClient(trainer, clientId))) {
      throw new NotFoundError();
    }

    const rows = await (period === 'past'
      ? this.findPastRows(trainer, clientId)
      : this.findUpcomingRows(trainer, clientId));
    return { plans: rows.map(row => this.load(trainer, row)) };
  }

  findOne(trainer: AuthContext, clientId: string, planId: string): PlanResponse {
    const plan = this.findOptional(trainer, clientId, planId);
    if (plan === undefined) {
      throw new NotFoundError();
    }

    return plan;
  }

  /**
   * План, если он есть: для тренировок его отсутствие — обычный случай, а не отказ.
   * Синхронный: старт тренировки читает план внутри своей транзакции.
   */
  findOptional(trainer: AuthContext, clientId: string, planId: string): PlanResponse | undefined {
    const row = this.findRow(trainer, clientId, planId);
    return row === undefined ? undefined : { plan: this.load(trainer, row) };
  }

  async create(trainer: AuthContext, clientId: string, input: ValidatedCreatePlanInput): Promise<PlanResponse> {
    if (!(await this.hasClient(trainer, clientId))) {
      throw new NotFoundError();
    }

    await this.assertExercisesAvailable(trainer, input.exercises, new Set());
    const db = this.database.db;
    const id = randomUUID();
    const now = new Date().toISOString();

    // Блокировка записи — сразу: транзакция читает меры упражнений, по которым проверяет значения подходов.
    this.database.sqlite
      .transaction(() => {
        const splitTag = this.splitTagsService.ensure(trainer.trainerId, clientId, input.splitTag, now);
        db.insert(plannedWorkouts)
          .values({
            id,
            trainerId: trainer.trainerId,
            clientId,
            plannedDate: input.plannedDate,
            splitTag,
            createdAt: now,
            updatedAt: now
          })
          .run();

        this.addExercises(trainer, id, input.exercises, now);
      })
      .immediate();

    const row = this.findRow(trainer, clientId, id);
    if (row === undefined) {
      throw new Error('Failed to create plan');
    }

    return { plan: this.load(trainer, row) };
  }

  async update(
    trainer: AuthContext,
    clientId: string,
    planId: string,
    input: ValidatedUpdatePlanInput
  ): Promise<PlanResponse> {
    const existingRow = this.findRow(trainer, clientId, planId);
    if (existingRow === undefined) {
      throw new NotFoundError();
    }

    if (input.exercises !== undefined) {
      const plan = this.findOptional(trainer, clientId, planId);
      if (plan === undefined) {
        throw new NotFoundError();
      }

      const existingCatalogIds = new Set(plan.plan.exercises.map(exercise => exercise.exerciseId));
      await this.assertExercisesAvailable(trainer, input.exercises, existingCatalogIds);
    }

    const db = this.database.db;
    const patch: {
      plannedDate?: string;
      splitTag?: string;
      updatedAt: string;
    } = { updatedAt: new Date().toISOString() };
    if (input.plannedDate !== undefined) {
      patch.plannedDate = input.plannedDate;
    }
    this.database.sqlite
      .transaction(() => {
        if (input.splitTag !== undefined) {
          patch.splitTag = this.splitTagsService.ensure(trainer.trainerId, clientId, input.splitTag, patch.updatedAt);
        }

        db.update(plannedWorkouts)
          .set(patch)
          .where(
            and(
              eq(plannedWorkouts.id, planId),
              eq(plannedWorkouts.clientId, clientId),
              eq(plannedWorkouts.trainerId, trainer.trainerId)
            )
          )
          .run();

        if (input.exercises !== undefined) {
          db.delete(plannedExercises)
            .where(
              and(eq(plannedExercises.trainerId, trainer.trainerId), eq(plannedExercises.plannedWorkoutId, planId))
            )
            .run();

          this.addExercises(trainer, planId, input.exercises, patch.updatedAt);
        }
      })
      .immediate();

    const updatedRow = this.findRow(trainer, clientId, planId);
    if (updatedRow === undefined) {
      throw new NotFoundError();
    }

    return { plan: this.load(trainer, updatedRow) };
  }

  remove(trainer: AuthContext, clientId: string, planId: string): void {
    const result = this.database.db
      .delete(plannedWorkouts)
      .where(
        and(
          eq(plannedWorkouts.id, planId),
          eq(plannedWorkouts.clientId, clientId),
          eq(plannedWorkouts.trainerId, trainer.trainerId)
        )
      )
      .run();

    if (result.changes === 0) {
      throw new NotFoundError();
    }
  }

  private async hasClient(trainer: AuthContext, clientId: string): Promise<boolean> {
    const rows = await this.database.db
      .select({ id: clients.id })
      .from(clients)
      .where(and(eq(clients.id, clientId), eq(clients.trainerId, trainer.trainerId)))
      .limit(1);

    return rows.length > 0;
  }

  private findRow(trainer: AuthContext, clientId: string, planId: string): PlannedWorkoutRow | undefined {
    return this.database.db
      .select()
      .from(plannedWorkouts)
      .where(
        and(
          eq(plannedWorkouts.id, planId),
          eq(plannedWorkouts.clientId, clientId),
          eq(plannedWorkouts.trainerId, trainer.trainerId)
        )
      )
      .get();
  }

  /** Синхронный: между чтением подходов, их значений и мер упражнений не встаёт другой запрос. */
  private load(trainer: AuthContext, planRow: PlannedWorkoutRow): PlannedWorkout {
    const db = this.database.db;
    const plannedExerciseRows = db
      .select()
      .from(plannedExercises)
      .where(and(eq(plannedExercises.trainerId, trainer.trainerId), eq(plannedExercises.plannedWorkoutId, planRow.id)))
      .orderBy(asc(plannedExercises.position))
      .all();

    const plannedExerciseIds = plannedExerciseRows.map(row => row.id);
    const plannedSetRows =
      plannedExerciseIds.length === 0
        ? []
        : db
            .select()
            .from(plannedSets)
            .where(
              and(
                eq(plannedSets.trainerId, trainer.trainerId),
                inArray(plannedSets.plannedExerciseId, plannedExerciseIds)
              )
            )
            .orderBy(asc(plannedSets.position))
            .all();

    const exerciseIds = [...new Set(plannedExerciseRows.map(row => row.exerciseId))];
    const exerciseRows =
      exerciseIds.length === 0
        ? []
        : db
            .select()
            .from(exercises)
            .where(and(eq(exercises.trainerId, trainer.trainerId), inArray(exercises.id, exerciseIds)))
            .all();

    return toPublicPlan(
      planRow,
      {
        plannedExerciseRows,
        plannedSetRows,
        valuesBySet: this.setValuesService.findForPlannedExercises(trainer.trainerId, plannedExerciseIds)
      },
      new Map(exerciseRows.map(row => [row.id, row.name])),
      this.measuresService.findByExercise(trainer.trainerId)
    );
  }

  private async assertExercisesAvailable(
    trainer: AuthContext,
    inputs: readonly ValidatedPlannedExerciseInput[],
    existingExerciseIds: ReadonlySet<string>
  ): Promise<void> {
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

  private async findUpcomingRows(trainer: AuthContext, clientId: string): Promise<readonly PlannedWorkoutRow[]> {
    return await this.database.db
      .select()
      .from(plannedWorkouts)
      .where(
        and(
          eq(plannedWorkouts.trainerId, trainer.trainerId),
          eq(plannedWorkouts.clientId, clientId),
          gte(plannedWorkouts.plannedDate, formatLocalDate(new Date()))
        )
      )
      .orderBy(asc(plannedWorkouts.plannedDate), asc(plannedWorkouts.createdAt), asc(plannedWorkouts.id));
  }

  /** Планы с датой раньше сегодняшней, по которым нет ни идущей, ни завершённой тренировки. */
  private async findPastRows(trainer: AuthContext, clientId: string): Promise<readonly PlannedWorkoutRow[]> {
    const db = this.database.db;
    return await db
      .select()
      .from(plannedWorkouts)
      .where(
        and(
          eq(plannedWorkouts.trainerId, trainer.trainerId),
          eq(plannedWorkouts.clientId, clientId),
          lt(plannedWorkouts.plannedDate, formatLocalDate(new Date())),
          notExists(
            db
              .select({ id: workoutSessions.id })
              .from(workoutSessions)
              .where(
                and(
                  eq(workoutSessions.plannedWorkoutId, plannedWorkouts.id),
                  eq(workoutSessions.trainerId, trainer.trainerId)
                )
              )
          )
        )
      )
      .orderBy(desc(plannedWorkouts.plannedDate), desc(plannedWorkouts.createdAt), desc(plannedWorkouts.id));
  }

  /** Упражнения плана с подходами и их значениями. Вызывается внутри транзакции записи плана. */
  private addExercises(
    trainer: AuthContext,
    plannedWorkoutId: string,
    inputs: readonly ValidatedPlannedExerciseInput[],
    now: string
  ): void {
    const db = this.database.db;
    const { trainerId } = trainer;
    const measuresByExercise = this.measuresService.findByExercise(trainerId);

    for (const [exercisePosition, { exerciseId, sets }] of inputs.entries()) {
      const plannedExerciseId = randomUUID();
      const measures = measuresByExercise.get(exerciseId) ?? defaultMeasures;
      db.insert(plannedExercises)
        .values({
          id: plannedExerciseId,
          trainerId,
          plannedWorkoutId,
          exerciseId,
          position: exercisePosition,
          createdAt: now,
          updatedAt: now
        })
        .run();

      for (const [setPosition, set] of sets.entries()) {
        const plannedSetId = randomUUID();
        db.insert(plannedSets)
          .values({
            id: plannedSetId,
            trainerId,
            plannedExerciseId,
            position: setPosition,
            createdAt: now,
            updatedAt: now
          })
          .run();
        this.setValuesService.addToPlannedSet(
          trainerId,
          plannedSetId,
          this.setValuesService.resolve(trainerId, { exerciseId, measures }, set.values)
        );
      }
    }
  }
}
