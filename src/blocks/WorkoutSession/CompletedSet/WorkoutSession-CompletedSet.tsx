import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { formatSetText } from '../../../services/setValues/setTexts.utils';
import type { SetValue } from '../../../services/setValues/setValues.models';
import { WorkoutSessionSetLabel } from '../SetLabel/WorkoutSession-SetLabel';
import { WorkoutSessionSetValue } from '../SetValue/WorkoutSession-SetValue';

import './WorkoutSession-CompletedSet.scss';

const cnWorkoutSessionCompletedSet = cn('WorkoutSession', 'CompletedSet');

type WorkoutSessionCompletedSetProps = {
  readonly setPosition: number;
  // С теми мерами, с которыми подход записан.
  readonly values: readonly SetValue[];
};

/** Подход завершённой тренировки: номер и текст. */
export const WorkoutSessionCompletedSet: FC<WorkoutSessionCompletedSetProps> = ({ setPosition, values }) => {
  return (
    <div className={cnWorkoutSessionCompletedSet()}>
      <WorkoutSessionSetLabel>{setPosition + 1}</WorkoutSessionSetLabel>
      <WorkoutSessionSetValue>{formatSetText(values)}</WorkoutSessionSetValue>
    </div>
  );
};
