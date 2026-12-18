import { cn } from '@bem-react/classname';
import type { FC } from 'react';

import type { MeasureDraft } from '../../../services/exercises/exerciseMeasures.models';
import { isExistingMeasure } from '../../../services/exercises/exerciseMeasures.typeguards';
import { MeasureFieldItem } from '../Item/MeasureField-Item';

import './MeasureField-Selected.scss';

const cnMeasureFieldSelected = cn('MeasureField', 'Selected');

type MeasureFieldSelectedProps = {
  readonly disabled: boolean;
  readonly measures: readonly MeasureDraft[];
  onMoveUp(position: number): void;
  onRemove(position: number): void;
};

/** Выбранные меры столбиком по порядку. */
export const MeasureFieldSelected: FC<MeasureFieldSelectedProps> = ({ disabled, measures, onMoveUp, onRemove }) => (
  <ol aria-label='Выбранные меры' className={cnMeasureFieldSelected()}>
    {measures.map((measure, position) => (
      <MeasureFieldItem
        disabled={disabled}
        key={isExistingMeasure(measure) ? measure.id : `new:${measure.name}`}
        measure={measure}
        position={position}
        removable={measures.length > 1}
        onMoveUp={onMoveUp}
        onRemove={onRemove}
      />
    ))}
  </ol>
);
