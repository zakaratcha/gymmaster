import { type FC, type SyntheticEvent, useCallback, useEffect } from 'react';
import { observer, useLocalObservable } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';
import { PlusIcon } from '@radix-ui/react-icons';

import { readRejectionMessage } from '../../services/api/api.utils';
import {
  type ExerciseFilter as ExerciseFilterValue,
  noExerciseFilter
} from '../../services/exercises/exerciseFilter.models';
import {
  collectCustomTags,
  filterExercises,
  isExerciseFilterActive,
  keepOfferedCustomTags
} from '../../services/exercises/exerciseFilter.utils';
import type { Measure } from '../../services/exercises/exerciseMeasures.models';
import { toMeasureInputs } from '../../services/exercises/exerciseMeasures.utils';
import type { Exercise } from '../../services/exercises/exercises.models';
import {
  createExercise,
  deleteCustomMeasure,
  deleteExercise,
  listCustomMeasures,
  listCustomTags,
  listExercises,
  updateExercise
} from '../../services/exercises/exercises.service';
import { buildCreateExerciseRequest } from '../../services/exercises/exercises.utils';
import { sortByName } from '../../services/util/collation.utils';
import { ExerciseFormStore } from '../../stores/exerciseForm.store';
import { ExerciseFilter } from '../ExerciseFilter/ExerciseFilter';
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
import { ExercisesTitle } from './Title/Exercises-Title';
import { type ExercisesView } from './types';
import { ExercisesViewSwitch } from './ViewSwitch/Exercises-ViewSwitch';

import './Exercises.scss';

const cnExercises = cn('Exercises');

type ExercisesState = {
  view: ExercisesView;
  filter: ExerciseFilterValue;
  exercises: readonly Exercise[];
  loading: boolean;
  error?: string;
  createFormOpen: boolean;
  editExercise?: Exercise;
  readonly form: ExerciseFormStore;
  submitting: boolean;
  formError?: string;
  /** Сколько раз открытая форма показала ошибку. */
  formErrorCount: number;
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
  setFilter(value: ExerciseFilterValue): void;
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
  setSubmitting(value: boolean): void;
  showFormError(value: string): void;
  clearFormError(): void;
  openDeleteDialog(exercise: Exercise): void;
  closeDeleteDialog(): void;
  setDeleteSubmitting(value: boolean): void;
  setDeleteError(value: string | undefined): void;
  setNotice(value: string | undefined): void;
  setRestoring(value: boolean): void;
  setRestoreError(value: string | undefined): void;
  setRevealExerciseId(value: string | undefined): void;
  /** Идёт сохранение упражнения или удаление своей меры: форму нельзя ни править, ни закрыть. */
  get formBusy(): boolean;
  /** Свои теги всех упражнений, рабочих и архивных. */
  get customTags(): string[];
  get filteredExercises(): Exercise[];
  get activeExercises(): Exercise[];
  get archivedExercises(): Exercise[];
};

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
    filter: noExerciseFilter,
    exercises: [],
    loading: true,
    createFormOpen: false,
    form: new ExerciseFormStore(),
    submitting: false,
    formErrorCount: 0,
    deleteSubmitting: false,
    restoring: false,
    setView(value) {
      this.view = value;
      this.notice = undefined;
      this.restoreError = undefined;
    },
    setFilter(value) {
      this.filter = value;
    },
    setExercises(value) {
      this.exercises = value;
      // Исчезнувший тег снимается здесь, а не при отборе: иначе, появившись снова, он опять включил бы фильтр.
      this.filter = keepOfferedCustomTags(this.filter, this.customTags);
    },
    replaceExercise(value) {
      this.setExercises(sortByName(this.exercises.map(exercise => (exercise.id === value.id ? value : exercise))));
    },
    removeExercise(id) {
      this.setExercises(this.exercises.filter(exercise => exercise.id !== id));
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
      this.form.reset();
      this.clearFormError();
      this.formErrorCount = 0;
    },
    openEditForm(exercise) {
      this.editExercise = exercise;
      this.form.reset(exercise);
      this.clearFormError();
      this.formErrorCount = 0;
      this.notice = undefined;
      this.createFormOpen = true;
    },
    closeEditForm() {
      this.createFormOpen = false;
      this.editExercise = undefined;
    },
    setSubmitting(value) {
      this.submitting = value;
    },
    showFormError(value) {
      this.formError = value;
      this.formErrorCount += 1;
    },
    clearFormError() {
      this.formError = undefined;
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
    get formBusy() {
      return this.submitting || this.form.deletingMeasure;
    },
    get customTags() {
      return collectCustomTags(this.exercises);
    },
    get filteredExercises() {
      return filterExercises(this.exercises, this.filter);
    },
    get activeExercises() {
      return this.filteredExercises.filter(exercise => exercise.archivedAt === undefined);
    },
    get archivedExercises() {
      return this.filteredExercises.filter(exercise => exercise.archivedAt !== undefined);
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

  useEffect(() => {
    if (!state.createFormOpen) {
      return;
    }

    let formClosed = false;
    const offerTrainerTags = async (): Promise<void> => {
      try {
        const trainerTags = await listCustomTags();
        if (!formClosed) {
          state.form.offerCustomTags(trainerTags);
        }
      } catch {
        // Без списка форма работает с тегами упражнения, а прежнее написание тега выберет сервер.
      }
    };
    // Без списка форма предлагает готовые меры и меры упражнения, а свои заводит.
    const offerTrainerMeasures = async (): Promise<void> => {
      try {
        const trainerMeasures = await listCustomMeasures();
        if (!formClosed) {
          state.form.offerCustomMeasures(trainerMeasures);
        }
      } catch {
        // Занятое название новой меры проверит сервер.
      }
    };
    void offerTrainerTags();
    void offerTrainerMeasures();

    return () => {
      formClosed = true;
    };
  }, [state, state.createFormOpen]);

  const handleCreateCancel = useCallback(() => {
    if (state.formBusy) {
      return;
    }
    state.closeCreateForm();
    state.resetForm();
  }, [state]);

  const handleEditCancel = useCallback(() => {
    if (state.formBusy) {
      return;
    }
    state.closeEditForm();
    state.resetForm();
  }, [state]);

  const refreshCustomMeasures = useCallback(async () => {
    try {
      state.form.offerCustomMeasures(await listCustomMeasures());
    } catch {
      // Остаются меры, известные форме.
    }
  }, [state]);

  const handleDeleteMeasure = useCallback(
    async (measure: Measure) => {
      state.form.startMeasureDeletion(measure);
      const error = await deleteCustomMeasure(measure.id);
      if (error === undefined) {
        state.form.removeCustomMeasure(measure.id);
      } else {
        state.form.failMeasureDeletion(measure, error);
      }
    },
    [state]
  );

  const saveExercise = useCallback(
    async (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      state.clearFormError();

      const payload = buildUpdatePayload(state.form.name, state.form.notes);
      if (payload.name.length === 0) {
        state.showFormError('Укажите название упражнения');
        return;
      }

      state.form.addCustomTag();
      if (!state.form.commitMeasureEntry()) {
        return;
      }

      state.setSubmitting(true);
      try {
        const savedExercise =
          state.editExercise === undefined
            ? await createExercise(buildCreateExerciseRequest(state.form))
            : await updateExercise(state.editExercise.id, {
                ...payload,
                ...state.form.tags,
                measures: toMeasureInputs(state.form.measures)
              });
        if (state.editExercise === undefined) {
          state.setExercises(sortByName([...state.exercises, savedExercise]));
        } else {
          state.replaceExercise(savedExercise);
        }
        // Строку, скрытую поиском или фильтром, не показываем: запрос остался бы висеть до их сброса.
        if (state.activeExercises.some(exercise => exercise.id === savedExercise.id)) {
          state.setRevealExerciseId(savedExercise.id);
        }
        state.closeCreateForm();
        state.closeEditForm();
        state.resetForm();
      } catch (error) {
        // Ответ мог потеряться, а мера — завестись: повтор передаст её по id. Ошибка показывается после списка мер,
        // иначе новые пилюли сдвинули бы её за край экрана.
        await refreshCustomMeasures();
        state.showFormError(readRejectionMessage(error) ?? 'Не удалось сохранить упражнение');
      } finally {
        state.setSubmitting(false);
      }
    },
    [refreshCustomMeasures, state]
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

  const filterActive = isExerciseFilterActive(state.filter);
  const showLists = !state.loading && state.error === undefined;

  return (
    <div className={cnExercises()}>
      <ExercisesMain>
        <ExercisesHeader>
          <ExercisesTitle>Упражнения</ExercisesTitle>
        </ExercisesHeader>

        <ExerciseFilter customTags={state.customTags} value={state.filter} onChange={state.setFilter} />
        <ExercisesViewSwitch view={state.view} onChange={state.setView} />

        <ExercisesContent>
          {state.notice !== undefined && <ExercisesNotice text={state.notice} />}

          {state.loading && <ExercisesLoading />}

          {state.error !== undefined && <ExercisesErrorBlock error={state.error} onRetry={handleRetry} />}

          {showLists && state.view === 'active' && (
            <ExerciseList
              exercises={state.activeExercises}
              revealId={state.revealExerciseId}
              filterActive={filterActive}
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
              filterActive={filterActive}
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
          errorCount={state.formErrorCount}
          form={state.form}
          mode={state.editExercise === undefined ? 'create' : 'edit'}
          onCancel={state.editExercise === undefined ? handleCreateCancel : handleEditCancel}
          onDeleteMeasure={handleDeleteMeasure}
          onSubmit={saveExercise}
          submitting={state.formBusy}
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
