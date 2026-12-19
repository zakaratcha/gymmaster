import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';
import { WorkoutSessionDaySet } from '../DaySet/WorkoutSession-DaySet';
import type { DraftExercise } from '../types';

import './WorkoutSession-DayDetails.scss';

const cnWorkoutSessionDayDetails = cn('WorkoutSession', 'DayDetails');

type WorkoutSessionDayDetailsProps = {
  readonly current: boolean;
  readonly draft: DraftExercise;
  readonly exercisePosition: number;
  onGoTo(exercisePosition: number): void;
};

export const WorkoutSessionDayDetails: FC<WorkoutSessionDayDetailsProps> = ({
  current,
  draft,
  exercisePosition,
  onGoTo
}) => {
  const handleGoTo = useCallback(() => {
    onGoTo(exercisePosition);
  }, [exercisePosition, onGoTo]);

  return (
    <div className={cnWorkoutSessionDayDetails()}>
      {draft.sets.length === 0 ? (
        <p>Подходов пока нет</p>
      ) : (
        <ul>
          {draft.sets.map((set, setPosition) => (
            <WorkoutSessionDaySet key={set.key} measures={draft.measures} set={set} setPosition={setPosition} />
          ))}
        </ul>
      )}
      {!current && (
        <Button
          aria-label={`Перейти к упражнению ${draft.exerciseName}`}
          color='secondary'
          onClick={handleGoTo}
          type='button'
        >
          Перейти к упражнению
        </Button>
      )}
    </div>
  );
};
