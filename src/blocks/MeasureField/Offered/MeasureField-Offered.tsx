import { observer } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';
import type { FC } from 'react';

import { MAX_MEASURES, type Measure } from '../../../services/exercises/exerciseMeasures.models';
import { isReadyMeasureId } from '../../../services/exercises/exerciseMeasures.typeguards';
import type { ExerciseFormStore } from '../../../stores/exerciseForm.store';
import { MeasureFieldDeleteConfirm } from '../DeleteConfirm/MeasureField-DeleteConfirm';
import { MeasureFieldOption } from '../Option/MeasureField-Option';

import './MeasureField-Offered.scss';

const cnMeasureFieldOffered = cn('MeasureField', 'Offered');

type MeasureFieldOfferedProps = {
  readonly disabled: boolean;
  readonly form: ExerciseFormStore;
  onDeleteMeasure(measure: Measure): void;
};

/** Невыбранные меры. Подтверждение удаления своей меры стоит на месте её пилюли. */
export const MeasureFieldOffered: FC<MeasureFieldOfferedProps> = observer(({ disabled, form, onDeleteMeasure }) => (
  <ul aria-label='Другие меры' className={cnMeasureFieldOffered()}>
    {form.offeredMeasures.map(measure =>
      form.measureDeletion?.measure.id === measure.id ? (
        <MeasureFieldDeleteConfirm
          deletion={form.measureDeletion}
          disabled={disabled}
          key={measure.id}
          onCancel={form.cancelMeasureDeletion}
          onConfirm={onDeleteMeasure}
        />
      ) : (
        <MeasureFieldOption
          addable={form.measures.length < MAX_MEASURES}
          deletable={!isReadyMeasureId(measure.id)}
          disabled={disabled}
          key={measure.id}
          measure={measure}
          onAdd={form.addMeasure}
          onDelete={form.askMeasureDeletion}
        />
      )
    )}
  </ul>
));
