import { type FC, type ReactNode, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';

import './WorkoutSession-PickerOption.scss';

const cnWorkoutSessionPickerOption = cn('WorkoutSession', 'PickerOption');

type WorkoutSessionPickerOptionProps = {
  readonly children: ReactNode;
  readonly disabled: boolean;
  readonly value: string;
  onSelect(value: string): void;
};

export const WorkoutSessionPickerOption: FC<WorkoutSessionPickerOptionProps> = ({
  children,
  disabled,
  value,
  onSelect
}) => {
  const handleClick = useCallback(() => {
    onSelect(value);
  }, [onSelect, value]);

  return (
    <Button className={cnWorkoutSessionPickerOption()} disabled={disabled} onClick={handleClick} type='button'>
      {children}
    </Button>
  );
};
