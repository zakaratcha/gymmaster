import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import type { Measure } from '../../../services/exercises/exerciseMeasures.models';
import type { MeasureDeletion } from '../../../stores/exerciseForm.store';
import { Button } from '../../Button/Button';
import { MeasureFieldError } from '../Error/MeasureField-Error';

import './MeasureField-DeleteConfirm.scss';

const cnMeasureFieldDeleteConfirm = cn('MeasureField', 'DeleteConfirm');

type MeasureFieldDeleteConfirmProps = {
  readonly deletion: MeasureDeletion;
  readonly disabled: boolean;
  onCancel(): void;
  onConfirm(measure: Measure): void;
};

export const MeasureFieldDeleteConfirm: FC<MeasureFieldDeleteConfirmProps> = ({
  deletion: { measure, error },
  disabled,
  onCancel,
  onConfirm
}) => {
  const handleConfirm = useCallback(() => {
    onConfirm(measure);
  }, [measure, onConfirm]);

  return (
    <li className={cnMeasureFieldDeleteConfirm()}>
      <p>Удалить меру «{measure.name}» насовсем?</p>
      {error === undefined ? (
        <Button color='danger' disabled={disabled} onClick={handleConfirm} size='s'>
          Удалить
        </Button>
      ) : (
        <MeasureFieldError>{error}</MeasureFieldError>
      )}
      <Button disabled={disabled} onClick={onCancel} size='s'>
        Отмена
      </Button>
    </li>
  );
};
