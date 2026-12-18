import { type FC, useCallback, useEffect } from 'react';
import { observer, useLocalObservable } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';

import {
  type ExerciseFilter as ExerciseFilterValue,
  noExerciseFilter
} from '../../../services/exercises/exerciseFilter.models';
import {
  collectCustomTags,
  filterExercises,
  isExerciseFilterActive
} from '../../../services/exercises/exerciseFilter.utils';
import type { Exercise } from '../../../services/exercises/exercises.models';
import { listExercises } from '../../../services/exercises/exercises.service';
import { DialogContent } from '../../Dialog/Content/Dialog-Content';
import { Dialog } from '../../Dialog/Dialog';
import { DialogTitle } from '../../Dialog/Title/Dialog-Title';
import { ExerciseFilter } from '../../ExerciseFilter/ExerciseFilter';
import { ClientHubExerciseHistoryEmpty } from '../ExerciseHistoryEmpty/ClientHub-ExerciseHistoryEmpty';
import { ClientHubExerciseHistoryError } from '../ExerciseHistoryError/ClientHub-ExerciseHistoryError';
import { ClientHubExerciseHistoryLoading } from '../ExerciseHistoryLoading/ClientHub-ExerciseHistoryLoading';
import { ClientHubExerciseHistoryOption } from '../ExerciseHistoryOption/ClientHub-ExerciseHistoryOption';

const cnClientHub = cn('ClientHub');

type ClientHubExerciseHistoryDialogProps = {
  onCancel(): void;
  onSelect(exerciseId: string): void;
};

type ClientHubExerciseHistoryDialogState = {
  /** Все упражнения тренера: теги архивных тоже предлагает фильтр. */
  exercises: readonly Exercise[];
  filter: ExerciseFilterValue;
  loading: boolean;
  error?: string;
  setExercises(value: readonly Exercise[]): void;
  setFilter(value: ExerciseFilterValue): void;
  setLoading(value: boolean): void;
  setError(value: string | undefined): void;
  get customTags(): string[];
  get workingExercises(): Exercise[];
  get shownExercises(): Exercise[];
};

export const ClientHubExerciseHistoryDialog: FC<ClientHubExerciseHistoryDialogProps> = observer(
  ({ onCancel, onSelect }) => {
    const state = useLocalObservable<ClientHubExerciseHistoryDialogState>(() => ({
      exercises: [],
      filter: noExerciseFilter,
      loading: true,
      setExercises(value) {
        this.exercises = value;
      },
      setFilter(value) {
        this.filter = value;
      },
      setLoading(value) {
        this.loading = value;
      },
      setError(value) {
        this.error = value;
      },
      get customTags() {
        return collectCustomTags(this.exercises);
      },
      get workingExercises() {
        return this.exercises.filter((exercise: Exercise) => exercise.archivedAt === undefined);
      },
      get shownExercises() {
        return filterExercises(this.workingExercises, this.filter);
      }
    }));

    const loadExercises = useCallback(async () => {
      state.setLoading(true);
      state.setError(undefined);
      try {
        const exercises = await listExercises(true);
        state.setExercises(exercises);
      } catch {
        state.setExercises([]);
        state.setError('Не удалось загрузить упражнения');
      } finally {
        state.setLoading(false);
      }
    }, [state]);

    useEffect(() => {
      void loadExercises();
    }, [loadExercises]);

    const handleRetry = useCallback(() => {
      void loadExercises();
    }, [loadExercises]);

    const ready = !state.loading && state.error === undefined;

    return (
      <Dialog
        ariaLabel='Выбор упражнения'
        className={cnClientHub('ExerciseHistoryDialog')}
        closable
        closeDisabled={false}
        onCancel={onCancel}
      >
        <DialogTitle>История упражнения</DialogTitle>
        <DialogContent>
          {state.loading && <ClientHubExerciseHistoryLoading />}
          {!state.loading && state.error !== undefined && (
            <ClientHubExerciseHistoryError error={state.error} onRetry={handleRetry} />
          )}
          {ready && state.workingExercises.length > 0 && (
            <ExerciseFilter customTags={state.customTags} value={state.filter} onChange={state.setFilter} />
          )}
          {ready && state.shownExercises.length === 0 && (
            <ClientHubExerciseHistoryEmpty filterActive={isExerciseFilterActive(state.filter)} />
          )}
          {ready &&
            state.shownExercises.map(exercise => (
              <ClientHubExerciseHistoryOption
                exerciseId={exercise.id}
                key={exercise.id}
                name={exercise.name}
                onSelect={onSelect}
              />
            ))}
        </DialogContent>
      </Dialog>
    );
  }
);
