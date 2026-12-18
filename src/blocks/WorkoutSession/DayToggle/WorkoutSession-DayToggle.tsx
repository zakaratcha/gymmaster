import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';
import { ChevronDownIcon, ChevronRightIcon } from '@radix-ui/react-icons';

import { Button } from '../../Button/Button';
import { WorkoutSessionDayName } from '../DayName/WorkoutSession-DayName';
import { WorkoutSessionDayProgress } from '../DayProgress/WorkoutSession-DayProgress';
import type { DraftExercise } from '../types';

import './WorkoutSession-DayToggle.scss';

const cnWorkoutSessionDayToggle = cn('WorkoutSession', 'DayToggle');

type WorkoutSessionDayToggleProps = {
  readonly current: boolean;
  readonly draft: DraftExercise;
  readonly exercisePosition: number;
  readonly expanded: boolean;
  onToggle(exercisePosition: number): void;
};

export const WorkoutSessionDayToggle: FC<WorkoutSessionDayToggleProps> = ({
  current,
  draft,
  exercisePosition,
  expanded,
  onToggle
}) => {
  const handleClick = useCallback(() => {
    onToggle(exercisePosition);
  }, [exercisePosition, onToggle]);

  return (
    <Button asChild className={cnWorkoutSessionDayToggle()} color='ghost'>
      <button aria-current={current ? 'true' : undefined} aria-expanded={expanded} onClick={handleClick} type='button'>
        {expanded ? <ChevronDownIcon aria-hidden='true' /> : <ChevronRightIcon aria-hidden='true' />}
        <WorkoutSessionDayName
          current={current}
          exerciseName={draft.exerciseName}
          exercisePosition={exercisePosition}
        />
        <WorkoutSessionDayProgress sets={draft.sets} />
      </button>
    </Button>
  );
};
