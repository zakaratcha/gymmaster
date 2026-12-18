import { cn } from '@bem-react/classname';
import type { FC } from 'react';

import type { MeasureDraft } from '../../../services/exercises/exerciseMeasures.models';
import { formatMeasures } from '../../../services/exercises/exerciseMeasures.utils';
import { Button } from '../../Button/Button';

import './MeasureField-Summary.scss';

const cnMeasureFieldSummary = cn('MeasureField', 'Summary');

type MeasureFieldSummaryProps = {
  readonly disabled: boolean;
  /** Настройка мер раскрыта. */
  readonly expanded: boolean;
  readonly measures: readonly MeasureDraft[];
  onToggle(): void;
};

export const MeasureFieldSummary: FC<MeasureFieldSummaryProps> = ({ disabled, expanded, measures, onToggle }) => (
  <div className={cnMeasureFieldSummary()}>
    <span>{formatMeasures(measures)}</span>
    <Button aria-expanded={expanded} disabled={disabled} onClick={onToggle} size='s'>
      {expanded ? 'Готово' : 'Изменить'}
    </Button>
  </div>
);
