import { type FC, type SyntheticEvent, useCallback } from 'react';
import { observer, useLocalObservable } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';

import { WorkoutSessionDayItem } from '../DayItem/WorkoutSession-DayItem';
import type { DraftExercise, ExerciseAction } from '../types';

import './WorkoutSession-DayList.scss';

const cnWorkoutSessionDayList = cn('WorkoutSession', 'DayList');

type WorkoutSessionDayListProps = {
  readonly currentPosition: number;
  readonly drafts: readonly DraftExercise[];
  // Позиции раскрытых строк.
  readonly expandedPositions: readonly number[];
  readonly mutationDisabled: boolean;
  onExerciseAction(action: ExerciseAction, exercisePosition: number): void;
  onGoTo(exercisePosition: number): void;
  onToggleExpanded(exercisePosition: number): void;
};

type WorkoutSessionDayListState = {
  open: boolean;
  setOpen(value: boolean): void;
};

export const WorkoutSessionDayList: FC<WorkoutSessionDayListProps> = observer(
  ({ currentPosition, drafts, expandedPositions, mutationDisabled, onExerciseAction, onGoTo, onToggleExpanded }) => {
    const state = useLocalObservable<WorkoutSessionDayListState>(() => ({
      open: true,
      setOpen(value) {
        this.open = value;
      }
    }));

    const handleToggle = useCallback(
      (event: SyntheticEvent<HTMLDetailsElement>) => {
        state.setOpen(event.currentTarget.open);
      },
      [state]
    );

    return (
      <details className={cnWorkoutSessionDayList()} onToggle={handleToggle} open={state.open}>
        <summary>Все упражнения ({drafts.length})</summary>
        <ol>
          {drafts.map((draft, exercisePosition) => (
            <WorkoutSessionDayItem
              current={exercisePosition === currentPosition}
              draft={draft}
              draftCount={drafts.length}
              exercisePosition={exercisePosition}
              expanded={expandedPositions.includes(exercisePosition)}
              key={`${draft.exerciseId}-${exercisePosition}`}
              mutationDisabled={mutationDisabled}
              onExerciseAction={onExerciseAction}
              onGoTo={onGoTo}
              onToggle={onToggleExpanded}
            />
          ))}
        </ol>
      </details>
    );
  }
);
