import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './Exercises-Error.scss';

const cnExercisesError = cn('Exercises', 'Error');

type ExercisesErrorProps = {
  readonly error: string;
};

export const ExercisesError: FC<ExercisesErrorProps> = ({ error }) => {
  return <p className={cnExercisesError()}>{error}</p>;
};
