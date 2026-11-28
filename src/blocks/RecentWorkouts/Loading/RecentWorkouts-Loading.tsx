import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { Loading } from '../../Loading/Loading';

import './RecentWorkouts-Loading.scss';

const cnRecentWorkoutsLoading = cn('RecentWorkouts', 'Loading');

export const RecentWorkoutsLoading: FC = () => {
  return (
    <div className={cnRecentWorkoutsLoading()}>
      <Loading visible />
    </div>
  );
};
