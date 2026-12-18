import { type ChangeEvent, type FC, useCallback } from 'react';
import { observer, useLocalObservable } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';
import { MixerHorizontalIcon } from '@radix-ui/react-icons';

import type { ExerciseFilter as ExerciseFilterValue } from '../../services/exercises/exerciseFilter.models';
import { clearFilterTags, countFilterTags } from '../../services/exercises/exerciseFilter.utils';
import type { Equipment, MuscleGroup } from '../../services/exercises/exerciseTags.models';
import { Button } from '../Button/Button';
import { CustomTagField } from '../CustomTagField/CustomTagField';
import { EquipmentField } from '../EquipmentField/EquipmentField';
import { Input } from '../Input/Input';
import { MuscleGroupField } from '../MuscleGroupField/MuscleGroupField';

import './ExerciseFilter.scss';

const cnExerciseFilter = cn('ExerciseFilter');

export type ExerciseFilterProps = {
  readonly value: ExerciseFilterValue;
  /** Свои теги, которые предлагает фильтр; без них поля «Свои теги» нет. */
  readonly customTags: readonly string[];
  onChange(value: ExerciseFilterValue): void;
};

type ExerciseFilterState = {
  open: boolean;
  toggleOpen(): void;
};

/** Поиск по названию и поля тегов, которые открывает и скрывает кнопка «Фильтр». */
export const ExerciseFilter: FC<ExerciseFilterProps> = observer(({ value, customTags, onChange }) => {
  const state = useLocalObservable<ExerciseFilterState>(() => ({
    open: false,
    toggleOpen() {
      this.open = !this.open;
    }
  }));

  const handleQueryChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onChange({ ...value, query: event.target.value });
    },
    [onChange, value]
  );

  const handleToggle = useCallback(() => {
    state.toggleOpen();
  }, [state]);

  const handleReset = useCallback(() => {
    onChange(clearFilterTags(value));
  }, [onChange, value]);

  const handleMuscleGroupsChange = useCallback(
    (muscleGroups: readonly MuscleGroup[]) => {
      onChange({ ...value, muscleGroups });
    },
    [onChange, value]
  );

  const handleEquipmentChange = useCallback(
    (equipment: readonly Equipment[]) => {
      onChange({ ...value, equipment });
    },
    [onChange, value]
  );

  const handleCustomTagsChange = useCallback(
    (selected: readonly string[]) => {
      onChange({ ...value, customTags: selected });
    },
    [onChange, value]
  );

  const tagCount = countFilterTags(value);

  return (
    <div className={cnExerciseFilter()}>
      <div className={cnExerciseFilter('Row')}>
        <Input
          aria-label='Поиск упражнения'
          className={cnExerciseFilter('Search')}
          onChange={handleQueryChange}
          placeholder='Поиск по названию…'
          value={value.query}
        />
        <Button
          aria-expanded={state.open}
          className={cnExerciseFilter('Toggle')}
          onClick={handleToggle}
          startIcon={<MixerHorizontalIcon />}
        >
          {tagCount > 0 ? `Фильтр · ${String(tagCount)}` : 'Фильтр'}
        </Button>
      </div>
      {tagCount > 0 && (
        <Button className={cnExerciseFilter('Reset')} color='ghost' onClick={handleReset} size='s'>
          Сбросить
        </Button>
      )}
      {state.open && (
        <>
          <MuscleGroupField value={value.muscleGroups} onChange={handleMuscleGroupsChange} />
          <EquipmentField noneCombinable value={value.equipment} onChange={handleEquipmentChange} />
          {customTags.length > 0 && (
            <CustomTagField tags={customTags} value={value.customTags} onChange={handleCustomTagsChange} />
          )}
        </>
      )}
    </div>
  );
});
