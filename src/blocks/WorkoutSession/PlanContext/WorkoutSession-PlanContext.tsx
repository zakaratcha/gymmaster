import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { PlannedExercise } from '../../../services/plans/plans.models';
import { formatSetsText } from '../../../services/setValues/setTexts.utils';

import './WorkoutSession-PlanContext.scss';

const cnWorkoutSessionPlanContext = cn('WorkoutSession', 'PlanContext');

type WorkoutSessionPlanContextProps = {
  readonly planExercise: PlannedExercise | undefined;
};

export const WorkoutSessionPlanContext: FC<WorkoutSessionPlanContextProps> = ({ planExercise }) => {
  return (
    <p className={cnWorkoutSessionPlanContext()}>
      <strong>{planExercise === undefined ? 'вне плана' : 'с плана'}</strong>
      {planExercise !== undefined && <span>{formatSetsText(planExercise.sets)}</span>}
    </p>
  );
};
