import { cn } from '@bem-react/classname';
import type { FC, ReactNode } from 'react';

import { Button } from '../../Button/Button';

import './MeasureField-Pill.scss';

const cnMeasureFieldPill = cn('MeasureField', 'Pill');

type MeasureFieldPillProps = {
  readonly children: ReactNode;
  readonly disabled: boolean;
  onClick(): void;
};

/** Кнопка-пилюля предложенной меры. */
export const MeasureFieldPill: FC<MeasureFieldPillProps> = ({ children, disabled, onClick }) => (
  <Button className={cnMeasureFieldPill()} disabled={disabled} onClick={onClick} size='s'>
    {children}
  </Button>
);
