import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { PlannedExercise } from '../../../services/plans/plans.models';
import { formatPlanRestText } from '../../../services/plans/plans.utils';
import { formatPlanSetGroupsText } from '../../../services/util/format.utils';

import './WorkoutSession-PlanContext.scss';

const cnWorkoutSessionPlanContext = cn('WorkoutSession', 'PlanContext');

type WorkoutSessionPlanContextProps = {
  readonly planExercise: PlannedExercise | undefined;
};

function formatPlanText({ sets, restSeconds }: PlannedExercise): string {
  const setsText = formatPlanSetGroupsText(sets);
  return restSeconds === null ? setsText : `${setsText} · ${formatPlanRestText(restSeconds)}`;
}

export const WorkoutSessionPlanContext: FC<WorkoutSessionPlanContextProps> = ({ planExercise }) => {
  return (
    <p className={cnWorkoutSessionPlanContext()}>
      <strong>{planExercise === undefined ? 'вне плана' : 'с плана'}</strong>
      {planExercise !== undefined && <span>{formatPlanText(planExercise)}</span>}
    </p>
  );
};
