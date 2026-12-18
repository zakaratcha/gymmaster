import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { WorkoutSessionSetTarget as SetTarget } from '../../../services/workoutSessions/workoutSessions.models';
import { formatTargetText } from '../../../services/workoutSessions/workoutSets.utils';

import './WorkoutSession-SetTarget.scss';

const cnWorkoutSessionSetTarget = cn('WorkoutSession', 'SetTarget');

type WorkoutSessionSetTargetProps = {
  readonly target: SetTarget;
};

export const WorkoutSessionSetTarget: FC<WorkoutSessionSetTargetProps> = ({ target }) => {
  return <span className={cnWorkoutSessionSetTarget()}>Цель {formatTargetText(target.values)}</span>;
};
