import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';
import { TrashIcon } from '@radix-ui/react-icons';

import type { Measure } from '../../../services/exercises/exerciseMeasures.models';
import { formatMeasureWithKind } from '../../../services/exercises/exerciseMeasures.utils';
import { Button } from '../../Button/Button';
import { MeasureFieldPill } from '../Pill/MeasureField-Pill';

import './MeasureField-Option.scss';

const cnMeasureFieldOption = cn('MeasureField', 'Option');

type MeasureFieldOptionProps = {
  /** Меру можно добавить: выбрано меньше предела. */
  readonly addable: boolean;
  readonly deletable: boolean;
  readonly disabled: boolean;
  readonly measure: Measure;
  onAdd(measure: Measure): void;
  onDelete(measure: Measure): void;
};

/** Невыбранная мера: пилюля добавляет её, корзина у своей меры спрашивает об удалении. */
export const MeasureFieldOption: FC<MeasureFieldOptionProps> = ({
  addable,
  deletable,
  disabled,
  measure,
  onAdd,
  onDelete
}) => {
  const handleAdd = useCallback(() => {
    onAdd(measure);
  }, [measure, onAdd]);

  const handleDelete = useCallback(() => {
    onDelete(measure);
  }, [measure, onDelete]);

  return (
    <li className={cnMeasureFieldOption()}>
      <MeasureFieldPill disabled={disabled || !addable} onClick={handleAdd}>
        {formatMeasureWithKind(measure)}
      </MeasureFieldPill>
      {deletable && (
        <Button
          aria-label={`Удалить: ${measure.name}`}
          color='ghost'
          disabled={disabled}
          onClick={handleDelete}
          size='s'
        >
          <TrashIcon aria-hidden='true' />
        </Button>
      )}
    </li>
  );
};
