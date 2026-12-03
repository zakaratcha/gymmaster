import { type FC, type ReactNode } from 'react';
import { cn } from '@bem-react/classname';

import { WorkoutSessionBack } from '../Back/WorkoutSession-Back';

import './WorkoutSession-Header.scss';

const cnWorkoutSessionHeader = cn('WorkoutSession', 'Header');

type WorkoutSessionHeaderProps = {
  readonly backTo: string;
  readonly info: ReactNode;
  readonly menu?: ReactNode;
};

export const WorkoutSessionHeader: FC<WorkoutSessionHeaderProps> = ({ backTo, info, menu }) => {
  return (
    <header className={cnWorkoutSessionHeader()}>
      <WorkoutSessionBack to={backTo} />
      {info}
      {menu}
    </header>
  );
};
