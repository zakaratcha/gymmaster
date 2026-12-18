import { type FC, useCallback, useEffect, useRef } from 'react';
import { observer, useLocalObservable } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';

import type { Exercise } from '../../../services/exercises/exercises.models';
import { createExercise, listExercises, updateExercise } from '../../../services/exercises/exercises.service';
import { findExerciseByName, selectExercises } from '../../../services/exercises/exercises.utils';
import { Button } from '../../Button/Button';
import { DialogActions } from '../../Dialog/Actions/Dialog-Actions';
import { DialogContent } from '../../Dialog/Content/Dialog-Content';
import { Dialog } from '../../Dialog/Dialog';
import { DialogTitle } from '../../Dialog/Title/Dialog-Title';
import { WorkoutSessionNewExercise } from '../NewExercise/WorkoutSession-NewExercise';
import { WorkoutSessionPickerEmpty } from '../PickerEmpty/WorkoutSession-PickerEmpty';
import { WorkoutSessionPickerOption } from '../PickerOption/WorkoutSession-PickerOption';
import { WorkoutSessionPickerSearch } from '../PickerSearch/WorkoutSession-PickerSearch';
import { WorkoutSessionSectionTitle } from '../SectionTitle/WorkoutSession-SectionTitle';
import type { DraftExercise } from '../types';

import './WorkoutSession-ExercisePicker.scss';

const cnWorkoutSession = cn('WorkoutSession');

const CREATE_ERROR = 'Не удалось создать упражнение';

type WorkoutSessionExercisePickerProps = {
  // Была ошибка создания: справочник перечитывается до следующей сверки названия.
  readonly catalogStale: boolean;
  readonly drafts: readonly DraftExercise[];
  // Весь справочник тренера, вместе с архивом.
  readonly exercises: readonly Exercise[];
  readonly mutationDisabled: boolean;
  onAdd(exercise: Exercise): void;
  onCatalogChange(exercises: readonly Exercise[]): void;
  onClose(): void;
  onCreateFailed(): void;
  onSelect(exercisePosition: number): void;
};

type WorkoutSessionExercisePickerState = {
  mode: 'search' | 'create';
  query: string;
  name: string;
  match?: Exercise;
  submitting: boolean;
  error?: string;
  setQuery(value: string): void;
  setName(value: string): void;
  openCreate(): void;
  closeCreate(): void;
  setMatch(value: Exercise | undefined): void;
  setSubmitting(value: boolean): void;
  setError(value: string | undefined): void;
};

export const WorkoutSessionExercisePicker: FC<WorkoutSessionExercisePickerProps> = observer(
  ({
    catalogStale,
    drafts,
    exercises,
    mutationDisabled,
    onAdd,
    onCatalogChange,
    onClose,
    onCreateFailed,
    onSelect
  }) => {
    const state = useLocalObservable<WorkoutSessionExercisePickerState>(() => ({
      mode: 'search',
      query: '',
      name: '',
      submitting: false,
      setQuery(value) {
        this.query = value;
      },
      setName(value) {
        this.name = value;
        this.match = undefined;
        this.error = undefined;
      },
      openCreate() {
        this.setName(this.query.trim());
        this.mode = 'create';
      },
      closeCreate() {
        this.mode = 'search';
      },
      setMatch(value) {
        this.match = value;
      },
      setSubmitting(value) {
        this.submitting = value;
      },
      setError(value) {
        this.error = value;
      }
    }));

    // Ответ, пришедший после закрытия окна, не применяется: тренировка на вкладке уже может быть другой.
    const mountedRef = useRef(true);
    useEffect(() => {
      mountedRef.current = true;
      return () => {
        mountedRef.current = false;
      };
    }, []);

    const createAndAdd = useCallback(
      async (name: string) => {
        state.setSubmitting(true);
        try {
          const created = await createExercise({ name });
          if (mountedRef.current) {
            onAdd(created);
          }
        } catch {
          if (mountedRef.current) {
            onCreateFailed();
            state.setError(CREATE_ERROR);
          }
        } finally {
          state.setSubmitting(false);
        }
      },
      [onAdd, onCreateFailed, state]
    );

    const checkAndCreate = useCallback(async () => {
      if (state.submitting) {
        return;
      }

      const name = state.name.trim();
      state.setError(undefined);
      state.setMatch(undefined);
      if (name.length === 0) {
        state.setError('Укажите название упражнения');
        return;
      }

      let catalog = exercises;
      if (catalogStale) {
        state.setSubmitting(true);
        try {
          catalog = await listExercises(true);
        } catch {
          state.setError(CREATE_ERROR);
          return;
        } finally {
          state.setSubmitting(false);
        }
        if (!mountedRef.current) {
          return;
        }
        onCatalogChange(catalog);
      }

      const match = findExerciseByName(catalog, name);
      if (match !== undefined) {
        state.setMatch(match);
        return;
      }

      await createAndAdd(name);
    }, [catalogStale, createAndAdd, exercises, onCatalogChange, state]);

    const handleSubmit = useCallback(() => {
      void checkAndCreate();
    }, [checkAndCreate]);

    const handleCreateAnyway = useCallback(() => {
      if (state.submitting) {
        return;
      }

      const name = state.name.trim();
      state.setError(undefined);
      state.setMatch(undefined);
      void createAndAdd(name);
    }, [createAndAdd, state]);

    const restoreAndAdd = useCallback(
      async (id: string) => {
        state.setError(undefined);
        state.setSubmitting(true);
        try {
          const restored = await updateExercise(id, { archived: false });
          if (mountedRef.current) {
            onAdd(restored);
          }
        } catch {
          state.setError('Не удалось вернуть упражнение');
        } finally {
          state.setSubmitting(false);
        }
      },
      [onAdd, state]
    );

    const handleUseMatch = useCallback(() => {
      const match = state.match;
      if (match === undefined || state.submitting) {
        return;
      }

      if (match.archivedAt === undefined) {
        onAdd(match);
        return;
      }

      void restoreAndAdd(match.id);
    }, [onAdd, restoreAndAdd, state]);

    const handleCancel = useCallback(() => {
      if (!state.submitting) {
        onClose();
      }
    }, [onClose, state]);

    const handleSelect = useCallback(
      (value: string) => {
        onSelect(Number(value));
      },
      [onSelect]
    );

    const handlePick = useCallback(
      (exerciseId: string) => {
        const exercise = exercises.find(item => item.id === exerciseId);
        if (exercise !== undefined) {
          onAdd(exercise);
        }
      },
      [exercises, onAdd]
    );

    const creating = state.mode === 'create';
    const catalog = selectExercises(exercises, false, state.query);

    return (
      <Dialog
        ariaLabel={creating ? 'Новое упражнение' : 'Другое упражнение'}
        className={cnWorkoutSession('ExercisePicker')}
        closable
        closeDisabled={state.submitting}
        onCancel={handleCancel}
      >
        {/* У пустой тренировки первым фокусируемым был бы поиск, и клавиатура телефона открылась бы сама. */}
        <DialogTitle initialFocus>
          {creating && 'Новое упражнение'}
          {!creating && (drafts.length > 0 ? 'Другое упражнение' : 'Добавить упражнение')}
        </DialogTitle>
        <DialogContent>
          {creating ? (
            <WorkoutSessionNewExercise
              error={state.error}
              match={state.match}
              name={state.name}
              submitting={state.submitting}
              onBack={state.closeCreate}
              onCreateAnyway={handleCreateAnyway}
              onNameChange={state.setName}
              onSubmit={handleSubmit}
              onUseMatch={handleUseMatch}
            />
          ) : (
            <>
              {drafts.length > 0 && (
                <section aria-label='В этой тренировке'>
                  <WorkoutSessionSectionTitle>В этой тренировке</WorkoutSessionSectionTitle>
                  {drafts.map((draft, exercisePosition) => (
                    <WorkoutSessionPickerOption
                      disabled={false}
                      key={`${draft.exerciseId}-${exercisePosition}`}
                      value={`${exercisePosition}`}
                      onSelect={handleSelect}
                    >
                      {exercisePosition + 1}. {draft.exerciseName}
                    </WorkoutSessionPickerOption>
                  ))}
                </section>
              )}
              <WorkoutSessionPickerSearch value={state.query} onChange={state.setQuery} />
              <section aria-label='Из справочника'>
                <WorkoutSessionSectionTitle>Из справочника</WorkoutSessionSectionTitle>
                {catalog.map(exercise => (
                  <WorkoutSessionPickerOption
                    disabled={mutationDisabled}
                    key={exercise.id}
                    value={exercise.id}
                    onSelect={handlePick}
                  >
                    {exercise.name}
                  </WorkoutSessionPickerOption>
                ))}
                {catalog.length === 0 && <WorkoutSessionPickerEmpty searchActive={state.query.trim().length > 0} />}
              </section>
              <Button disabled={mutationDisabled} onClick={state.openCreate} type='button'>
                Новое упражнение
              </Button>
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={state.submitting} onClick={onClose} type='button'>
            Закрыть
          </Button>
        </DialogActions>
      </Dialog>
    );
  }
);
