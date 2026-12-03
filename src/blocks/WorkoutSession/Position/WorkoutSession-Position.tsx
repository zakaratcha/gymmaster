import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './WorkoutSession-Position.scss';

const cnWorkoutSessionPosition = cn('WorkoutSession', 'Position');

type WorkoutSessionPositionProps = {
  readonly count: number;
  readonly position: number;
};

export const WorkoutSessionPosition: FC<WorkoutSessionPositionProps> = ({ count, position }) => {
  return (
    <span className={cnWorkoutSessionPosition()}>
      {position + 1} из {count}
    </span>
  );
};
