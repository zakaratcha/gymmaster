import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import type { Exercise } from '../../../services/exercises/exercises.models';
import { Button } from '../../Button/Button';

import './Exercises-Delete.scss';

const cnExercisesDelete = cn('Exercises', 'Delete');

type ExercisesDeleteProps = {
  readonly exercise: Exercise;
  readonly disabled: boolean;
  onDelete(exercise: Exercise): void;
};

export const ExercisesDelete: FC<ExercisesDeleteProps> = ({ exercise, disabled, onDelete }) => {
  const handleClick = useCallback(() => {
    onDelete(exercise);
  }, [exercise, onDelete]);

  return (
    <Button
      aria-label={`Удалить ${exercise.name}`}
      className={cnExercisesDelete()}
      color='danger'
      disabled={disabled}
      onClick={handleClick}
      size='s'
      type='button'
    >
      Удалить
    </Button>
  );
};
