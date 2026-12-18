import { type ChangeEvent, type FC, useCallback } from 'react';
import { observer } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';

import type { Measure } from '../../services/exercises/exerciseMeasures.models';
import type { ExerciseFormStore } from '../../stores/exerciseForm.store';
import { CustomTagField } from '../CustomTagField/CustomTagField';
import { EquipmentField } from '../EquipmentField/EquipmentField';
import { Input } from '../Input/Input';
import { MeasureField } from '../MeasureField/MeasureField';
import { MuscleGroupField } from '../MuscleGroupField/MuscleGroupField';
import { Textarea } from '../Textarea/Textarea';

import './ExerciseFields.scss';

const cnExerciseFields = cn('ExerciseFields');

type ExerciseFieldsProps = {
  readonly form: ExerciseFormStore;
  readonly disabled: boolean;
  readonly nameAutoFocus?: boolean;
  /** Тренер подтвердил удаление своей меры. */
  onDeleteMeasure(measure: Measure): void;
  /** Вызывается после правки названия тренером. */
  onNameChange?(): void;
};

/** Поля упражнения: название, заметки, меры подхода и теги. Форму и кнопки даёт тот, кто их показывает. */
export const ExerciseFields: FC<ExerciseFieldsProps> = observer(
  ({ form, disabled, nameAutoFocus, onDeleteMeasure, onNameChange }) => {
    const handleNameChange = useCallback(
      (event: ChangeEvent<HTMLInputElement>) => {
        form.setName(event.target.value);
        onNameChange?.();
      },
      [form, onNameChange]
    );

    return (
      <div className={cnExerciseFields()}>
        <Input
          autoFocus={nameAutoFocus}
          disabled={disabled}
          id='exercise-name'
          label='Название'
          name='name'
          onChange={handleNameChange}
          placeholder='Например, приседание со штангой'
          value={form.name}
        />
        <Textarea
          disabled={disabled}
          id='exercise-notes'
          label='Заметки'
          name='notes'
          onChange={form.setNotes}
          placeholder='Необязательно'
          rows={3}
          value={form.notes}
        />
        <MeasureField disabled={disabled} form={form} onDeleteMeasure={onDeleteMeasure} />
        <MuscleGroupField disabled={disabled} value={form.muscleGroups} onChange={form.setMuscleGroups} />
        <EquipmentField disabled={disabled} value={form.equipment} onChange={form.setEquipment} />
        <CustomTagField
          disabled={disabled}
          entry={{
            inputId: 'exercise-custom-tag',
            inputValue: form.customTagInput,
            onAdd: form.addCustomTag,
            onInputChange: form.setCustomTagInput
          }}
          tags={form.customTagOptions}
          value={form.customTags}
          onChange={form.setCustomTags}
        />
      </div>
    );
  }
);
