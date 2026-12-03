import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './WorkoutSession-LastHint.scss';

const cnWorkoutSessionLastHint = cn('WorkoutSession', 'LastHint');

export const WorkoutSessionLastHint: FC = () => {
  return <p className={cnWorkoutSessionLastHint()}>Это последнее упражнение</p>;
};
