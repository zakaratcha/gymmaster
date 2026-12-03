import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { ExercisesError } from '../Error/Exercises-Error';
import { ExercisesRetry } from '../Retry/Exercises-Retry';

import './Exercises-ErrorBlock.scss';

const cnExercisesErrorBlock = cn('Exercises', 'ErrorBlock');

type ExercisesErrorBlockProps = {
  readonly error: string;
  onRetry(): void;
};

export const ExercisesErrorBlock: FC<ExercisesErrorBlockProps> = ({ error, onRetry }) => {
  return (
    <div className={cnExercisesErrorBlock()}>
      <ExercisesError error={error} />
      <ExercisesRetry onRetry={onRetry} />
    </div>
  );
};
