import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { DraftSet } from '../types';

import './WorkoutSession-DayProgress.scss';

const cnWorkoutSessionDayProgress = cn('WorkoutSession', 'DayProgress');

type WorkoutSessionDayProgressProps = {
  readonly sets: readonly DraftSet[];
};

export const WorkoutSessionDayProgress: FC<WorkoutSessionDayProgressProps> = ({ sets }) => {
  return (
    <span className={cnWorkoutSessionDayProgress()}>
      {sets.length === 0
        ? 'нет подходов'
        : `выполнено ${sets.filter(set => set.status === 'done').length} из ${sets.length}`}
    </span>
  );
};
