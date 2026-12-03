import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import type { Exercise } from '../../../services/exercises/exercises.models';
import { Button } from '../../Button/Button';

import './Exercises-Restore.scss';

const cnExercisesRestore = cn('Exercises', 'Restore');

type ExercisesRestoreProps = {
  readonly exercise: Exercise;
  readonly disabled: boolean;
  onRestore(exercise: Exercise): void;
};

export const ExercisesRestore: FC<ExercisesRestoreProps> = ({ exercise, disabled, onRestore }) => {
  const handleClick = useCallback(() => {
    onRestore(exercise);
  }, [exercise, onRestore]);

  return (
    <Button
      aria-label={`Вернуть ${exercise.name}`}
      className={cnExercisesRestore()}
      color='secondary'
      disabled={disabled}
      onClick={handleClick}
      size='s'
      type='button'
    >
      Вернуть
    </Button>
  );
};
