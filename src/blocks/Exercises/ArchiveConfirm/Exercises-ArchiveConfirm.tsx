import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';

const cnExercisesArchiveConfirm = cn('Exercises', 'ArchiveConfirm');

type ExercisesArchiveConfirmProps = {
  readonly submitting: boolean;
  onClick(): void;
};

export const ExercisesArchiveConfirm: FC<ExercisesArchiveConfirmProps> = ({ submitting, onClick }) => {
  return (
    <Button
      className={cnExercisesArchiveConfirm()}
      color='primary'
      disabled={submitting}
      onClick={onClick}
      type='button'
    >
      {submitting ? 'Архивирование…' : 'Архивировать'}
    </Button>
  );
};
