import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './ExercisePicker-Notice.scss';

const cnExercisePickerNotice = cn('ExercisePicker', 'Notice');

type ExercisePickerNoticeProps = {
  readonly text: string;
};

export const ExercisePickerNotice: FC<ExercisePickerNoticeProps> = ({ text }) => {
  return (
    <p className={cnExercisePickerNotice()} role='status'>
      {text}
    </p>
  );
};
