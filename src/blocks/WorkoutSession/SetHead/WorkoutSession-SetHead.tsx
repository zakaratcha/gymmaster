import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './WorkoutSession-SetHead.scss';

const cnWorkoutSessionSetHead = cn('WorkoutSession', 'SetHead');

/** Подписи колонок повторов и веса над подходами. */
export const WorkoutSessionSetHead: FC = () => {
  return (
    <div className={cnWorkoutSessionSetHead()}>
      <span>Повторы</span>
      <span>Вес, кг</span>
    </div>
  );
};
