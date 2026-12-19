import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import type { Measure } from '../../../services/exercises/exerciseMeasures.models';
import { SetValueField } from '../../SetValueField/SetValueField';
import type { SetField } from '../types';

import './WorkoutSession-SetInput.scss';

const cnWorkoutSessionSetInput = cn('WorkoutSession', 'SetInput');

type WorkoutSessionSetInputProps = {
  readonly disabled: boolean;
  readonly exercisePosition: number;
  readonly invalid: boolean;
  // Подпись над полем: без неё меру называет заголовок колонки.
  readonly labelled: boolean;
  readonly measure: Measure;
  // Место поля в строке с нуля: по два в ряд.
  readonly position: number;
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
  labelled,
  measure,
  position,
  setPosition,
  value,
  wide,
  onBlur,
  onChange
}) => {
  const handleChange = useCallback(
    (next: string) => {
      onChange(exercisePosition, setPosition, measure.id, next);
    },
    [exercisePosition, measure.id, onChange, setPosition]
  );

  return (
    <SetValueField
      className={cnWorkoutSessionSetInput({ place: position + 1, wide })}
      compact
      disabled={disabled}
      invalid={invalid}
      labelled={labelled}
      measure={measure}
      onBlur={onBlur}
      onChange={handleChange}
      setPosition={setPosition}
      value={value}
    />
  );
};
