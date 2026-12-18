import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import {
  type MuscleGroup,
  type MuscleGroupOption,
  muscleGroups
} from '../../../services/exercises/exerciseTags.models';
import { CheckboxChip } from '../../CheckboxChip/CheckboxChip';
import { MuscleGroupFieldNested } from '../Nested/MuscleGroupField-Nested';

import './MuscleGroupField-Group.scss';

const cnMuscleGroupFieldGroup = cn('MuscleGroupField', 'Group');

type MuscleGroupFieldGroupProps = {
  readonly disabled?: boolean;
  readonly group: MuscleGroupOption;
  readonly value: readonly MuscleGroup[];
  onToggle(id: MuscleGroup): void;
};

/** Пилюля группы и под ней, с отступом, вложенные группы. */
export const MuscleGroupFieldGroup: FC<MuscleGroupFieldGroupProps> = ({ disabled, group, value, onToggle }) => {
  const nestedGroups = muscleGroups.filter(item => item.parentId === group.id);
  const hasNested = nestedGroups.length > 0;

  const handleChange = useCallback(() => {
    onToggle(group.id);
  }, [group.id, onToggle]);

  return (
    <div className={cnMuscleGroupFieldGroup({ nested: hasNested })}>
      <CheckboxChip
        checked={value.includes(group.id)}
        disabled={disabled}
        name='muscleGroups'
        value={group.id}
        onChange={handleChange}
      >
        {group.name}
      </CheckboxChip>
      {hasNested && (
        <MuscleGroupFieldNested label={group.name}>
          {nestedGroups.map(item => (
            <MuscleGroupFieldGroup disabled={disabled} group={item} key={item.id} value={value} onToggle={onToggle} />
          ))}
        </MuscleGroupFieldNested>
      )}
    </div>
  );
};
