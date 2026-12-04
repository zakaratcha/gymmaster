import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';

import './WorkoutSession-SkipExercise.scss';

const cnWorkoutSessionSkipExercise = cn('WorkoutSession', 'SkipExercise');

type WorkoutSessionSkipExerciseProps = {
  readonly disabled: boolean;
  onSkip(): void;
};

export const WorkoutSessionSkipExercise: FC<WorkoutSessionSkipExerciseProps> = ({ disabled, onSkip }) => {
  return (
    <Button
      className={cnWorkoutSessionSkipExercise()}
      color='ghost'
      disabled={disabled}
      onClick={onSkip}
      size='s'
      type='button'
    >
      Пропустить упражнение
    </Button>
  );
};
