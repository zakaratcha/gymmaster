import { randomUUID } from 'node:crypto';

import { exerciseSeedNames } from '../../services/exercises/exerciseSeed.models.ts';

export type ExerciseSeedRow = {
  readonly id: string;
  readonly trainerId: string;
  readonly name: string;
  readonly notes: null;
  readonly archivedAt: null;
  readonly createdAt: string;
  readonly updatedAt: string;
};

export function buildExerciseSeedRows(trainerId: string, now: string): ExerciseSeedRow[] {
  return exerciseSeedNames.map(name => ({
    id: randomUUID(),
    trainerId,
    name,
    notes: null,
    archivedAt: null,
    createdAt: now,
    updatedAt: now
  }));
}

export { exerciseSeedNames } from '../../services/exercises/exerciseSeed.models.ts';
