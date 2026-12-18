import { type FC, type SyntheticEvent, useEffect, useRef } from 'react';
import { cn } from '@bem-react/classname';

import type { Measure } from '../../services/exercises/exerciseMeasures.models';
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
  /** Идёт сохранение или удаление своей меры: форму нельзя ни править, ни закрыть. */
  readonly submitting: boolean;
  readonly error?: string;
  /** Сколько раз открытая форма показала ошибку: повтор того же текста тоже прокручивает к нему. */
  readonly errorCount: number;
  readonly mode?: 'create' | 'edit';
  onSubmit(event: SyntheticEvent<HTMLFormElement>): void;
  onCancel(): void;
  onDeleteMeasure(measure: Measure): void;
};

export const ExerciseFormDialog: FC<ExerciseFormDialogProps> = ({
  form,
  submitting,
  error,
  errorCount,
  mode = 'create',
  onSubmit,
  onCancel,
  onDeleteMeasure
}) => {
  const errorRef = useRef<HTMLParagraphElement>(null);

  // Ошибка стоит первой строкой формы, а на телефоне кнопка сохранения — за экран от неё.
  useEffect(() => {
    if (errorCount > 0) {
      errorRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [errorCount]);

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
            <p className={cnExerciseFormDialog('Error')} ref={errorRef} role='alert'>
              {error}
            </p>
          )}
          <ExerciseFields disabled={submitting} form={form} onDeleteMeasure={onDeleteMeasure} />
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
