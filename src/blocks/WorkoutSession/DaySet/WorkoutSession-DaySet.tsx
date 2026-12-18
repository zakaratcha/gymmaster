import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { WorkoutSessionSetLabel } from '../SetLabel/WorkoutSession-SetLabel';
import { WorkoutSessionSetState } from '../SetState/WorkoutSession-SetState';
import { WorkoutSessionSetValue } from '../SetValue/WorkoutSession-SetValue';
import type { DraftSet } from '../types';

import './WorkoutSession-DaySet.scss';

const cnWorkoutSessionDaySet = cn('WorkoutSession', 'DaySet');

const EMPTY_VALUE = '—';

type WorkoutSessionDaySetProps = {
  readonly set: DraftSet;
  readonly setPosition: number;
};

export const WorkoutSessionDaySet: FC<WorkoutSessionDaySetProps> = ({ set, setPosition }) => {
  return (
    <li className={cnWorkoutSessionDaySet()}>
      <WorkoutSessionSetLabel compact>{setPosition + 1}</WorkoutSessionSetLabel>
      <WorkoutSessionSetValue>{set.reps === '' ? EMPTY_VALUE : set.reps} повт.</WorkoutSessionSetValue>
      <WorkoutSessionSetValue>{set.weightKg === '' ? EMPTY_VALUE : set.weightKg} кг</WorkoutSessionSetValue>
      <WorkoutSessionSetState status={set.status} />
    </li>
  );
};
