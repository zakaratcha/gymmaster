import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';

import { exerciseSeed } from '../../services/exercises/exerciseSeed.models.ts';
import { DatabaseService } from '../db/database.service.ts';
import { exercises } from '../db/schema.ts';
import { MeasuresService } from '../measures/measures.service.ts';
import { ExerciseTagsService } from './exerciseTags.service.ts';

@Injectable()
export class ExerciseSeedService {
  constructor(
    private readonly database: DatabaseService,
    private readonly exerciseTags: ExerciseTagsService,
    private readonly measuresService: MeasuresService
  ) {}

  /** Вставляет стартовый справочник с тегами и мерами. Синхронный: вызывается внутри транзакции создания учётки. */
  add(trainerId: string, now: string): void {
    const db = this.database.db;
    for (const { name, muscleGroups, equipment, measures } of exerciseSeed) {
      const id = randomUUID();
      db.insert(exercises)
        .values({ id, trainerId, name, notes: null, archivedAt: null, createdAt: now, updatedAt: now })
        .run();
      this.exerciseTags.replaceForExercise(trainerId, id, { muscleGroups, equipment }, now);
      this.measuresService.replaceForExercise(
        trainerId,
        id,
        measures.map(measureId => ({ id: measureId })),
        now
      );
    }
  }
}
