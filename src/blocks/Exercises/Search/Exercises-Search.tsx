import { type ChangeEvent, type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import { Input } from '../../Input/Input';

import './Exercises-Search.scss';

const cnExercises = cn('Exercises');

type ExercisesSearchProps = {
  readonly value: string;
  onChange(value: string): void;
};

export const ExercisesSearch: FC<ExercisesSearchProps> = ({ value, onChange }) => {
  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onChange(event.target.value);
    },
    [onChange]
  );

  return (
    <div className={cnExercises('Search')}>
      <Input
        className={cnExercises('SearchField')}
        onChange={handleChange}
        placeholder='Поиск по названию…'
        value={value}
      />
    </div>
  );
};
