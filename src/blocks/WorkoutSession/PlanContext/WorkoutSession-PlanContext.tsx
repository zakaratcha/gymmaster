import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { PlannedExercise } from '../../../services/plans/plans.models';
import { toWeightRepsSets } from '../../../services/setValues/setValues.utils';
import { formatPlanSetGroupsText } from '../../../services/util/format.utils';

import './WorkoutSession-PlanContext.scss';

const cnWorkoutSessionPlanContext = cn('WorkoutSession', 'PlanContext');

type WorkoutSessionPlanContextProps = {
  readonly planExercise: PlannedExercise | undefined;
};

export const WorkoutSessionPlanContext: FC<WorkoutSessionPlanContextProps> = ({ planExercise }) => {
  return (
    <p className={cnWorkoutSessionPlanContext()}>
      <strong>{planExercise === undefined ? 'вне плана' : 'с плана'}</strong>
      {planExercise !== undefined && <span>{formatPlanSetGroupsText(toWeightRepsSets(planExercise.sets))}</span>}
    </p>
  );
};
