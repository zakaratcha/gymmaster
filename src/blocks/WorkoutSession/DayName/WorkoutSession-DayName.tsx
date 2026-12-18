import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './WorkoutSession-DayName.scss';

const cnWorkoutSessionDayName = cn('WorkoutSession', 'DayName');

type WorkoutSessionDayNameProps = {
  readonly current: boolean;
  readonly exerciseName: string;
  readonly exercisePosition: number;
};

export const WorkoutSessionDayName: FC<WorkoutSessionDayNameProps> = ({ current, exerciseName, exercisePosition }) => {
  return (
    <span className={cnWorkoutSessionDayName({ current })}>
      {exercisePosition + 1}. {exerciseName}
    </span>
  );
};
