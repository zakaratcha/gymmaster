import type { DraftSetField } from '../../services/workoutSessions/workoutFact.models';

export type { DraftExercise, DraftSet } from '../../services/workoutSessions/workoutFact.models';

export type ExerciseAction = 'up' | 'down' | 'remove';

// done, skip, unmark — отметка подхода с целью плана.
export type SetAction = 'add' | 'remove' | 'done' | 'skip' | 'unmark';

export type SetField = DraftSetField;
