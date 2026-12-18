import { type ChangeEvent, type FC, type SyntheticEvent, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import type { Equipment, MuscleGroup } from '../../services/exercises/exerciseTags.models';
import { Button } from '../Button/Button';
import { CustomTagField } from '../CustomTagField/CustomTagField';
import { DialogActions } from '../Dialog/Actions/Dialog-Actions';
import { DialogContent } from '../Dialog/Content/Dialog-Content';
import { Dialog } from '../Dialog/Dialog';
import { DialogTitle } from '../Dialog/Title/Dialog-Title';
import { EquipmentField } from '../EquipmentField/EquipmentField';
import { Input } from '../Input/Input';
import { MuscleGroupField } from '../MuscleGroupField/MuscleGroupField';
import { Textarea } from '../Textarea/Textarea';

import './ExerciseFormDialog.scss';

const cnExerciseFormDialog = cn('ExerciseFormDialog');

type ExerciseFormDialogProps = {
  readonly name: string;
  readonly notes: string;
  readonly muscleGroups: readonly MuscleGroup[];
  readonly equipment: readonly Equipment[];
  readonly customTags: readonly string[];
  /** Свои теги, которые форма предлагает, вместе с выбранными. */
  readonly customTagOptions: readonly string[];
  readonly customTagInput: string;
  readonly submitting: boolean;
  readonly error?: string;
  readonly mode?: 'create' | 'edit';
  onNameChange(value: string): void;
  onNotesChange(value: string): void;
  onMuscleGroupsChange(value: readonly MuscleGroup[]): void;
  onEquipmentChange(value: readonly Equipment[]): void;
  onCustomTagsChange(value: readonly string[]): void;
  onCustomTagInputChange(value: string): void;
  onCustomTagAdd(): void;
  onSubmit(event: SyntheticEvent<HTMLFormElement>): void;
  onCancel(): void;
};

export const ExerciseFormDialog: FC<ExerciseFormDialogProps> = ({
  name,
  notes,
  muscleGroups,
  equipment,
  customTags,
  customTagOptions,
  customTagInput,
  submitting,
  error,
  mode = 'create',
  onNameChange,
  onNotesChange,
  onMuscleGroupsChange,
  onEquipmentChange,
  onCustomTagsChange,
  onCustomTagInputChange,
  onCustomTagAdd,
  onSubmit,
  onCancel
}) => {
  const title = mode === 'edit' ? 'Редактирование упражнения' : 'Новое упражнение';
  const submitLabel = mode === 'edit' ? 'Сохранить' : 'Создать';
  const handleNameChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onNameChange(event.target.value);
    },
    [onNameChange]
  );

  return (
    <Dialog
      ariaLabel={title}
      className={cnExerciseFormDialog()}
      closable
      closeDisabled={submitting}
      onCancel={onCancel}
    >
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <form className={cnExerciseFormDialog('Form')} id='exercise-form' onSubmit={onSubmit}>
          {error !== undefined && (
            <p className={cnExerciseFormDialog('Error')} role='alert'>
              {error}
            </p>
          )}
          <Input
            className={cnExerciseFormDialog('NameField')}
            disabled={submitting}
            id='exercise-name'
            label='Название'
            name='name'
            onChange={handleNameChange}
            placeholder='Например, приседание со штангой'
            value={name}
          />
          <Textarea
            className={cnExerciseFormDialog('NotesField')}
            disabled={submitting}
            id='exercise-notes'
            label='Заметки'
            name='notes'
            onChange={onNotesChange}
            placeholder='Необязательно'
            rows={3}
            value={notes}
          />
          <MuscleGroupField disabled={submitting} value={muscleGroups} onChange={onMuscleGroupsChange} />
          <EquipmentField disabled={submitting} value={equipment} onChange={onEquipmentChange} />
          <CustomTagField
            disabled={submitting}
            entry={{
              inputId: 'exercise-custom-tag',
              inputValue: customTagInput,
              onAdd: onCustomTagAdd,
              onInputChange: onCustomTagInputChange
            }}
            tags={customTagOptions}
            value={customTags}
            onChange={onCustomTagsChange}
          />
        </form>
      </DialogContent>
      <DialogActions>
        <Button className={cnExerciseFormDialog('Cancel')} disabled={submitting} onClick={onCancel} type='button'>
          Отмена
        </Button>
        <Button
          className={cnExerciseFormDialog('Submit')}
          color='primary'
          disabled={submitting}
          form='exercise-form'
          type='submit'
        >
          {submitLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
