import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './RecentWorkouts-Empty.scss';

const cnRecentWorkoutsEmpty = cn('RecentWorkouts', 'Empty');

type RecentWorkoutsEmptyProps = {
  readonly splitTag?: string;
};

export const RecentWorkoutsEmpty: FC<RecentWorkoutsEmptyProps> = ({ splitTag }) => {
  return (
    <p className={cnRecentWorkoutsEmpty()}>
      {splitTag === undefined ? 'Завершённых тренировок пока нет' : `Нет завершённых тренировок с тегом «${splitTag}»`}
    </p>
  );
};
