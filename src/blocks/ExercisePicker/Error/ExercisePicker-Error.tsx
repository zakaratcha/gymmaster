import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './ExercisePicker-Error.scss';

const cnExercisePickerError = cn('ExercisePicker', 'Error');

type ExercisePickerErrorProps = {
  readonly error: string;
};

export const ExercisePickerError: FC<ExercisePickerErrorProps> = ({ error }) => {
  return (
    <p className={cnExercisePickerError()} role='alert'>
      {error}
    </p>
  );
};
