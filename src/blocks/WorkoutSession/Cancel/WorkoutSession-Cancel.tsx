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
    <Button className={cnWorkoutSessionCancel()} color='ghost' disabled={disabled} onClick={onClick} type='button'>
      Отменить тренировку
    </Button>
  );
};
