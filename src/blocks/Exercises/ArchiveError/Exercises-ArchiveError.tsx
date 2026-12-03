import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './Exercises-ArchiveError.scss';

const cnExercisesArchiveError = cn('Exercises', 'ArchiveError');

type ExercisesArchiveErrorProps = {
  readonly error: string;
};

export const ExercisesArchiveError: FC<ExercisesArchiveErrorProps> = ({ error }) => {
  return (
    <p className={cnExercisesArchiveError()} role='alert'>
      {error}
    </p>
  );
};
