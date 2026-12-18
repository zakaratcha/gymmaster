import { type ChangeEvent, type FC, type ReactNode, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import './CheckboxChip.scss';

const cnCheckboxChip = cn('CheckboxChip');

export type CheckboxChipProps = {
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly name: string;
  readonly value: string;
  readonly children: ReactNode;
  onChange(value: string): void;
};

export const CheckboxChip: FC<CheckboxChipProps> = ({ checked, disabled = false, name, value, children, onChange }) => {
  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onChange(event.currentTarget.value);
    },
    [onChange]
  );

  return (
    <label className={cnCheckboxChip({ checked, disabled })}>
      <input
        checked={checked}
        className={cnCheckboxChip('Control')}
        disabled={disabled}
        name={name}
        onChange={handleChange}
        type='checkbox'
        value={value}
      />
      <span className={cnCheckboxChip('Label')}>{children}</span>
    </label>
  );
};
