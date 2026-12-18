import { type FC, type SyntheticEvent, useCallback, useEffect } from 'react';
import { observer, useLocalObservable } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';
import { PlusIcon } from '@radix-ui/react-icons';

import type { CreateExerciseRequest, Exercise } from '../../services/exercises/exercises.models';
import {
  createExercise,
  deleteExercise,
  listExercises,
  updateExercise
} from '../../services/exercises/exercises.service';
import { selectExercises } from '../../services/exercises/exercises.utils';
import { sortByName } from '../../services/util/collation.utils';
import { ExerciseFormDialog } from '../ExerciseFormDialog/ExerciseFormDialog';
import { ExerciseList } from '../ExerciseList/ExerciseList';
import { Fab } from '../Fab/Fab';
import { ExercisesArchive } from './Archive/Exercises-Archive';
import { ExercisesContent } from './Content/Exercises-Content';
import { ExercisesDeleteDialog } from './DeleteDialog/Exercises-DeleteDialog';
import { ExercisesErrorBlock } from './ErrorBlock/Exercises-ErrorBlock';
import { ExercisesHeader } from './Header/Exercises-Header';
import { ExercisesLoading } from './Loading/Exercises-Loading';
import { ExercisesMain } from './Main/Exercises-Main';
import { ExercisesNotice } from './Notice/Exercises-Notice';
import { ExercisesSearch } from './Search/Exercises-Search';
import { ExercisesTitle } from './Title/Exercises-Title';
import { type ExercisesView } from './types';
import { ExercisesViewSwitch } from './ViewSwitch/Exercises-ViewSwitch';

import './Exercises.scss';

const cnExercises = cn('Exercises');

type ExercisesState = {
  view: ExercisesView;
  searchQuery: string;
  exercises: readonly Exercise[];
  loading: boolean;
  error?: string;
  createFormOpen: boolean;
  editExercise?: Exercise;
  formName: string;
  formNotes: string;
  submitting: boolean;
  formError?: string;
  deleteTarget?: Exercise;
  deleteSubmitting: boolean;
  deleteError?: string;
  /** Что сделано с упражнением после подтверждения; держится до следующего действия тренера. */
  notice?: string;
  restoring: boolean;
  restoreError?: string;
  /** Упражнение, которое рабочий список покажет: прокрутит к нему и подсветит. */
  revealExerciseId?: string;
  setView(value: ExercisesView): void;
  setSearchQuery(value: string): void;
  setExercises(value: readonly Exercise[]): void;
  replaceExercise(value: Exercise): void;
  removeExercise(id: string): void;
  setLoading(value: boolean): void;
  setError(value: string | undefined): void;
  openCreateForm(): void;
  closeCreateForm(): void;
  resetForm(): void;
  openEditForm(exercise: Exercise): void;
  closeEditForm(): void;
  setFormName(value: string): void;
  setFormNotes(value: string): void;
  setSubmitting(value: boolean): void;
  setFormError(value: string | undefined): void;
  openDeleteDialog(exercise: Exercise): void;
  closeDeleteDialog(): void;
  setDeleteSubmitting(value: boolean): void;
  setDeleteError(value: string | undefined): void;
  setNotice(value: string | undefined): void;
  setRestoring(value: boolean): void;
  setRestoreError(value: string | undefined): void;
  setRevealExerciseId(value: string | undefined): void;
  get activeExercises(): Exercise[];
  get archivedExercises(): Exercise[];
};

function buildCreatePayload(name: string, notes: string): CreateExerciseRequest | undefined {
  const trimmedName = name.trim();
  if (trimmedName.length === 0) {
    return undefined;
  }

  const trimmedNotes = notes.trim();
  return trimmedNotes.length > 0 ? { name: trimmedName, notes: trimmedNotes } : { name: trimmedName };
}

function buildUpdatePayload(name: string, notes: string): { readonly name: string; readonly notes: string | null } {
  return {
    name: name.trim(),
    notes: notes.trim().length > 0 ? notes.trim() : null
  };
}

/** `archived` — упражнение из ответа, если оно не удалено насовсем. Сообщение называет сделанное, а не обещанное. */
function buildDeleteNotice(target: Exercise, archived?: Exercise): string {
  const subject = `Упражнение «${target.name}»`;
  if (archived === undefined) {
    return `${subject} удалено`;
  }
  if (target.archivedAt !== undefined) {
    return `${subject} используется в планах или тренировках, поэтому осталось в архиве`;
  }

  return archived.used
    ? `${subject} используется в планах или тренировках, поэтому перенесено в архив`
    : `${subject} перенесено в архив`;
}

export const Exercises: FC = observer(() => {
  const state = useLocalObservable<ExercisesState>(() => ({
    view: 'active',
    searchQuery: '',
    exercises: [],
    loading: true,
    createFormOpen: false,
    formName: '',
    formNotes: '',
    submitting: false,
    deleteSubmitting: false,
    restoring: false,
    setView(value) {
      this.view = value;
      this.notice = undefined;
      this.restoreError = undefined;
    },
    setSearchQuery(value) {
      this.searchQuery = value;
    },
    setExercises(value) {
      this.exercises = value;
    },
    replaceExercise(value) {
      this.exercises = sortByName(this.exercises.map(exercise => (exercise.id === value.id ? value : exercise)));
    },
    removeExercise(id) {
      this.exercises = this.exercises.filter(exercise => exercise.id !== id);
    },
    setLoading(value) {
      this.loading = value;
    },
    setError(value) {
      this.error = value;
    },
    openCreateForm() {
      this.resetForm();
      this.notice = undefined;
      this.createFormOpen = true;
    },
    closeCreateForm() {
      this.createFormOpen = false;
    },
    resetForm() {
      this.editExercise = undefined;
      this.formName = '';
      this.formNotes = '';
      this.formError = undefined;
    },
    openEditForm(exercise) {
      this.editExercise = exercise;
      this.formName = exercise.name;
      this.formNotes = exercise.notes ?? '';
      this.formError = undefined;
      this.notice = undefined;
      this.createFormOpen = true;
    },
    closeEditForm() {
      this.createFormOpen = false;
      this.editExercise = undefined;
    },
    setFormName(value) {
      this.formName = value;
    },
    setFormNotes(value) {
      this.formNotes = value;
    },
    setSubmitting(value) {
      this.submitting = value;
    },
    setFormError(value) {
      this.formError = value;
    },
    openDeleteDialog(exercise) {
      this.deleteTarget = exercise;
      this.deleteError = undefined;
      this.notice = undefined;
    },
    closeDeleteDialog() {
      this.deleteTarget = undefined;
    },
    setDeleteSubmitting(value) {
      this.deleteSubmitting = value;
    },
    setDeleteError(value) {
      this.deleteError = value;
    },
    setNotice(value) {
      this.notice = value;
    },
    setRestoring(value) {
      this.restoring = value;
    },
    setRestoreError(value) {
      this.restoreError = value;
    },
    setRevealExerciseId(value) {
      this.revealExerciseId = value;
    },
    get activeExercises() {
      return selectExercises(this.exercises, false, this.searchQuery);
    },
    get archivedExercises() {
      return selectExercises(this.exercises, true, this.searchQuery);
    }
  }));

  const loadExercises = useCallback(async () => {
    state.setLoading(true);
    state.setError(undefined);

    try {
      const loadedExercises = await listExercises(true);
      state.setExercises(loadedExercises);
    } catch {
      state.setError('Не удалось загрузить упражнения');
    } finally {
      state.setLoading(false);
    }
  }, [state]);

  useEffect(() => {
    void loadExercises();
  }, [loadExercises]);

  const handleCreateCancel = useCallback(() => {
    if (state.submitting) {
      return;
    }
    state.closeCreateForm();
    state.resetForm();
  }, [state]);

  const handleEditCancel = useCallback(() => {
    if (state.submitting) {
      return;
    }
    state.closeEditForm();
    state.resetForm();
  }, [state]);

  const saveExercise = useCallback(
    async (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      state.setFormError(undefined);

      const payload = buildUpdatePayload(state.formName, state.formNotes);
      if (payload.name.length === 0) {
        state.setFormError('Укажите название упражнения');
        return;
      }

      state.setSubmitting(true);
      try {
        const savedExercise =
          state.editExercise === undefined
            ? await createExercise(
                buildCreatePayload(state.formName, state.formNotes) ?? { name: state.formName.trim() }
              )
            : await updateExercise(state.editExercise.id, payload);
        if (state.editExercise === undefined) {
          state.setExercises(sortByName([...state.exercises, savedExercise]));
        } else {
          state.replaceExercise(savedExercise);
        }
        // Строку, скрытую поиском, не показываем: запрос остался бы висеть до очистки поиска.
        if (state.activeExercises.some(exercise => exercise.id === savedExercise.id)) {
          state.setRevealExerciseId(savedExercise.id);
        }
        state.closeCreateForm();
        state.closeEditForm();
        state.resetForm();
      } catch {
        state.setFormError('Не удалось сохранить упражнение');
      } finally {
        state.setSubmitting(false);
      }
    },
    [state]
  );

  const handleDeleteCancel = useCallback(() => {
    if (state.deleteSubmitting) {
      return;
    }
    state.closeDeleteDialog();
  }, [state]);

  const handleDeleteConfirm = useCallback(async () => {
    const target = state.deleteTarget;
    if (target === undefined || state.deleteSubmitting) {
      return;
    }

    state.setDeleteError(undefined);
    state.setDeleteSubmitting(true);
    try {
      // Запрос выполняет то, что обещало окно: DELETE удалил бы упражнение, которое тем временем перестали использовать.
      const response = target.used
        ? ({ result: 'archived', exercise: await updateExercise(target.id, { archived: true }) } as const)
        : await deleteExercise(target.id);
      if (response.result === 'deleted') {
        state.removeExercise(target.id);
        state.setNotice(buildDeleteNotice(target));
      } else {
        state.replaceExercise(response.exercise);
        state.setNotice(buildDeleteNotice(target, response.exercise));
      }
      state.closeDeleteDialog();
    } catch {
      state.setDeleteError('Не удалось удалить упражнение');
    } finally {
      state.setDeleteSubmitting(false);
    }
  }, [state]);

  const handleRestore = useCallback(
    async (target: Exercise) => {
      if (state.restoring) {
        return;
      }

      state.setNotice(undefined);
      state.setRestoreError(undefined);
      state.setRestoring(true);
      try {
        state.replaceExercise(await updateExercise(target.id, { archived: false }));
      } catch {
        state.setRestoreError('Не удалось вернуть упражнение');
      } finally {
        state.setRestoring(false);
      }
    },
    [state]
  );

  const handleRetry = useCallback(() => {
    void loadExercises();
  }, [loadExercises]);

  const handleRevealHandled = useCallback(() => {
    state.setRevealExerciseId(undefined);
  }, [state]);

  const searchActive = state.searchQuery.trim().length > 0;
  const showLists = !state.loading && state.error === undefined;

  return (
    <div className={cnExercises()}>
      <ExercisesMain>
        <ExercisesHeader>
          <ExercisesTitle>Упражнения</ExercisesTitle>
        </ExercisesHeader>

        <ExercisesSearch value={state.searchQuery} onChange={state.setSearchQuery} />
        <ExercisesViewSwitch view={state.view} onChange={state.setView} />

        <ExercisesContent>
          {state.notice !== undefined && <ExercisesNotice text={state.notice} />}

          {state.loading && <ExercisesLoading />}

          {state.error !== undefined && <ExercisesErrorBlock error={state.error} onRetry={handleRetry} />}

          {showLists && state.view === 'active' && (
            <ExerciseList
              exercises={state.activeExercises}
              revealId={state.revealExerciseId}
              searchActive={searchActive}
              onDelete={state.openDeleteDialog}
              onEdit={state.openEditForm}
              onRevealHandled={handleRevealHandled}
            />
          )}

          {showLists && state.view === 'archive' && (
            <ExercisesArchive
              error={state.restoreError}
              exercises={state.archivedExercises}
              restoring={state.restoring}
              searchActive={searchActive}
              onDelete={state.openDeleteDialog}
              onRestore={handleRestore}
            />
          )}
        </ExercisesContent>
      </ExercisesMain>

      {state.view === 'active' && (
        <Fab
          ariaLabel='Добавить упражнение'
          className={cnExercises('Fab')}
          icon={<PlusIcon />}
          onClick={state.openCreateForm}
        />
      )}

      {state.createFormOpen && (
        <ExerciseFormDialog
          error={state.formError}
          mode={state.editExercise === undefined ? 'create' : 'edit'}
          name={state.formName}
          notes={state.formNotes}
          onCancel={state.editExercise === undefined ? handleCreateCancel : handleEditCancel}
          onNameChange={state.setFormName}
          onNotesChange={state.setFormNotes}
          onSubmit={saveExercise}
          submitting={state.submitting}
        />
      )}

      {state.deleteTarget !== undefined && (
        <ExercisesDeleteDialog
          error={state.deleteError}
          exercise={state.deleteTarget}
          submitting={state.deleteSubmitting}
          onCancel={handleDeleteCancel}
          onConfirm={handleDeleteConfirm}
        />
      )}
    </div>
  );
});
