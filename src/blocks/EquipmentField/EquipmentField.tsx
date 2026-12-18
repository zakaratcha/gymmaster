import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import { type Equipment, equipmentOptions } from '../../services/exercises/exerciseTags.models';
import { isEquipment } from '../../services/exercises/exerciseTags.typeguards';
import { toggleEquipment } from '../../services/exercises/exerciseTags.utils';
import { CheckboxChip } from '../CheckboxChip/CheckboxChip';

import './EquipmentField.scss';

const cnEquipmentField = cn('EquipmentField');

export type EquipmentFieldProps = {
  readonly disabled?: boolean;
  readonly value: readonly Equipment[];
  onChange(value: readonly Equipment[]): void;
};

export const EquipmentField: FC<EquipmentFieldProps> = ({ disabled, value, onChange }) => {
  const handleToggle = useCallback(
    (id: string) => {
      if (isEquipment(id)) {
        onChange(toggleEquipment(value, id));
      }
    },
    [onChange, value]
  );

  return (
    <fieldset className={cnEquipmentField()}>
      <legend className={cnEquipmentField('Legend')}>Оборудование</legend>
      {equipmentOptions.map(option => (
        <CheckboxChip
          checked={value.includes(option.id)}
          disabled={disabled}
          key={option.id}
          name='equipment'
          value={option.id}
          onChange={handleToggle}
        >
          {option.name}
        </CheckboxChip>
      ))}
    </fieldset>
  );
};
