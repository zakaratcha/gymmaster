import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import { type MuscleGroup, muscleGroups } from '../../services/exercises/exerciseTags.models';
import { sortMuscleGroups } from '../../services/exercises/exerciseTags.utils';
import { MuscleGroupFieldGroup } from './Group/MuscleGroupField-Group';
import { MuscleGroupFieldLegend } from './Legend/MuscleGroupField-Legend';

import './MuscleGroupField.scss';

const cnMuscleGroupField = cn('MuscleGroupField');

const rootGroups = muscleGroups.filter(group => group.parentId === undefined);

export type MuscleGroupFieldProps = {
  readonly disabled?: boolean;
  readonly value: readonly MuscleGroup[];
  onChange(value: readonly MuscleGroup[]): void;
};

/** Каждая группа выбирается отдельно: ни родитель, ни вложенные группы вместе с ней не отмечаются. */
export const MuscleGroupField: FC<MuscleGroupFieldProps> = ({ disabled, value, onChange }) => {
  const handleToggle = useCallback(
    (id: MuscleGroup) => {
      onChange(value.includes(id) ? value.filter(item => item !== id) : sortMuscleGroups([...value, id]));
    },
    [onChange, value]
  );

  return (
    <fieldset className={cnMuscleGroupField()}>
      <MuscleGroupFieldLegend>Группы мышц</MuscleGroupFieldLegend>
      {rootGroups.map(group => (
        <MuscleGroupFieldGroup disabled={disabled} group={group} key={group.id} value={value} onToggle={handleToggle} />
      ))}
    </fieldset>
  );
};
