import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq } from 'drizzle-orm';

import type { ExerciseHistoryResponse } from '../../services/exerciseHistory/exerciseHistory.models.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { NotFoundError } from '../common/domainErrors.ts';
import { DatabaseService } from '../db/database.service.ts';
import { clients, exercises, sessionExercises, sessionSets, workoutSessions } from '../db/schema.ts';
import { SetValuesService } from '../setValues/setValues.service.ts';
import { groupHistoryRows } from './exerciseHistory.mapper.ts';

@Injectable()
export class ExerciseHistoryService {
  constructor(
    private readonly database: DatabaseService,
    private readonly setValuesService: SetValuesService
  ) {}

  async findOne(trainer: AuthContext, clientId: string, exerciseId: string): Promise<ExerciseHistoryResponse> {
    const db = this.database.db;
    const clientRows = await db
      .select()
      .from(clients)
      .where(and(eq(clients.id, clientId), eq(clients.trainerId, trainer.trainerId)))
      .limit(1);
    const client = clientRows[0];
    if (client === undefined) {
      throw new NotFoundError();
    }

    const exerciseRows = await db
      .select()
      .from(exercises)
      .where(and(eq(exercises.id, exerciseId), eq(exercises.trainerId, trainer.trainerId)))
      .limit(1);
    const exercise = exerciseRows[0];
    if (exercise === undefined) {
      throw new NotFoundError();
    }

    const rows = await db
      .select({
        sessionId: workoutSessions.id,
        completedAt: workoutSessions.completedAt,
        sessionExerciseId: sessionExercises.id,
        setId: sessionSets.id
      })
      .from(workoutSessions)
      .innerJoin(
        sessionExercises,
        and(
          eq(sessionExercises.workoutSessionId, workoutSessions.id),
          eq(sessionExercises.trainerId, trainer.trainerId),
          eq(sessionExercises.exerciseId, exerciseId)
        )
      )
      .innerJoin(
        sessionSets,
        and(eq(sessionSets.sessionExerciseId, sessionExercises.id), eq(sessionSets.trainerId, trainer.trainerId))
      )
      .where(
        and(
          eq(workoutSessions.trainerId, trainer.trainerId),
          eq(workoutSessions.clientId, clientId),
          eq(workoutSessions.status, 'completed')
        )
      )
      .orderBy(
        desc(workoutSessions.completedAt),
        desc(workoutSessions.startedAt),
        desc(workoutSessions.createdAt),
        desc(workoutSessions.id),
        asc(sessionExercises.position),
        asc(sessionSets.position)
      );

    const sessionExerciseIds = [...new Set(rows.map(({ sessionExerciseId }) => sessionExerciseId))];

    return {
      clientName: client.name,
      exerciseName: exercise.name,
      entries: groupHistoryRows(
        rows,
        this.setValuesService.findForSessionExercises(trainer.trainerId, sessionExerciseIds)
      )
    };
  }
}
