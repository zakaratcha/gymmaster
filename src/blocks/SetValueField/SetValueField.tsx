import { type ChangeEvent, type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import type { Measure } from '../../services/exercises/exerciseMeasures.models';
import { formatMeasure } from '../../services/exercises/exerciseMeasures.utils';
import { getValueStep, normalizeDraftValue } from '../../services/setValues/setValues.utils';
import { Input, type InputProps } from '../Input/Input';

import './SetValueField.scss';

const cnSetValueField = cn('SetValueField');

export type SetValueFieldProps = {
  readonly className?: string;
  /** Видимая подпись над полем. */
  readonly labelled?: boolean;
  readonly measure: Measure;
  /** Позиция подхода с нуля: номер входит в доступное имя поля. */
  readonly setPosition: number;
  readonly value: string;
  /** Уход из поля или Enter: верное время к этому моменту уже передано в `onChange` как «м:сс». */
  onBlur?(): void;
  onChange(value: string): void;
} & Pick<InputProps, 'compact' | 'disabled' | 'invalid'>;

/** Поле значения одной меры подхода. */
export const SetValueField: FC<SetValueFieldProps> = ({
  className,
  compact,
  disabled,
  invalid,
  labelled = false,
  measure,
  setPosition,
  value,
  onBlur,
  onChange
}) => {
  const label = formatMeasure(measure);

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onChange(event.target.value);
    },
    [onChange]
  );

  const handleBlur = useCallback(() => {
    const normalized = normalizeDraftValue(measure, value);
    if (normalized !== value) {
      onChange(normalized);
    }
    onBlur?.();
  }, [measure, onBlur, onChange, value]);

  // Срабатывает до отправки формы: она уходит уже с приведённым временем.
  const handleKeyDown = useCallback<NonNullable<InputProps['onKeyDown']>>(
    event => {
      if (event.key === 'Enter') {
        handleBlur();
      }
    },
    [handleBlur]
  );

  const typeProps: Pick<InputProps, 'inputMode' | 'step' | 'type'> =
    measure.kind === 'time' ? { inputMode: 'numeric', type: 'text' } : { step: getValueStep(measure), type: 'number' };

  return (
    <div className={cnSetValueField(null, [className])}>
      {labelled && (
        <span aria-hidden='true' className={cnSetValueField('Label')} title={label}>
          {label}
        </span>
      )}
      <Input
        aria-label={`${label}, подход ${setPosition + 1}`}
        centered
        compact={compact}
        disabled={disabled}
        invalid={invalid}
        onBlur={handleBlur}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        value={value}
        {...typeProps}
      />
    </div>
  );
};
