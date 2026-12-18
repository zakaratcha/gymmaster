import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './Exercises-Notice.scss';

const cnExercisesNotice = cn('Exercises', 'Notice');

type ExercisesNoticeProps = {
  readonly text: string;
};

export const ExercisesNotice: FC<ExercisesNoticeProps> = ({ text }) => {
  return (
    <p className={cnExercisesNotice()} role='status'>
      {text}
    </p>
  );
};
