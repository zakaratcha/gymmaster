import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';

const cnExercisesArchiveCancel = cn('Exercises', 'ArchiveCancel');

type ExercisesArchiveCancelProps = {
  readonly disabled: boolean;
  onClick(): void;
};

export const ExercisesArchiveCancel: FC<ExercisesArchiveCancelProps> = ({ disabled, onClick }) => {
  return (
    <Button className={cnExercisesArchiveCancel()} disabled={disabled} onClick={onClick} type='button'>
      Отмена
    </Button>
  );
};
