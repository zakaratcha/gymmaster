import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './WorkoutSession-Notice.scss';

const cnWorkoutSessionNotice = cn('WorkoutSession', 'Notice');

type WorkoutSessionNoticeProps = {
  readonly text: string;
};

export const WorkoutSessionNotice: FC<WorkoutSessionNoticeProps> = ({ text }) => {
  return (
    <p className={cnWorkoutSessionNotice()} role='status'>
      {text}
    </p>
  );
};
