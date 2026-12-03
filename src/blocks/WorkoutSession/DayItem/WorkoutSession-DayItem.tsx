import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { WorkoutSessionDaySelect } from '../DaySelect/WorkoutSession-DaySelect';
import { WorkoutSessionExerciseActions } from '../ExerciseActions/WorkoutSession-ExerciseActions';
import type { DraftExercise, ExerciseAction } from '../types';

import './WorkoutSession-DayItem.scss';

const cnWorkoutSessionDayItem = cn('WorkoutSession', 'DayItem');

type WorkoutSessionDayItemProps = {
  readonly current: boolean;
  readonly draft: DraftExercise;
  readonly draftCount: number;
  readonly exercisePosition: number;
  readonly mutationDisabled: boolean;
  onExerciseAction(action: ExerciseAction, exercisePosition: number): void;
  onSelect(exercisePosition: number): void;
};

export const WorkoutSessionDayItem: FC<WorkoutSessionDayItemProps> = ({
  current,
  draft,
  draftCount,
  exercisePosition,
  mutationDisabled,
  onExerciseAction,
  onSelect
}) => {
  return (
    <li className={cnWorkoutSessionDayItem()}>
      <WorkoutSessionDaySelect
        current={current}
        exerciseName={draft.exerciseName}
        exercisePosition={exercisePosition}
        onSelect={onSelect}
      />
      <WorkoutSessionExerciseActions
        draftCount={draftCount}
        exerciseName={draft.exerciseName}
        exercisePosition={exercisePosition}
        mutationDisabled={mutationDisabled}
        onAction={onExerciseAction}
      />
    </li>
  );
};
