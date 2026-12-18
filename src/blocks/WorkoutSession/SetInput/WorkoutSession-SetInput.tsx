import { type ChangeEvent, type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import type { Measure } from '../../../services/exercises/exerciseMeasures.models';
import { formatMeasure } from '../../../services/exercises/exerciseMeasures.utils';
import { Input, type InputProps } from '../../Input/Input';
import type { SetField } from '../types';

import './WorkoutSession-SetInput.scss';

const cnWorkoutSessionSetInput = cn('WorkoutSession', 'SetInput');

type WorkoutSessionSetInputProps = {
  readonly disabled: boolean;
  readonly exercisePosition: number;
  readonly invalid: boolean;
  readonly measure: Measure;
  readonly setPosition: number;
  readonly value: string;
  // Других полей в строке нет.
  readonly wide: boolean;
  onBlur(): void;
  onChange(exercisePosition: number, setPosition: number, field: SetField, value: string): void;
};

export const WorkoutSessionSetInput: FC<WorkoutSessionSetInputProps> = ({
  disabled,
  exercisePosition,
  invalid,
  measure,
  setPosition,
  value,
  wide,
  onBlur,
  onChange
}) => {
  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onChange(exercisePosition, setPosition, measure.id, event.target.value);
    },
    [exercisePosition, measure.id, onChange, setPosition]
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
      aria-label={`${formatMeasure(measure)}, подход ${setPosition + 1}`}
      className={cnWorkoutSessionSetInput({ field: measure.id, invalid, wide })}
      compact
      disabled={disabled}
      invalid={invalid}
      onBlur={onBlur}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      step={measure.kind === 'integer' ? '1' : '0.1'}
      type='number'
      value={value}
    />
  );
};
