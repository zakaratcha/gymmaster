import { cn } from '@bem-react/classname';
import type { FC, ReactNode } from 'react';

import './MeasureField-Error.scss';

const cnMeasureFieldError = cn('MeasureField', 'Error');

type MeasureFieldErrorProps = {
  readonly children: ReactNode;
};

export const MeasureFieldError: FC<MeasureFieldErrorProps> = ({ children }) => (
  <p className={cnMeasureFieldError()} role='alert'>
    {children}
  </p>
);
