import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';
import { CopyIcon } from '@radix-ui/react-icons';

import { Button } from '../../Button/Button';
import type { SetAction } from '../types';

import './WorkoutSession-CopySet.scss';

const cnWorkoutSessionCopySet = cn('WorkoutSession', 'CopySet');

type WorkoutSessionCopySetProps = {
  readonly disabled: boolean;
  readonly exercisePosition: number;
  // У подхода есть цель плана.
  readonly planned: boolean;
  readonly setPosition: number;
  onAction(action: SetAction, exercisePosition: number, setPosition?: number): void;
};

export const WorkoutSessionCopySet: FC<WorkoutSessionCopySetProps> = ({
  disabled,
  exercisePosition,
  planned,
  setPosition,
  onAction
}) => {
  const handleClick = useCallback(() => {
    onAction('copy', exercisePosition, setPosition);
  }, [exercisePosition, onAction, setPosition]);

  return (
    <Button
      aria-label={`Скопировать подход ${setPosition + 1} у упражнения ${exercisePosition + 1}`}
      className={cnWorkoutSessionCopySet({ planned })}
      color='ghost'
      disabled={disabled}
      onClick={handleClick}
      size='s'
    >
      <CopyIcon aria-hidden='true' />
    </Button>
  );
};
