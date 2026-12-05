import { type FC, type ReactNode } from 'react';
import { cn } from '@bem-react/classname';

import './WorkoutSession-SetLabel.scss';

const cnWorkoutSessionSetLabel = cn('WorkoutSession', 'SetLabel');

type WorkoutSessionSetLabelProps = {
  readonly children: ReactNode;
  // Номер в двухстрочной редактируемой строке.
  readonly compact?: boolean;
};

export const WorkoutSessionSetLabel: FC<WorkoutSessionSetLabelProps> = ({ children, compact = false }) => {
  return <span className={cnWorkoutSessionSetLabel({ compact })}>{children}</span>;
};
