import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { CompletedWorkoutSessionSummary } from '../../../services/workoutSessions/workoutSessions.models';
import { RecentWorkoutsRow } from '../Row/RecentWorkouts-Row';

import './RecentWorkouts-List.scss';

const cnRecentWorkoutsList = cn('RecentWorkouts', 'List');

type RecentWorkoutsListProps = {
  readonly clientId: string;
  readonly sessions: readonly CompletedWorkoutSessionSummary[];
};

export const RecentWorkoutsList: FC<RecentWorkoutsListProps> = ({ clientId, sessions }) => {
  return (
    <ul className={cnRecentWorkoutsList()}>
      {sessions.map(session => (
        <RecentWorkoutsRow clientId={clientId} key={session.id} session={session} />
      ))}
    </ul>
  );
};
