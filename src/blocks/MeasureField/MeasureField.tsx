import { observer } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';
import type { FC } from 'react';

import type { Measure } from '../../services/exercises/exerciseMeasures.models';
import type { ExerciseFormStore } from '../../stores/exerciseForm.store';
import { MeasureFieldEntry } from './Entry/MeasureField-Entry';
import { MeasureFieldEntryToggle } from './EntryToggle/MeasureField-EntryToggle';
import { MeasureFieldHint } from './Hint/MeasureField-Hint';
import { MeasureFieldLegend } from './Legend/MeasureField-Legend';
import { MeasureFieldOffered } from './Offered/MeasureField-Offered';
import { MeasureFieldSelected } from './Selected/MeasureField-Selected';
import { MeasureFieldSummary } from './Summary/MeasureField-Summary';

import './MeasureField.scss';

const cnMeasureField = cn('MeasureField');

export type MeasureFieldProps = {
  readonly disabled: boolean;
  readonly form: ExerciseFormStore;
  /** Тренер подтвердил удаление своей меры. */
  onDeleteMeasure(measure: Measure): void;
};

/** Что записывается в подходе упражнения: меры одной строкой и настройка, которая раскрывается на месте. */
export const MeasureField: FC<MeasureFieldProps> = observer(({ disabled, form, onDeleteMeasure }) => (
  <fieldset className={cnMeasureField()}>
    <MeasureFieldLegend>Меры подхода</MeasureFieldLegend>
    <MeasureFieldSummary
      disabled={disabled}
      expanded={form.measureSettingsOpen}
      measures={form.measures}
      onToggle={form.toggleMeasureSettings}
    />
    {form.measureSettingsOpen && (
      <>
        <MeasureFieldSelected
          disabled={disabled}
          measures={form.measures}
          onMoveUp={form.moveMeasureUp}
          onRemove={form.removeMeasure}
        />
        <MeasureFieldHint measureCount={form.measures.length} />
        <MeasureFieldOffered disabled={disabled} form={form} onDeleteMeasure={onDeleteMeasure} />
        <MeasureFieldEntryToggle disabled={disabled} form={form} />
        {form.measureEntry !== undefined && (
          <MeasureFieldEntry disabled={disabled} entry={form.measureEntry} form={form} />
        )}
      </>
    )}
  </fieldset>
));
