import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';
import { CheckIcon, ResetIcon, TrackNextIcon } from '@radix-ui/react-icons';

import { Button } from '../../Button/Button';
import type { SetAction } from '../types';

import './WorkoutSession-SetMark.scss';

const cnWorkoutSessionSetMark = cn('WorkoutSession', 'SetMark');

type SetMarkAction = Extract<SetAction, 'done' | 'skip' | 'unmark'>;

const ACTION_LABELS: Readonly<Record<SetMarkAction, string>> = {
  done: 'Отметить выполненным',
  skip: 'Пропустить подход',
  unmark: 'Снять отметку'
};

const ACTION_ICONS: Readonly<Record<SetMarkAction, typeof CheckIcon>> = {
  done: CheckIcon,
  skip: TrackNextIcon,
  unmark: ResetIcon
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

  const Icon = ACTION_ICONS[action];

  return (
    <Button
      aria-label={ACTION_LABELS[action]}
      className={cnWorkoutSessionSetMark({ action })}
      color={action === 'done' ? 'primary' : 'ghost'}
      disabled={disabled}
      onClick={handleClick}
      size='s'
    >
      <Icon aria-hidden='true' height={20} width={20} />
    </Button>
  );
};
