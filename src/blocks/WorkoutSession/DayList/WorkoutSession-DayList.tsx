import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { WorkoutSessionDayItem } from '../DayItem/WorkoutSession-DayItem';
import type { DraftExercise, ExerciseAction } from '../types';

import './WorkoutSession-DayList.scss';

const cnWorkoutSessionDayList = cn('WorkoutSession', 'DayList');

type WorkoutSessionDayListProps = {
  readonly currentPosition: number;
  readonly drafts: readonly DraftExercise[];
  readonly mutationDisabled: boolean;
  onExerciseAction(action: ExerciseAction, exercisePosition: number): void;
  onSelect(exercisePosition: number): void;
};

export const WorkoutSessionDayList: FC<WorkoutSessionDayListProps> = ({
  currentPosition,
  drafts,
  mutationDisabled,
  onExerciseAction,
  onSelect
}) => {
  return (
    <details className={cnWorkoutSessionDayList()}>
      <summary>Все упражнения ({drafts.length})</summary>
      <ol>
        {drafts.map((draft, exercisePosition) => (
          <WorkoutSessionDayItem
            current={exercisePosition === currentPosition}
            draft={draft}
            draftCount={drafts.length}
            exercisePosition={exercisePosition}
            key={`${draft.exerciseId}-${exercisePosition}`}
            mutationDisabled={mutationDisabled}
            onExerciseAction={onExerciseAction}
            onSelect={onSelect}
          />
        ))}
      </ol>
    </details>
  );
};
