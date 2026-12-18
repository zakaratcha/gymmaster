import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { describeValues } from '../../../services/workoutSessions/workoutSets.utils';
import { WorkoutSessionSetLabel } from '../SetLabel/WorkoutSession-SetLabel';
import { WorkoutSessionSetState } from '../SetState/WorkoutSession-SetState';
import { WorkoutSessionSetValue } from '../SetValue/WorkoutSession-SetValue';
import type { DraftSet } from '../types';

import './WorkoutSession-DaySet.scss';

const cnWorkoutSessionDaySet = cn('WorkoutSession', 'DaySet');

type WorkoutSessionDaySetProps = {
  readonly set: DraftSet;
  readonly setPosition: number;
};

export const WorkoutSessionDaySet: FC<WorkoutSessionDaySetProps> = ({ set, setPosition }) => {
  return (
    <li className={cnWorkoutSessionDaySet()}>
      <WorkoutSessionSetLabel compact>{setPosition + 1}</WorkoutSessionSetLabel>
      {describeValues(set.values).map(text => (
        <WorkoutSessionSetValue key={text}>{text}</WorkoutSessionSetValue>
      ))}
      <WorkoutSessionSetState status={set.status} />
    </li>
  );
};
