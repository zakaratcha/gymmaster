import { type FC, type ReactNode, type Ref } from 'react';
import { cn } from '@bem-react/classname';

import './WorkoutSession-LeavingExercise.scss';

const cnWorkoutSessionLeavingExercise = cn('WorkoutSession', 'LeavingExercise');

type WorkoutSessionLeavingExerciseProps = {
  readonly children: ReactNode;
  readonly ref: Ref<HTMLDivElement>;
};

// inert: уезжающая карточка не принимает нажатия, ввод и фокус, программы чтения с экрана её не видят.
export const WorkoutSessionLeavingExercise: FC<WorkoutSessionLeavingExerciseProps> = ({ children, ref }) => {
  return (
    <div className={cnWorkoutSessionLeavingExercise()} inert ref={ref}>
      {children}
    </div>
  );
};
