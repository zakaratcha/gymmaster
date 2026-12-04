import { type FC, type ReactNode } from 'react';
import { cn } from '@bem-react/classname';

import './WorkoutSession-SetPlan.scss';

const cnWorkoutSessionSetPlan = cn('WorkoutSession', 'SetPlan');

type WorkoutSessionSetPlanProps = {
  readonly children: ReactNode;
};

export const WorkoutSessionSetPlan: FC<WorkoutSessionSetPlanProps> = ({ children }) => {
  return <div className={cnWorkoutSessionSetPlan()}>{children}</div>;
};
