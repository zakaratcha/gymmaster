import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';

const cnExercisesDeleteConfirm = cn('Exercises', 'DeleteConfirm');

type ExercisesDeleteConfirmProps = {
  /** Упражнение используется: подтверждается перенос в архив, а не удаление насовсем. */
  readonly used: boolean;
  readonly submitting: boolean;
  onClick(): void;
};

function buildLabel(used: boolean, submitting: boolean): string {
  if (used) {
    return submitting ? 'Перенос…' : 'Перенести в архив';
  }

  return submitting ? 'Удаление…' : 'Удалить';
}

export const ExercisesDeleteConfirm: FC<ExercisesDeleteConfirmProps> = ({ used, submitting, onClick }) => {
  return (
    <Button
      className={cnExercisesDeleteConfirm()}
      color={used ? 'primary' : 'danger'}
      disabled={submitting}
      onClick={onClick}
      type='button'
    >
      {buildLabel(used, submitting)}
    </Button>
  );
};
