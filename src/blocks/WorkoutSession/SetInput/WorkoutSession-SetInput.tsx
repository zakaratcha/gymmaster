import { type ChangeEvent, type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import { Input, type InputProps } from '../../Input/Input';
import type { SetField } from '../types';

import './WorkoutSession-SetInput.scss';

const cnWorkoutSessionSetInput = cn('WorkoutSession', 'SetInput');

const FIELD_LABELS: Readonly<Record<SetField, string>> = {
  reps: 'Повторы',
  weightKg: 'Вес, кг'
};

type WorkoutSessionSetInputProps = {
  readonly disabled: boolean;
  readonly exercisePosition: number;
  readonly field: SetField;
  readonly invalid: boolean;
  readonly setPosition: number;
  readonly value: string;
  onBlur(): void;
  onChange(exercisePosition: number, setPosition: number, field: SetField, value: string): void;
};

export const WorkoutSessionSetInput: FC<WorkoutSessionSetInputProps> = ({
  disabled,
  exercisePosition,
  field,
  invalid,
  setPosition,
  value,
  onBlur,
  onChange
}) => {
  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onChange(exercisePosition, setPosition, field, event.target.value);
    },
    [exercisePosition, field, onChange, setPosition]
  );

  // Enter сохраняет введённое сразу, как уход из поля.
  const handleKeyDown = useCallback<NonNullable<InputProps['onKeyDown']>>(
    event => {
      if (event.key === 'Enter') {
        onBlur();
      }
    },
    [onBlur]
  );

  return (
    <Input
      aria-label={`${FIELD_LABELS[field]}, подход ${setPosition + 1}`}
      className={cnWorkoutSessionSetInput({ field, invalid })}
      compact
      disabled={disabled}
      invalid={invalid}
      onBlur={onBlur}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      step={field === 'reps' ? '1' : '0.1'}
      type='number'
      value={value}
    />
  );
};
