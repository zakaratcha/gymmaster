import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { Measure } from '../../../services/exercises/exerciseMeasures.models';
import { formatMeasure } from '../../../services/exercises/exerciseMeasures.utils';

import './WorkoutSession-SetHead.scss';

const cnWorkoutSessionSetHead = cn('WorkoutSession', 'SetHead');

type WorkoutSessionSetHeadProps = {
  // Одна или две меры: у большего числа подпись стоит над каждым полем.
  readonly measures: readonly Measure[];
};

/** Подписи колонок значений над подходами. */
export const WorkoutSessionSetHead: FC<WorkoutSessionSetHeadProps> = ({ measures }) => {
  return (
    <div className={cnWorkoutSessionSetHead()}>
      {measures.map(measure => (
        <span key={measure.id}>{formatMeasure(measure)}</span>
      ))}
    </div>
  );
};
