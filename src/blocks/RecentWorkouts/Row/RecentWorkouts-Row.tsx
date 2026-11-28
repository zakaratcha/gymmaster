import { type FC } from 'react';
import { cn } from '@bem-react/classname';
import { Link } from 'react-router-dom';

import { formatSessionDate } from '../../../services/util/format.utils';
import { formatCompletedWorkoutSummary } from '../../../services/workoutSessions/recentWorkouts.utils';
import type { CompletedWorkoutSessionSummary } from '../../../services/workoutSessions/workoutSessions.models';

import './RecentWorkouts-Row.scss';

const cnRecentWorkoutsRow = cn('RecentWorkouts', 'Row');

type RecentWorkoutsRowProps = {
  readonly clientId: string;
  readonly session: CompletedWorkoutSessionSummary;
};

export const RecentWorkoutsRow: FC<RecentWorkoutsRowProps> = ({ clientId, session }) => {
  return (
    <li className={cnRecentWorkoutsRow()}>
      <Link to={`/workouts/${encodeURIComponent(clientId)}/${encodeURIComponent(session.id)}`}>
        {formatSessionDate(session.completedAt)} · {session.splitTag} · {formatCompletedWorkoutSummary(session)}
      </Link>
    </li>
  );
};
