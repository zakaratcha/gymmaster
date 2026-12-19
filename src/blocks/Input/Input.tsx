import { cn } from '@bem-react/classname';
import * as Label from '@radix-ui/react-label';
import type { FC, InputHTMLAttributes, Ref } from 'react';

import './Input.scss';

const cnInput = cn('Input');

export type InputProps = {
  readonly id?: string;
  readonly className?: string;
  readonly label?: string;
  readonly error?: string;
  /** Подсветка некорректного значения без текста ошибки. */
  readonly invalid?: boolean;
  /** Поле для узкой колонки: без горизонтального отступа. */
  readonly compact?: boolean;
  /** Значение по центру поля. */
  readonly centered?: boolean;
  /** Ссылка на само поле ввода: например, чтобы вернуть в него фокус. */
  readonly inputRef?: Ref<HTMLInputElement>;
} & Pick<
  InputHTMLAttributes<HTMLInputElement>,
  | 'aria-label'
  | 'autoFocus'
  | 'defaultValue'
  | 'disabled'
  | 'inputMode'
  | 'name'
  | 'onBlur'
  | 'onChange'
  | 'onKeyDown'
  | 'placeholder'
  | 'step'
  | 'type'
  | 'value'
>;

export const Input: FC<InputProps> = ({
  'aria-label': ariaLabel,
  autoFocus,
  id,
  className,
  label,
  error,
  invalid = false,
  compact = false,
  centered = false,
  inputRef,
  value,
  defaultValue,
  onBlur,
  onChange,
  onKeyDown,
  placeholder,
  disabled,
  inputMode,
  name,
  step,
  type = 'text'
}) => {
  const hasError = error !== undefined && error.length > 0;
  const highlighted = hasError || invalid;
  const hasLabel = label !== undefined && id !== undefined;

  return (
    <div className={cnInput({ centered, compact, error: highlighted }, [className])}>
      {hasLabel && (
        <Label.Root className={cnInput('Label')} htmlFor={id}>
          {label}
        </Label.Root>
      )}
      <input
        aria-invalid={highlighted ? true : undefined}
        aria-label={ariaLabel}
        autoFocus={autoFocus}
        className={cnInput('Control')}
        defaultValue={defaultValue}
        disabled={disabled}
        id={id}
        inputMode={inputMode}
        name={name}
        onBlur={onBlur}
        onChange={onChange}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        ref={inputRef}
        step={step}
        type={type}
        value={value}
      />
      {hasError && <span className={cnInput('Error')}>{error}</span>}
    </div>
  );
};
