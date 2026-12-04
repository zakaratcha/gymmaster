import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { SaveStatus, SaveStatusActionKind } from '../../../services/workoutSessions/workoutFact.models';
import { WorkoutSessionComplete } from '../Complete/WorkoutSession-Complete';
import { WorkoutSessionSaveStatus } from '../SaveStatus/WorkoutSession-SaveStatus';

import './WorkoutSession-Actions.scss';

const cnWorkoutSessionActions = cn('WorkoutSession', 'Actions');

type WorkoutSessionActionsProps = {
  readonly completing: boolean;
  readonly disabled: boolean;
  readonly saveStatus: SaveStatus;
  onComplete(): void;
  onSaveStatusAction(action: SaveStatusActionKind): void;
};

export const WorkoutSessionActions: FC<WorkoutSessionActionsProps> = ({
  completing,
  disabled,
  saveStatus,
  onComplete,
  onSaveStatusAction
}) => {
  return (
    <div className={cnWorkoutSessionActions()}>
      <WorkoutSessionSaveStatus status={saveStatus} onAction={onSaveStatusAction} />
      <WorkoutSessionComplete completing={completing} disabled={disabled} onClick={onComplete} />
    </div>
  );
};
