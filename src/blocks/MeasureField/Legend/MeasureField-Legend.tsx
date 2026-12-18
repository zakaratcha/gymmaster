import { cn } from '@bem-react/classname';
import type { FC, ReactNode } from 'react';

import './MeasureField-Legend.scss';

const cnMeasureFieldLegend = cn('MeasureField', 'Legend');

type MeasureFieldLegendProps = {
  readonly children: ReactNode;
};

export const MeasureFieldLegend: FC<MeasureFieldLegendProps> = ({ children }) => (
  <legend className={cnMeasureFieldLegend()}>{children}</legend>
);
