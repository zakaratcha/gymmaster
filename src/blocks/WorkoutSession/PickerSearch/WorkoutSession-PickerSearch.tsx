import { type ChangeEvent, type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import { Input } from '../../Input/Input';

const cnWorkoutSessionPickerSearch = cn('WorkoutSession', 'PickerSearch');

type WorkoutSessionPickerSearchProps = {
  readonly value: string;
  onChange(value: string): void;
};

export const WorkoutSessionPickerSearch: FC<WorkoutSessionPickerSearchProps> = ({ value, onChange }) => {
  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onChange(event.target.value);
    },
    [onChange]
  );

  return (
    <Input
      aria-label='Поиск упражнения'
      className={cnWorkoutSessionPickerSearch()}
      onChange={handleChange}
      placeholder='Поиск по названию…'
      value={value}
    />
  );
};
