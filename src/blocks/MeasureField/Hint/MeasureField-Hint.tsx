import { cn } from '@bem-react/classname';
import type { FC } from 'react';

import { MAX_MEASURES } from '../../../services/exercises/exerciseMeasures.models';

import './MeasureField-Hint.scss';

const cnMeasureFieldHint = cn('MeasureField', 'Hint');

type MeasureFieldHintProps = {
  readonly measureCount: number;
};

/** Почему меру сейчас нельзя убрать или добавить. */
export const MeasureFieldHint: FC<MeasureFieldHintProps> = ({ measureCount }) => {
  if (measureCount > 1 && measureCount < MAX_MEASURES) {
    return null;
  }

  return (
    <p className={cnMeasureFieldHint()}>
      {measureCount >= MAX_MEASURES ? `Не больше ${MAX_MEASURES} мер` : 'Нужна хотя бы одна мера'}
    </p>
  );
};
