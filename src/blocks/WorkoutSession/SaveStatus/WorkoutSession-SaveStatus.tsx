import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import type { SaveStatus, SaveStatusActionKind } from '../../../services/workoutSessions/workoutFact.models';
import { Button } from '../../Button/Button';

import './WorkoutSession-SaveStatus.scss';

const cnWorkoutSessionSaveStatus = cn('WorkoutSession', 'SaveStatus');

type WorkoutSessionSaveStatusProps = {
  readonly status: SaveStatus;
  onAction(action: SaveStatusActionKind): void;
};

export const WorkoutSessionSaveStatus: FC<WorkoutSessionSaveStatusProps> = ({ status, onAction }) => {
  const { action } = status;
  const handleAction = useCallback(() => {
    if (action !== undefined) {
      onAction(action.kind);
    }
  }, [action, onAction]);

  return (
    <div className={cnWorkoutSessionSaveStatus({ kind: status.kind })}>
      <span role='status'>{status.text}</span>
      {action !== undefined && (
        <Button color='secondary' onClick={handleAction} size='s' type='button'>
          {action.label}
        </Button>
      )}
    </div>
  );
};
