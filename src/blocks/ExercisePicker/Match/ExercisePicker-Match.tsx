import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './ExercisePicker-Match.scss';

const cnExercisePickerMatch = cn('ExercisePicker', 'Match');

type ExercisePickerMatchProps = {
  readonly archived: boolean;
  readonly name: string;
};

/** Сообщение: упражнение с таким названием уже есть. */
export const ExercisePickerMatch: FC<ExercisePickerMatchProps> = ({ archived, name }) => {
  return (
    <p className={cnExercisePickerMatch()} role='status'>
      {archived ? 'В архиве' : 'В справочнике'} уже есть «{name}»
    </p>
  );
};
