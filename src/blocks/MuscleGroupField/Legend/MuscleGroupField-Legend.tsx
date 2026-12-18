import { cn } from '@bem-react/classname';
import type { FC, ReactNode } from 'react';

import './MuscleGroupField-Legend.scss';

const cnMuscleGroupFieldLegend = cn('MuscleGroupField', 'Legend');

type MuscleGroupFieldLegendProps = {
  readonly children: ReactNode;
};

export const MuscleGroupFieldLegend: FC<MuscleGroupFieldLegendProps> = ({ children }) => (
  <legend className={cnMuscleGroupFieldLegend()}>{children}</legend>
);
