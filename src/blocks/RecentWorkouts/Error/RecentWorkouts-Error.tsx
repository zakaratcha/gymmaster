import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';

import './RecentWorkouts-Error.scss';

const cnRecentWorkoutsError = cn('RecentWorkouts', 'Error');

type RecentWorkoutsErrorProps = {
  readonly error: string;
  onRetry(): void;
};

export const RecentWorkoutsError: FC<RecentWorkoutsErrorProps> = ({ error, onRetry }) => {
  return (
    <div className={cnRecentWorkoutsError()}>
      <p role='alert'>{error}</p>
      <Button color='secondary' onClick={onRetry} type='button'>
        Повторить
      </Button>
    </div>
  );
};
