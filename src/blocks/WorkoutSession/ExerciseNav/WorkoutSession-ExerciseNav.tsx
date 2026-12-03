import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';
import { WorkoutSessionLastHint } from '../LastHint/WorkoutSession-LastHint';

import './WorkoutSession-ExerciseNav.scss';

const cnWorkoutSessionExerciseNav = cn('WorkoutSession', 'ExerciseNav');

type WorkoutSessionExerciseNavProps = {
  readonly last: boolean;
  onNext(): void;
  onOther(): void;
};

export const WorkoutSessionExerciseNav: FC<WorkoutSessionExerciseNavProps> = ({ last, onNext, onOther }) => {
  return (
    <nav aria-label='Переход между упражнениями' className={cnWorkoutSessionExerciseNav()}>
      <Button color='secondary' disabled={last} onClick={onNext} type='button'>
        Следующее упражнение
      </Button>
      {last && <WorkoutSessionLastHint />}
      <Button color='ghost' onClick={onOther} type='button'>
        Другое упражнение ▼
      </Button>
    </nav>
  );
};
