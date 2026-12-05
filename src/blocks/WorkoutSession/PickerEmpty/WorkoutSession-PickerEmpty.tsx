import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './WorkoutSession-PickerEmpty.scss';

const cnWorkoutSessionPickerEmpty = cn('WorkoutSession', 'PickerEmpty');

type WorkoutSessionPickerEmptyProps = {
  readonly searchActive: boolean;
};

export const WorkoutSessionPickerEmpty: FC<WorkoutSessionPickerEmptyProps> = ({ searchActive }) => {
  return (
    <p className={cnWorkoutSessionPickerEmpty()} role='status'>
      {searchActive ? 'Ничего не найдено' : 'В справочнике пока нет упражнений'}
    </p>
  );
};
