import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';

import './Exercises-Retry.scss';

const cnExercisesRetry = cn('Exercises', 'Retry');

type ExercisesRetryProps = {
  onRetry(): void;
};

export const ExercisesRetry: FC<ExercisesRetryProps> = ({ onRetry }) => {
  return (
    <Button className={cnExercisesRetry()} color='secondary' onClick={onRetry} type='button'>
      Повторить
    </Button>
  );
};
