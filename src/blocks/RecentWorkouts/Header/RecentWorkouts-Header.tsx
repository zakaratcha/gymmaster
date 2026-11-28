import { type FC } from 'react';
import { cn } from '@bem-react/classname';
import { Link } from 'react-router-dom';

import './RecentWorkouts-Header.scss';

const cnRecentWorkoutsHeader = cn('RecentWorkouts', 'Header');

type RecentWorkoutsHeaderProps = {
  readonly clientId: string;
};

export const RecentWorkoutsHeader: FC<RecentWorkoutsHeaderProps> = ({ clientId }) => {
  return (
    <header className={cnRecentWorkoutsHeader()}>
      <Link aria-label='Назад' to={`/clients/${encodeURIComponent(clientId)}`}>
        ←
      </Link>
      <h1>Последние тренировки</h1>
    </header>
  );
};
