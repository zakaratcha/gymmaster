import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { WorkoutSessionDayDetails } from '../DayDetails/WorkoutSession-DayDetails';
import { WorkoutSessionDayToggle } from '../DayToggle/WorkoutSession-DayToggle';
import { WorkoutSessionExerciseActions } from '../ExerciseActions/WorkoutSession-ExerciseActions';
import type { DraftExercise, ExerciseAction } from '../types';

import './WorkoutSession-DayItem.scss';

const cnWorkoutSessionDayItem = cn('WorkoutSession', 'DayItem');

type WorkoutSessionDayItemProps = {
  readonly current: boolean;
  readonly draft: DraftExercise;
  readonly draftCount: number;
  readonly exercisePosition: number;
  readonly expanded: boolean;
  readonly mutationDisabled: boolean;
  onExerciseAction(action: ExerciseAction, exercisePosition: number): void;
  onGoTo(exercisePosition: number): void;
  onToggle(exercisePosition: number): void;
};

export const WorkoutSessionDayItem: FC<WorkoutSessionDayItemProps> = ({
  current,
  draft,
  draftCount,
  exercisePosition,
  expanded,
  mutationDisabled,
  onExerciseAction,
  onGoTo,
  onToggle
}) => {
  return (
    <li className={cnWorkoutSessionDayItem()}>
      <WorkoutSessionDayToggle
        current={current}
        draft={draft}
        exercisePosition={exercisePosition}
        expanded={expanded}
        onToggle={onToggle}
      />
      <WorkoutSessionExerciseActions
        draftCount={draftCount}
        exerciseName={draft.exerciseName}
        exercisePosition={exercisePosition}
        mutationDisabled={mutationDisabled}
        onAction={onExerciseAction}
      />
      {expanded && (
        <WorkoutSessionDayDetails current={current} draft={draft} exercisePosition={exercisePosition} onGoTo={onGoTo} />
      )}
    </li>
  );
};
