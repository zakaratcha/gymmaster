import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import { Radio } from '../../Radio/Radio';

import './RecentWorkouts-Filter.scss';

const cnRecentWorkoutsFilter = cn('RecentWorkouts', 'Filter');

// Тег дня не бывает пустым, поэтому пустое значение однозначно означает «Все».
const ALL_VALUE = '';

type RecentWorkoutsFilterProps = {
  readonly options: readonly string[];
  readonly selectedTag?: string;
  onChange(splitTag: string | undefined): void;
};

export const RecentWorkoutsFilter: FC<RecentWorkoutsFilterProps> = ({ options, selectedTag, onChange }) => {
  const handleChange = useCallback(
    (value: string) => {
      onChange(value === ALL_VALUE ? undefined : value);
    },
    [onChange]
  );

  return (
    <div aria-label='Тег дня' className={cnRecentWorkoutsFilter()} role='radiogroup'>
      <Radio
        checked={selectedTag === undefined}
        name='recent-workouts-split-tag'
        onChange={handleChange}
        value={ALL_VALUE}
      >
        Все
      </Radio>
      {options.map(option => (
        <Radio
          checked={selectedTag === option}
          key={option}
          name='recent-workouts-split-tag'
          onChange={handleChange}
          value={option}
        >
          {option}
        </Radio>
      ))}
    </div>
  );
};
