import type { DraftExercise, DraftSetField } from '../../services/workoutSessions/workoutFact.models';

export type { DraftExercise, DraftSet } from '../../services/workoutSessions/workoutFact.models';

export type ExerciseAction = 'up' | 'down' | 'remove';

// done, skip, unmark — отметка подхода с целью плана.
export type SetAction = 'add' | 'copy' | 'remove' | 'done' | 'skip' | 'unmark';

export type SetField = DraftSetField;

// Прежнее упражнение таким, каким оно было к моменту смены.
export type LeavingExercise = {
  readonly draft: DraftExercise;
  readonly draftCount: number;
  readonly exercisePosition: number;
};

// forward — новое упражнение приходит справа, backward — слева.
export type ExerciseSwitch = {
  readonly direction: 'forward' | 'backward';
  readonly leaving: LeavingExercise;
};
