import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { Client } from '../../../services/clients/clients.models';
import { formatSessionTime } from '../../../services/util/format.utils';
import type { WorkoutSession as WorkoutSessionModel } from '../../../services/workoutSessions/workoutSessions.models';
import { WorkoutSessionClient } from '../Client/WorkoutSession-Client';
import { WorkoutSessionSplit } from '../Split/WorkoutSession-Split';
import { WorkoutSessionStartedAt } from '../StartedAt/WorkoutSession-StartedAt';

import './WorkoutSession-HeaderInfo.scss';

const cnWorkoutSessionHeaderInfo = cn('WorkoutSession', 'HeaderInfo');

type WorkoutSessionHeaderInfoProps = {
  readonly client: Client;
  readonly session: WorkoutSessionModel;
};

export const WorkoutSessionHeaderInfo: FC<WorkoutSessionHeaderInfoProps> = ({ client, session }) => {
  return (
    <p className={cnWorkoutSessionHeaderInfo()}>
      <WorkoutSessionClient>{client.name}</WorkoutSessionClient>
      {' · '}
      <WorkoutSessionSplit>{session.splitTag}</WorkoutSessionSplit>
      {' · '}
      <WorkoutSessionStartedAt>с&nbsp;{formatSessionTime(session.startedAt)}</WorkoutSessionStartedAt>
    </p>
  );
};
