import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { Measure } from '../../../services/exercises/exerciseMeasures.models';

import './WorkoutSession-UnsupportedMeasures.scss';

const cnWorkoutSessionUnsupportedMeasures = cn('WorkoutSession', 'UnsupportedMeasures');

type WorkoutSessionUnsupportedMeasuresProps = {
  readonly measures: readonly Measure[];
};

/** Меры упражнения, для которых во вкладке ещё нет поля. */
export const WorkoutSessionUnsupportedMeasures: FC<WorkoutSessionUnsupportedMeasuresProps> = ({ measures }) => {
  return (
    <p className={cnWorkoutSessionUnsupportedMeasures()}>
      Пока не вводится: {measures.map(({ name }) => name).join(', ')}
    </p>
  );
};
