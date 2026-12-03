import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';

import './WorkoutSession-Cancel.scss';

const cnWorkoutSessionCancel = cn('WorkoutSession', 'Cancel');

type WorkoutSessionCancelProps = {
  readonly disabled: boolean;
  onClick(): void;
};

export const WorkoutSessionCancel: FC<WorkoutSessionCancelProps> = ({ disabled, onClick }) => {
  return (
    <Button asChild className={cnWorkoutSessionCancel()} color='ghost'>
      <button disabled={disabled} onClick={onClick} role='menuitem' type='button'>
        Отменить тренировку
      </button>
    </Button>
  );
};
