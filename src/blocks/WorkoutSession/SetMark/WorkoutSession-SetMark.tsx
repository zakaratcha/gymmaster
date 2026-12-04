import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';
import type { SetAction } from '../types';

const cnWorkoutSessionSetMark = cn('WorkoutSession', 'SetMark');

type SetMarkAction = Extract<SetAction, 'done' | 'skip' | 'unmark'>;

const ACTION_LABELS: Readonly<Record<SetMarkAction, string>> = {
  done: 'Отметить выполненным',
  skip: 'Пропустить подход',
  unmark: 'Снять отметку'
};

type WorkoutSessionSetMarkProps = {
  readonly action: SetMarkAction;
  readonly disabled: boolean;
  readonly exercisePosition: number;
  readonly setPosition: number;
  onAction(action: SetAction, exercisePosition: number, setPosition?: number): void;
};

export const WorkoutSessionSetMark: FC<WorkoutSessionSetMarkProps> = ({
  action,
  disabled,
  exercisePosition,
  setPosition,
  onAction
}) => {
  const handleClick = useCallback(() => {
    onAction(action, exercisePosition, setPosition);
  }, [action, exercisePosition, onAction, setPosition]);

  return (
    <Button
      className={cnWorkoutSessionSetMark()}
      color={action === 'done' ? 'primary' : 'ghost'}
      disabled={disabled}
      onClick={handleClick}
      size='s'
    >
      {ACTION_LABELS[action]}
    </Button>
  );
};
