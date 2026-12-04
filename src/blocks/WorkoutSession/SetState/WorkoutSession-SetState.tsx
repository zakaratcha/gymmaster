import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { WorkoutSessionSetStatus } from '../../../services/workoutSessions/workoutSessions.models';

import './WorkoutSession-SetState.scss';

const cnWorkoutSessionSetState = cn('WorkoutSession', 'SetState');

const STATUS_LABELS: Readonly<Record<WorkoutSessionSetStatus, string>> = {
  pending: 'Не отмечен',
  done: 'Выполнен',
  skipped: 'Пропущен'
};

type WorkoutSessionSetStateProps = {
  readonly status: WorkoutSessionSetStatus;
};

export const WorkoutSessionSetState: FC<WorkoutSessionSetStateProps> = ({ status }) => {
  return <span className={cnWorkoutSessionSetState({ status })}>{STATUS_LABELS[status]}</span>;
};
