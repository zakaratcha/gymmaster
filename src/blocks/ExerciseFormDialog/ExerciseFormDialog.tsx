import { type FC, type SyntheticEvent } from 'react';
import { cn } from '@bem-react/classname';

import type { ExerciseFormStore } from '../../stores/exerciseForm.store';
import { Button } from '../Button/Button';
import { DialogActions } from '../Dialog/Actions/Dialog-Actions';
import { DialogContent } from '../Dialog/Content/Dialog-Content';
import { Dialog } from '../Dialog/Dialog';
import { DialogTitle } from '../Dialog/Title/Dialog-Title';
import { ExerciseFields } from '../ExerciseFields/ExerciseFields';

import './ExerciseFormDialog.scss';

const cnExerciseFormDialog = cn('ExerciseFormDialog');

type ExerciseFormDialogProps = {
  readonly form: ExerciseFormStore;
  readonly submitting: boolean;
  readonly error?: string;
  readonly mode?: 'create' | 'edit';
  onSubmit(event: SyntheticEvent<HTMLFormElement>): void;
  onCancel(): void;
};

export const ExerciseFormDialog: FC<ExerciseFormDialogProps> = ({
  form,
  submitting,
  error,
  mode = 'create',
  onSubmit,
  onCancel
}) => {
  const title = mode === 'edit' ? 'Редактирование упражнения' : 'Новое упражнение';
  const submitLabel = mode === 'edit' ? 'Сохранить' : 'Создать';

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
          <ExerciseFields disabled={submitting} form={form} />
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
