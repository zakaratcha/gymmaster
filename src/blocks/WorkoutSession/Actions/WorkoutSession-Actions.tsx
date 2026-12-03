import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { WorkoutSessionCancel } from '../Cancel/WorkoutSession-Cancel';
import { WorkoutSessionComplete } from '../Complete/WorkoutSession-Complete';
import { WorkoutSessionSave } from '../Save/WorkoutSession-Save';

import './WorkoutSession-Actions.scss';

const cnWorkoutSessionActions = cn('WorkoutSession', 'Actions');

type WorkoutSessionActionsProps = {
  readonly completing: boolean;
  readonly disabled: boolean;
  readonly saving: boolean;
  onCancel(): void;
  onComplete(): void;
};

export const WorkoutSessionActions: FC<WorkoutSessionActionsProps> = ({
  completing,
  disabled,
  saving,
  onCancel,
  onComplete
}) => {
  return (
    <div className={cnWorkoutSessionActions()}>
      <WorkoutSessionCancel disabled={disabled} onClick={onCancel} />
      <WorkoutSessionSave disabled={disabled} saving={saving} />
      <WorkoutSessionComplete completing={completing} disabled={disabled} onClick={onComplete} />
    </div>
  );
};
