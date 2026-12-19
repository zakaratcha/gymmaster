import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { Measure } from '../../../services/exercises/exerciseMeasures.models';
import { formatDraftSetText } from '../../../services/setValues/setTexts.utils';
import { WorkoutSessionSetLabel } from '../SetLabel/WorkoutSession-SetLabel';
import { WorkoutSessionSetState } from '../SetState/WorkoutSession-SetState';
import { WorkoutSessionSetValue } from '../SetValue/WorkoutSession-SetValue';
import type { DraftSet } from '../types';

import './WorkoutSession-DaySet.scss';

const cnWorkoutSessionDaySet = cn('WorkoutSession', 'DaySet');

type WorkoutSessionDaySetProps = {
  readonly measures: readonly Measure[];
  readonly set: DraftSet;
  readonly setPosition: number;
};

export const WorkoutSessionDaySet: FC<WorkoutSessionDaySetProps> = ({ measures, set, setPosition }) => {
  return (
    <li className={cnWorkoutSessionDaySet()}>
      <WorkoutSessionSetLabel compact>{setPosition + 1}</WorkoutSessionSetLabel>
      <WorkoutSessionSetValue>{formatDraftSetText(measures, set.values)}</WorkoutSessionSetValue>
      <WorkoutSessionSetState status={set.status} />
    </li>
  );
};
