import { observer } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';
import type { FC } from 'react';

import { MAX_MEASURES } from '../../../services/exercises/exerciseMeasures.models';
import type { ExerciseFormStore } from '../../../stores/exerciseForm.store';
import { Button } from '../../Button/Button';

import './MeasureField-EntryToggle.scss';

const cnMeasureFieldEntryToggle = cn('MeasureField', 'EntryToggle');

type MeasureFieldEntryToggleProps = {
  readonly disabled: boolean;
  readonly form: ExerciseFormStore;
};

/** Открывает и закрывает поля своей меры. Открытые поля можно закрыть и при наибольшем числе мер. */
export const MeasureFieldEntryToggle: FC<MeasureFieldEntryToggleProps> = observer(({ disabled, form }) => {
  const expanded = form.measureEntry !== undefined;

  return (
    <Button
      aria-expanded={expanded}
      className={cnMeasureFieldEntryToggle()}
      disabled={disabled || (!expanded && form.measures.length >= MAX_MEASURES)}
      onClick={form.toggleMeasureEntry}
      size='s'
    >
      Своя мера
    </Button>
  );
});
