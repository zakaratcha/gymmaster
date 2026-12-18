import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';

const cnExercisesDeleteCancel = cn('Exercises', 'DeleteCancel');

type ExercisesDeleteCancelProps = {
  readonly disabled: boolean;
  onClick(): void;
};

export const ExercisesDeleteCancel: FC<ExercisesDeleteCancelProps> = ({ disabled, onClick }) => {
  return (
    <Button className={cnExercisesDeleteCancel()} disabled={disabled} onClick={onClick} type='button'>
      Отмена
    </Button>
  );
};
