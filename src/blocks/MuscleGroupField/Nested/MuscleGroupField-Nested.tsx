import { cn } from '@bem-react/classname';
import type { FC, ReactNode } from 'react';

import './MuscleGroupField-Nested.scss';

const cnMuscleGroupFieldNested = cn('MuscleGroupField', 'Nested');

type MuscleGroupFieldNestedProps = {
  readonly children: ReactNode;
  readonly label: string;
};

export const MuscleGroupFieldNested: FC<MuscleGroupFieldNestedProps> = ({ children, label }) => (
  <div aria-label={label} className={cnMuscleGroupFieldNested()} role='group'>
    {children}
  </div>
);
