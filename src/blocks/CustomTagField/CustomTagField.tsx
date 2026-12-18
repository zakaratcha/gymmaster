import { type ChangeEvent, type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import { includesCustomTag, toCustomTagKey } from '../../services/exercises/exerciseTags.utils';
import { Button } from '../Button/Button';
import { CheckboxChip } from '../CheckboxChip/CheckboxChip';
import { Input, type InputProps } from '../Input/Input';

import './CustomTagField.scss';

const cnCustomTagField = cn('CustomTagField');

export type CustomTagFieldProps = {
  readonly disabled?: boolean;
  readonly inputId: string;
  readonly inputValue: string;
  /** Все пилюли поля: теги тренера и теги, добавленные в открытой форме. */
  readonly tags: readonly string[];
  /** Выбранные теги; с пилюлями сравниваются без регистра и пробелов по краям. */
  readonly value: readonly string[];
  /** Добавить тег из строки ввода. */
  onAdd(): void;
  onChange(value: readonly string[]): void;
  onInputChange(value: string): void;
};

export const CustomTagField: FC<CustomTagFieldProps> = ({
  disabled,
  inputId,
  inputValue,
  tags,
  value,
  onAdd,
  onChange,
  onInputChange
}) => {
  const handleToggle = useCallback(
    (tag: string) => {
      const key = toCustomTagKey(tag);
      onChange(includesCustomTag(value, tag) ? value.filter(item => toCustomTagKey(item) !== key) : [...value, tag]);
    },
    [onChange, value]
  );

  const handleInputChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onInputChange(event.target.value);
    },
    [onInputChange]
  );

  const handleKeyDown = useCallback<NonNullable<InputProps['onKeyDown']>>(
    event => {
      if (event.key === 'Enter') {
        // Иначе Enter отправил бы форму, в которой стоит поле.
        event.preventDefault();
        onAdd();
      }
    },
    [onAdd]
  );

  return (
    <fieldset className={cnCustomTagField()}>
      <legend className={cnCustomTagField('Legend')}>Свои теги</legend>
      {tags.length > 0 && (
        <div className={cnCustomTagField('Tags')}>
          {tags.map(tag => (
            <CheckboxChip
              checked={includesCustomTag(value, tag)}
              disabled={disabled}
              key={toCustomTagKey(tag)}
              name='customTags'
              value={tag}
              onChange={handleToggle}
            >
              {tag}
            </CheckboxChip>
          ))}
        </div>
      )}
      <div className={cnCustomTagField('Entry')}>
        <Input
          disabled={disabled}
          id={inputId}
          label='Новый тег'
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder='Например, дом'
          value={inputValue}
        />
        <Button disabled={disabled} onClick={onAdd}>
          Добавить
        </Button>
      </div>
    </fieldset>
  );
};
