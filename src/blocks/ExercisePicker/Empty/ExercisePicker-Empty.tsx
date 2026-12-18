import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './ExercisePicker-Empty.scss';

const cnExercisePickerEmpty = cn('ExercisePicker', 'Empty');

type ExercisePickerEmptyProps = {
  readonly filterActive: boolean;
};

export const ExercisePickerEmpty: FC<ExercisePickerEmptyProps> = ({ filterActive }) => {
  return (
    <p className={cnExercisePickerEmpty()} role='status'>
      {filterActive ? 'Ничего не найдено' : 'В справочнике пока нет упражнений'}
    </p>
  );
};
