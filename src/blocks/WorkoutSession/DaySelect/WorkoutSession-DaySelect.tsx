import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';

import './WorkoutSession-DaySelect.scss';

const cnWorkoutSessionDaySelect = cn('WorkoutSession', 'DaySelect');

type WorkoutSessionDaySelectProps = {
  readonly current: boolean;
  readonly exerciseName: string;
  readonly exercisePosition: number;
  onSelect(exercisePosition: number): void;
};

export const WorkoutSessionDaySelect: FC<WorkoutSessionDaySelectProps> = ({
  current,
  exerciseName,
  exercisePosition,
  onSelect
}) => {
  const handleClick = useCallback(() => {
    onSelect(exercisePosition);
  }, [exercisePosition, onSelect]);

  return (
    <Button asChild className={cnWorkoutSessionDaySelect({ current })} color='ghost'>
      <button aria-current={current ? 'true' : undefined} onClick={handleClick} type='button'>
        {exercisePosition + 1}. {exerciseName}
      </button>
    </Button>
  );
};
