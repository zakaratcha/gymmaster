import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import type { MeasureDraft } from '../../../services/exercises/exerciseMeasures.models';
import { formatMeasureWithKind } from '../../../services/exercises/exerciseMeasures.utils';
import { Button } from '../../Button/Button';

import './MeasureField-Item.scss';

const cnMeasureFieldItem = cn('MeasureField', 'Item');

type MeasureFieldItemProps = {
  readonly disabled: boolean;
  readonly measure: MeasureDraft;
  readonly position: number;
  readonly removable: boolean;
  onMoveUp(position: number): void;
  onRemove(position: number): void;
};

export const MeasureFieldItem: FC<MeasureFieldItemProps> = ({
  disabled,
  measure,
  position,
  removable,
  onMoveUp,
  onRemove
}) => {
  const handleMoveUp = useCallback(() => {
    onMoveUp(position);
  }, [onMoveUp, position]);

  const handleRemove = useCallback(() => {
    onRemove(position);
  }, [onRemove, position]);

  return (
    <li className={cnMeasureFieldItem()}>
      <span>{formatMeasureWithKind(measure)}</span>
      <Button
        aria-label={`Выше: ${measure.name}`}
        disabled={disabled || position === 0}
        onClick={handleMoveUp}
        size='s'
      >
        Выше
      </Button>
      <Button aria-label={`Убрать: ${measure.name}`} disabled={disabled || !removable} onClick={handleRemove} size='s'>
        Убрать
      </Button>
    </li>
  );
};
