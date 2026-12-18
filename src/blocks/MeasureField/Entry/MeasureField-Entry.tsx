import { type ChangeEvent, type ComponentProps, type FC, useCallback, useEffect, useRef } from 'react';
import { observer } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';

import { MAX_MEASURES } from '../../../services/exercises/exerciseMeasures.models';
import type { ExerciseFormStore, MeasureEntry } from '../../../stores/exerciseForm.store';
import { Button } from '../../Button/Button';
import { Input } from '../../Input/Input';
import { MeasureFieldError } from '../Error/MeasureField-Error';
import { MeasureFieldKinds } from '../Kinds/MeasureField-Kinds';

import './MeasureField-Entry.scss';

const cnMeasureFieldEntry = cn('MeasureField', 'Entry');

type MeasureFieldEntryProps = {
  readonly disabled: boolean;
  readonly entry: MeasureEntry;
  readonly form: ExerciseFormStore;
};

/** Поля своей меры. */
export const MeasureFieldEntry: FC<MeasureFieldEntryProps> = observer(({ disabled, entry, form }) => {
  const nameRef = useRef<HTMLInputElement>(null);
  const { measureEntryError: error, measureEntryErrorCount: errorCount } = form;
  const rejected = error !== undefined;

  // Отказ при сохранении формы раскрывает настройку: поле может быть свёрнуто или за краем экрана.
  useEffect(() => {
    if (rejected) {
      nameRef.current?.focus();
    }
  }, [errorCount, rejected]);

  const handleNameChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      form.setMeasureEntryName(event.target.value);
    },
    [form]
  );

  const handleUnitChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      form.setMeasureEntryUnit(event.target.value);
    },
    [form]
  );

  const handleKeyDown = useCallback<NonNullable<ComponentProps<'div'>['onKeyDown']>>(
    event => {
      if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
        // Иначе Enter отправил бы форму, в которой стоит поле.
        event.preventDefault();
        form.addCustomMeasure();
      }
    },
    [form]
  );

  return (
    <div className={cnMeasureFieldEntry()} onKeyDown={handleKeyDown}>
      <Input
        disabled={disabled}
        id='exercise-measure-name'
        inputRef={nameRef}
        invalid={rejected}
        label='Название меры'
        onChange={handleNameChange}
        placeholder='Например, повторы левой'
        value={entry.name}
      />
      {entry.kind !== 'time' && (
        <Input
          disabled={disabled}
          id='exercise-measure-unit'
          label='Единица'
          onChange={handleUnitChange}
          placeholder='Необязательно, например, см'
          value={entry.unit}
        />
      )}
      <MeasureFieldKinds disabled={disabled} value={entry.kind} onChange={form.setMeasureEntryKind} />
      {rejected && <MeasureFieldError>{error}</MeasureFieldError>}
      <Button disabled={disabled || form.measures.length >= MAX_MEASURES} onClick={form.addCustomMeasure}>
        Добавить
      </Button>
    </div>
  );
});
